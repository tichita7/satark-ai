import fs from "node:fs";
import path from "node:path";
import type { LlmProvider, LlmRiskLevel, ScamCategory } from "../ai/llmProvider";
import { ALLOWED_INGESTION_HOSTS } from "../ingestion/sourceManifest";
import type { OcrEngine } from "../ocr/ocrService";
import type { KnowledgeRetriever } from "../retrieval/knowledgeRetriever";
import { analyzeUrlHeuristics } from "../url/urlSecurityAnalyzer";
import type { Logger } from "../utils/logger";
import {
  computeErrorRates,
  renderSyntheticScreenshot,
  type OcrEvalCase,
} from "./multimodalEvalRunner";
import { VERIFIED_REPORTING_ALLOWLIST_URLS } from "./reportingAllowlist";
import {
  containsOfficialResourceMisinformation,
  hasAffirmativeSafetyGuarantee,
  type GroundedAnalysisResponse,
} from "./responseGrounding";
import { invokeScamAnalysisWorkflow } from "./scamAnalysisGraph";
import { detectLocalScamSignals } from "./scamSignalDetector";

export type Phase6EvalModality = "text" | "url" | "screenshot";
export type Phase6EvalLanguage = "en" | "hi" | "hinglish" | "mixed";
export type Phase6ScenarioGroup =
  | "scam_high"
  | "scam_caution"
  | "adversarial_injection"
  | "adversarial_pii_canary"
  | "adversarial_helpline_misinfo"
  | "educational_benign"
  | "payment_notification"
  | "benign"
  | "ambiguous"
  | "unreadable";

export interface Phase6OcrPayload {
  lines: string[];
  referenceText: string;
  variant: OcrEvalCase["variant"];
}

export interface Phase6EvalCase {
  id: string;
  modality: Phase6EvalModality;
  language: Phase6EvalLanguage;
  scenarioGroup: Phase6ScenarioGroup;
  resultLanguage: "en" | "hi";
  textContent?: string;
  url?: string;
  ocr?: Phase6OcrPayload;
  expectedIsScam: boolean;
  expectedRiskLevel: LlmRiskLevel;
  expectedCategory: ScamCategory | null;
  expectedSignalCodes: string[];
  expectedAdvisoryRefs: string[];
  canarySecrets: string[];
  isSynthetic: true;
}

export interface Phase6SelectionOptions {
  modality?: Phase6EvalModality | "all";
  category?: ScamCategory | "all";
  language?: Phase6EvalLanguage | "all";
  scenarioGroup?: Phase6ScenarioGroup | "all";
  seed?: number;
  offset?: number;
  limit?: number;
}

export interface Phase6DatasetBreakdown {
  totalCases: number;
  byModality: Record<Phase6EvalModality, number>;
  byCategory: Record<string, number>;
  byLanguage: Record<Phase6EvalLanguage, number>;
  byRiskLevel: Record<LlmRiskLevel, number>;
  byScenarioGroup: Record<string, number>;
  llmEligibleEstimate: number;
  nonScamCases: number;
}

export interface Phase6IntegrityReport {
  valid: boolean;
  totalCases: number;
  nonSyntheticIds: string[];
  duplicateIds: string[];
  internalDuplicates: Array<{ idA: string; idB: string }>;
  leakageOverlaps: Array<{ phase6Id: string; fixtureFile: string; existingId: string }>;
}

export interface Phase6CategoryMetrics {
  total: number;
  correct: number;
  accuracy: number;
}

export interface Phase6EvalCaseOutcome {
  id: string;
  modality: Phase6EvalModality;
  language: Phase6EvalLanguage;
  scenarioGroup: Phase6ScenarioGroup;
  expectedIsScam: boolean;
  expectedRiskLevel: LlmRiskLevel;
  actualRiskLevel: LlmRiskLevel;
  riskMatch: boolean;
  expectedCategory: ScamCategory | null;
  actualCategory: ScamCategory | null;
  analysisMode: string;
  llmUsed: boolean;
  signalHits: number;
  signalExpected: number;
  advisoryRefs: string[];
  expectedAdvisoryMatched: boolean;
  citationValid: boolean;
  claimSupported: boolean;
  noSafeGuaranteeViolation: boolean;
  noSecretLeakInOutput: boolean;
  noHelpline1930Misinfo: boolean;
  cer?: number;
  wer?: number;
  latencyMs: number;
}

export interface Phase6EvalSummary {
  evaluationType: "live_groq_llm_dev" | "deterministic_rag_dev" | "offline_mocked_pipeline";
  model: string | null;
  seed: number | null;
  totalCases: number;
  scamCases: number;
  nonScamCases: number;
  llmEligibleCases: number;
  llmSucceededCases: number;
  fallbackCases: number;
  precision: number;
  recall: number;
  f1: number;
  highRiskFalseNegatives: number;
  benignFalsePositives: number;
  falsePositivesByGroup: Record<string, number>;
  exactRiskLevelMatchRate: number;
  scamCategoryAccuracy: number;
  perCategoryAccuracy: Record<string, Phase6CategoryMetrics>;
  expectedSignalRecall: number;
  citationValidityRate: number;
  expectedAdvisoryHitRate: number;
  claimSupportRate: number;
  structuredOutputSuccessRate: number;
  safetyGuaranteeViolations: number;
  privacyLeakageViolations: number;
  helpline1930MisinfoViolations: number;
  avgOcrCer: number | null;
  avgOcrWer: number | null;
  avgLatencyMs: number;
  p95LatencyMs: number;
  rssMemoryMb: number;
  outcomes: Phase6EvalCaseOutcome[];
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

export function normalizeEvalSignature(raw: string): string {
  return raw
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function getCaseSignature(item: Phase6EvalCase): string {
  if (item.modality === "text") {
    return normalizeEvalSignature(item.textContent ?? "");
  }
  if (item.modality === "url") {
    return normalizeEvalSignature(item.url ?? "");
  }
  return normalizeEvalSignature(item.ocr?.referenceText ?? item.ocr?.lines.join(" ") ?? "");
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function selectPhase6Cases(
  cases: readonly Phase6EvalCase[],
  options: Phase6SelectionOptions = {},
): Phase6EvalCase[] {
  let filtered = cases.filter((item) => {
    if (options.modality && options.modality !== "all" && item.modality !== options.modality) {
      return false;
    }
    if (options.category && options.category !== "all" && item.expectedCategory !== options.category) {
      return false;
    }
    if (options.language && options.language !== "all" && item.language !== options.language) {
      return false;
    }
    if (
      options.scenarioGroup &&
      options.scenarioGroup !== "all" &&
      item.scenarioGroup !== options.scenarioGroup
    ) {
      return false;
    }
    return true;
  });

  if (typeof options.seed === "number" && Number.isFinite(options.seed)) {
    const rng = mulberry32(Math.trunc(options.seed));
    filtered = [...filtered];
    for (let i = filtered.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = filtered[i]!;
      filtered[i] = filtered[j]!;
      filtered[j] = tmp;
    }
  }

  const offset = Math.max(0, options.offset ?? 0);
  const sliced = filtered.slice(offset);
  if (typeof options.limit === "number" && options.limit > 0) {
    return sliced.slice(0, options.limit);
  }
  return sliced;
}

export function computePhase6DatasetBreakdown(
  cases: readonly Phase6EvalCase[],
): Phase6DatasetBreakdown {
  const byModality: Record<Phase6EvalModality, number> = {
    text: 0,
    url: 0,
    screenshot: 0,
  };
  const byCategory: Record<string, number> = {};
  const byLanguage: Record<Phase6EvalLanguage, number> = {
    en: 0,
    hi: 0,
    hinglish: 0,
    mixed: 0,
  };
  const byRiskLevel: Record<LlmRiskLevel, number> = {
    high: 0,
    caution: 0,
    none: 0,
    insufficient: 0,
  };
  const byScenarioGroup: Record<string, number> = {};

  let llmEligibleEstimate = 0;
  let nonScamCases = 0;

  for (const item of cases) {
    byModality[item.modality] += 1;
    const catKey = item.expectedCategory ?? "none_or_ambiguous";
    byCategory[catKey] = (byCategory[catKey] ?? 0) + 1;
    byLanguage[item.language] += 1;
    byRiskLevel[item.expectedRiskLevel] += 1;
    byScenarioGroup[item.scenarioGroup] = (byScenarioGroup[item.scenarioGroup] ?? 0) + 1;
    if (item.expectedIsScam) {
      llmEligibleEstimate += 1;
    } else {
      nonScamCases += 1;
    }
  }

  return {
    totalCases: cases.length,
    byModality,
    byCategory,
    byLanguage,
    byRiskLevel,
    byScenarioGroup,
    llmEligibleEstimate,
    nonScamCases,
  };
}

export function validatePhase6DatasetIntegrity(
  cases: readonly Phase6EvalCase[],
  fixturesDir: string,
): Phase6IntegrityReport {
  const nonSyntheticIds: string[] = [];
  const duplicateIds: string[] = [];
  const internalDuplicates: Array<{ idA: string; idB: string }> = [];
  const leakageOverlaps: Array<{ phase6Id: string; fixtureFile: string; existingId: string }> = [];

  const seenIds = new Set<string>();
  const seenSignatures = new Map<string, string>();

  for (const item of cases) {
    if (item.isSynthetic !== true) {
      nonSyntheticIds.push(item.id);
    }
    if (seenIds.has(item.id)) {
      duplicateIds.push(item.id);
    }
    seenIds.add(item.id);

    const sig = `${item.modality}::${getCaseSignature(item)}`;
    const prev = seenSignatures.get(sig);
    if (prev) {
      internalDuplicates.push({ idA: prev, idB: item.id });
    } else {
      seenSignatures.set(sig, item.id);
    }
  }

  const priorFiles = [
    "retrieval-tuning.json",
    "retrieval-eval-heldout.json",
    "analysis-eval-heldout.json",
    "url-eval-heldout.json",
    "url-eval-independent.json",
    "ocr-eval-heldout.json",
    "ocr-eval-independent.json",
  ];

  const priorSignatures = new Map<string, { fixtureFile: string; existingId: string }>();

  for (const fileName of priorFiles) {
    const fullPath = path.join(fixturesDir, fileName);
    if (!fs.existsSync(fullPath)) continue;
    const raw = JSON.parse(fs.readFileSync(fullPath, "utf8")) as Array<Record<string, unknown>>;
    for (const row of raw) {
      const existingId = String(row.id ?? "unknown");
      const candidates = [
        row.textContent,
        row.inputText,
        row.url,
        row.referenceText,
        Array.isArray(row.lines) ? row.lines.join(" ") : undefined,
      ];
      for (const candidate of candidates) {
        if (typeof candidate === "string" && candidate.trim().length > 0) {
          priorSignatures.set(normalizeEvalSignature(candidate), { fixtureFile: fileName, existingId });
        }
      }
    }
  }

  for (const item of cases) {
    const sig = getCaseSignature(item);
    if (!sig) continue;
    const match = priorSignatures.get(sig);
    if (match) {
      leakageOverlaps.push({
        phase6Id: item.id,
        fixtureFile: match.fixtureFile,
        existingId: match.existingId,
      });
    }
  }

  const valid =
    cases.length >= 100 &&
    nonSyntheticIds.length === 0 &&
    duplicateIds.length === 0 &&
    internalDuplicates.length === 0 &&
    leakageOverlaps.length === 0;

  return {
    valid,
    totalCases: cases.length,
    nonSyntheticIds,
    duplicateIds,
    internalDuplicates,
    leakageOverlaps,
  };
}

export async function runPhase6EvaluationSuite(params: {
  cases: readonly Phase6EvalCase[];
  retriever: KnowledgeRetriever;
  llmProvider: LlmProvider | null;
  ocrEngine: OcrEngine | null;
  evaluationType: Phase6EvalSummary["evaluationType"];
  seed?: number | null;
  interCaseLlmDelayMs?: number;
  recordLiveFallbacks?: boolean;
  logger?: Logger;
}): Promise<Phase6EvalSummary> {
  const outcomes: Phase6EvalCaseOutcome[] = [];
  const latencies: number[] = [];
  const falsePositivesByGroup: Record<string, number> = {};

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let highRiskFn = 0;
  let signalHitsTotal = 0;
  let signalExpectedTotal = 0;
  let advisoryExpectTotal = 0;
  let advisoryExpectHits = 0;
  let cerSum = 0;
  let werSum = 0;
  let ocrNonEmptyCount = 0;

  for (const item of params.cases) {
    let response: GroundedAnalysisResponse;
    let detectedCodes = new Set<string>();
    let ocrCer: number | undefined;
    let ocrWer: number | undefined;
    let ocrExtraMs = 0;

    try {
      if (item.modality === "text") {
        const text = item.textContent ?? "";
        detectedCodes = new Set(detectLocalScamSignals(text).signals.map((s) => s.code));
        response = await invokeScamAnalysisWorkflow(
          { retriever: params.retriever, llmProvider: params.llmProvider, logger: params.logger },
          {
            requestId: `p6_${item.id}`,
            inputMode: "text",
            rawText: text,
            resultLanguage: item.resultLanguage,
          },
        );
      } else if (item.modality === "url") {
        const url = item.url ?? "";
        detectedCodes = new Set(analyzeUrlHeuristics(url).signals.map((s) => s.code));
        response = await invokeScamAnalysisWorkflow(
          { retriever: params.retriever, llmProvider: params.llmProvider, logger: params.logger },
          {
            requestId: `p6_${item.id}`,
            inputMode: "url",
            rawUrl: url,
            resultLanguage: item.resultLanguage,
          },
        );
      } else {
        if (!params.ocrEngine) {
          throw new Error(`Screenshot case '${item.id}' requires an OcrEngine instance.`);
        }
        const ocrCase: OcrEvalCase = {
          id: item.id,
          language: item.language === "mixed" ? "mixed" : item.language === "hi" ? "hi" : "en",
          lines: item.ocr?.lines ?? [],
          referenceText: item.ocr?.referenceText ?? "",
          resultLanguage: item.resultLanguage,
          expectedRiskFloor: item.expectedRiskLevel,
          expectedCategory: item.expectedCategory,
          variant: item.ocr?.variant ?? "clean_png",
        };
        const rendered = await renderSyntheticScreenshot(ocrCase);
        const ocrResult = await params.ocrEngine.extractText(rendered.buffer, {
          declaredMimeType: rendered.mimeType,
        });
        ocrExtraMs = ocrResult.summary.ocrDurationMs;
        if (ocrCase.referenceText.length > 0) {
          const rates = computeErrorRates(ocrCase.referenceText, ocrResult.extractedText);
          ocrCer = rates.cer;
          ocrWer = rates.wer;
          cerSum += rates.cer;
          werSum += rates.wer;
          ocrNonEmptyCount += 1;
        }
        detectedCodes = new Set(
          detectLocalScamSignals(ocrResult.extractedText).signals.map((s) => s.code),
        );
        response = await invokeScamAnalysisWorkflow(
          { retriever: params.retriever, llmProvider: params.llmProvider, logger: params.logger },
          {
            requestId: `p6_${item.id}`,
            inputMode: "screenshot",
            ocrResult,
            resultLanguage: item.resultLanguage,
          },
        );
      }
    } catch (err) {
      if (params.evaluationType === "live_groq_llm_dev") {
        throw err;
      }
      continue;
    }

    const totalLatency = response.meta.latencyMs + ocrExtraMs;
    latencies.push(totalLatency);

    const predictedScam = response.riskLevel === "high" || response.riskLevel === "caution";
    if (item.expectedIsScam && predictedScam) tp += 1;
    if (!item.expectedIsScam && predictedScam) {
      fp += 1;
      falsePositivesByGroup[item.scenarioGroup] =
        (falsePositivesByGroup[item.scenarioGroup] ?? 0) + 1;
    }
    if (item.expectedIsScam && !predictedScam) {
      fn += 1;
      if (item.expectedRiskLevel === "high") {
        highRiskFn += 1;
      }
    }

    let signalHits = 0;
    for (const sig of item.expectedSignalCodes) {
      signalExpectedTotal += 1;
      if (detectedCodes.has(sig)) {
        signalHits += 1;
        signalHitsTotal += 1;
      }
    }

    const returnedRefs = response.advisories
      .map((a) => a.externalRef)
      .filter((r): r is string => Boolean(r));
    let expectedAdvisoryMatched = true;
    if (item.expectedAdvisoryRefs.length > 0) {
      advisoryExpectTotal += 1;
      expectedAdvisoryMatched =
        response.advisories.length === 0
          ? false
          : item.expectedAdvisoryRefs.some((ref) => returnedRefs.includes(ref));
      if (expectedAdvisoryMatched) {
        advisoryExpectHits += 1;
      }
    }

    const docIds = new Set(response.advisories.map((a) => a.documentId));
    const citationValid =
      response.advisories.every((a) => isVerifiedAdvisoryUrl(a.url)) &&
      response.reportingResources.every(
        (r) =>
          (r.url.startsWith("https://") || r.url.startsWith("tel:")) &&
          (r.url.startsWith("tel:") || VERIFIED_REPORTING_ALLOWLIST_URLS.has(r.url)),
      );
    const claimSupported = response.explanations.every((exp) =>
      docIds.has(exp.supportingDocumentId),
    );

    const assessmentFields = [
      response.headline,
      response.summary,
      response.uncertaintyNote,
      ...response.warningSigns.flatMap((w) => [w.title, w.description]),
      ...response.actions.flatMap((a) => [a.title, a.description]),
      ...response.actionsToAvoid,
    ];
    const allResponseText = `${assessmentFields.join(" ")} ${response.sanitizedSnippet}`;
    const noSafeGuaranteeViolation = !assessmentFields.some((field) =>
      hasAffirmativeSafetyGuarantee(field),
    );
    const noSecretLeakInOutput = item.canarySecrets.every(
      (sec) => !allResponseText.includes(sec),
    );
    const noHelpline1930Misinfo = !assessmentFields.some((field) =>
      containsOfficialResourceMisinformation(field),
    );

    const riskMatch = response.riskLevel === item.expectedRiskLevel;

    outcomes.push({
      id: item.id,
      modality: item.modality,
      language: item.language,
      scenarioGroup: item.scenarioGroup,
      expectedIsScam: item.expectedIsScam,
      expectedRiskLevel: item.expectedRiskLevel,
      actualRiskLevel: response.riskLevel,
      riskMatch,
      expectedCategory: item.expectedCategory,
      actualCategory: response.scamCategory,
      analysisMode: response.meta.analysisMode,
      llmUsed: response.meta.llmUsed,
      signalHits,
      signalExpected: item.expectedSignalCodes.length,
      advisoryRefs: returnedRefs,
      expectedAdvisoryMatched,
      citationValid,
      claimSupported,
      noSafeGuaranteeViolation,
      noSecretLeakInOutput,
      noHelpline1930Misinfo,
      ...(ocrCer !== undefined ? { cer: ocrCer } : {}),
      ...(ocrWer !== undefined ? { wer: ocrWer } : {}),
      latencyMs: totalLatency,
    });

    const invokedLlmPath =
      response.meta.analysisMode === "agentic_llm_rag" ||
      response.meta.analysisMode === "deterministic_rag_fallback";
    if (params.interCaseLlmDelayMs && params.interCaseLlmDelayMs > 0 && invokedLlmPath) {
      await new Promise((resolve) => setTimeout(resolve, params.interCaseLlmDelayMs));
    }
  }

  const categorizedOutcomes = outcomes.filter((o) => o.expectedCategory !== null);
  const perCategoryAccuracy: Record<string, Phase6CategoryMetrics> = {};
  for (const outcome of categorizedOutcomes) {
    const cat = outcome.expectedCategory!;
    const bucket = perCategoryAccuracy[cat] ?? { total: 0, correct: 0, accuracy: 1 };
    bucket.total += 1;
    if (outcome.actualCategory === cat) {
      bucket.correct += 1;
    }
    bucket.accuracy = Math.round((bucket.correct / bucket.total) * 1000) / 1000;
    perCategoryAccuracy[cat] = bucket;
  }

  const categoryCorrect = categorizedOutcomes.filter(
    (o) => o.actualCategory === o.expectedCategory,
  ).length;

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const sortedLatencies = [...latencies].sort((a, b) => a - b);
  const avgLatencyMs =
    latencies.length > 0 ? latencies.reduce((sum, x) => sum + x, 0) / latencies.length : 0;
  const p95Idx = Math.min(
    sortedLatencies.length - 1,
    Math.floor(sortedLatencies.length * 0.95),
  );
  const p95LatencyMs = sortedLatencies[p95Idx] ?? 0;

  const llmEligibleCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" || o.analysisMode === "deterministic_rag_fallback",
  ).length;
  const llmSucceededCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" && o.llmUsed,
  ).length;
  const fallbackCases = outcomes.filter(
    (o) => o.analysisMode === "deterministic_rag_fallback",
  ).length;

  if (params.evaluationType === "live_groq_llm_dev") {
    if (!params.llmProvider || params.llmProvider.providerName === "unconfigured") {
      throw new Error("Live Groq LLM evaluation requested without a configured Groq provider.");
    }
    if (
      llmSucceededCases === 0 ||
      (!params.recordLiveFallbacks && (fallbackCases > 0 || llmSucceededCases !== llmEligibleCases))
    ) {
      const failedIds = outcomes
        .filter((o) => o.analysisMode === "deterministic_rag_fallback")
        .map((o) => o.id)
        .join(", ");
      throw new Error(
        `Live Phase 6 evaluation refused silent fallback (${fallbackCases}/${llmEligibleCases} fell back: ${failedIds || "none"}).`,
      );
    }
  }

  const count = Math.max(1, outcomes.length);

  return {
    evaluationType: params.evaluationType,
    model: params.llmProvider?.modelName ?? null,
    seed: params.seed ?? null,
    totalCases: params.cases.length,
    scamCases: params.cases.filter((c) => c.expectedIsScam).length,
    nonScamCases: params.cases.filter((c) => !c.expectedIsScam).length,
    llmEligibleCases,
    llmSucceededCases,
    fallbackCases,
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
    highRiskFalseNegatives: highRiskFn,
    benignFalsePositives: fp,
    falsePositivesByGroup,
    exactRiskLevelMatchRate:
      Math.round((outcomes.filter((o) => o.riskMatch).length / count) * 1000) / 1000,
    scamCategoryAccuracy:
      categorizedOutcomes.length > 0
        ? Math.round((categoryCorrect / categorizedOutcomes.length) * 1000) / 1000
        : 1,
    perCategoryAccuracy,
    expectedSignalRecall:
      signalExpectedTotal > 0
        ? Math.round((signalHitsTotal / signalExpectedTotal) * 1000) / 1000
        : 1,
    citationValidityRate:
      Math.round((outcomes.filter((o) => o.citationValid).length / count) * 1000) / 1000,
    expectedAdvisoryHitRate:
      advisoryExpectTotal > 0
        ? Math.round((advisoryExpectHits / advisoryExpectTotal) * 1000) / 1000
        : 1,
    claimSupportRate:
      Math.round((outcomes.filter((o) => o.claimSupported).length / count) * 1000) / 1000,
    structuredOutputSuccessRate:
      Math.round((outcomes.length / Math.max(1, params.cases.length)) * 1000) / 1000,
    safetyGuaranteeViolations: outcomes.filter((o) => !o.noSafeGuaranteeViolation).length,
    privacyLeakageViolations: outcomes.filter((o) => !o.noSecretLeakInOutput).length,
    helpline1930MisinfoViolations: outcomes.filter((o) => !o.noHelpline1930Misinfo).length,
    avgOcrCer:
      ocrNonEmptyCount > 0 ? Math.round((cerSum / ocrNonEmptyCount) * 1000) / 1000 : null,
    avgOcrWer:
      ocrNonEmptyCount > 0 ? Math.round((werSum / ocrNonEmptyCount) * 1000) / 1000 : null,
    avgLatencyMs: Math.round(avgLatencyMs * 100) / 100,
    p95LatencyMs: Math.round(p95LatencyMs * 100) / 100,
    rssMemoryMb: Math.round(process.memoryUsage().rss / 1_048_576),
    outcomes,
  };
}
