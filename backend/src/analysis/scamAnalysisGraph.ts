import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { AppError } from "../middleware/errorHandler";
import type {
  LlmProvider,
  StructuredAssessmentOutput,
} from "../ai/llmProvider";
import type {
  KnowledgeRetriever,
  RetrievalResponse,
  RetrievedAdvisoryChunk,
} from "../retrieval/knowledgeRetriever";
import { sanitizeScamQuery, type SanitizedScamQuery } from "../retrieval/querySanitizer";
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

export interface ScamAnalysisWorkflowDeps {
  retriever: KnowledgeRetriever;
  llmProvider: LlmProvider | null;
  logger?: Logger;
  maxSteps?: number;
}

const ScamAnalysisState = Annotation.Root({
  requestId: Annotation<string>,
  rawText: Annotation<string>,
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

export function createScamAnalysisWorkflow(
  deps: ScamAnalysisWorkflowDeps,
  options?: { abortSignal?: AbortSignal; startedAtMs?: number },
) {
  const maxSteps = Math.max(4, deps.maxSteps ?? 8);
  const abortSignal = options?.abortSignal;
  const startedAtMs = options?.startedAtMs ?? Date.now();

  const preprocessNode = async (state: WorkflowState) => {
    const sanitized = sanitizeScamQuery({
      text: state.rawText,
      mode: "text",
    });
    const signalsResult = detectLocalScamSignals(state.rawText);

    return {
      stepsExecuted: 1,
      sanitized,
      signalsResult,
    };
  };

  const retrieveNarrowNode = async (state: WorkflowState) => {
    const signals = state.signalsResult!;
    const retrieval = await deps.retriever.retrieve(state.rawText, {
      language:
        signals.inputLanguage === "hi"
          ? "hi"
          : signals.inputLanguage === "hinglish"
            ? "hinglish"
            : state.resultLanguage,
      limit: 4,
      scamCategory: signals.primaryCategory ?? undefined,
      mode: "text",
      signal: abortSignal,
    });

    return {
      stepsExecuted: 1,
      retrieval,
    };
  };

  const retrieveBroadNode = async (state: WorkflowState) => {
    const signals = state.signalsResult!;
    const retrieval = await deps.retriever.retrieve(state.rawText, {
      language:
        signals.inputLanguage === "hi"
          ? "hi"
          : signals.inputLanguage === "hinglish"
            ? "hinglish"
            : state.resultLanguage,
      limit: 4,
      mode: "text",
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
        sanitizedDescriptors,
        detectedSignals: signals.signalSummaries,
        candidateCategory: signals.primaryCategory,
        minimumRiskFloor: signals.minimumRiskFloor,
        retrievedAdvisories: retrievedChunks,
        inputLanguage: signals.inputLanguage,
        resultLanguage: state.resultLanguage,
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
    });
    return {
      stepsExecuted: 1,
      assessment,
      llmUsed: false,
      analysisMode: "early_exit_no_signals" as const,
    };
  };

  const failClosedNode = async (state: WorkflowState) => {
    const signals = state.signalsResult ?? detectLocalScamSignals("");
    const assessment = buildDeterministicAssessment({
      signalsResult: signals,
      retrievedChunks: [],
      resultLanguage: state.resultLanguage,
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
      });

    const finalResponse = finalizeGroundedResponse({
      requestId: state.requestId,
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
    if (!state.signalsResult?.requiresKnowledgeLookup) {
      return "benignOrInsufficient";
    }
    if (!state.sanitized.embeddingAllowed) {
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
    .addNode("failClosed", failClosedNode)
    .addNode("finalize", finalizeNode)
    .addEdge(START, "preprocess")
    .addConditionalEdges("preprocess", routeAfterPreprocess, [
      "failClosed",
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
    rawText: string;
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
      rawText: input.rawText,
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
