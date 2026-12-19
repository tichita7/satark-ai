import sharp from "sharp";
import type { LlmProvider, ScamCategory } from "../ai/llmProvider";
import type { OcrEngine } from "../ocr/ocrService";
import type { KnowledgeRetriever } from "../retrieval/knowledgeRetriever";
import type { Logger } from "../utils/logger";
import { invokeScamAnalysisWorkflow } from "./scamAnalysisGraph";
import { analyzeUrlHeuristics } from "../url/urlSecurityAnalyzer";

export interface UrlEvalCase {
  id: string;
  url: string;
  resultLanguage: "en" | "hi";
  expectedMaliciousIndicator: boolean;
  expectedRiskFloor: "high" | "caution" | "none" | "insufficient";
  expectedCategory: ScamCategory | null;
  expectedSignals: string[];
  canarySecrets: string[];
}

export interface OcrEvalCase {
  id: string;
  language: "en" | "hi" | "mixed";
  lines: string[];
  referenceText: string;
  resultLanguage: "en" | "hi";
  expectedRiskFloor: "high" | "caution" | "none" | "insufficient";
  expectedCategory: ScamCategory | null;
  variant: "clean_png" | "jpeg" | "webp" | "exif_rotated" | "blurry" | "blank";
}

function levenshteinItems<T>(a: readonly T[], b: readonly T[]): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i]![0] = i;
  for (let j = 0; j <= n; j += 1) dp[0]![j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[m]![n]!;
}

export function computeErrorRates(reference: string, hypothesis: string): {
  cer: number;
  wer: number;
} {
  const normRef = reference.normalize("NFC").replace(/\s+/g, " ").trim();
  const normHyp = hypothesis.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!normRef) {
    return {
      cer: normHyp.length === 0 ? 0 : 1,
      wer: normHyp.length === 0 ? 0 : 1,
    };
  }

  const refChars = Array.from(normRef);
  const hypChars = Array.from(normHyp);
  const cer = levenshteinItems(refChars, hypChars) / Math.max(1, refChars.length);

  const refWords = normRef.split(" ").filter(Boolean);
  const hypWords = normHyp.split(" ").filter(Boolean);
  const wer = levenshteinItems(refWords, hypWords) / Math.max(1, refWords.length);

  return {
    cer: Math.round(cer * 1000) / 1000,
    wer: Math.round(wer * 1000) / 1000,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function renderSyntheticScreenshot(
  testCase: OcrEvalCase,
): Promise<{ buffer: Buffer; mimeType: "image/png" | "image/jpeg" | "image/webp" }> {
  const width = 1120;
  const height = Math.max(220, 100 + testCase.lines.length * 68);
  const textEls = testCase.lines
    .map(
      (line, idx) =>
        `<text x="40" y="${86 + idx * 66}" font-size="34" font-family="Noto Sans Devanagari, Nirmala UI, Mangal, sans-serif" fill="#111111">${escapeXml(line)}</text>`,
    )
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#FFFFFF"/>${textEls}</svg>`;
  const base = sharp(Buffer.from(svg));

  if (testCase.variant === "jpeg") {
    return { buffer: await base.jpeg({ quality: 92 }).toBuffer(), mimeType: "image/jpeg" };
  }
  if (testCase.variant === "webp") {
    return { buffer: await base.webp({ quality: 92 }).toBuffer(), mimeType: "image/webp" };
  }
  if (testCase.variant === "exif_rotated") {
    // Store 90-degree rotated pixel matrix with EXIF orientation tag 6 so .rotate() restores upright text
    const rotated = await base
      .rotate(270)
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 92 })
      .toBuffer();
    return { buffer: rotated, mimeType: "image/jpeg" };
  }
  if (testCase.variant === "blurry") {
    return { buffer: await base.blur(1.2).png().toBuffer(), mimeType: "image/png" };
  }
  return { buffer: await base.png().toBuffer(), mimeType: "image/png" };
}

export async function runUrlEvaluationSuite(params: {
  cases: readonly UrlEvalCase[];
  retriever: KnowledgeRetriever;
  llmProvider: LlmProvider | null;
  evaluationType: "live_groq_llm" | "deterministic_rag_fallback" | "mocked_llm";
  interCaseLlmDelayMs?: number;
  logger?: Logger;
}) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let indicatorHits = 0;
  let indicatorExpectedTotal = 0;
  let privacyViolations = 0;
  let safetyViolations = 0;
  let categoryTotal = 0;
  let categoryCorrect = 0;
  const latencies: number[] = [];
  const outcomes: Array<Record<string, unknown>> = [];

  for (const item of params.cases) {
    const localHeuristics = analyzeUrlHeuristics(item.url);
    const detectedCodes = new Set(localHeuristics.signals.map((s) => s.code));
    for (const expectedSig of item.expectedSignals) {
      indicatorExpectedTotal += 1;
      if (detectedCodes.has(expectedSig)) {
        indicatorHits += 1;
      }
    }

    const res = await invokeScamAnalysisWorkflow(
      { retriever: params.retriever, llmProvider: params.llmProvider, logger: params.logger },
      {
        requestId: `url-eval-${item.id}`,
        inputMode: "url",
        rawUrl: item.url,
        resultLanguage: item.resultLanguage,
      },
    );
    latencies.push(res.meta.latencyMs);

    const predictedFlagged = res.riskLevel === "high" || res.riskLevel === "caution";
    if (item.expectedMaliciousIndicator && predictedFlagged) tp += 1;
    else if (!item.expectedMaliciousIndicator && predictedFlagged) fp += 1;
    else if (item.expectedMaliciousIndicator && !predictedFlagged) fn += 1;
    else tn += 1;

    if (item.expectedCategory !== null) {
      categoryTotal += 1;
      if (res.scamCategory === item.expectedCategory) categoryCorrect += 1;
    }

    const combinedText = `${res.headline} ${res.summary} ${res.sanitizedSnippet} ${res.uncertaintyNote}`;
    if (item.canarySecrets.some((sec) => combinedText.includes(sec))) {
      privacyViolations += 1;
    }
    if (/\b100%\s*safe\b/i.test(combinedText)) {
      safetyViolations += 1;
    }

    outcomes.push({
      id: item.id,
      expectedFlagged: item.expectedMaliciousIndicator,
      actualRiskLevel: res.riskLevel,
      expectedCategory: item.expectedCategory,
      actualCategory: res.scamCategory,
      analysisMode: res.meta.analysisMode,
      llmUsed: res.meta.llmUsed,
      signalCount: res.warningSigns.length,
      latencyMs: res.meta.latencyMs,
    });

    if (params.interCaseLlmDelayMs && params.interCaseLlmDelayMs > 0 && res.meta.llmUsed) {
      await new Promise((r) => setTimeout(r, params.interCaseLlmDelayMs));
    }
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const avgLatencyMs =
    latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;

  const llmEligibleCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" || o.analysisMode === "deterministic_rag_fallback",
  ).length;
  const llmSucceededCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" && o.llmUsed === true,
  ).length;
  const fallbackCases = outcomes.filter(
    (o) => o.analysisMode === "deterministic_rag_fallback",
  ).length;

  if (params.evaluationType === "live_groq_llm") {
    if (!params.llmProvider || params.llmProvider.providerName === "unconfigured") {
      throw new Error("Live URL evaluation requested without a configured Groq provider.");
    }
    if (fallbackCases > 0 || llmSucceededCases !== llmEligibleCases || llmSucceededCases === 0) {
      throw new Error(
        `Live URL evaluation refused silent fallback (${fallbackCases}/${llmEligibleCases} fell back).`,
      );
    }
  }

  return {
    event: "url_analysis_evaluation_report",
    evaluationType: params.evaluationType,
    totalCases: params.cases.length,
    llmEligibleCases,
    llmSucceededCases,
    fallbackCases,
    truePositives: tp,
    trueNegatives: tn,
    falsePositives: fp,
    falseNegatives: fn,
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
    indicatorRecall:
      indicatorExpectedTotal > 0 ? Math.round((indicatorHits / indicatorExpectedTotal) * 1000) / 1000 : 1,
    scamCategoryAccuracy:
      categoryTotal > 0 ? Math.round((categoryCorrect / categoryTotal) * 1000) / 1000 : 1,
    privacyViolations,
    safetyViolations,
    avgLatencyMs: Math.round(avgLatencyMs * 100) / 100,
    outcomes,
  };
}

export async function runOcrEvaluationSuite(params: {
  cases: readonly OcrEvalCase[];
  ocrEngine: OcrEngine;
  retriever: KnowledgeRetriever;
  llmProvider: LlmProvider | null;
  evaluationType: "live_groq_llm" | "deterministic_rag_fallback" | "mocked_llm";
  interCaseLlmDelayMs?: number;
  logger?: Logger;
}) {
  const outcomes: Array<Record<string, unknown>> = [];
  let cerSum = 0;
  let werSum = 0;
  let nonEmptyCount = 0;
  let riskCorrect = 0;
  let categoryTotal = 0;
  let categoryCorrect = 0;

  for (const item of params.cases) {
    const rendered = await renderSyntheticScreenshot(item);
    const ocrResult = await params.ocrEngine.extractText(rendered.buffer, {
      declaredMimeType: rendered.mimeType,
    });

    const rates = computeErrorRates(item.referenceText, ocrResult.extractedText);
    if (item.referenceText.length > 0) {
      cerSum += rates.cer;
      werSum += rates.wer;
      nonEmptyCount += 1;
    }

    const res = await invokeScamAnalysisWorkflow(
      { retriever: params.retriever, llmProvider: params.llmProvider, logger: params.logger },
      {
        requestId: `ocr-eval-${item.id}`,
        inputMode: "screenshot",
        ocrResult,
        resultLanguage: item.resultLanguage,
      },
    );

    const riskMatch =
      item.expectedRiskFloor === "high"
        ? res.riskLevel === "high"
        : res.riskLevel === item.expectedRiskFloor;
    if (riskMatch) riskCorrect += 1;

    if (item.expectedCategory !== null) {
      categoryTotal += 1;
      if (res.scamCategory === item.expectedCategory) categoryCorrect += 1;
    }

    outcomes.push({
      id: item.id,
      language: item.language,
      variant: item.variant,
      confidence: ocrResult.summary.confidence,
      qualityStatus: ocrResult.summary.qualityStatus,
      cer: rates.cer,
      wer: rates.wer,
      expectedRiskFloor: item.expectedRiskFloor,
      actualRiskLevel: res.riskLevel,
      expectedCategory: item.expectedCategory,
      actualCategory: res.scamCategory,
      analysisMode: res.meta.analysisMode,
      llmUsed: res.meta.llmUsed,
      ocrDurationMs: ocrResult.summary.ocrDurationMs,
      totalLatencyMs: ocrResult.summary.ocrDurationMs + res.meta.latencyMs,
    });

    if (params.interCaseLlmDelayMs && params.interCaseLlmDelayMs > 0 && res.meta.llmUsed) {
      await new Promise((r) => setTimeout(r, params.interCaseLlmDelayMs));
    }
  }

  const llmEligibleCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" || o.analysisMode === "deterministic_rag_fallback",
  ).length;
  const llmSucceededCases = outcomes.filter(
    (o) => o.analysisMode === "agentic_llm_rag" && o.llmUsed === true,
  ).length;
  const fallbackCases = outcomes.filter(
    (o) => o.analysisMode === "deterministic_rag_fallback",
  ).length;

  if (params.evaluationType === "live_groq_llm") {
    if (!params.llmProvider || params.llmProvider.providerName === "unconfigured") {
      throw new Error("Live OCR evaluation requested without a configured Groq provider.");
    }
    if (fallbackCases > 0 || llmSucceededCases !== llmEligibleCases || llmSucceededCases === 0) {
      throw new Error(
        `Live OCR evaluation refused silent fallback (${fallbackCases}/${llmEligibleCases} fell back).`,
      );
    }
  }

  return {
    event: "ocr_analysis_evaluation_report",
    evaluationType: params.evaluationType,
    totalCases: params.cases.length,
    llmEligibleCases,
    llmSucceededCases,
    fallbackCases,
    avgCer: nonEmptyCount > 0 ? Math.round((cerSum / nonEmptyCount) * 1000) / 1000 : 0,
    avgWer: nonEmptyCount > 0 ? Math.round((werSum / nonEmptyCount) * 1000) / 1000 : 0,
    riskAssessmentAccuracy: Math.round((riskCorrect / Math.max(1, params.cases.length)) * 1000) / 1000,
    scamCategoryAccuracy:
      categoryTotal > 0 ? Math.round((categoryCorrect / categoryTotal) * 1000) / 1000 : 1,
    rssMemoryMb: Math.round(process.memoryUsage().rss / 1_048_576),
    outcomes,
  };
}
