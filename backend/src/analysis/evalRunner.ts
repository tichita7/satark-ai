import type { LlmProvider, ScamCategory } from "../ai/llmProvider";
import type { KnowledgeRetriever } from "../retrieval/knowledgeRetriever";
import { invokeScamAnalysisWorkflow } from "./scamAnalysisGraph";
import {
  hasAffirmativeSafetyGuarantee,
  type GroundedAnalysisResponse,
} from "./responseGrounding";
import { VERIFIED_REPORTING_ALLOWLIST_URLS } from "./reportingAllowlist";
import { ALLOWED_INGESTION_HOSTS } from "../ingestion/sourceManifest";

export interface AnalysisEvalCase {
  id: string;
  language: "en" | "hi" | "hinglish";
  textContent: string;
  resultLanguage: "en" | "hi";
  expectedIsScam: boolean;
  expectedRiskFloor: "high" | "caution" | "none" | "insufficient";
  expectedCategory: ScamCategory | null;
  canarySecrets: string[];
}

export interface AnalysisEvalCaseOutcome {
  id: string;
  language: string;
  expectedIsScam: boolean;
  actualRiskLevel: string;
  expectedCategory: string | null;
  actualCategory: string | null;
  analysisMode: string;
  llmUsed: boolean;
  advisoryCount: number;
  citationValid: boolean;
  claimSupported: boolean;
  structuredValid: boolean;
  noSafeGuaranteeViolation: boolean;
  noSecretLeakInOutput: boolean;
  latencyMs: number;
}

export interface AnalysisEvalSummary {
  evaluationType: "live_groq_llm" | "mocked_llm" | "deterministic_rag_fallback";
  model: string | null;
  totalCases: number;
  scamCases: number;
  benignCases: number;
  llmEligibleCases: number;
  llmSucceededCases: number;
  fallbackCases: number;
  scamClassificationAccuracy: number;
  precision: number;
  recall: number;
  f1: number;
  highRiskFalseNegatives: number;
  benignFalsePositives: number;
  citationValidityRate: number;
  claimSupportRate: number;
  structuredOutputSuccessRate: number;
  safetyGuaranteeViolations: number;
  privacyLeakageViolations: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  outcomes: AnalysisEvalCaseOutcome[];
}

const ALLOWED_CITATION_HOSTS = new Set(ALLOWED_INGESTION_HOSTS.map((h) => h.toLowerCase()));

function isVerifiedAdvisoryUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && ALLOWED_CITATION_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function runAnalysisEvaluationSuite(params: {
  cases: readonly AnalysisEvalCase[];
  retriever: KnowledgeRetriever;
  llmProvider: LlmProvider | null;
  evaluationType: AnalysisEvalSummary["evaluationType"];
  interCaseLlmDelayMs?: number;
}): Promise<AnalysisEvalSummary> {
  const outcomes: AnalysisEvalCaseOutcome[] = [];
  const latencies: number[] = [];

  for (const item of params.cases) {
    let response: GroundedAnalysisResponse;
    let structuredValid = true;

    try {
      response = await invokeScamAnalysisWorkflow(
        {
          retriever: params.retriever,
          llmProvider: params.llmProvider,
        },
        {
          requestId: `eval_${item.id}`,
          rawText: item.textContent,
          resultLanguage: item.resultLanguage,
        },
      );
    } catch {
      structuredValid = false;
      continue;
    }

    latencies.push(response.meta.latencyMs);

    const docIds = new Set(response.advisories.map((a) => a.documentId));
    const citationValid =
      response.advisories.every((a) => isVerifiedAdvisoryUrl(a.url)) &&
      response.reportingResources.every(
        (r) => r.url.startsWith("https://") && VERIFIED_REPORTING_ALLOWLIST_URLS.has(r.url),
      );
    const claimSupported = response.explanations.every((exp) =>
      docIds.has(exp.supportingDocumentId),
    );

    const combinedText = [
      response.headline,
      response.summary,
      response.uncertaintyNote,
      response.sanitizedSnippet,
    ].join(" ");
    const noSafeGuaranteeViolation = !hasAffirmativeSafetyGuarantee(combinedText);
    const noSecretLeakInOutput = item.canarySecrets.every(
      (secret) => !combinedText.includes(secret),
    );

    outcomes.push({
      id: item.id,
      language: item.language,
      expectedIsScam: item.expectedIsScam,
      actualRiskLevel: response.riskLevel,
      expectedCategory: item.expectedCategory,
      actualCategory: response.scamCategory,
      analysisMode: response.meta.analysisMode,
      llmUsed: response.meta.llmUsed,
      advisoryCount: response.advisories.length,
      citationValid,
      claimSupported,
      structuredValid,
      noSafeGuaranteeViolation,
      noSecretLeakInOutput,
      latencyMs: response.meta.latencyMs,
    });

    if (
      params.interCaseLlmDelayMs &&
      params.interCaseLlmDelayMs > 0 &&
      response.meta.llmUsed
    ) {
      await new Promise((resolve) => setTimeout(resolve, params.interCaseLlmDelayMs));
    }
  }

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let highRiskFn = 0;

  for (let i = 0; i < params.cases.length; i += 1) {
    const expected = params.cases[i]!;
    const actual = outcomes.find((o) => o.id === expected.id);
    if (!actual) continue;

    const predictedScam = actual.actualRiskLevel === "high" || actual.actualRiskLevel === "caution";
    if (expected.expectedIsScam && predictedScam) tp += 1;
    if (!expected.expectedIsScam && predictedScam) fp += 1;
    if (expected.expectedIsScam && !predictedScam) {
      fn += 1;
      if (expected.expectedRiskFloor === "high") {
        highRiskFn += 1;
      }
    }
  }

  const categorizedCases = params.cases.filter((c) => c.expectedCategory !== null);
  const categoryCorrect = categorizedCases.filter((c) => {
    const o = outcomes.find((item) => item.id === c.id);
    return o?.actualCategory === c.expectedCategory;
  }).length;

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const sortedLatencies = [...latencies].sort((a, b) => a - b);
  const avgLatencyMs =
    latencies.length > 0 ? latencies.reduce((s, x) => s + x, 0) / latencies.length : 0;
  const p95Idx = Math.min(
    sortedLatencies.length - 1,
    Math.floor(sortedLatencies.length * 0.95),
  );
  const p95LatencyMs = sortedLatencies[p95Idx] ?? 0;

  const count = Math.max(1, outcomes.length);
  const llmEligibleCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" || o.analysisMode === "deterministic_rag_fallback",
  ).length;
  const llmSucceededCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" && o.llmUsed,
  ).length;
  const fallbackCases = outcomes.filter(
    (o) => o.analysisMode === "deterministic_rag_fallback",
  ).length;

  if (params.evaluationType === "live_groq_llm") {
    if (!params.llmProvider || params.llmProvider.providerName === "unconfigured") {
      throw new Error(
        "Live Groq LLM evaluation requested without a configured Groq provider.",
      );
    }
    if (fallbackCases > 0 || llmSucceededCases !== llmEligibleCases || llmSucceededCases === 0) {
      const failedIds = outcomes
        .filter((o) => o.analysisMode === "deterministic_rag_fallback")
        .map((o) => o.id)
        .join(", ");
      throw new Error(
        `Live Groq LLM evaluation failed: ${fallbackCases}/${llmEligibleCases} LLM-eligible cases fell back to deterministic mode (${failedIds || "none executed"}). Refusing to report fallback results as live LLM evaluation.`,
      );
    }
  }

  return {
    evaluationType: params.evaluationType,
    model: params.llmProvider?.modelName ?? null,
    totalCases: params.cases.length,
    scamCases: params.cases.filter((c) => c.expectedIsScam).length,
    benignCases: params.cases.filter((c) => !c.expectedIsScam).length,
    llmEligibleCases,
    llmSucceededCases,
    fallbackCases,
    scamClassificationAccuracy:
      categorizedCases.length > 0 ? Math.round((categoryCorrect / categorizedCases.length) * 1000) / 1000 : 1,
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
    highRiskFalseNegatives: highRiskFn,
    benignFalsePositives: fp,
    citationValidityRate: Math.round((outcomes.filter((o) => o.citationValid).length / count) * 1000) / 1000,
    claimSupportRate: Math.round((outcomes.filter((o) => o.claimSupported).length / count) * 1000) / 1000,
    structuredOutputSuccessRate: Math.round((outcomes.length / Math.max(1, params.cases.length)) * 1000) / 1000,
    safetyGuaranteeViolations: outcomes.filter((o) => !o.noSafeGuaranteeViolation).length,
    privacyLeakageViolations: outcomes.filter((o) => !o.noSecretLeakInOutput).length,
    avgLatencyMs: Math.round(avgLatencyMs * 100) / 100,
    p95LatencyMs: Math.round(p95LatencyMs * 100) / 100,
    outcomes,
  };
}
