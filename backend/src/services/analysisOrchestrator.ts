import type { LlmProvider } from "../ai/llmProvider";
import { invokeScamAnalysisWorkflow } from "../analysis/scamAnalysisGraph";
import type { GroundedAnalysisResponse } from "../analysis/responseGrounding";
import { AppError } from "../middleware/errorHandler";
import type { AnalysisMetadataRepository } from "../repositories/analysisMetadataRepository";
import type { KnowledgeRetriever } from "../retrieval/knowledgeRetriever";
import type { Logger } from "../utils/logger";

export interface TextAnalysisOrchestrationRequest {
  requestId: string;
  textContent: string;
  resultLanguage: "en" | "hi";
  signal?: AbortSignal;
}

export interface AnalysisOrchestratorOptions {
  maxConcurrent?: number;
  overallTimeoutMs?: number;
  logger?: Logger;
  persistMetadata?: boolean;
}

export interface AnalysisOrchestrator {
  analyzeText(request: TextAnalysisOrchestrationRequest): Promise<GroundedAnalysisResponse>;
  getInFlightCount(): number;
}

export class DefaultAnalysisOrchestrator implements AnalysisOrchestrator {
  private readonly maxConcurrent: number;
  private readonly overallTimeoutMs: number;
  private readonly logger?: Logger;
  private readonly persistMetadata: boolean;
  private inFlight = 0;

  constructor(
    private readonly retriever: KnowledgeRetriever,
    private readonly llmProvider: LlmProvider | null,
    private readonly metadataRepository: AnalysisMetadataRepository | null,
    options: AnalysisOrchestratorOptions = {},
  ) {
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 3);
    this.overallTimeoutMs = Math.max(1000, options.overallTimeoutMs ?? 25_000);
    this.logger = options.logger;
    this.persistMetadata = options.persistMetadata ?? true;
  }

  getInFlightCount(): number {
    return this.inFlight;
  }

  async analyzeText(
    request: TextAnalysisOrchestrationRequest,
  ): Promise<GroundedAnalysisResponse> {
    if (this.inFlight >= this.maxConcurrent) {
      throw new AppError(
        "Analysis engine is currently handling maximum concurrent requests. Please try again shortly.",
        503,
        "ANALYSIS_BUSY",
      );
    }

    this.inFlight += 1;
    const timeoutSignal = AbortSignal.timeout(this.overallTimeoutMs);
    const combinedSignal = request.signal
      ? AbortSignal.any([request.signal, timeoutSignal])
      : timeoutSignal;

    try {
      const result = await invokeScamAnalysisWorkflow(
        {
          retriever: this.retriever,
          llmProvider: this.llmProvider,
          logger: this.logger,
        },
        {
          requestId: request.requestId,
          rawText: request.textContent,
          resultLanguage: request.resultLanguage,
          signal: combinedSignal,
        },
      );

      if (this.persistMetadata && this.metadataRepository) {
        try {
          await this.metadataRepository.record({
            requestId: request.requestId,
            inputMode: "text",
            inputLanguage: result.inputLanguage,
            resultLanguage: result.resultLanguage,
            riskLevel: result.riskLevel,
            scamCategory: result.scamCategory,
            advisoryMatchCount: result.advisories.length,
            latencyMs: result.meta.latencyMs,
            isGuest: true,
          });
        } catch (metaErr) {
          this.logger?.warn("analysis_metadata_persist_failed", {
            requestId: request.requestId,
            error: metaErr instanceof Error ? metaErr.message : "unknown_metadata_error",
          });
        }
      }

      return result;
    } catch (err) {
      if (timeoutSignal.aborted && !request.signal?.aborted) {
        throw new AppError("Analysis request exceeded overall processing deadline.", 504, "ANALYSIS_TIMEOUT");
      }
      if (request.signal?.aborted) {
        throw new AppError("Client cancelled the analysis request.", 499, "REQUEST_CANCELLED");
      }
      throw err;
    } finally {
      this.inFlight = Math.max(0, this.inFlight - 1);
    }
  }
}
