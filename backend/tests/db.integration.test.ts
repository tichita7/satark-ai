import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import dotenv from "dotenv";
import { parseEnv, type AppConfig } from "../src/config/env";
import { runMigrations } from "../src/db/migrator";
import { createDatabaseClient, type DatabaseClient } from "../src/db/pool";
import { formatVectorLiteral } from "../src/db/vector";
import { PostgresAdvisoryRepository } from "../src/repositories/advisoryRepository";
import { PostgresAnalysisMetadataRepository } from "../src/repositories/analysisMetadataRepository";
import { createSilentLogger } from "./helpers";

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const skipIntegration =
  process.env.SKIP_DB_INTEGRATION_TESTS === "true" || !process.env.DATABASE_URL?.trim();

describe(
  "Real PostgreSQL + pgvector integration tests",
  {
    skip: skipIntegration
      ? "DATABASE_URL not configured or SKIP_DB_INTEGRATION_TESTS=true"
      : false,
  },
  () => {
    let config: AppConfig;
    let db: DatabaseClient;
    const runTag = `it_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const testSourceCode = `__test_src_${runTag}`;
    const testRequestId = `__test_req_${runTag}`;
    let createdSourceId: string | null = null;

    before(async () => {
      config = parseEnv(process.env);
      assert.notEqual(
        config.nodeEnv,
        "production",
        "Refusing to execute database integration tests with NODE_ENV=production",
      );
      db = createDatabaseClient(config, createSilentLogger());

      // Guard against accidentally running integration writes against a non-satark_ai database
      const info = await db.query<{ db: string }>("SELECT current_database() AS db");
      assert.equal(info.rows[0]?.db, "satark_ai");
    });

    after(async () => {
      if (!db) return;
      try {
        await db.query("DELETE FROM analysis_metadata WHERE request_id = $1", [testRequestId]);
        if (createdSourceId) {
          // Cascades to advisory_chunks via advisory_documents
          await db.query("DELETE FROM advisory_documents WHERE source_id = $1", [createdSourceId]);
          await db.query("DELETE FROM advisory_sources WHERE id = $1", [createdSourceId]);
        }
        await db.query("DELETE FROM advisory_sources WHERE code LIKE $1", [`__test_tx_${runTag}%`]);
      } finally {
        await db.close();
      }
    });

    it("verifies connection pooling with concurrent queries and pgvector readiness", async () => {
      const readiness = await db.checkReadiness();
      assert.equal(readiness.configured, true);
      assert.equal(readiness.database, "up");
      assert.equal(readiness.pgvector, "installed");

      const results = await Promise.all(
        [1, 2, 3, 4].map((n) => db.query<{ val: number }>("SELECT $1::int AS val", [n])),
      );
      assert.deepEqual(
        results.map((r) => r.rows[0]?.val),
        [1, 2, 3, 4],
      );
    });

    it("commits successful transactions and rolls back failed transactions", async () => {
      const rollbackCode = `__test_tx_${runTag}_rb`;
      await assert.rejects(
        () =>
          db.withTransaction(async (tx) => {
            await tx.query(
              `INSERT INTO advisory_sources (code, name, short_name, authority_type, official_url)
               VALUES ($1, $2, $3, 'government', 'https://cybercrime.gov.in')`,
              [rollbackCode, "Rollback Test Source", "RB"],
            );
            throw new Error("Simulated transaction failure");
          }),
        /Simulated transaction failure/,
      );

      const afterRollback = await db.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM advisory_sources WHERE code = $1",
        [rollbackCode],
      );
      assert.equal(afterRollback.rows[0]?.count, "0");

      const commitCode = `__test_tx_${runTag}_ok`;
      const committedId = await db.withTransaction(async (tx) => {
        const res = await tx.query<{ id: string }>(
          `INSERT INTO advisory_sources (code, name, short_name, authority_type, official_url)
           VALUES ($1, $2, $3, 'government', 'https://cybercrime.gov.in')
           RETURNING id`,
          [commitCode, "Commit Test Source", "OK"],
        );
        return res.rows[0]?.id;
      });
      assert.ok(committedId);

      const afterCommit = await db.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM advisory_sources WHERE code = $1",
        [commitCode],
      );
      assert.equal(afterCommit.rows[0]?.count, "1");
    });

    it("verifies migration idempotency and concurrent migration locking", async () => {
      const migrationsDir = path.resolve(__dirname, "../src/db/migrations");
      const [r1, r2] = await Promise.all([
        runMigrations(db, migrationsDir, config.embeddingDimensions, createSilentLogger()),
        runMigrations(db, migrationsDir, config.embeddingDimensions, createSilentLogger()),
      ]);

      assert.deepEqual(r1.applied, []);
      assert.deepEqual(r1.skipped, ["001_initial_schema.sql"]);
      assert.deepEqual(r2.applied, []);
      assert.deepEqual(r2.skipped, ["001_initial_schema.sql"]);
    });

    it("enforces document and chunk deduplication, vector cosine similarity search, and full-text search", async () => {
      const repo = new PostgresAdvisoryRepository(db);
      const source = await repo.upsertSource({
        code: testSourceCode,
        name: "Integration Test Authority",
        shortName: "ITA-TEST",
        authorityType: "government",
        officialUrl: "https://cybercrime.gov.in",
      });
      createdSourceId = source.id;

      const docSha = crypto.createHash("sha256").update(`doc-${runTag}`).digest("hex");
      const doc1 = await repo.insertDocumentIfNew({
        sourceId: source.id,
        title: `Digital Arrest Advisory ${runTag}`,
        language: "en",
        scamCategory: "digital_arrest",
        canonicalUrl: `https://cybercrime.gov.in/test/${runTag}`,
        contentSha256: docSha,
        rawSummary: "Test advisory summary for digital arrest.",
      });
      assert.equal(doc1.duplicate, false);
      assert.ok(doc1.id);

      // Duplicate content_sha256 must be rejected idempotently
      const dupDoc = await repo.insertDocumentIfNew({
        sourceId: source.id,
        title: "Duplicate Advisory",
        language: "hi",
        scamCategory: "digital_arrest",
        canonicalUrl: `https://cybercrime.gov.in/test/${runTag}-other`,
        contentSha256: docSha,
        rawSummary: "Duplicate content",
      });
      assert.equal(dupDoc.duplicate, true);
      assert.equal(dupDoc.id, null);

      const dims = config.embeddingDimensions;
      const vecA = Array.from({ length: dims }, (_, i) => (i === 0 ? 1 : 0));
      const vecB = Array.from({ length: dims }, (_, i) => (i === 1 ? 1 : 0));

      const uniqueToken = `satarktoken${runTag}`;
      const chunk1Sha = crypto.createHash("sha256").update(`c1-${runTag}`).digest("hex");
      const chunk2Sha = crypto.createHash("sha256").update(`c2-${runTag}`).digest("hex");

      const c1 = await repo.insertChunkIfNew({
        documentId: doc1.id,
        chunkIndex: 0,
        chunkText: `Indian police never conduct digital arrest calls ${uniqueToken}`,
        chunkSha256: chunk1Sha,
        embeddingModel: "test-embedding-model",
        embeddingDimensions: dims,
        embedding: vecA,
      });
      assert.equal(c1.duplicate, false);
      assert.ok(c1.id);

      // Duplicate chunk_index on same document
      const dupChunk = await repo.insertChunkIfNew({
        documentId: doc1.id,
        chunkIndex: 0,
        chunkText: "Different text same index",
        chunkSha256: crypto.createHash("sha256").update(`c1-dup-${runTag}`).digest("hex"),
        embeddingModel: "test-embedding-model",
        embeddingDimensions: dims,
        embedding: vecA,
      });
      assert.equal(dupChunk.duplicate, true);

      const c2 = await repo.insertChunkIfNew({
        documentId: doc1.id,
        chunkIndex: 1,
        chunkText: "Never share your UPI PIN to receive money",
        chunkSha256: chunk2Sha,
        embeddingModel: "test-embedding-model",
        embeddingDimensions: dims,
        embedding: vecB,
      });
      assert.equal(c2.duplicate, false);
      assert.ok(c2.id);

      // Vector cosine similarity search scoped to our synthetic document
      const queryLiteral = formatVectorLiteral(vecA, dims);
      const vectorResults = await db.query<{ id: string; similarity: number }>(
        `SELECT id, (1 - (embedding <=> $1::vector))::float8 AS similarity
         FROM advisory_chunks
         WHERE document_id = $2
         ORDER BY embedding <=> $1::vector ASC`,
        [queryLiteral, doc1.id],
      );
      assert.equal(vectorResults.rows.length, 2);
      assert.equal(vectorResults.rows[0]?.id, c1.id);
      assert.ok((vectorResults.rows[0]?.similarity ?? 0) > 0.99);
      assert.ok((vectorResults.rows[1]?.similarity ?? 1) < 0.01);

      // PostgreSQL full-text search via GIN-indexed search_tsv
      const ftsResults = await db.query<{ id: string }>(
        `SELECT id FROM advisory_chunks
         WHERE document_id = $1 AND search_tsv @@ plainto_tsquery('simple', $2)`,
        [doc1.id, uniqueToken],
      );
      assert.equal(ftsResults.rows.length, 1);
      assert.equal(ftsResults.rows[0]?.id, c1.id);
    });

    it("persists privacy-first analysis metadata without raw user input columns", async () => {
      const metadataRepo = new PostgresAnalysisMetadataRepository(db);
      const inserted = await metadataRepo.record({
        requestId: testRequestId,
        inputMode: "text",
        inputLanguage: "en",
        resultLanguage: "en",
        riskLevel: "high",
        scamCategory: "digital_arrest",
        advisoryMatchCount: 2,
        latencyMs: 95,
        isGuest: true,
      });
      assert.ok(inserted.id);

      const stored = await db.query<{
        request_id: string;
        input_mode: string;
        risk_level: string;
        is_guest: boolean;
      }>(
        "SELECT request_id, input_mode, risk_level, is_guest FROM analysis_metadata WHERE id = $1",
        [inserted.id],
      );
      assert.equal(stored.rows[0]?.request_id, testRequestId);
      assert.equal(stored.rows[0]?.input_mode, "text");
      assert.equal(stored.rows[0]?.risk_level, "high");
      assert.equal(stored.rows[0]?.is_guest, true);
    });
  },
);
