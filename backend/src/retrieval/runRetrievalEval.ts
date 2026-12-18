import fs from "node:fs";
import path from "node:path";
import {
  l2NormalizeVector,
  type EmbedOptions,
  type EmbeddingProvider,
} from "../ai/embeddingProvider";
import { GeminiEmbeddingProvider } from "../ai/geminiEmbeddingProvider";
import { env } from "../config/env";
import { createDatabaseClient } from "../db/pool";
import { PostgresAdvisoryRepository } from "../repositories/advisoryRepository";
import { createLogger } from "../utils/logger";
import {
  assertNoEvalDataLeakage,
  evaluateRetrieverDataset,
  type RetrievalEvalCase,
} from "./evalRunner";
import {
  DEFAULT_HYBRID_RETRIEVER_CONFIG,
  PostgresHybridKnowledgeRetriever,
  type HybridRetrieverConfig,
} from "./hybridRetriever";

class CachedEmbeddingProvider implements EmbeddingProvider {
  private readonly cache = new Map<string, number[]>();

  constructor(private readonly inner: EmbeddingProvider) {}

  get modelName(): string {
    return this.inner.modelName;
  }
  get modelVersion(): string {
    return this.inner.modelVersion;
  }
  get dimensions(): number {
    return this.inner.dimensions;
  }
  getMetadata() {
    return this.inner.getMetadata();
  }
  getUsageStats() {
    return this.inner.getUsageStats();
  }
  async embedText(text: string, options?: EmbedOptions): Promise<number[]> {
    const key = `${options?.taskType ?? "doc"}:${text}`;
    const hit = this.cache.get(key);
    if (hit) {
      return hit;
    }
    const vec = await this.inner.embedText(text, options);
    const copy = l2NormalizeVector(vec, this.dimensions);
    this.cache.set(key, copy);
    return copy;
  }
  async embedBatch(texts: readonly string[], options?: EmbedOptions): Promise<number[][]> {
    return this.inner.embedBatch(texts, options);
  }
}

function loadFixture(fileName: string): RetrievalEvalCase[] {
  const fullPath = path.resolve(__dirname, "../../tests/fixtures", fileName);
  return JSON.parse(fs.readFileSync(fullPath, "utf8")) as RetrievalEvalCase[];
}

async function main(): Promise<void> {
  const logger = createLogger(env.logLevel);
  const db = createDatabaseClient(env, logger);

  try {
    if (!db.isConfigured) {
      throw new Error("DATABASE_URL must be configured to run retrieval evaluation.");
    }

    const tuningCases = loadFixture("retrieval-tuning.json");
    const heldOutCases = loadFixture("retrieval-eval-heldout.json");
    assertNoEvalDataLeakage(tuningCases, heldOutCases);
    const repo = new PostgresAdvisoryRepository(db);

    const rawEmbeddingProvider = env.geminiApiKey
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
    const embeddingProvider = rawEmbeddingProvider
      ? new CachedEmbeddingProvider(rawEmbeddingProvider)
      : null;

    // 1. Calibration grid on tuning set using keyword/hybrid retriever
    const calibrationCandidates: Array<Partial<HybridRetrieverConfig>> = [
      { vectorWeight: 1.0, ftsWeight: 0.7, minHybridVectorSimilarity: 0.54 },
      { vectorWeight: 1.0, ftsWeight: 0.9, minHybridVectorSimilarity: 0.56 },
      { vectorWeight: 1.2, ftsWeight: 0.5, minHybridVectorSimilarity: 0.58 },
    ];

    let bestConfig: Partial<HybridRetrieverConfig> = DEFAULT_HYBRID_RETRIEVER_CONFIG;
    let bestScore = -1;
    const calibrationSummaries: Array<{
      config: Partial<HybridRetrieverConfig>;
      recallAt5: number;
      mrrAt5: number;
      citationAccuracy: number;
      benignSuppressionRate: number;
    }> = [];

    for (const candidate of calibrationCandidates) {
      const retriever = new PostgresHybridKnowledgeRetriever(
        repo,
        embeddingProvider,
        logger,
        candidate,
      );
      const metrics = await evaluateRetrieverDataset(retriever, tuningCases, 5);
      const composite = metrics.mrrAt5 * 0.5 + metrics.recallAt5 * 0.3 + metrics.benignSuppressionRate * 0.2;
      calibrationSummaries.push({
        config: candidate,
        recallAt5: metrics.recallAt5,
        mrrAt5: metrics.mrrAt5,
        citationAccuracy: metrics.citationAccuracy,
        benignSuppressionRate: metrics.benignSuppressionRate,
      });
      if (composite > bestScore) {
        bestScore = composite;
        bestConfig = candidate;
      }
    }

    // 2. Evaluate calibrated hybrid retriever on held-out set
    const heldOutHybridRetriever = new PostgresHybridKnowledgeRetriever(
      repo,
      embeddingProvider,
      logger,
      bestConfig,
    );
    const heldOutHybridMetrics = await evaluateRetrieverDataset(heldOutHybridRetriever, heldOutCases, 5);

    // 3. Evaluate keyword-only fallback on held-out set (embeddingProvider = null)
    const heldOutFallbackRetriever = new PostgresHybridKnowledgeRetriever(
      repo,
      null,
      logger,
      bestConfig,
    );
    const heldOutFallbackMetrics = await evaluateRetrieverDataset(
      heldOutFallbackRetriever,
      heldOutCases,
      5,
    );

    console.log(
      JSON.stringify(
        {
          event: "retrieval_evaluation_report",
          calibrationSummaries,
          selectedConfig: bestConfig,
          heldOutHybrid: heldOutHybridMetrics,
          heldOutKeywordFallback: heldOutFallbackMetrics,
          embeddingUsage: embeddingProvider?.getUsageStats() ?? null,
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
      message: err instanceof Error ? err.message : "Retrieval evaluation failed",
    }),
  );
  process.exit(1);
});
