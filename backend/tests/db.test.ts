import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  loadMigrationsFromDir,
  prepareMigrationSql,
  resolveMigrationsDir,
  runMigrations,
} from "../src/db/migrator";
import {
  createDatabaseClient,
  resolveDatabaseConnectionOptions,
  resolveSslConfig,
  type DatabaseClient,
  type PoolLike,
  type QueryExecutor,
} from "../src/db/pool";
import { assertSafeDatabaseTarget } from "../src/db/safetyGuard";
import { formatVectorLiteral } from "../src/db/vector";
import { parseIngestionCliArgs } from "../src/ingestion/runIngestion";
import { PostgresAdvisoryRepository } from "../src/repositories/advisoryRepository";
import { PostgresAnalysisMetadataRepository } from "../src/repositories/analysisMetadataRepository";
import {
  createSilentLogger,
  createTestConfig,
  verifyIntegrationDatabaseTarget,
} from "./helpers";

describe("Database abstractions, pgvector helpers, migrations & repositories", () => {
  it("formats pgvector literals and rejects dimension mismatches or non-finite values", () => {
    assert.equal(formatVectorLiteral([0.1, -0.25, 0], 3), "[0.1,-0.25,0]");
    assert.throws(() => formatVectorLiteral([0.1, 0.2], 3), /dimension mismatch/i);
    assert.throws(() => formatVectorLiteral([0.1, Number.NaN], 2), /non-finite/i);
    assert.throws(() => formatVectorLiteral([0.1], 0), /Invalid expectedDimensions/i);
  });

  it("loads 001_initial_schema.sql with configurable embedding dimensions and privacy-first columns", () => {
    const migrationsDir = path.resolve(__dirname, "../src/db/migrations");
    const files = loadMigrationsFromDir(migrationsDir, 1024);

    assert.equal(files.length >= 1, true);
    const initial = files[0];
    assert.ok(initial);
    assert.equal(initial.version, "001_initial_schema.sql");
    assert.match(initial.sql, /CREATE EXTENSION IF NOT EXISTS vector;/);
    assert.match(initial.sql, /embedding vector\(1024\)/);
    assert.match(initial.sql, /uq_advisory_documents_content_sha256/);
    assert.match(initial.sql, /chk_advisory_chunks_embedding_dims/);
    // Privacy check: raw user inputs must not be in analysis_metadata schema
    assert.equal(/\braw_message\b|\braw_url\b|\botp\b/i.test(initial.sql), false);

    assert.throws(() => prepareMigrationSql("embedding vector(768)", 8));
  });

  it("runs pending migrations once and detects checksum tampering", async () => {
    const migrationsDir = path.resolve(__dirname, "../src/db/migrations");
    const executedQueries: string[] = [];
    const storedVersions = new Map<string, string>();

    const mockDb: DatabaseClient = {
      isConfigured: true,
      async query(text: string, params: readonly unknown[] = []) {
        executedQueries.push(text);
        if (text.includes("SELECT version, checksum FROM schema_migrations")) {
          const rows = Array.from(storedVersions.entries()).map(([version, checksum]) => ({
            version,
            checksum,
          }));
          return { command: "SELECT", rowCount: rows.length, oid: 0, fields: [], rows } as never;
        }
        if (text.includes("INSERT INTO schema_migrations")) {
          storedVersions.set(String(params[0]), String(params[1]));
        }
        return { command: "SELECT", rowCount: 0, oid: 0, fields: [], rows: [] } as never;
      },
      async withTransaction<T>(fn: (client: QueryExecutor) => Promise<T>): Promise<T> {
        return fn(mockDb);
      },
      async checkReadiness() {
        return { configured: true, database: "up" as const, pgvector: "installed" as const };
      },
      async close() {},
    };

    const firstRun = await runMigrations(
      mockDb,
      migrationsDir,
      768,
      createSilentLogger(),
    );
    assert.deepEqual(firstRun.applied, [
      "001_initial_schema.sql",
      "002_advisory_supersession.sql",
      "003_firebase_auth_users.sql",
    ]);
    assert.deepEqual(firstRun.skipped, []);
    assert.ok(executedQueries.some((q) => q.includes("pg_advisory_xact_lock")));

    const secondRun = await runMigrations(
      mockDb,
      migrationsDir,
      768,
      createSilentLogger(),
    );
    assert.deepEqual(secondRun.applied, []);
    assert.deepEqual(secondRun.skipped, [
      "001_initial_schema.sql",
      "002_advisory_supersession.sql",
      "003_firebase_auth_users.sql",
    ]);

    // Tampered checksum should fail fast
    storedVersions.set("001_initial_schema.sql", "tampered-checksum");
    await assert.rejects(
      () =>
        runMigrations(
          mockDb,
          migrationsDir,
          768,
          createSilentLogger(),
        ),
      /checksum mismatch/i,
    );
    assert.ok(executedQueries.length > 0);
  });

  it("handles unconfigured database safely and checks pool readiness with mock pool", async () => {
    const unconfigured = createDatabaseClient(createTestConfig(), createSilentLogger());
    assert.equal(unconfigured.isConfigured, false);
    assert.deepEqual(await unconfigured.checkReadiness(), {
      configured: false,
      database: "not_configured",
      pgvector: "unknown",
    });
    await assert.rejects(() => unconfigured.query("SELECT 1"), /not configured/i);

    let closed = false;
    let capturedPoolConfig: { connectionString?: string; ssl?: unknown } | undefined;
    const mockPool: PoolLike = {
      async query(text: string) {
        if (text.includes("pg_extension")) {
          return { rows: [{ installed: true }] } as never;
        }
        return { rows: [] } as never;
      },
      async connect() {
        throw new Error("not needed");
      },
      async end() {
        closed = true;
      },
      on() {
        return this;
      },
    };

    const configured = createDatabaseClient(
      createTestConfig({
        databaseUrl: "postgresql://user:pass@db.example/satark_ai?sslmode=require&channel_binding=require",
      }),
      createSilentLogger(),
      (poolConfig) => {
        capturedPoolConfig = {
          connectionString: poolConfig.connectionString,
          ssl: poolConfig.ssl,
        };
        return mockPool;
      },
    );
    assert.equal(
      capturedPoolConfig?.connectionString,
      "postgresql://user:pass@db.example/satark_ai?sslmode=verify-full&channel_binding=require",
    );
    assert.deepEqual(capturedPoolConfig?.ssl, { rejectUnauthorized: true });

    assert.deepEqual(
      resolveDatabaseConnectionOptions("postgresql://u:p@host/db?sslmode=require", false),
      {
        connectionString: "postgresql://u:p@host/db?sslmode=verify-full",
        ssl: { rejectUnauthorized: true },
      },
    );
    assert.deepEqual(
      resolveDatabaseConnectionOptions("postgresql://u:p@host/db?sslmode=verify-full", false),
      {
        connectionString: "postgresql://u:p@host/db?sslmode=verify-full",
        ssl: { rejectUnauthorized: true },
      },
    );
    assert.deepEqual(resolveSslConfig("postgresql://u:p@host/db?sslmode=prefer", false), {
      rejectUnauthorized: true,
    });
    assert.deepEqual(resolveSslConfig("postgresql://u:p@host/db?sslmode=verify-ca", false), {
      rejectUnauthorized: true,
    });
    assert.equal(resolveSslConfig("postgresql://u:p@localhost:5432/db", false), false);
    assert.deepEqual(
      resolveDatabaseConnectionOptions("postgresql://u:p@localhost:5432/db?sslmode=disable", true),
      {
        connectionString: "postgresql://u:p@localhost:5432/db?sslmode=verify-full",
        ssl: { rejectUnauthorized: true },
      },
    );

    assert.equal(configured.isConfigured, true);
    assert.deepEqual(await configured.checkReadiness(), {
      configured: true,
      database: "up",
      pgvector: "installed",
    });
    await configured.close();
    assert.equal(closed, true);
  });

  it("executes parameterized queries in AdvisoryRepository and AnalysisMetadataRepository", async () => {
    const calls: Array<{ text: string; params: readonly unknown[] }> = [];
    const mockExecutor = {
      async query<T>(text: string, params: readonly unknown[] = []) {
        calls.push({ text, params });
        return { rows: [{ id: "uuid-1" }] } as unknown as { rows: T[] };
      },
    };

    const advisoryRepo = new PostgresAdvisoryRepository(mockExecutor as never);
    await advisoryRepo.insertChunkIfNew({
      documentId: "doc-1",
      chunkIndex: 0,
      chunkText: "Advisory text",
      chunkSha256: "a".repeat(64),
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 3,
      embedding: [0.2, 0.4, 0.6],
    });

    assert.match(calls[0]?.text ?? "", /VALUES \(\$1, \$2, \$3, \$4, \$5, \$6, \$7, \$8::vector\)/);
    assert.equal(calls[0]?.params[7], "[0.2,0.4,0.6]");

    const metadataRepo = new PostgresAnalysisMetadataRepository(mockExecutor as never);
    const metaResult = await metadataRepo.record({
      requestId: "req-12345678",
      inputMode: "text",
      inputLanguage: "en",
      resultLanguage: "en",
      riskLevel: "high",
      scamCategory: "digital_arrest",
      advisoryMatchCount: 2,
      latencyMs: 120,
      isGuest: true,
    });

    assert.equal(metaResult.id, "uuid-1");
    assert.match(calls[1]?.text ?? "", /INSERT INTO analysis_metadata/);
  });

  it("enforces development branch identity and non-production guards for integration tests", () => {
    assert.throws(
      () =>
        verifyIntegrationDatabaseTarget({
          nodeEnv: "production",
          databaseUrl: "postgresql://u:p@localhost:5432/satark_ai",
          actualDatabaseName: "satark_ai",
          expectedDatabaseName: "satark_ai",
          actualNeonBranchId: null,
          expectedNeonBranchId: undefined,
        }),
      /NODE_ENV=production/,
    );

    assert.throws(
      () =>
        verifyIntegrationDatabaseTarget({
          nodeEnv: "development",
          databaseUrl: "postgresql://u:p@db.prod.example:5432/satark_ai",
          actualDatabaseName: "satark_ai",
          expectedDatabaseName: "satark_ai",
          actualNeonBranchId: null,
          expectedNeonBranchId: undefined,
        }),
      /production-like host/,
    );

    assert.throws(
      () =>
        verifyIntegrationDatabaseTarget({
          nodeEnv: "development",
          databaseUrl: "postgresql://u:p@ep-dev.neon.tech:5432/neondb?sslmode=verify-full",
          actualDatabaseName: "neondb",
          expectedDatabaseName: "satark_ai",
          actualNeonBranchId: "br-dev-123",
          expectedNeonBranchId: "br-dev-123",
        }),
      /database mismatch/i,
    );

    assert.throws(
      () =>
        verifyIntegrationDatabaseTarget({
          nodeEnv: "development",
          databaseUrl: "postgresql://u:p@ep-dev.neon.tech:5432/satark_ai?sslmode=verify-full",
          actualDatabaseName: "satark_ai",
          expectedDatabaseName: "satark_ai",
          actualNeonBranchId: "br-prod-999",
          expectedNeonBranchId: undefined,
        }),
      /EXPECTED_NEON_BRANCH_ID must be set/,
    );

    assert.throws(
      () =>
        verifyIntegrationDatabaseTarget({
          nodeEnv: "development",
          databaseUrl: "postgresql://u:p@ep-dev.neon.tech:5432/satark_ai?sslmode=verify-full",
          actualDatabaseName: "satark_ai",
          expectedDatabaseName: "satark_ai",
          actualNeonBranchId: "br-prod-999",
          expectedNeonBranchId: "br-dev-123",
        }),
      /branch identity mismatch/i,
    );

    assert.doesNotThrow(() =>
      verifyIntegrationDatabaseTarget({
        nodeEnv: "development",
        databaseUrl: "postgresql://u:p@ep-dev.neon.tech:5432/satark_ai?sslmode=verify-full",
        actualDatabaseName: "satark_ai",
        expectedDatabaseName: "satark_ai",
        actualNeonBranchId: "br-dev-123",
        expectedNeonBranchId: "br-dev-123",
      }),
    );

    assert.doesNotThrow(() =>
      verifyIntegrationDatabaseTarget({
        nodeEnv: "development",
        databaseUrl: "postgresql://u:p@localhost:5432/satark_ai",
        actualDatabaseName: "satark_ai",
        expectedDatabaseName: "satark_ai",
        actualNeonBranchId: null,
        expectedNeonBranchId: undefined,
      }),
    );
  });

  it("enforces explicit --allow-production opt-in for ingestion and resolves migrations across src/dist", () => {
    const defaultCli = parseIngestionCliArgs(["--source=rbi", "--limit=2"]);
    assert.equal(defaultCli.allowProduction, false);
    assert.equal(defaultCli.dryRun, false);
    assert.equal(defaultCli.sourceCode, "rbi");
    assert.equal(defaultCli.limit, 2);

    const prodCli = parseIngestionCliArgs(["--allow-production", "--category=upi"]);
    assert.equal(prodCli.allowProduction, true);
    assert.equal(prodCli.scamCategory, "upi");

    // Without allowProduction: true, production DB writes remain blocked
    assert.throws(
      () =>
        assertSafeDatabaseTarget({
          nodeEnv: "production",
          databaseUrl: "postgresql://u:p@ep-prod-pooler.neon.tech:5432/satark_ai?sslmode=verify-full",
          actualDatabaseName: "satark_ai",
          expectedDatabaseName: "satark_ai",
          actualNeonBranchId: "br-prod-999",
          expectedNeonBranchId: "br-prod-999",
          allowProduction: false,
        }),
      /NODE_ENV=production/,
    );

    // Even with --allow-production, branch & DB mismatches must fail
    assert.throws(
      () =>
        assertSafeDatabaseTarget({
          nodeEnv: "production",
          databaseUrl: "postgresql://u:p@ep-prod-pooler.neon.tech:5432/satark_ai?sslmode=verify-full",
          actualDatabaseName: "satark_ai",
          expectedDatabaseName: "satark_ai",
          actualNeonBranchId: "br-other-111",
          expectedNeonBranchId: "br-prod-999",
          allowProduction: true,
        }),
      /branch identity mismatch/i,
    );

    // With explicit allowProduction: true AND verified DB/branch, write proceeds
    assert.doesNotThrow(() =>
      assertSafeDatabaseTarget({
        nodeEnv: "production",
        databaseUrl: "postgresql://u:p@ep-prod-pooler.neon.tech:5432/satark_ai?sslmode=verify-full",
        actualDatabaseName: "satark_ai",
        expectedDatabaseName: "satark_ai",
        actualNeonBranchId: "br-prod-999",
        expectedNeonBranchId: "br-prod-999",
        allowProduction: true,
      }),
    );

    // resolveMigrationsDir locates SQL migrations from both source and compiled dist locations
    const fromDbSrc = resolveMigrationsDir(path.resolve(__dirname, "../src/db"));
    const fromSimulatedDistIngestion = resolveMigrationsDir(
      path.resolve(__dirname, "../dist/ingestion"),
    );
    assert.equal(fs.existsSync(path.join(fromDbSrc, "001_initial_schema.sql")), true);
    assert.equal(
      fs.existsSync(path.join(fromSimulatedDistIngestion, "001_initial_schema.sql")),
      true,
    );
  });

  it("retries transient Neon cold-start connection errors on query and pre-transaction connect without retrying SQL errors", async () => {
    let queryCalls = 0;
    let connectCalls = 0;

    const coldStartPool: PoolLike = {
      async query(text: string) {
        queryCalls += 1;
        if (queryCalls === 1) {
          throw new Error("Connection terminated due to connection timeout");
        }
        return { command: "SELECT", rowCount: 1, oid: 0, fields: [], rows: [{ ok: text.length > 0 }] } as never;
      },
      async connect() {
        connectCalls += 1;
        if (connectCalls === 1) {
          const err = new Error("Connection terminated unexpectedly") as Error & { code?: string };
          err.code = "ECONNRESET";
          throw err;
        }
        return {
          async query() {
            return { command: "SELECT", rowCount: 0, oid: 0, fields: [], rows: [] } as never;
          },
          release() {},
        } as never;
      },
      async end() {},
      on() {
        return this;
      },
    };

    const db = createDatabaseClient(
      createTestConfig({
        databaseUrl: "postgresql://user:pass@ep-dev.neon.tech/satark_ai?sslmode=verify-full",
      }),
      createSilentLogger(),
      () => coldStartPool,
    );

    const qRes = await db.query<{ ok: boolean }>("SELECT 1");
    assert.equal(queryCalls, 2);
    assert.equal(qRes.rows[0]?.ok, true);

    const txRes = await db.withTransaction(async () => "committed");
    assert.equal(connectCalls, 2);
    assert.equal(txRes, "committed");

    // Non-transient SQL syntax errors must fail immediately without retry
    let syntaxCalls = 0;
    const syntaxPool: PoolLike = {
      ...coldStartPool,
      async query() {
        syntaxCalls += 1;
        const err = new Error("syntax error at or near FROM") as Error & { code?: string };
        err.code = "42601";
        throw err;
      },
    };
    const dbSyntax = createDatabaseClient(
      createTestConfig({
        databaseUrl: "postgresql://user:pass@ep-dev.neon.tech/satark_ai?sslmode=verify-full",
      }),
      createSilentLogger(),
      () => syntaxPool,
    );
    await assert.rejects(() => dbSyntax.query("SELECT FROM"), /syntax error/i);
    assert.equal(syntaxCalls, 1);

    // Non-idempotent SQL writes must never retry even on transient connection errors
    let insertCalls = 0;
    const writePool: PoolLike = {
      ...coldStartPool,
      async query() {
        insertCalls += 1;
        const err = new Error("Connection terminated unexpectedly") as Error & { code?: string };
        err.code = "ECONNRESET";
        throw err;
      },
    };
    const dbWrite = createDatabaseClient(
      createTestConfig({
        databaseUrl: "postgresql://user:pass@ep-dev.neon.tech/satark_ai?sslmode=verify-full",
      }),
      createSilentLogger(),
      () => writePool,
    );
    await assert.rejects(
      () => dbWrite.query("INSERT INTO analysis_metadata (request_id) VALUES ($1)", ["req-1"]),
      /Connection terminated/i,
    );
    assert.equal(insertCalls, 1);
  });
});
