import type { EmbeddingProvider } from "../ai/embeddingProvider";
import type {
  AdvisoryRepository,
  ChunkSearchCandidate,
} from "../repositories/advisoryRepository";
import type { Logger } from "../utils/logger";
import type {
  KnowledgeRetriever,
  RetrievalLanguage,
  RetrievalOptions,
  RetrievalResponse,
  RetrievedAdvisoryChunk,
} from "./knowledgeRetriever";
import { sanitizeScamQuery, verifyZeroPiiInSynthesizedQuery } from "./querySanitizer";

export interface HybridRetrieverConfig {
  rrfK: number;
  vectorWeight: number;
  ftsWeight: number;
  languageMatchBoost: number;
  categoryMatchBoost: number;
  minHybridVectorSimilarity: number;
  minHybridRrfScore: number;
  minKeywordFtsScore: number;
  candidatePoolSize: number;
}

export const DEFAULT_HYBRID_RETRIEVER_CONFIG: HybridRetrieverConfig = {
  rrfK: 60,
  vectorWeight: 1.2,
  ftsWeight: 0.5,
  languageMatchBoost: 0.004,
  categoryMatchBoost: 0.003,
  minHybridVectorSimilarity: 0.58,
  minHybridRrfScore: 0.015,
  minKeywordFtsScore: 0.02,
  candidatePoolSize: 25,
};

interface FusedCandidate {
  candidate: ChunkSearchCandidate;
  vectorRank: number | null;
  ftsRank: number | null;
  vectorSimilarity: number;
  ftsScore: number;
  rrfScore: number;
}

function computeLanguageBoost(
  docLang: ChunkSearchCandidate["documentLanguage"],
  targetLang: RetrievalLanguage,
  boost: number,
): number {
  if (targetLang === "hi") {
    if (docLang === "hi") return boost;
    if (docLang === "multilingual") return boost * 0.75;
    return 0;
  }
  if (targetLang === "hinglish") {
    if (docLang === "multilingual" || docLang === "hinglish") return boost;
    if (docLang === "en" || docLang === "hi") return boost * 0.5;
    return 0;
  }
  if (docLang === "en") return boost;
  if (docLang === "multilingual") return boost * 0.5;
  return 0;
}

export function fuseCandidatesWithRrf(params: {
  vectorCandidates: readonly ChunkSearchCandidate[];
  ftsCandidates: readonly ChunkSearchCandidate[];
  targetLanguage: RetrievalLanguage;
  matchedCategories: readonly string[];
  config: HybridRetrieverConfig;
}): FusedCandidate[] {
  const byChunk = new Map<string, FusedCandidate>();

  params.vectorCandidates.forEach((candidate, idx) => {
    const rank = idx + 1;
    byChunk.set(candidate.chunkId, {
      candidate,
      vectorRank: rank,
      ftsRank: null,
      vectorSimilarity: candidate.vectorSimilarity,
      ftsScore: 0,
      rrfScore: 0,
    });
  });

  params.ftsCandidates.forEach((candidate, idx) => {
    const rank = idx + 1;
    const existing = byChunk.get(candidate.chunkId);
    if (existing) {
      existing.ftsRank = rank;
      existing.ftsScore = candidate.ftsScore;
    } else {
      byChunk.set(candidate.chunkId, {
        candidate,
        vectorRank: null,
        ftsRank: rank,
        vectorSimilarity: 0,
        ftsScore: candidate.ftsScore,
        rrfScore: 0,
      });
    }
  });

  const fused: FusedCandidate[] = [];
  for (const item of byChunk.values()) {
    const vecComponent =
      item.vectorRank !== null ? params.config.vectorWeight / (params.config.rrfK + item.vectorRank) : 0;
    const ftsComponent =
      item.ftsRank !== null ? params.config.ftsWeight / (params.config.rrfK + item.ftsRank) : 0;
    const langBoost = computeLanguageBoost(
      item.candidate.documentLanguage,
      params.targetLanguage,
      params.config.languageMatchBoost,
    );
    const catBoost = params.matchedCategories.includes(item.candidate.scamCategory)
      ? params.config.categoryMatchBoost
      : 0;

    item.rrfScore = vecComponent + ftsComponent + langBoost + catBoost;
    fused.push(item);
  }

  fused.sort((a, b) => {
    if (b.rrfScore !== a.rrfScore) return b.rrfScore - a.rrfScore;
    return b.vectorSimilarity - a.vectorSimilarity;
  });

  return fused;
}

export class PostgresHybridKnowledgeRetriever implements KnowledgeRetriever {
  private readonly config: HybridRetrieverConfig;

  constructor(
    private readonly advisoryRepo: AdvisoryRepository,
    private readonly embeddingProvider: EmbeddingProvider | null,
    private readonly logger?: Logger,
    config: Partial<HybridRetrieverConfig> = {},
  ) {
    this.config = { ...DEFAULT_HYBRID_RETRIEVER_CONFIG, ...config };
  }

  async retrieve(query: string, options: RetrievalOptions): Promise<RetrievalResponse> {
    const sanitized = options.preSanitized
      ? {
          ...options.preSanitized,
          sanitizationGuaranteed:
            options.preSanitized.sanitizationGuaranteed &&
            verifyZeroPiiInSynthesizedQuery(options.preSanitized.sanitizedQuery),
        }
      : sanitizeScamQuery({
          text: query,
          mode: options.mode ?? "text",
        });

    if (!sanitized.sanitizationGuaranteed) {
      this.logger?.warn("query_sanitization_failed_closed", {
        signals: sanitized.detectedSignals,
      });
      return {
        chunks: [],
        insufficientEvidence: true,
        retrievalMode: "blocked_fail_closed",
        matchedCategories: [],
        topScore: 0,
        topVectorSimilarity: 0,
      };
    }

    if (!sanitized.embeddingAllowed || !sanitized.sanitizedQuery) {
      return {
        chunks: [],
        insufficientEvidence: true,
        retrievalMode: "insufficient_no_signals",
        matchedCategories: sanitized.matchedCategories,
        topScore: 0,
        topVectorSimilarity: 0,
      };
    }

    let queryEmbedding: number[] | null = null;
    let retrievalMode: "hybrid" | "keyword_fallback" = "keyword_fallback";

    if (this.embeddingProvider && this.embeddingProvider.modelName !== "unconfigured") {
      try {
        queryEmbedding = await this.embeddingProvider.embedText(sanitized.sanitizedQuery, {
          taskType: "retrieval_query",
          signal: options.signal,
        });
        retrievalMode = "hybrid";
      } catch (err) {
        this.logger?.warn("embedding_query_fallback_to_fts", {
          reason: err instanceof Error ? err.message : "unknown_embedding_error",
        });
        queryEmbedding = null;
        retrievalMode = "keyword_fallback";
      }
    }

    const [vectorCandidates, ftsCandidates] = await Promise.all([
      queryEmbedding && this.embeddingProvider
        ? this.advisoryRepo.searchChunksByVector({
            embedding: queryEmbedding,
            embeddingDimensions: this.embeddingProvider.dimensions,
            embeddingModel: this.embeddingProvider.modelVersion,
            scamCategory: options.scamCategory,
            limit: this.config.candidatePoolSize,
          })
        : Promise.resolve([]),
      this.advisoryRepo.searchChunksByFullText({
        ftsTokens: sanitized.ftsKeywords,
        scamCategory: options.scamCategory,
        limit: this.config.candidatePoolSize,
      }),
    ]);

    const fused = fuseCandidatesWithRrf({
      vectorCandidates,
      ftsCandidates,
      targetLanguage: options.language,
      matchedCategories: sanitized.matchedCategories,
      config: this.config,
    });

    // Deduplicate by canonical document so citations cover distinct verified advisories
    const seenDocuments = new Set<string>();
    const dedupedChunks: RetrievedAdvisoryChunk[] = [];

    for (const item of fused) {
      if (seenDocuments.has(item.candidate.documentId)) {
        continue;
      }

      const passesThreshold =
        retrievalMode === "hybrid"
          ? item.vectorSimilarity >= this.config.minHybridVectorSimilarity ||
            (item.vectorSimilarity >= 0.45 &&
              item.ftsRank !== null &&
              item.rrfScore >= this.config.minHybridRrfScore)
          : item.ftsScore >= this.config.minKeywordFtsScore;

      if (!passesThreshold) {
        continue;
      }

      seenDocuments.add(item.candidate.documentId);
      dedupedChunks.push({
        chunkId: item.candidate.chunkId,
        documentId: item.candidate.documentId,
        externalRef: item.candidate.externalRef,
        sourceCode: item.candidate.sourceCode,
        sourceName: item.candidate.sourceName,
        sourceShortName: item.candidate.sourceShortName,
        documentTitle: item.candidate.documentTitle,
        documentLanguage: item.candidate.documentLanguage,
        scamCategory: item.candidate.scamCategory,
        officialUrl: item.candidate.officialUrl,
        sourceOfficialUrl: item.candidate.sourceOfficialUrl,
        publishedAt: item.candidate.publishedAt ? item.candidate.publishedAt.toISOString() : null,
        lastVerifiedAt: item.candidate.lastVerifiedAt.toISOString(),
        documentSummary: item.candidate.documentSummary ?? null,
        chunkText: item.candidate.chunkText,
        score: Math.round(item.rrfScore * 1_000_000) / 1_000_000,
        vectorSimilarity: Math.round(item.vectorSimilarity * 10_000) / 10_000,
        ftsScore: Math.round(item.ftsScore * 10_000) / 10_000,
      });

      if (dedupedChunks.length >= options.limit) {
        break;
      }
    }

    const topScore = dedupedChunks[0]?.score ?? 0;
    const topVectorSimilarity = dedupedChunks[0]?.vectorSimilarity ?? 0;

    return {
      chunks: dedupedChunks,
      insufficientEvidence: dedupedChunks.length === 0,
      retrievalMode,
      matchedCategories: sanitized.matchedCategories,
      topScore,
      topVectorSimilarity,
    };
  }
}
