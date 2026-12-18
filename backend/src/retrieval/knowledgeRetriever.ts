import { AppError } from "../middleware/errorHandler";

export interface RetrievedAdvisoryChunk {
  chunkId: string;
  documentId: string;
  sourceCode: string;
  sourceName: string;
  officialUrl: string;
  publishedAt: string | null;
  chunkText: string;
  score: number;
}

export interface RetrievalOptions {
  language: "en" | "hi";
  limit: number;
  scamCategory?: string;
}

export interface KnowledgeRetriever {
  retrieve(query: string, options: RetrievalOptions): Promise<RetrievedAdvisoryChunk[]>;
}

export class UnconfiguredKnowledgeRetriever implements KnowledgeRetriever {
  async retrieve(): Promise<RetrievedAdvisoryChunk[]> {
    throw new AppError(
      "Knowledge retrieval is not enabled in this phase.",
      501,
      "RETRIEVAL_NOT_ENABLED",
    );
  }
}
