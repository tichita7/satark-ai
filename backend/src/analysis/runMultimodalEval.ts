import fs from "node:fs";
import path from "node:path";
import { GeminiEmbeddingProvider } from "../ai/geminiEmbeddingProvider";
import { GroqLlmProvider } from "../ai/groqLlmProvider";
import { env } from "../config/env";
import { createDatabaseClient } from "../db/pool";
import { TesseractOcrEngine } from "../ocr/ocrService";
import { PostgresAdvisoryRepository } from "../repositories/advisoryRepository";
import { PostgresHybridKnowledgeRetriever } from "../retrieval/hybridRetriever";
import { createLogger } from "../utils/logger";
import {
  runOcrEvaluationSuite,
  runUrlEvaluationSuite,
  type OcrEvalCase,
  type UrlEvalCase,
} from "./multimodalEvalRunner";

async function main(): Promise<void> {
  const modeArg = process.argv.find((a) => a.startsWith("--suite="))?.split("=")[1] ?? "all";
  const datasetArg = process.argv.find((a) => a.startsWith("--dataset="))?.split("=")[1] ?? "regression";
  const fallbackOnly = process.argv.includes("--fallback-only");
  const logger = createLogger(env.logLevel);
  const db = createDatabaseClient(env, logger);

  if (!db.isConfigured) {
    throw new Error("DATABASE_URL must be configured to run multimodal evaluation.");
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

  const hasGroq = Boolean(env.groqApiKey) && !fallbackOnly;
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

  const ocrEngine = new TesseractOcrEngine({
    maxFileBytes: env.ocrMaxFileBytes,
    maxInputPixels: env.ocrMaxInputPixels,
    timeoutMs: env.ocrTimeoutMs,
    maxWorkers: env.ocrMaxWorkers,
    minConfidence: env.ocrMinConfidence,
    logger,
  });

  try {
    const evalType = hasGroq ? "live_groq_llm" : "deterministic_rag_fallback";

    const urlFixtureName =
      datasetArg === "independent" ? "url-eval-independent.json" : "url-eval-heldout.json";
    const ocrFixtureName =
      datasetArg === "independent" ? "ocr-eval-independent.json" : "ocr-eval-heldout.json";

    if (modeArg === "url" || modeArg === "all") {
      const urlCases = JSON.parse(
        fs.readFileSync(path.resolve(__dirname, "../../tests/fixtures", urlFixtureName), "utf8"),
      ) as UrlEvalCase[];
      const urlReport = await runUrlEvaluationSuite({
        cases: urlCases,
        retriever,
        llmProvider: groqProvider,
        evaluationType: evalType,
        interCaseLlmDelayMs: hasGroq ? 6_500 : 0,
      });
      console.log(
        JSON.stringify(
          {
            datasetScope: datasetArg,
            ...urlReport,
            embeddingUsage: embeddingProvider?.getUsageStats() ?? null,
            llmUsage: groqProvider?.getUsageStats() ?? null,
          },
          null,
          2,
        ),
      );
    }

    if (modeArg === "ocr" || modeArg === "all") {
      const ocrCases = JSON.parse(
        fs.readFileSync(path.resolve(__dirname, "../../tests/fixtures", ocrFixtureName), "utf8"),
      ) as OcrEvalCase[];
      const ocrReport = await runOcrEvaluationSuite({
        cases: ocrCases,
        ocrEngine,
        retriever,
        llmProvider: groqProvider,
        evaluationType: evalType,
        interCaseLlmDelayMs: hasGroq ? 6_500 : 0,
        logger,
      });
      console.log(
        JSON.stringify(
          {
            datasetScope: datasetArg,
            ...ocrReport,
            embeddingUsage: embeddingProvider?.getUsageStats() ?? null,
            llmUsage: groqProvider?.getUsageStats() ?? null,
          },
          null,
          2,
        ),
      );
    }
  } finally {
    await ocrEngine.shutdown();
    await db.close();
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      level: "error",
      message: err instanceof Error ? err.message : "Multimodal evaluation failed",
    }),
  );
  process.exit(1);
});
