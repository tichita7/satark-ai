import type { LlmProvider } from "../ai/llmProvider";
import type { AnalysisMetadataRepository } from "../repositories/analysisMetadataRepository";
import type { KnowledgeRetriever } from "../retrieval/knowledgeRetriever";
import { AppError } from "../middleware/errorHandler";

export interface AnalysisOrchestrationRequest {
  requestId: string;
  mode: "text" | "screenshot" | "url";
  inputLanguage: "en" | "hi" | "hinglish" | "unknown";
  resultLanguage: "en" | "hi";
}

export interface AnalysisOrchestrator {
  analyze(request: AnalysisOrchestrationRequest): Promise<never>;
}

export class DefaultAnalysisOrchestrator implements AnalysisOrchestrator {
  constructor(
    private readonly retriever: KnowledgeRetriever,
    private readonly llmProvider: LlmProvider,
    private readonly metadataRepository: AnalysisMetadataRepository,
  ) {}

  async analyze(): Promise<never> {
    // Keep dependencies wired cleanly for Phase 3B without executing live AI calls yet.
    void this.retriever;
    void this.llmProvider;
    void this.metadataRepository;

    throw new AppError(
      "Live scam analysis orchestration is not enabled yet.",
      501,
      "ANALYSIS_NOT_ENABLED",
    );
  }
}
