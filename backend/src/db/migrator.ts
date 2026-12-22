import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Logger } from "../utils/logger";
import type { DatabaseClient } from "./pool";

export interface MigrationFile {
  version: string;
  sql: string;
  checksum: string;
}

export interface MigrationReport {
  applied: string[];
  skipped: string[];
}

// Fixed 64-bit-safe integer key for pg_advisory_xact_lock("satark_migrations")
const MIGRATION_LOCK_KEY = 4_819_203_715;

/**
 * Resolves the SQL migrations directory reliably across both source (`tsx`)
 * and compiled (`node dist/...`) executions.
 */
export function resolveMigrationsDir(baseDir: string = __dirname): string {
  const candidates = [
    path.resolve(baseDir, "migrations"),
    path.resolve(baseDir, "../db/migrations"),
    path.resolve(baseDir, "../../src/db/migrations"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return path.resolve(baseDir, "../../src/db/migrations");
}

export function prepareMigrationSql(rawSql: string, embeddingDimensions: number): string {
  if (
    !Number.isInteger(embeddingDimensions) ||
    embeddingDimensions < 64 ||
    embeddingDimensions > 4096
  ) {
    throw new Error(`Invalid embedding dimensions for migration: ${embeddingDimensions}`);
  }
  return rawSql
    .replace(/\r\n/g, "\n")
    .replace(/vector\(768\)/g, `vector(${embeddingDimensions})`);
}

export function loadMigrationsFromDir(
  migrationsDir: string,
  embeddingDimensions: number,
): MigrationFile[] {
  const entries = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^\d+_.+\.sql$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();

  return entries.map((fileName) => {
    const rawSql = fs.readFileSync(path.join(migrationsDir, fileName), "utf8");
    const sql = prepareMigrationSql(rawSql, embeddingDimensions);
    const checksum = crypto.createHash("sha256").update(sql).digest("hex");
    return {
      version: fileName,
      sql,
      checksum,
    };
  });
}

export async function runMigrations(
  db: DatabaseClient,
  migrationsDir: string,
  embeddingDimensions: number,
  logger: Logger,
): Promise<MigrationReport> {
  if (!db.isConfigured) {
    throw new Error("DATABASE_URL must be configured before running migrations.");
  }

  const migrations = loadMigrationsFromDir(migrationsDir, embeddingDimensions);
  const applied: string[] = [];
  const skipped: string[] = [];

  // Transaction-level advisory lock protects concurrent migration runners and works safely with PgBouncer
  await db.withTransaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK_KEY]);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const existingResult = await tx.query<{ version: string; checksum: string }>(
      "SELECT version, checksum FROM schema_migrations ORDER BY version ASC",
    );
    const existingMap = new Map(existingResult.rows.map((row) => [row.version, row.checksum]));

    for (const migration of migrations) {
      const existingChecksum = existingMap.get(migration.version);
      if (existingChecksum) {
        if (existingChecksum !== migration.checksum) {
          throw new Error(
            `Migration checksum mismatch for ${migration.version}. Do not edit applied migrations.`,
          );
        }
        skipped.push(migration.version);
        continue;
      }

      await tx.query(migration.sql);
      await tx.query(
        "INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)",
        [migration.version, migration.checksum],
      );

      applied.push(migration.version);
      logger.info("migration_applied", { version: migration.version });
    }
  });

  return { applied, skipped };
}
