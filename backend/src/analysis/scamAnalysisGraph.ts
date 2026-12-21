import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type {
  LlmProvider,
  StructuredAssessmentOutput,
} from "../ai/llmProvider";
import { AppError } from "../middleware/errorHandler";
import type { OcrExtractionResult, OcrSummaryMetadata } from "../ocr/ocrService";
import type {
  KnowledgeRetriever,
  RetrievalResponse,
  RetrievedAdvisoryChunk,
} from "../retrieval/knowledgeRetriever";
import {
  sanitizeScamQuery,
  synthesizeQueryFromUrlSignals,
  type SanitizedScamQuery,
} from "../retrieval/querySanitizer";
import {
  analyzeUrlHeuristics,
  type UrlSummaryMetadata,
} from "../url/urlSecurityAnalyzer";
import type { Logger } from "../utils/logger";
import {
  buildDeterministicAssessment,
  finalizeGroundedResponse,
  type GroundedAnalysisResponse,
} from "./responseGrounding";
import {
  detectLocalScamSignals,
  type LocalSignalDetectionResult,
} from "./scamSignalDetector";

export type AnalysisInputMode = "text" | "screenshot" | "url";

export interface ScamAnalysisWorkflowDeps {
  retriever: KnowledgeRetriever;
  llmProvider: LlmProvider | null;
  logger?: Logger;
  maxSteps?: number;
}

const ScamAnalysisState = Annotation.Root({
  requestId: Annotation<string>,
  inputMode: Annotation<AnalysisInputMode>({
    reducer: (_prev, next) => next,
    default: () => "text",
  }),
  rawText: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => "",
  }),
  rawUrl: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => "",
  }),
  ocrResult: Annotation<OcrExtractionResult | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  resultLanguage: Annotation<"en" | "hi">,
  maxSteps: Annotation<number>,
  stepsExecuted: Annotation<number>({
    reducer: (prev, delta) => prev + delta,
    default: () => 0,
  }),
  sanitized: Annotation<SanitizedScamQuery | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  signalsResult: Annotation<LocalSignalDetectionResult | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  ocrMetadata: Annotation<OcrSummaryMetadata | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  urlMetadata: Annotation<UrlSummaryMetadata | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  isOcrUnreadable: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  isMalformedUrl: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  retrieval: Annotation<RetrievalResponse | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  broadRetryAttempted: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  assessment: Annotation<StructuredAssessmentOutput | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  llmUsed: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  llmErrorReason: Annotation<string | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  analysisMode: Annotation<GroundedAnalysisResponse["meta"]["analysisMode"]>({
    reducer: (_prev, next) => next,
    default: () => "deterministic_rag_fallback",
  }),
  finalResponse: Annotation<GroundedAnalysisResponse | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
});

type WorkflowState = typeof ScamAnalysisState.State;

function hasConfiguredLlm(provider: LlmProvider | null): boolean {
  return Boolean(provider && provider.providerName !== "unconfigured" && provider.modelName !== "unconfigured");
}

function buildUrlLanguageFromText(urlResultLanguage: "en" | "hi"): "en" | "hi" {
  return urlResultLanguage;
}

export function createScamAnalysisWorkflow(
  deps: ScamAnalysisWorkflowDeps,
  options?: { abortSignal?: AbortSignal; startedAtMs?: number },
) {
  const maxSteps = Math.max(4, deps.maxSteps ?? 8);
  const abortSignal = options?.abortSignal;
  const startedAtMs = options?.startedAtMs ?? Date.now();

  const preprocessNode = async (state: WorkflowState) => {
    if (state.inputMode === "url") {
      const urlAnalysis = analyzeUrlHeuristics(state.rawUrl);
      const hasInvisibleOrControl = /[\u200B-\u200D\uFEFF\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(
        state.rawUrl,
      );

      const sanitized = synthesizeQueryFromUrlSignals({
        signalCodes: urlAnalysis.signals.map((s) => s.code),
        categoryHint: urlAnalysis.primaryCategory,
        hasInvisibleOrControlChars: hasInvisibleOrControl,
      });

      const isMalformedUrl =
        !urlAnalysis.validSyntax && urlAnalysis.signals.length === 0;

      const signalsResult: LocalSignalDetectionResult = {
        inputLanguage: buildUrlLanguageFromText(state.resultLanguage),
        sanitizedSnippet: urlAnalysis.sanitizedSnippet,
        signals: urlAnalysis.signals,
        signalSummaries: urlAnalysis.signalSummaries,
        primaryCategory: urlAnalysis.primaryCategory,
        minimumRiskFloor: urlAnalysis.minimumRiskFloor,
        requiresKnowledgeLookup: urlAnalysis.requiresKnowledgeLookup,
      };

      return {
        stepsExecuted: 1,
        sanitized,
        signalsResult,
        urlMetadata: urlAnalysis.urlSummary,
        isMalformedUrl,
      };
    }

    if (state.inputMode === "screenshot") {
      const ocr = state.ocrResult;
      if (!ocr || ocr.summary.qualityStatus === "empty_or_unreadable" || ocr.extractedText.length < 10) {
        const emptySignals = detectLocalScamSignals("");
        emptySignals.sanitizedSnippet =
          state.resultLanguage === "hi"
            ? "[स्क्रीनशॉट: पठनीय पाठ नहीं मिला]"
            : "[Screenshot: no readable text extracted]";
        emptySignals.minimumRiskFloor = "insufficient";

        return {
          stepsExecuted: 1,
          sanitized: {
            sanitizedQuery: "",
            ftsKeywords: [],
            matchedCategories: [],
            detectedSignals: ["ocr_unreadable_image"],
            embeddingAllowed: false,
            sanitizationGuaranteed: true,
          } satisfies SanitizedScamQuery,
          signalsResult: emptySignals,
          ocrMetadata: ocr?.summary ?? null,
          isOcrUnreadable: true,
        };
      }

      const sanitized = sanitizeScamQuery({
        text: ocr.extractedText,
        mode: "text",
      });
      const signalsResult = detectLocalScamSignals(ocr.extractedText);

      const fraudSignalCount = signalsResult.signals.length;
      if (fraudSignalCount === 0 && signalsResult.isPaymentNotificationClaim) {
        signalsResult.minimumRiskFloor = "insufficient";
      }

      if (ocr.summary.qualityStatus === "low_confidence") {
        signalsResult.signals.push({
          id: "ocr-low-confidence-notice",
          code: "ocr_low_confidence_notice",
          severity: "medium",
          icon: "error",
          category: null,
          title: {
            en: "Screenshot text had low OCR clarity",
            hi: "स्क्रीनशॉट का पाठ कम स्पष्टता (Low OCR) के साथ पढ़ा गया",
          },
          description: {
            en: `Image text confidence was ${ocr.summary.confidence}%. Re-verify details carefully or paste the original text.`,
            hi: `चित्र पाठ की स्पष्टता ${ocr.summary.confidence}% थी। कृपया मूल संदेश दोबारा जांचें।`,
          },
          descriptor: "Low-confidence OCR extraction from blurry or noisy screenshot.",
        });
        signalsResult.signalSummaries.push({
          code: "ocr_low_confidence_notice",
          severity: "medium",
          category: null,
          descriptor: "Low-confidence OCR extraction from blurry or noisy screenshot.",
        });
        if (signalsResult.minimumRiskFloor === "none") {
          signalsResult.minimumRiskFloor = "insufficient";
        }
      }

      const insufficientLowConfidence =
        ocr.summary.qualityStatus === "low_confidence" && fraudSignalCount === 0;

      return {
        stepsExecuted: 1,
        sanitized,
        signalsResult,
        ocrMetadata: ocr.summary,
        isOcrUnreadable: insufficientLowConfidence,
      };
    }

    // Standard text mode
    const sanitized = sanitizeScamQuery({
      text: state.rawText,
      mode: "text",
    });
    const signalsResult = detectLocalScamSignals(state.rawText);
    if (signalsResult.signals.length === 0 && signalsResult.isPaymentNotificationClaim) {
      signalsResult.minimumRiskFloor = "insufficient";
    }

    return {
      stepsExecuted: 1,
      sanitized,
      signalsResult,
    };
  };

  const retrieveNarrowNode = async (state: WorkflowState) => {
    const signals = state.signalsResult!;
    const sanitized = state.sanitized!;
    const retrievalText =
      state.inputMode === "url"
        ? sanitized.sanitizedQuery || sanitized.ftsKeywords.join(" ")
        : state.inputMode === "screenshot"
          ? state.ocrResult?.extractedText ?? state.rawText
          : state.rawText;

    const retrieval = await deps.retriever.retrieve(retrievalText, {
      language:
        signals.inputLanguage === "hi"
          ? "hi"
          : signals.inputLanguage === "hinglish"
            ? "hinglish"
            : state.resultLanguage,
      limit: 4,
      scamCategory: signals.primaryCategory ?? undefined,
      mode: state.inputMode === "url" ? "url" : "text",
      preSanitized: state.inputMode === "url" ? sanitized : undefined,
      signal: abortSignal,
    });

    return {
      stepsExecuted: 1,
      retrieval,
    };
  };

  const retrieveBroadNode = async (state: WorkflowState) => {
    const signals = state.signalsResult!;
    const sanitized = state.sanitized!;
    const retrievalText =
      state.inputMode === "url"
        ? sanitized.sanitizedQuery || sanitized.ftsKeywords.join(" ")
        : state.inputMode === "screenshot"
          ? state.ocrResult?.extractedText ?? state.rawText
          : state.rawText;

    const retrieval = await deps.retriever.retrieve(retrievalText, {
      language:
        signals.inputLanguage === "hi"
          ? "hi"
          : signals.inputLanguage === "hinglish"
            ? "hinglish"
            : state.resultLanguage,
      limit: 4,
      mode: state.inputMode === "url" ? "url" : "text",
      preSanitized: state.inputMode === "url" ? sanitized : undefined,
      signal: abortSignal,
    });

    return {
      stepsExecuted: 1,
      retrieval,
      broadRetryAttempted: true,
    };
  };

  const llmAssessNode = async (state: WorkflowState) => {
    const signals = state.signalsResult!;
    const sanitized = state.sanitized!;
    const retrievedChunks: readonly RetrievedAdvisoryChunk[] = state.retrieval?.chunks ?? [];

    try {
      const sanitizedDescriptors = sanitized.sanitizedQuery
        ? sanitized.sanitizedQuery.split(" | ").filter(Boolean)
        : signals.signalSummaries.map((s) => s.descriptor);

      const output = await deps.llmProvider!.generateStructuredAssessment({
        inputMode: state.inputMode,
        sanitizedDescriptors,
        detectedSignals: signals.signalSummaries,
        candidateCategory: signals.primaryCategory,
        minimumRiskFloor: signals.minimumRiskFloor,
        retrievedAdvisories: retrievedChunks,
        inputLanguage: signals.inputLanguage,
        resultLanguage: state.resultLanguage,
        ...(state.ocrMetadata
          ? {
              ocrSummary: {
                confidence: state.ocrMetadata.confidence,
                qualityStatus: state.ocrMetadata.qualityStatus,
                detectedScripts: state.ocrMetadata.detectedScripts,
              },
            }
          : {}),
        ...(state.urlMetadata
          ? {
              urlSummary: {
                scheme: state.urlMetadata.scheme,
                usesHttps: state.urlMetadata.usesHttps,
                hasEmbeddedCredentials: state.urlMetadata.hasEmbeddedCredentials,
                hasIpHost: state.urlMetadata.hasIpHost,
                hasPunycodeOrHomograph: state.urlMetadata.hasPunycodeOrHomograph,
                isShortener: state.urlMetadata.isShortener,
                publicSuffix: state.urlMetadata.publicSuffix,
              },
            }
          : {}),
        signal: abortSignal,
      });

      return {
        stepsExecuted: 1,
        assessment: output,
        llmUsed: true,
        llmErrorReason: null,
        analysisMode: "agentic_llm_rag" as const,
      };
    } catch (err) {
      if (abortSignal?.aborted || (err instanceof AppError && err.code === "LLM_ABORTED")) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : "llm_provider_error";
      deps.logger?.warn("agentic_llm_fallback_triggered", {
        requestId: state.requestId,
        inputMode: state.inputMode,
        reason,
      });
      return {
        stepsExecuted: 1,
        assessment: null,
        llmUsed: false,
        llmErrorReason: reason,
      };
    }
  };

  const deterministicFallbackNode = async (state: WorkflowState) => {
    const assessment = buildDeterministicAssessment({
      signalsResult: state.signalsResult!,
      retrievedChunks: state.retrieval?.chunks ?? [],
      resultLanguage: state.resultLanguage,
      inputMode: state.inputMode,
      ocrSummary: state.ocrMetadata ?? undefined,
    });
    return {
      stepsExecuted: 1,
      assessment,
      llmUsed: false,
      analysisMode: "deterministic_rag_fallback" as const,
    };
  };

  const benignOrInsufficientNode = async (state: WorkflowState) => {
    const assessment = buildDeterministicAssessment({
      signalsResult: state.signalsResult!,
      retrievedChunks: [],
      resultLanguage: state.resultLanguage,
      inputMode: state.inputMode,
      ocrSummary: state.ocrMetadata ?? undefined,
    });
    return {
      stepsExecuted: 1,
      assessment,
      llmUsed: false,
      analysisMode: "early_exit_no_signals" as const,
    };
  };

  const unreadableOcrNode = async (state: WorkflowState) => {
    const assessment = buildDeterministicAssessment({
      signalsResult: state.signalsResult!,
      retrievedChunks: [],
      resultLanguage: state.resultLanguage,
      inputMode: "screenshot",
      unreadableOcr: true,
      ocrSummary: state.ocrMetadata ?? undefined,
    });
    return {
      stepsExecuted: 1,
      assessment,
      llmUsed: false,
      analysisMode: "insufficient_ocr_text" as const,
    };
  };

  const malformedUrlNode = async (state: WorkflowState) => {
    const assessment = buildDeterministicAssessment({
      signalsResult: state.signalsResult!,
      retrievedChunks: [],
      resultLanguage: state.resultLanguage,
      inputMode: "url",
      malformedUrl: true,
    });
    return {
      stepsExecuted: 1,
      assessment,
      llmUsed: false,
      analysisMode: "malformed_url" as const,
    };
  };

  const failClosedNode = async (state: WorkflowState) => {
    const signals = state.signalsResult ?? detectLocalScamSignals("");
    const assessment = buildDeterministicAssessment({
      signalsResult: signals,
      retrievedChunks: [],
      resultLanguage: state.resultLanguage,
      inputMode: state.inputMode,
      blockedByPrivacy: true,
    });
    return {
      stepsExecuted: 1,
      assessment,
      llmUsed: false,
      analysisMode: "fail_closed_privacy_block" as const,
    };
  };

  const finalizeNode = async (state: WorkflowState) => {
    const signalsResult = state.signalsResult!;
    const retrieval = state.retrieval;
    const chunks = retrieval?.chunks ?? [];
    const latencyMs = Math.max(0, Date.now() - startedAtMs);

    const fallbackAssessment =
      state.assessment ??
      buildDeterministicAssessment({
        signalsResult,
        retrievedChunks: chunks,
        resultLanguage: state.resultLanguage,
        inputMode: state.inputMode,
        ocrSummary: state.ocrMetadata ?? undefined,
      });

    const finalResponse = finalizeGroundedResponse({
      requestId: state.requestId,
      inputMode: state.inputMode,
      resultLanguage: state.resultLanguage,
      signalsResult,
      retrievedChunks: chunks,
      assessment: fallbackAssessment,
      insufficientEvidence: retrieval ? retrieval.insufficientEvidence : true,
      analysisMode: state.analysisMode,
      retrievalMode:
        retrieval?.retrievalMode ??
        (state.analysisMode === "fail_closed_privacy_block"
          ? "blocked_fail_closed"
          : "insufficient_no_signals"),
      stepsExecuted: state.stepsExecuted + 1,
      latencyMs,
      llmUsed: state.llmUsed,
      modelName: state.llmUsed && deps.llmProvider ? deps.llmProvider.modelName : null,
      ocrMetadata: state.ocrMetadata ?? undefined,
      urlMetadata: state.urlMetadata ?? undefined,
    });

    return {
      stepsExecuted: 1,
      finalResponse,
    };
  };

  const routeAfterPreprocess = (state: WorkflowState): string => {
    if (!state.sanitized?.sanitizationGuaranteed) {
      return "failClosed";
    }
    if (state.isOcrUnreadable) {
      return "unreadableOcr";
    }
    if (state.isMalformedUrl) {
      return "malformedUrl";
    }
    if (!state.signalsResult?.requiresKnowledgeLookup) {
      return "benignOrInsufficient";
    }
    if (!state.sanitized.embeddingAllowed && state.sanitized.ftsKeywords.length === 0) {
      return hasConfiguredLlm(deps.llmProvider) && !abortSignal?.aborted
        ? "llmAssess"
        : "deterministicFallback";
    }
    return "retrieveNarrow";
  };

  const routeAfterNarrowRetrieval = (state: WorkflowState): string => {
    if (state.stepsExecuted >= state.maxSteps - 2) {
      return "deterministicFallback";
    }
    if (
      state.retrieval?.insufficientEvidence &&
      state.signalsResult?.primaryCategory &&
      !state.broadRetryAttempted
    ) {
      return "retrieveBroad";
    }
    if (hasConfiguredLlm(deps.llmProvider) && !abortSignal?.aborted) {
      return "llmAssess";
    }
    return "deterministicFallback";
  };

  const routeAfterBroadRetrieval = (state: WorkflowState): string => {
    if (state.stepsExecuted >= state.maxSteps - 2) {
      return "deterministicFallback";
    }
    if (hasConfiguredLlm(deps.llmProvider) && !abortSignal?.aborted) {
      return "llmAssess";
    }
    return "deterministicFallback";
  };

  const routeAfterLlm = (state: WorkflowState): string => {
    return state.assessment ? "finalize" : "deterministicFallback";
  };

  const workflow = new StateGraph(ScamAnalysisState)
    .addNode("preprocess", preprocessNode)
    .addNode("retrieveNarrow", retrieveNarrowNode)
    .addNode("retrieveBroad", retrieveBroadNode)
    .addNode("llmAssess", llmAssessNode)
    .addNode("deterministicFallback", deterministicFallbackNode)
    .addNode("benignOrInsufficient", benignOrInsufficientNode)
    .addNode("unreadableOcr", unreadableOcrNode)
    .addNode("malformedUrl", malformedUrlNode)
    .addNode("failClosed", failClosedNode)
    .addNode("finalize", finalizeNode)
    .addEdge(START, "preprocess")
    .addConditionalEdges("preprocess", routeAfterPreprocess, [
      "failClosed",
      "unreadableOcr",
      "malformedUrl",
      "benignOrInsufficient",
      "retrieveNarrow",
      "llmAssess",
      "deterministicFallback",
    ])
    .addConditionalEdges("retrieveNarrow", routeAfterNarrowRetrieval, [
      "retrieveBroad",
      "llmAssess",
      "deterministicFallback",
    ])
    .addConditionalEdges("retrieveBroad", routeAfterBroadRetrieval, [
      "llmAssess",
      "deterministicFallback",
    ])
    .addConditionalEdges("llmAssess", routeAfterLlm, ["finalize", "deterministicFallback"])
    .addEdge("deterministicFallback", "finalize")
    .addEdge("benignOrInsufficient", "finalize")
    .addEdge("unreadableOcr", "finalize")
    .addEdge("malformedUrl", "finalize")
    .addEdge("failClosed", "finalize")
    .addEdge("finalize", END);

  return {
    graph: workflow.compile(),
    maxSteps,
  };
}

export async function invokeScamAnalysisWorkflow(
  deps: ScamAnalysisWorkflowDeps,
  input: {
    requestId: string;
    inputMode?: AnalysisInputMode;
    rawText?: string;
    rawUrl?: string;
    ocrResult?: OcrExtractionResult;
    resultLanguage: "en" | "hi";
    signal?: AbortSignal;
  },
): Promise<GroundedAnalysisResponse> {
  const startedAtMs = Date.now();
  const { graph, maxSteps } = createScamAnalysisWorkflow(deps, {
    abortSignal: input.signal,
    startedAtMs,
  });

  const finalState = await graph.invoke(
    {
      requestId: input.requestId,
      inputMode: input.inputMode ?? "text",
      rawText: input.rawText ?? "",
      rawUrl: input.rawUrl ?? "",
      ocrResult: input.ocrResult ?? null,
      resultLanguage: input.resultLanguage,
      maxSteps,
    },
    {
      recursionLimit: maxSteps + 4,
      signal: input.signal,
    },
  );

  if (!finalState.finalResponse) {
    throw new Error("Agentic analysis graph completed without producing a final response.");
  }
  return finalState.finalResponse;
}
