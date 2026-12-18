import { AppError } from "../middleware/errorHandler";

export type EmbeddingTaskType = "retrieval_document" | "retrieval_query";

export interface EmbedOptions {
  taskType?: EmbeddingTaskType;
  title?: string;
  signal?: AbortSignal;
}

export interface EmbeddingProviderMetadata {
  provider: string;
  modelName: string;
  modelVersion: string;
  dimensions: number;
  normalized: boolean;
}

export interface EmbeddingUsageStats {
  requestCount: number;
  dailyRequestsRemaining: number;
  inputTextCount: number;
  estimatedInputTokens: number;
  actualReportedTokens: number | null;
  actualTokensAvailable: boolean;
}

export interface EmbeddingProvider {
  readonly modelName: string;
  readonly modelVersion: string;
  readonly dimensions: number;
  getMetadata(): EmbeddingProviderMetadata;
  getUsageStats(): EmbeddingUsageStats;
  embedText(text: string, options?: EmbedOptions): Promise<number[]>;
  embedBatch(texts: readonly string[], options?: EmbedOptions): Promise<number[][]>;
}

/**
 * Validates finite numeric elements and dimension length, then applies L2 unit normalization.
 * Required when truncating Matryoshka embeddings (e.g., gemini-embedding-001 at 768 dims).
 */
export function l2NormalizeVector(values: readonly number[], expectedDimensions: number): number[] {
  if (!Array.isArray(values) || values.length !== expectedDimensions) {
    throw new AppError(
      `Invalid embedding vector length: expected ${expectedDimensions}, received ${Array.isArray(values) ? values.length : "non-array"}`,
      502,
      "EMBEDDING_INVALID_RESPONSE",
    );
  }

  let sumSquares = 0;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new AppError(
        `Embedding vector contains non-finite value at index ${i}`,
        502,
        "EMBEDDING_INVALID_RESPONSE",
      );
    }
    sumSquares += v * v;
  }

  const norm = Math.sqrt(sumSquares);
  if (!Number.isFinite(norm) || norm <= 0) {
    throw new AppError(
      "Embedding vector norm is zero or non-finite",
      502,
      "EMBEDDING_INVALID_RESPONSE",
    );
  }

  return values.map((v) => v / norm);
}

export class NotConfiguredEmbeddingProvider implements EmbeddingProvider {
  public readonly modelName = "unconfigured";
  public readonly modelVersion = "unconfigured";

  constructor(public readonly dimensions: number) {}

  getMetadata(): EmbeddingProviderMetadata {
    return {
      provider: "none",
      modelName: this.modelName,
      modelVersion: this.modelVersion,
      dimensions: this.dimensions,
      normalized: false,
    };
  }

  getUsageStats(): EmbeddingUsageStats {
    return {
      requestCount: 0,
      dailyRequestsRemaining: 0,
      inputTextCount: 0,
      estimatedInputTokens: 0,
      actualReportedTokens: null,
      actualTokensAvailable: false,
    };
  }

  async embedText(): Promise<number[]> {
    throw new AppError(
      "Embedding provider is not configured.",
      501,
      "EMBEDDING_PROVIDER_NOT_CONFIGURED",
    );
  }

  async embedBatch(): Promise<number[][]> {
    throw new AppError(
      "Embedding provider is not configured.",
      501,
      "EMBEDDING_PROVIDER_NOT_CONFIGURED",
    );
  }
}
