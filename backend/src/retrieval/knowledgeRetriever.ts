import { AppError } from "../middleware/errorHandler";
import type { SanitizedScamQuery } from "./querySanitizer";

export type RetrievalLanguage = "en" | "hi" | "hinglish";

export interface RetrievedAdvisoryChunk {
  chunkId: string;
  documentId: string;
  externalRef: string | null;
  sourceCode: string;
  sourceName: string;
  sourceShortName: string;
  documentTitle: string;
  documentLanguage: "en" | "hi" | "hinglish" | "multilingual";
  scamCategory: string;
  officialUrl: string;
  sourceOfficialUrl: string;
  publishedAt: string | null;
  lastVerifiedAt: string;
  documentSummary?: string | null;
  chunkText: string;
  score: number;
  vectorSimilarity: number;
  ftsScore: number;
}

export interface RetrievalOptions {
  language: RetrievalLanguage;
  limit: number;
  scamCategory?: string;
  mode?: "text" | "url";
  preSanitized?: SanitizedScamQuery;
  signal?: AbortSignal;
}

export interface RetrievalResponse {
  chunks: RetrievedAdvisoryChunk[];
  insufficientEvidence: boolean;
  retrievalMode: "hybrid" | "keyword_fallback" | "insufficient_no_signals" | "blocked_fail_closed";
  matchedCategories: string[];
  topScore: number;
  topVectorSimilarity: number;
}

export interface KnowledgeRetriever {
  retrieve(query: string, options: RetrievalOptions): Promise<RetrievalResponse>;
}

export class UnconfiguredKnowledgeRetriever implements KnowledgeRetriever {
  async retrieve(): Promise<RetrievalResponse> {
    throw new AppError(
      "Knowledge retrieval is not enabled in this phase.",
      501,
      "RETRIEVAL_NOT_ENABLED",
    );
  }
}
