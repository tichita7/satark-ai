import { AppError } from "../middleware/errorHandler";

export interface EmbeddingProvider {
  readonly modelName: string;
  readonly dimensions: number;
  embedText(text: string): Promise<number[]>;
  embedBatch(texts: readonly string[]): Promise<number[][]>;
}

export class NotConfiguredEmbeddingProvider implements EmbeddingProvider {
  public readonly modelName = "unconfigured";

  constructor(public readonly dimensions: number) {}

  async embedText(): Promise<number[]> {
    throw new AppError(
      "Embedding provider is not configured in this phase.",
      501,
      "EMBEDDING_PROVIDER_NOT_CONFIGURED",
    );
  }

  async embedBatch(): Promise<number[][]> {
    throw new AppError(
      "Embedding provider is not configured in this phase.",
      501,
      "EMBEDDING_PROVIDER_NOT_CONFIGURED",
    );
  }
}
