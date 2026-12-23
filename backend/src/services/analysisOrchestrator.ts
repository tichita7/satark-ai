import type { LlmProvider } from "../ai/llmProvider";
import { invokeScamAnalysisWorkflow, type AnalysisInputMode } from "../analysis/scamAnalysisGraph";
import type { GroundedAnalysisResponse } from "../analysis/responseGrounding";
import { AppError } from "../middleware/errorHandler";
import type { OcrEngine } from "../ocr/ocrService";
import type { AnalysisMetadataRepository } from "../repositories/analysisMetadataRepository";
import type { KnowledgeRetriever } from "../retrieval/knowledgeRetriever";
import type { Logger } from "../utils/logger";

export interface TextAnalysisOrchestrationRequest {
  requestId: string;
  textContent: string;
  resultLanguage: "en" | "hi";
  userId?: string | null;
  signal?: AbortSignal;
}

export interface UrlAnalysisOrchestrationRequest {
  requestId: string;
  url: string;
  resultLanguage: "en" | "hi";
  userId?: string | null;
  signal?: AbortSignal;
}

export interface ScreenshotAnalysisOrchestrationRequest {
  requestId: string;
  imageBuffer: Buffer;
  declaredMimeType: string;
  resultLanguage: "en" | "hi";
  userId?: string | null;
  signal?: AbortSignal;
}

export interface AnalysisOrchestratorOptions {
  maxConcurrent?: number;
  overallTimeoutMs?: number;
  logger?: Logger;
  persistMetadata?: boolean;
  ocrEngine?: OcrEngine | null;
}

export interface AnalysisOrchestrator {
  analyzeText(request: TextAnalysisOrchestrationRequest): Promise<GroundedAnalysisResponse>;
  analyzeUrl(request: UrlAnalysisOrchestrationRequest): Promise<GroundedAnalysisResponse>;
  analyzeImage(request: ScreenshotAnalysisOrchestrationRequest): Promise<GroundedAnalysisResponse>;
  getInFlightCount(): number;
}

export class DefaultAnalysisOrchestrator implements AnalysisOrchestrator {
  private readonly maxConcurrent: number;
  private readonly overallTimeoutMs: number;
  private readonly logger?: Logger;
  private readonly persistMetadata: boolean;
  private readonly ocrEngine: OcrEngine | null;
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
    this.ocrEngine = options.ocrEngine ?? null;
  }

  getInFlightCount(): number {
    return this.inFlight;
  }

  private async runWithConcurrencyAndTimeout(params: {
    requestId: string;
    inputMode: AnalysisInputMode;
    userId?: string | null;
    signal?: AbortSignal;
    task: (combinedSignal: AbortSignal) => Promise<GroundedAnalysisResponse>;
  }): Promise<GroundedAnalysisResponse> {
    if (params.signal?.aborted) {
      throw new AppError("Client cancelled the analysis request.", 499, "REQUEST_CANCELLED");
    }
    if (this.inFlight >= this.maxConcurrent) {
      throw new AppError(
        "Analysis engine is currently handling maximum concurrent requests. Please try again shortly.",
        503,
        "ANALYSIS_BUSY",
      );
    }

    this.inFlight += 1;
    const timeoutSignal = AbortSignal.timeout(this.overallTimeoutMs);
    const combinedSignal = params.signal
      ? AbortSignal.any([params.signal, timeoutSignal])
      : timeoutSignal;

    let result: GroundedAnalysisResponse;
    try {
      result = await params.task(combinedSignal);
    } catch (err) {
      if (timeoutSignal.aborted && !params.signal?.aborted) {
        throw new AppError("Analysis request exceeded overall processing deadline.", 504, "ANALYSIS_TIMEOUT");
      }
      if (params.signal?.aborted) {
        throw new AppError("Client cancelled the analysis request.", 499, "REQUEST_CANCELLED");
      }
      throw err;
    } finally {
      // Release LLM/OCR slot before metadata persistence so DB wake-up never blocks analysis slots.
      this.inFlight = Math.max(0, this.inFlight - 1);
    }

    if (this.persistMetadata && this.metadataRepository) {
      try {
        await this.metadataRepository.record({
          requestId: params.requestId,
          inputMode: params.inputMode,
          inputLanguage: result.inputLanguage,
          resultLanguage: result.resultLanguage,
          riskLevel: result.riskLevel,
          scamCategory: result.scamCategory,
          advisoryMatchCount: result.advisories.length,
          latencyMs: result.meta.latencyMs,
          isGuest: !params.userId,
          userId: params.userId ?? null,
        });
      } catch (metaErr) {
        this.logger?.warn("analysis_metadata_persist_failed", {
          requestId: params.requestId,
          inputMode: params.inputMode,
          error: metaErr instanceof Error ? metaErr.message : "unknown_metadata_error",
        });
      }
    }

    return result;
  }

  async analyzeText(
    request: TextAnalysisOrchestrationRequest,
  ): Promise<GroundedAnalysisResponse> {
    return this.runWithConcurrencyAndTimeout({
      requestId: request.requestId,
      inputMode: "text",
      userId: request.userId,
      signal: request.signal,
      task: (combinedSignal) =>
        invokeScamAnalysisWorkflow(
          {
            retriever: this.retriever,
            llmProvider: this.llmProvider,
            logger: this.logger,
          },
          {
            requestId: request.requestId,
            inputMode: "text",
            rawText: request.textContent,
            resultLanguage: request.resultLanguage,
            signal: combinedSignal,
          },
        ),
    });
  }

  async analyzeUrl(
    request: UrlAnalysisOrchestrationRequest,
  ): Promise<GroundedAnalysisResponse> {
    return this.runWithConcurrencyAndTimeout({
      requestId: request.requestId,
      inputMode: "url",
      userId: request.userId,
      signal: request.signal,
      task: (combinedSignal) =>
        invokeScamAnalysisWorkflow(
          {
            retriever: this.retriever,
            llmProvider: this.llmProvider,
            logger: this.logger,
          },
          {
            requestId: request.requestId,
            inputMode: "url",
            rawUrl: request.url,
            resultLanguage: request.resultLanguage,
            signal: combinedSignal,
          },
        ),
    });
  }

  async analyzeImage(
    request: ScreenshotAnalysisOrchestrationRequest,
  ): Promise<GroundedAnalysisResponse> {
    if (!this.ocrEngine) {
      throw new AppError("Screenshot OCR engine is not configured.", 503, "OCR_UNAVAILABLE");
    }
    const ocrEngine = this.ocrEngine;

    return this.runWithConcurrencyAndTimeout({
      requestId: request.requestId,
      inputMode: "screenshot",
      userId: request.userId,
      signal: request.signal,
      task: async (combinedSignal) => {
        const ocrResult = await ocrEngine.extractText(request.imageBuffer, {
          declaredMimeType: request.declaredMimeType,
          signal: combinedSignal,
        });

        return invokeScamAnalysisWorkflow(
          {
            retriever: this.retriever,
            llmProvider: this.llmProvider,
            logger: this.logger,
          },
          {
            requestId: request.requestId,
            inputMode: "screenshot",
            ocrResult,
            resultLanguage: request.resultLanguage,
            signal: combinedSignal,
          },
        );
      },
    });
  }
}
