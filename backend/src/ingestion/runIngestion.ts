import { GeminiEmbeddingProvider } from "../ai/geminiEmbeddingProvider";
import { env } from "../config/env";
import { resolveMigrationsDir, runMigrations } from "../db/migrator";
import { createDatabaseClient } from "../db/pool";
import { verifyDatabaseWriteTarget } from "../db/safetyGuard";
import { createLogger } from "../utils/logger";
import { runCuratedIngestion } from "./ingestService";

export interface IngestionCliOptions {
  dryRun: boolean;
  allowProduction: boolean;
  limit?: number;
  sourceCode?: string;
  scamCategory?: string;
}

export function parseIngestionCliArgs(argv: readonly string[]): IngestionCliOptions {
  let dryRun = false;
  let allowProduction = false;
  let limit: number | undefined;
  let sourceCode: string | undefined;
  let scamCategory: string | undefined;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--allow-production") {
      allowProduction = true;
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

  return { dryRun, allowProduction, limit, sourceCode, scamCategory };
}

async function main(): Promise<void> {
  const logger = createLogger(env.logLevel);
  const cli = parseIngestionCliArgs(process.argv.slice(2));
  const db = createDatabaseClient(env, logger);

  try {
    if (!cli.dryRun) {
      const target = await verifyDatabaseWriteTarget(db, {
        nodeEnv: env.nodeEnv,
        databaseUrl: env.databaseUrl,
        expectedDatabaseName: process.env.EXPECTED_TEST_DATABASE,
        expectedNeonBranchId: process.env.EXPECTED_NEON_BRANCH_ID,
        allowProduction: cli.allowProduction,
      });
      logger.info("ingestion_target_verified", {
        database: target.databaseName,
        neonBranchVerified: target.neonBranchId !== null,
        allowProduction: cli.allowProduction,
      });

      // Ensure latest schema migrations are applied before ingesting
      const migrationsDir = resolveMigrationsDir(__dirname);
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

if (require.main === module) {
  main().catch((err) => {
    console.error(
      JSON.stringify({
        level: "error",
        message: err instanceof Error ? err.message : "Ingestion workflow failed",
      }),
    );
    process.exit(1);
  });
}
