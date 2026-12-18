import { GoogleGenAI, type EmbedContentResponse } from "@google/genai";
import { AppError } from "../middleware/errorHandler";
import type { Logger } from "../utils/logger";
import {
  l2NormalizeVector,
  type EmbedOptions,
  type EmbeddingProvider,
  type EmbeddingProviderMetadata,
  type EmbeddingTaskType,
  type EmbeddingUsageStats,
} from "./embeddingProvider";

export interface GeminiEmbedTransport {
  embedContent(params: {
    model: string;
    contents: string[];
    config: {
      taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
      outputDimensionality: number;
      title?: string;
      abortSignal?: AbortSignal;
    };
  }): Promise<Pick<EmbedContentResponse, "embeddings">>;
}

export interface GeminiEmbeddingProviderOptions {
  apiKey: string;
  modelName?: string;
  dimensions?: number;
  timeoutMs?: number;
  maxRetries?: number;
  minIntervalMs?: number;
  maxBatchSize?: number;
  maxTokensPerMinute?: number;
  maxRequestsPerDay?: number;
  logger?: Logger;
  transport?: GeminiEmbedTransport;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const DEFAULT_MODEL = "gemini-embedding-001";
const DEFAULT_MAX_BATCH_SIZE = 10;
const DEFAULT_MAX_TPM_BUDGET = 22_000; // Conservative margin under 30,000 TPM free tier
const DEFAULT_MAX_RPD_BUDGET = 900; // Conservative margin under 1,000 RPD free tier
const ONE_DAY_MS = 86_400_000;
const MAX_BACKOFF_MS = 20_000;

function mapTaskType(taskType?: EmbeddingTaskType): "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" {
  return taskType === "retrieval_query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT";
}

/**
 * Conservative token estimator (~1 token per 2.5 chars for EN/HI/Devanagari UTF-8 scripts)
 * to keep batch requests comfortably within Gemini free-tier 30,000 TPM limits.
 */
export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 2.5));
}

function getHttpStatusFromError(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === "number") return record.status;
  if (typeof record.statusCode === "number") return record.statusCode;
  if (typeof record.message === "string") {
    const match = record.message.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
    if (match?.[1]) return Number(match[1]);
  }
  return undefined;
}

function isDailyQuotaError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return /per[_\s-]?day|daily|rpd|requests[_\s-]?per[_\s-]?day/i.test(err.message);
}

function isRetryableError(err: unknown): boolean {
  if (
    err instanceof AppError &&
    (err.code === "EMBEDDING_INVALID_RESPONSE" || err.code === "EMBEDDING_DAILY_QUOTA_EXCEEDED")
  ) {
    return false;
  }
  if (isDailyQuotaError(err)) {
    return false;
  }
  const status = getHttpStatusFromError(err);
  if (status !== undefined) {
    return status === 408 || status === 429 || status >= 500;
  }
  if (err instanceof Error) {
    return (
      err.name === "AbortError" ||
      err.name === "TimeoutError" ||
      /timeout|timed out|network|econnreset|etimedout|rate limit|resource_exhausted/i.test(
        err.message,
      )
    );
  }
  return false;
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  public readonly modelName: string;
  public readonly modelVersion: string;
  public readonly dimensions: number;

  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly minIntervalMs: number;
  private readonly maxBatchSize: number;
  private readonly maxTokensPerMinute: number;
  private readonly maxRequestsPerDay: number;
  private readonly logger?: Logger;
  private readonly transport: GeminiEmbedTransport;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly nowFn: () => number;

  private lastRequestAt = 0;
  private readonly recentTokenWindow: Array<{ at: number; tokens: number }> = [];
  private readonly dailyRequestTimestamps: number[] = [];
  private requestCount = 0;
  private inputTextCount = 0;
  private estimatedInputTokens = 0;
  private actualReportedTokensSum = 0;
  private hasReportedTokens = false;

  constructor(options: GeminiEmbeddingProviderOptions) {
    const apiKey = options.apiKey.trim();
    if (!apiKey) {
      throw new AppError("GEMINI_API_KEY must be non-empty", 500, "EMBEDDING_CONFIG_ERROR");
    }

    this.modelName = options.modelName?.trim() || DEFAULT_MODEL;
    this.dimensions = options.dimensions ?? 768;
    if (!Number.isInteger(this.dimensions) || this.dimensions < 64 || this.dimensions > 3072) {
      throw new AppError(
        `Unsupported Gemini embedding dimensions: ${this.dimensions}`,
        500,
        "EMBEDDING_CONFIG_ERROR",
      );
    }

    this.modelVersion = `${this.modelName}@${this.dimensions}d-l2`;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.minIntervalMs = options.minIntervalMs ?? 700;
    this.maxBatchSize = options.maxBatchSize ?? DEFAULT_MAX_BATCH_SIZE;
    this.maxTokensPerMinute = options.maxTokensPerMinute ?? DEFAULT_MAX_TPM_BUDGET;
    this.maxRequestsPerDay = options.maxRequestsPerDay ?? DEFAULT_MAX_RPD_BUDGET;
    this.logger = options.logger;
    this.sleepFn = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.nowFn = options.now ?? (() => Date.now());

    if (options.transport) {
      this.transport = options.transport;
    } else {
      const ai = new GoogleGenAI({ apiKey });
      this.transport = {
        embedContent: (params) => ai.models.embedContent(params),
      };
    }
  }

  private pruneDailyWindow(now: number): void {
    const dayCutoff = now - ONE_DAY_MS;
    while (this.dailyRequestTimestamps[0] !== undefined && this.dailyRequestTimestamps[0] < dayCutoff) {
      this.dailyRequestTimestamps.shift();
    }
  }

  getMetadata(): EmbeddingProviderMetadata {
    return {
      provider: "google-gemini",
      modelName: this.modelName,
      modelVersion: this.modelVersion,
      dimensions: this.dimensions,
      normalized: true,
    };
  }

  getUsageStats(): EmbeddingUsageStats {
    this.pruneDailyWindow(this.nowFn());
    return {
      requestCount: this.requestCount,
      dailyRequestsRemaining: Math.max(0, this.maxRequestsPerDay - this.dailyRequestTimestamps.length),
      inputTextCount: this.inputTextCount,
      estimatedInputTokens: this.estimatedInputTokens,
      actualReportedTokens: this.hasReportedTokens ? this.actualReportedTokensSum : null,
      actualTokensAvailable: this.hasReportedTokens,
    };
  }

  async embedText(text: string, options?: EmbedOptions): Promise<number[]> {
    const [vector] = await this.embedBatch([text], options);
    if (!vector) {
      throw new AppError("Gemini returned empty embedding response", 502, "EMBEDDING_INVALID_RESPONSE");
    }
    return vector;
  }

  async embedBatch(texts: readonly string[], options?: EmbedOptions): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const sanitizedInputs = texts.map((text, index) => {
      const cleaned = text.trim();
      if (!cleaned) {
        throw new AppError(
          `Cannot embed empty text at batch index ${index}`,
          400,
          "EMBEDDING_EMPTY_INPUT",
        );
      }
      return cleaned;
    });

    const batches = this.partitionBatches(sanitizedInputs);
    const allVectors: number[][] = [];

    for (const batch of batches) {
      const vectors = await this.executeBatchWithRetry(batch, options);
      allVectors.push(...vectors);
    }

    return allVectors;
  }

  private partitionBatches(texts: readonly string[]): string[][] {
    const batches: string[][] = [];
    let currentBatch: string[] = [];
    let currentTokens = 0;

    for (const text of texts) {
      const tokens = estimateTokenCount(text);
      const wouldExceedCount = currentBatch.length >= this.maxBatchSize;
      const wouldExceedTokens =
        currentBatch.length > 0 && currentTokens + tokens > Math.floor(this.maxTokensPerMinute / 2);

      if (wouldExceedCount || wouldExceedTokens) {
        batches.push(currentBatch);
        currentBatch = [];
        currentTokens = 0;
      }

      currentBatch.push(text);
      currentTokens += tokens;
    }

    if (currentBatch.length > 0) {
      batches.push(currentBatch);
    }

    return batches;
  }

  private async waitForRateBudget(batchTokens: number): Promise<void> {
    const now = this.nowFn();
    this.pruneDailyWindow(now);
    if (this.dailyRequestTimestamps.length >= this.maxRequestsPerDay) {
      throw new AppError(
        `Daily Gemini embedding quota guard reached (${this.maxRequestsPerDay} RPD).`,
        429,
        "EMBEDDING_DAILY_QUOTA_EXCEEDED",
      );
    }

    if (this.minIntervalMs > 0 && this.lastRequestAt > 0) {
      const elapsed = now - this.lastRequestAt;
      if (elapsed < this.minIntervalMs) {
        await this.sleepFn(this.minIntervalMs - elapsed);
      }
    }

    const cutoff = this.nowFn() - 60_000;
    while (this.recentTokenWindow[0] && this.recentTokenWindow[0].at < cutoff) {
      this.recentTokenWindow.shift();
    }

    const usedLastMinute = this.recentTokenWindow.reduce((sum, entry) => sum + entry.tokens, 0);
    if (
      this.recentTokenWindow.length > 0 &&
      usedLastMinute + batchTokens > this.maxTokensPerMinute
    ) {
      const oldest = this.recentTokenWindow[0];
      if (oldest) {
        const waitMs = Math.max(50, oldest.at + 60_000 - this.nowFn() + 100);
        this.logger?.info("gemini_embedding_tpm_throttle", {
          usedLastMinute,
          batchTokens,
          waitMs,
        });
        await this.sleepFn(waitMs);
      }
    }
  }

  private async executeBatchWithRetry(
    batch: string[],
    options?: EmbedOptions,
  ): Promise<number[][]> {
    const taskType = mapTaskType(options?.taskType);
    const title =
      taskType === "RETRIEVAL_DOCUMENT" && options?.title?.trim() && batch.length === 1
        ? options.title.trim().slice(0, 200)
        : undefined;
    const batchEstimatedTokens = batch.reduce((sum, item) => sum + estimateTokenCount(item), 0);

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      if (options?.signal?.aborted) {
        throw new AppError("Embedding request aborted by caller", 499, "EMBEDDING_ABORTED");
      }

      await this.waitForRateBudget(batchEstimatedTokens);

      const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
      const combinedSignal = options?.signal
        ? AbortSignal.any([options.signal, timeoutSignal])
        : timeoutSignal;

      try {
        this.lastRequestAt = this.nowFn();
        this.recentTokenWindow.push({ at: this.lastRequestAt, tokens: batchEstimatedTokens });
        this.dailyRequestTimestamps.push(this.lastRequestAt);
        this.requestCount += 1;

        const response = await this.transport.embedContent({
          model: this.modelName,
          contents: batch,
          config: {
            taskType,
            outputDimensionality: this.dimensions,
            ...(title ? { title } : {}),
            abortSignal: combinedSignal,
          },
        });

        const embeddings = response.embeddings;
        if (!Array.isArray(embeddings) || embeddings.length !== batch.length) {
          throw new AppError(
            `Gemini embedding count mismatch: expected ${batch.length}, received ${Array.isArray(embeddings) ? embeddings.length : 0}`,
            502,
            "EMBEDDING_INVALID_RESPONSE",
          );
        }

        let batchReportedTokens = 0;
        let sawReportedTokenCount = false;
        const normalizedVectors = embeddings.map((item, idx) => {
          if (!item?.values) {
            throw new AppError(
              `Missing embedding values at index ${idx}`,
              502,
              "EMBEDDING_INVALID_RESPONSE",
            );
          }
          if (typeof item.statistics?.tokenCount === "number") {
            sawReportedTokenCount = true;
            batchReportedTokens += item.statistics.tokenCount;
          }
          return l2NormalizeVector(item.values, this.dimensions);
        });

        this.inputTextCount += batch.length;
        this.estimatedInputTokens += batchEstimatedTokens;
        if (sawReportedTokenCount) {
          this.hasReportedTokens = true;
          this.actualReportedTokensSum += batchReportedTokens;
        }

        return normalizedVectors;
      } catch (err) {
        lastError = err;
        const canRetry = attempt < this.maxRetries && isRetryableError(err);
        if (!canRetry) {
          break;
        }

        const backoffMs = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
        this.logger?.warn("gemini_embedding_retry", {
          attempt: attempt + 1,
          maxRetries: this.maxRetries,
          backoffMs,
          status: getHttpStatusFromError(err),
        });
        await this.sleepFn(backoffMs);
      }
    }

    if (lastError instanceof AppError) {
      throw lastError;
    }
    const status = getHttpStatusFromError(lastError);
    throw new AppError(
      `Gemini embedding request failed${status ? ` (HTTP ${status})` : ""}`,
      502,
      "EMBEDDING_UPSTREAM_ERROR",
    );
  }
}
