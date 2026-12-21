import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import dotenv from "dotenv";
import { createApp } from "../src/app";
import { parseEnv, type AppConfig } from "../src/config/env";
import { runMigrations } from "../src/db/migrator";
import { createDatabaseClient, type DatabaseClient } from "../src/db/pool";
import { verifyDatabaseWriteTarget } from "../src/db/safetyGuard";
import { formatVectorLiteral } from "../src/db/vector";
import { runCuratedIngestion } from "../src/ingestion/ingestService";
import { PostgresHybridKnowledgeRetriever } from "../src/retrieval/hybridRetriever";
import { PostgresAdvisoryRepository } from "../src/repositories/advisoryRepository";
import { PostgresAnalysisMetadataRepository } from "../src/repositories/analysisMetadataRepository";
import { PostgresUserRepository } from "../src/repositories/userRepository";
import { createSilentLogger, startTestServer } from "./helpers";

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
    let targetVerified = false;
    const runTag = `it_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const testSourceCode = `__test_src_${runTag}`;
    const testRequestId = `__test_req_${runTag}`;
    let createdSourceId: string | null = null;

    before(async () => {
      config = parseEnv(process.env);
      const effectiveNodeEnv = process.env.NODE_ENV ?? config.nodeEnv;
      if (effectiveNodeEnv === "production") {
        throw new Error("Refusing to run database integration tests when NODE_ENV=production.");
      }
      db = createDatabaseClient(config, createSilentLogger());

      await verifyDatabaseWriteTarget(db, {
        nodeEnv: effectiveNodeEnv,
        databaseUrl: config.databaseUrl,
        expectedDatabaseName: process.env.EXPECTED_TEST_DATABASE,
        expectedNeonBranchId: process.env.EXPECTED_NEON_BRANCH_ID,
      });
      targetVerified = true;

      // Remove synthetic test rows left behind only if a prior test process was killed mid-run
      await db.query(
        "DELETE FROM advisory_documents WHERE source_id IN (SELECT id FROM advisory_sources WHERE code LIKE '__test_%')",
      );
      await db.query("DELETE FROM advisory_sources WHERE code LIKE '__test_%'");
      await db.query("DELETE FROM analysis_metadata WHERE request_id LIKE '__test_%'");
    });

    after(async () => {
      if (!db) return;
      try {
        if (targetVerified) {
          await db.query("DELETE FROM analysis_metadata WHERE request_id = $1", [testRequestId]);
          if (createdSourceId) {
            // Cascades to advisory_chunks via advisory_documents
            await db.query("DELETE FROM advisory_documents WHERE source_id = $1", [createdSourceId]);
            await db.query("DELETE FROM advisory_sources WHERE id = $1", [createdSourceId]);
          }
          await db.query("DELETE FROM advisory_sources WHERE code LIKE $1 OR code LIKE $2", [
            `${testSourceCode}%`,
            `__test_tx_${runTag}%`,
          ]);
        }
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
      assert.deepEqual(r1.skipped, [
        "001_initial_schema.sql",
        "002_advisory_supersession.sql",
        "003_firebase_auth_users.sql",
      ]);
      assert.deepEqual(r2.applied, []);
      assert.deepEqual(r2.skipped, [
        "001_initial_schema.sql",
        "002_advisory_supersession.sql",
        "003_firebase_auth_users.sql",
      ]);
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

    it("supports transactional document supersession and active-only hybrid retrieval", async () => {
      const repo = new PostgresAdvisoryRepository(db);
      const source = await repo.upsertSource({
        code: `${testSourceCode}_sup`,
        name: "Supersession Test Authority",
        shortName: "SUP-TEST",
        authorityType: "government",
        officialUrl: "https://sancharsaathi.gov.in",
      });

      const sharedUrl = `https://sancharsaathi.gov.in/test/${runTag}/upi`;
      const dims = config.embeddingDimensions;
      const vecV1 = Array.from({ length: dims }, (_, i) => (i === 2 ? 1 : 0));
      const vecV2 = Array.from({ length: dims }, (_, i) => (i === 3 ? 1 : 0));
      const tokenV1 = `supoldtoken${runTag}`;
      const tokenV2 = `supnewtoken${runTag}`;

      const v1Id = await db.withTransaction(async (tx) => {
        const txRepo = new PostgresAdvisoryRepository(tx);
        const doc = await txRepo.insertDocumentIfNew({
          sourceId: source.id,
          title: `UPI Safety v1 ${runTag}`,
          language: "en",
          scamCategory: "upi",
          canonicalUrl: sharedUrl,
          contentSha256: crypto.createHash("sha256").update(`v1-${runTag}`).digest("hex"),
          rawSummary: "Version 1 advisory",
        });
        assert.ok(doc.id);
        await txRepo.insertChunkIfNew({
          documentId: doc.id,
          chunkIndex: 0,
          chunkText: `UPI PIN safety version 1 ${tokenV1}`,
          chunkSha256: crypto.createHash("sha256").update(`v1c-${runTag}`).digest("hex"),
          embeddingModel: "test-embedding-model",
          embeddingDimensions: dims,
          embedding: vecV1,
        });
        return doc.id;
      });

      // Supersede v1 with v2 sharing the exact same (source_id, canonical_url, language)
      const v2Id = await db.withTransaction(async (tx) => {
        const txRepo = new PostgresAdvisoryRepository(tx);
        const v2 = await txRepo.supersedeAndInsertDocument(v1Id, {
          sourceId: source.id,
          title: `UPI Safety v2 ${runTag}`,
          language: "en",
          scamCategory: "upi",
          canonicalUrl: sharedUrl,
          contentSha256: crypto.createHash("sha256").update(`v2-${runTag}`).digest("hex"),
          rawSummary: "Version 2 updated advisory",
        });
        await txRepo.insertChunkIfNew({
          documentId: v2.id,
          chunkIndex: 0,
          chunkText: `UPI PIN fraud collect request alert version 2 ${tokenV2}`,
          chunkSha256: crypto.createHash("sha256").update(`v2c-${runTag}`).digest("hex"),
          embeddingModel: "test-embedding@768d",
          embeddingDimensions: dims,
          embedding: vecV2,
        });
        return v2.id;
      });

      // Insert an active doc chunk with a mismatched embedding model to prove vector filtering isolates models
      await db.withTransaction(async (tx) => {
        const txRepo = new PostgresAdvisoryRepository(tx);
        const legacyDoc = await txRepo.insertDocumentIfNew({
          sourceId: source.id,
          externalRef: `LEGACY-${runTag}`,
          title: `Legacy Model Doc ${runTag}`,
          language: "en",
          scamCategory: "upi",
          canonicalUrl: `${sharedUrl}-legacy`,
          contentSha256: crypto.createHash("sha256").update(`legacy-${runTag}`).digest("hex"),
          rawSummary: "Legacy embedding space doc",
        });
        assert.ok(legacyDoc.id);
        await txRepo.insertChunkIfNew({
          documentId: legacyDoc.id,
          chunkIndex: 0,
          chunkText: `Legacy mismatched vector space chunk`,
          chunkSha256: crypto.createHash("sha256").update(`legacyc-${runTag}`).digest("hex"),
          embeddingModel: "legacy-other-model@768d",
          embeddingDimensions: dims,
          embedding: vecV2,
        });
      });

      try {
        const oldDocRow = await db.query<{ status: string; superseded_by: string | null }>(
          "SELECT status, superseded_by FROM advisory_documents WHERE id = $1",
          [v1Id],
        );
        assert.equal(oldDocRow.rows[0]?.status, "superseded");
        assert.equal(oldDocRow.rows[0]?.superseded_by, v2Id);

        const syntheticEmbeddingProvider = {
          modelName: "test-embedding",
          modelVersion: "test-embedding@768d",
          dimensions: dims,
          getMetadata: () => ({
            provider: "test",
            modelName: "test-embedding",
            modelVersion: "test-embedding@768d",
            dimensions: dims,
            normalized: true,
          }),
          getUsageStats: () => ({
            requestCount: 0,
            dailyRequestsRemaining: 900,
            inputTextCount: 0,
            estimatedInputTokens: 0,
            actualReportedTokens: null,
            actualTokensAvailable: false,
          }),
          embedText: async () => vecV2,
          embedBatch: async () => [vecV2],
        };

        const retriever = new PostgresHybridKnowledgeRetriever(
          repo,
          syntheticEmbeddingProvider,
          createSilentLogger(),
        );
        const searchRes = await retriever.retrieve("Enter UPI PIN to receive refund", {
          language: "en",
          scamCategory: "upi",
          limit: 5,
        });
        assert.equal(searchRes.insufficientEvidence, false);
        assert.ok(searchRes.chunks.some((c) => c.documentId === v2Id));
        assert.equal(searchRes.chunks.some((c) => c.documentId === v1Id), false);
        assert.equal(
          searchRes.chunks.some((c) => c.externalRef === `LEGACY-${runTag}`),
          false,
        );
      } finally {
        await db.query("DELETE FROM advisory_documents WHERE source_id = $1", [source.id]);
        await db.query("DELETE FROM advisory_sources WHERE id = $1", [source.id]);
      }
    });

    it("serializes concurrent curated ingestion runs cleanly without duplicate failures", async () => {
      const concurrentUrl = `https://www.rbi.org.in/synthetic-concurrent/${runTag}`;
      const dims = config.embeddingDimensions;
      const vec = Array.from({ length: dims }, (_, i) => (i === 4 ? 1 : 0));
      const syntheticProvider = {
        modelName: "test-concurrent",
        modelVersion: "test-concurrent@768d",
        dimensions: dims,
        getMetadata: () => ({
          provider: "test",
          modelName: "test-concurrent",
          modelVersion: "test-concurrent@768d",
          dimensions: dims,
          normalized: true,
        }),
        getUsageStats: () => ({
          requestCount: 0,
          dailyRequestsRemaining: 900,
          inputTextCount: 0,
          estimatedInputTokens: 0,
          actualReportedTokens: null,
          actualTokensAvailable: false,
        }),
        embedText: async () => vec,
        embedBatch: async (texts: readonly string[]) => texts.map(() => vec),
      };

      const syntheticManifest = [
        {
          sourceCode: "rbi" as const,
          externalRef: `CONC-${runTag}`,
          title: `Concurrent Test Doc ${runTag}`,
          language: "en" as const,
          scamCategory: "banking" as const,
          canonicalUrl: concurrentUrl,
          expectedFormat: "html" as const,
          publishedAtIso: null,
          summary: "Synthetic concurrent ingestion verification document",
        },
      ];

      const mockFetch = async () => ({
        finalUrl: concurrentUrl,
        pinnedIp: "198.51.101.25",
        contentType: "text/html; charset=utf-8",
        buffer: Buffer.from(
          `<html><body><p>${`Concurrent ingestion lock verification ${runTag}. Never share OTP or KYC PIN. `.repeat(6)}</p></body></html>`,
        ),
      });

      try {
        const [r1, r2] = await Promise.all([
          runCuratedIngestion(db, syntheticProvider, createSilentLogger(), {
            documents: syntheticManifest,
            fetcher: mockFetch,
          }),
          runCuratedIngestion(db, syntheticProvider, createSilentLogger(), {
            documents: syntheticManifest,
            fetcher: mockFetch,
          }),
        ]);

        assert.equal(r1.failedCount, 0);
        assert.equal(r2.failedCount, 0);
        assert.equal(r1.insertedCount + r2.insertedCount, 1);
        assert.equal(r1.skippedUnchangedCount + r2.skippedUnchangedCount, 1);

        const stored = await db.query<{ count: string }>(
          "SELECT COUNT(*)::text AS count FROM advisory_documents WHERE canonical_url = $1",
          [concurrentUrl],
        );
        assert.equal(stored.rows[0]?.count, "1");
      } finally {
        await db.query("DELETE FROM advisory_documents WHERE canonical_url = $1", [concurrentUrl]);
      }
    });

    it("executes POST /api/analyze/text end-to-end against real Neon corpus and stores privacy-first metadata only", async () => {
      const apiReqId = `${testRequestId}_api`;
      const { app } = createApp({
        config,
        logger: createSilentLogger(),
        db,
        llmProvider: null,
      });

      const server = await startTestServer(app);
      try {
        const res = await fetch(`${server.baseUrl}/api/analyze/text`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": apiReqId,
          },
          body: JSON.stringify({
            textContent:
              "Mumbai CBI officer calling +91 9876543210: You are under Digital Arrest! Stay on Skype video call and verify Aadhaar 1234 5678 9012.",
            resultLanguage: "en",
          }),
        });
        assert.equal(res.status, 200);
        const body = (await res.json()) as {
          status: string;
          requestId: string;
          analysis: {
            riskLevel: string;
            scamCategory: string;
            advisories: Array<{ url: string; documentId: string }>;
            sanitizedSnippet: string;
          };
        };
        assert.equal(body.status, "ok");
        assert.equal(body.requestId, apiReqId);
        assert.equal(body.analysis.riskLevel, "high");
        assert.equal(body.analysis.scamCategory, "digital-arrest");
        assert.ok(body.analysis.advisories.length >= 1);
        assert.equal(body.analysis.sanitizedSnippet.includes("9876543210"), false);

        const metaRow = await db.query<{
          request_id: string;
          risk_level: string;
          scam_category: string;
          advisory_match_count: number;
        }>(
          "SELECT request_id, risk_level, scam_category, advisory_match_count FROM analysis_metadata WHERE request_id = $1",
          [apiReqId],
        );
        assert.equal(metaRow.rows.length, 1);
        assert.equal(metaRow.rows[0]?.risk_level, "high");
        assert.equal(metaRow.rows[0]?.scam_category, "digital-arrest");
        assert.ok((metaRow.rows[0]?.advisory_match_count ?? 0) >= 1);
      } finally {
        await server.close();
        await db.query("DELETE FROM analysis_metadata WHERE request_id = $1", [apiReqId]);
      }
    });

    it("executes POST /api/analyze/url and POST /api/analyze/image against real Neon corpus with privacy-first metadata only", async () => {
      const urlReqId = `${testRequestId}_url`;
      const imgReqId = `${testRequestId}_img`;
      const { app, shutdownResources } = createApp({
        config,
        logger: createSilentLogger(),
        db,
        llmProvider: null,
      });

      const server = await startTestServer(app);
      try {
        const urlRes = await fetch(`${server.baseUrl}/api/analyze/url`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": urlReqId,
          },
          body: JSON.stringify({
            url: "https://sbi-rekyc-alert.example.com/verify?otp=884422",
            resultLanguage: "en",
          }),
        });
        assert.equal(urlRes.status, 200);
        const urlBody = (await urlRes.json()) as {
          analysis: {
            inputMode: string;
            riskLevel: string;
            scamCategory: string;
            advisories: Array<{ documentId: string }>;
            sanitizedSnippet: string;
          };
        };
        assert.equal(urlBody.analysis.inputMode, "url");
        assert.equal(urlBody.analysis.riskLevel, "high");
        assert.ok(urlBody.analysis.advisories.length >= 1);
        assert.equal(urlBody.analysis.sanitizedSnippet.includes("884422"), false);

        const sharpModule = (await import("sharp")).default;
        const imgBuffer = await sharpModule(
          Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="200"><rect width="900" height="200" fill="#fff"/><text x="30" y="90" font-size="30" font-family="sans-serif" fill="#000">Mumbai CBI Digital Arrest Skype video call now</text></svg>`,
          ),
        )
          .png()
          .toBuffer();

        const form = new FormData();
        form.append("resultLanguage", "en");
        form.append("screenshot", new Blob([new Uint8Array(imgBuffer)], { type: "image/png" }), "scam.png");

        const imgRes = await fetch(`${server.baseUrl}/api/analyze/image`, {
          method: "POST",
          headers: { "X-Request-Id": imgReqId },
          body: form,
        });
        assert.equal(imgRes.status, 200);
        const imgBody = (await imgRes.json()) as {
          analysis: {
            inputMode: string;
            riskLevel: string;
            scamCategory: string;
            advisories: Array<{ documentId: string }>;
          };
        };
        assert.equal(imgBody.analysis.inputMode, "screenshot");
        assert.equal(imgBody.analysis.riskLevel, "high");
        assert.equal(imgBody.analysis.scamCategory, "digital-arrest");
        assert.ok(imgBody.analysis.advisories.length >= 1);

        const rows = await db.query<{ request_id: string; input_mode: string }>(
          "SELECT request_id, input_mode FROM analysis_metadata WHERE request_id IN ($1, $2) ORDER BY request_id ASC",
          [imgReqId, urlReqId],
        );
        assert.equal(rows.rows.length, 2);
        assert.equal(rows.rows[0]?.input_mode, "screenshot");
        assert.equal(rows.rows[1]?.input_mode, "url");
      } finally {
        await server.close();
        await shutdownResources();
        await db.query("DELETE FROM analysis_metadata WHERE request_id IN ($1, $2)", [urlReqId, imgReqId]);
      }
    });

    it("supports Firebase user sync, preferences persistence, metadata linkage, and account deletion on dev PostgreSQL", async () => {
      assert.equal(targetVerified, true);

      // Ensure migration 003 applied cleanly and columns exist
      const colRes = await db.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_name = 'users' AND column_name IN ('firebase_uid', 'auth_method', 'email_verified', 'last_login_at')
         ORDER BY column_name ASC`,
      );
      assert.deepEqual(
        colRes.rows.map((r) => r.column_name),
        ["auth_method", "email_verified", "firebase_uid", "last_login_at"],
      );

      const userRepo = new PostgresUserRepository(db);
      const metadataRepo = new PostgresAnalysisMetadataRepository(db);
      const syntheticUid = `__test_fb_${runTag}`;
      const syntheticEmail = `test_${runTag}@example.in`;
      const authReqId = `__test_auth_${runTag}`;

      let createdUserId: string | null = null;
      try {
        const synced = await userRepo.syncFirebaseUser({
          uid: syntheticUid,
          email: syntheticEmail,
          emailVerified: true,
          displayName: "Synthetic Test User",
          authMethod: "google.com",
        });
        createdUserId = synced.user.id;
        assert.equal(synced.user.firebaseUid, syntheticUid);
        assert.equal(synced.user.authProvider, "firebase");
        assert.equal(synced.user.authMethod, "google.com");
        assert.equal(synced.preferences.preferredTheme, "light");

        const updated = await userRepo.updatePreferences(synced.user.id, {
          preferredLanguage: "hi",
          preferredTheme: "dark",
          largerReadingText: true,
          autoPlayVoice: true,
        });
        assert.equal(updated.user.preferredLanguage, "hi");
        assert.equal(updated.preferences.preferredTheme, "dark");
        assert.equal(updated.preferences.largerReadingText, true);
        assert.equal(updated.preferences.autoPlayVoice, true);

        const meta = await metadataRepo.record({
          requestId: authReqId,
          inputMode: "text",
          inputLanguage: "en",
          resultLanguage: "hi",
          riskLevel: "high",
          scamCategory: "banking",
          advisoryMatchCount: 1,
          latencyMs: 42,
          isGuest: false,
          userId: synced.user.id,
        });
        assert.ok(meta.id);

        const deleted = await userRepo.deleteUser(synced.user.id);
        assert.equal(deleted, true);

        // User row and user_preferences should be gone; analysis_metadata.user_id becomes NULL via ON DELETE SET NULL
        const afterUser = await userRepo.getUserById(synced.user.id);
        assert.equal(afterUser, null);
        const afterMeta = await db.query<{ user_id: string | null; is_guest: boolean }>(
          "SELECT user_id, is_guest FROM analysis_metadata WHERE request_id = $1",
          [authReqId],
        );
        assert.equal(afterMeta.rows.length, 1);
        assert.equal(afterMeta.rows[0]?.user_id, null);
        createdUserId = null;
      } finally {
        await db.query("DELETE FROM analysis_metadata WHERE request_id = $1", [authReqId]);
        if (createdUserId) {
          await db.query("DELETE FROM users WHERE id = $1", [createdUserId]);
        }
      }
    });
  },
);
