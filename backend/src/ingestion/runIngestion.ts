import path from "node:path";
import { GeminiEmbeddingProvider } from "../ai/geminiEmbeddingProvider";
import { env } from "../config/env";
import { runMigrations } from "../db/migrator";
import { createDatabaseClient } from "../db/pool";
import { verifyDatabaseWriteTarget } from "../db/safetyGuard";
import { createLogger } from "../utils/logger";
import { runCuratedIngestion } from "./ingestService";

function parseCliArgs(argv: readonly string[]): {
  dryRun: boolean;
  limit?: number;
  sourceCode?: string;
  scamCategory?: string;
} {
  let dryRun = false;
  let limit: number | undefined;
  let sourceCode: string | undefined;
  let scamCategory: string | undefined;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--limit=")) {
      const parsed = Number(arg.slice("--limit=".length));
      if (Number.isInteger(parsed) && parsed > 0) {
        limit = parsed;
      }
    } else if (arg.startsWith("--source=")) {
      sourceCode = arg.slice("--source=".length).trim() || undefined;
    } else if (arg.startsWith("--category=")) {
      scamCategory = arg.slice("--category=".length).trim() || undefined;
    }
  }

  return { dryRun, limit, sourceCode, scamCategory };
}

async function main(): Promise<void> {
  const logger = createLogger(env.logLevel);
  const cli = parseCliArgs(process.argv.slice(2));
  const db = createDatabaseClient(env, logger);

  try {
    if (!cli.dryRun) {
      const target = await verifyDatabaseWriteTarget(db, {
        nodeEnv: env.nodeEnv,
        databaseUrl: env.databaseUrl,
        expectedDatabaseName: process.env.EXPECTED_TEST_DATABASE,
        expectedNeonBranchId: process.env.EXPECTED_NEON_BRANCH_ID,
      });
      logger.info("ingestion_target_verified", {
        database: target.databaseName,
        neonBranchVerified: target.neonBranchId !== null,
      });

      // Ensure latest schema migrations are applied before ingesting
      const migrationsDir = path.resolve(__dirname, "../db/migrations");
      await runMigrations(db, migrationsDir, env.embeddingDimensions, logger);
    }

    const embeddingProvider =
      !cli.dryRun && env.geminiApiKey
        ? new GeminiEmbeddingProvider({
            apiKey: env.geminiApiKey,
            modelName: env.geminiEmbeddingModel,
            dimensions: env.embeddingDimensions,
            timeoutMs: env.geminiEmbeddingTimeoutMs,
            maxRetries: env.geminiEmbeddingMaxRetries,
            minIntervalMs: env.geminiEmbeddingMinIntervalMs,
            maxRequestsPerDay: env.geminiEmbeddingMaxRpd,
            logger,
          })
        : null;

    const report = await runCuratedIngestion(db, embeddingProvider, logger, {
      dryRun: cli.dryRun,
      limit: cli.limit,
      sourceCode: cli.sourceCode,
      scamCategory: cli.scamCategory,
      maxBytes: env.ingestMaxBytes,
      timeoutMs: env.ingestTimeoutMs,
    });

    console.log(
      JSON.stringify(
        {
          event: "ingestion_summary",
          ...report,
          embeddingUsage: embeddingProvider?.getUsageStats() ?? null,
        },
        null,
        2,
      ),
    );

    if (report.failedCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      level: "error",
      message: err instanceof Error ? err.message : "Ingestion workflow failed",
    }),
  );
  process.exit(1);
});
