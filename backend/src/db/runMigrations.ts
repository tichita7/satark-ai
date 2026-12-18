import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { createLogger } from "../utils/logger";
import { runMigrations } from "./migrator";
import { createDatabaseClient } from "./pool";

function resolveMigrationsDir(): string {
  const localDir = path.resolve(__dirname, "migrations");
  if (fs.existsSync(localDir)) {
    return localDir;
  }
  return path.resolve(__dirname, "../../src/db/migrations");
}

async function main(): Promise<void> {
  const logger = createLogger(env.logLevel);
  const db = createDatabaseClient(env, logger);

  try {
    const migrationsDir = resolveMigrationsDir();
    const report = await runMigrations(db, migrationsDir, env.embeddingDimensions, logger);
    logger.info("migrations_completed", {
      appliedCount: report.applied.length,
      skippedCount: report.skipped.length,
    });
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      level: "error",
      message: err instanceof Error ? err.message : "Migration execution failed",
    }),
  );
  process.exit(1);
});
