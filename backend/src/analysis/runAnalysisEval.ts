import fs from "node:fs";
import path from "node:path";
import { GeminiEmbeddingProvider } from "../ai/geminiEmbeddingProvider";
import { GroqLlmProvider } from "../ai/groqLlmProvider";
import { env } from "../config/env";
import { createDatabaseClient } from "../db/pool";
import { PostgresAdvisoryRepository } from "../repositories/advisoryRepository";
import { PostgresHybridKnowledgeRetriever } from "../retrieval/hybridRetriever";
import { createLogger } from "../utils/logger";
import { runAnalysisEvaluationSuite, type AnalysisEvalCase } from "./evalRunner";

async function main(): Promise<void> {
  const logger = createLogger(env.logLevel);
  const db = createDatabaseClient(env, logger);

  try {
    const fixturePath = path.resolve(__dirname, "../../tests/fixtures/analysis-eval-heldout.json");
    const evalCases = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as AnalysisEvalCase[];

    if (!db.isConfigured) {
      throw new Error("DATABASE_URL must be configured to run analysis evaluation.");
    }

    const embeddingProvider = env.geminiApiKey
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

    const repo = new PostgresAdvisoryRepository(db);
    const retriever = new PostgresHybridKnowledgeRetriever(repo, embeddingProvider, logger);

    const forceFallbackOnly = process.argv.includes("--fallback-only");
    const hasGroq = Boolean(env.groqApiKey) && !forceFallbackOnly;
    const groqProvider = hasGroq
      ? new GroqLlmProvider({
          apiKey: env.groqApiKey!,
          model: env.groqModel,
          baseUrl: env.groqBaseUrl,
          timeoutMs: env.groqTimeoutMs,
          maxRetries: Math.max(env.groqMaxRetries, 3),
          maxRequestsPerDay: env.groqMaxRpd,
          logger,
        })
      : null;

    const summary = await runAnalysisEvaluationSuite({
      cases: evalCases,
      retriever,
      llmProvider: groqProvider,
      evaluationType: hasGroq ? "live_groq_llm" : "deterministic_rag_fallback",
      interCaseLlmDelayMs: hasGroq ? 7_500 : 0,
    });

    console.log(
      JSON.stringify(
        {
          event: "agentic_analysis_evaluation_report",
          ...summary,
          embeddingUsage: embeddingProvider?.getUsageStats() ?? null,
          llmUsage: groqProvider?.getUsageStats() ?? null,
        },
        null,
        2,
      ),
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      level: "error",
      message: err instanceof Error ? err.message : "Agentic analysis evaluation failed",
    }),
  );
  process.exit(1);
});
