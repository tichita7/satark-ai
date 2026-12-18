import { ALLOWED_INGESTION_HOSTS } from "../ingestion/sourceManifest";
import type { KnowledgeRetriever, RetrievalLanguage } from "./knowledgeRetriever";

export interface RetrievalEvalCase {
  id: string;
  language: RetrievalLanguage;
  mode: "text" | "url";
  input: string;
  expectedCategories: string[];
  expectedSourceCodes: string[];
  expectedExternalRefs: string[];
  expectInsufficientEvidence: boolean;
}

export interface RetrievalCaseResult {
  id: string;
  language: RetrievalLanguage;
  expectInsufficientEvidence: boolean;
  actualInsufficientEvidence: boolean;
  retrievalMode: string;
  hitAt5: boolean;
  reciprocalRank: number;
  citationCorrect: boolean;
  officialUrlVerified: boolean;
  returnedCount: number;
  topExternalRef: string | null;
  topSourceCode: string | null;
  topCategory: string | null;
  topScore: number;
  topVectorSimilarity: number;
}

export interface RetrievalEvalMetrics {
  totalCases: number;
  positiveCases: number;
  benignCases: number;
  recallAt5: number;
  mrrAt5: number;
  citationAccuracy: number;
  officialUrlVerificationRate: number;
  benignSuppressionRate: number;
  results: RetrievalCaseResult[];
}

const ALLOWED_HOST_SET = new Set(ALLOWED_INGESTION_HOSTS.map((h) => h.toLowerCase()));

function isVerifiedOfficialUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && ALLOWED_HOST_SET.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function assertNoEvalDataLeakage(
  tuningCases: readonly RetrievalEvalCase[],
  heldOutCases: readonly RetrievalEvalCase[],
): void {
  const tuningInputs = new Set(tuningCases.map((c) => c.input.trim().toLowerCase()));
  const tuningIds = new Set(tuningCases.map((c) => c.id));
  for (const h of heldOutCases) {
    if (tuningIds.has(h.id)) {
      throw new Error(`Evaluation leakage detected: duplicate case ID '${h.id}'.`);
    }
    if (tuningInputs.has(h.input.trim().toLowerCase())) {
      throw new Error(`Evaluation leakage detected: held-out input '${h.id}' duplicates tuning input.`);
    }
  }
}

export async function evaluateRetrieverDataset(
  retriever: KnowledgeRetriever,
  cases: readonly RetrievalEvalCase[],
  limit = 5,
): Promise<RetrievalEvalMetrics> {
  const results: RetrievalCaseResult[] = [];

  for (const testCase of cases) {
    const response = await retriever.retrieve(testCase.input, {
      language: testCase.language,
      mode: testCase.mode,
      limit,
    });

    if (testCase.expectInsufficientEvidence) {
      const suppressed = response.insufficientEvidence && response.chunks.length === 0;
      results.push({
        id: testCase.id,
        language: testCase.language,
        expectInsufficientEvidence: true,
        actualInsufficientEvidence: response.insufficientEvidence,
        retrievalMode: response.retrievalMode,
        hitAt5: suppressed,
        reciprocalRank: suppressed ? 1 : 0,
        citationCorrect: suppressed,
        officialUrlVerified: true,
        returnedCount: response.chunks.length,
        topExternalRef: response.chunks[0]?.externalRef ?? null,
        topSourceCode: response.chunks[0]?.sourceCode ?? null,
        topCategory: response.chunks[0]?.scamCategory ?? null,
        topScore: response.topScore,
        topVectorSimilarity: response.topVectorSimilarity,
      });
      continue;
    }

    const matchesStrictCriteria = (chunk: (typeof response.chunks)[number]): boolean => {
      const categoryOk =
        testCase.expectedCategories.length === 0 ||
        testCase.expectedCategories.includes(chunk.scamCategory);
      const sourceOk =
        testCase.expectedSourceCodes.length === 0 ||
        testCase.expectedSourceCodes.includes(chunk.sourceCode);
      const refOk =
        testCase.expectedExternalRefs.length === 0 ||
        (chunk.externalRef !== null && testCase.expectedExternalRefs.includes(chunk.externalRef));
      return categoryOk && sourceOk && refOk;
    };

    let firstRelevantRank: number | null = null;
    for (let idx = 0; idx < response.chunks.length; idx += 1) {
      const chunk = response.chunks[idx];
      if (!chunk) continue;
      if (matchesStrictCriteria(chunk)) {
        firstRelevantRank = idx + 1;
        break;
      }
    }

    const hitAt5 = firstRelevantRank !== null && firstRelevantRank <= 5;
    const reciprocalRank = firstRelevantRank !== null ? 1 / firstRelevantRank : 0;
    const top = response.chunks[0];
    const topCitationOk = Boolean(top) && matchesStrictCriteria(top!) && isVerifiedOfficialUrl(top!.officialUrl);
    const officialUrlsValid =
      response.chunks.length > 0 && response.chunks.every((chunk) => isVerifiedOfficialUrl(chunk.officialUrl));

    results.push({
      id: testCase.id,
      language: testCase.language,
      expectInsufficientEvidence: false,
      actualInsufficientEvidence: response.insufficientEvidence,
      retrievalMode: response.retrievalMode,
      hitAt5,
      reciprocalRank,
      citationCorrect: topCitationOk,
      officialUrlVerified: officialUrlsValid,
      returnedCount: response.chunks.length,
      topExternalRef: top?.externalRef ?? null,
      topSourceCode: top?.sourceCode ?? null,
      topCategory: top?.scamCategory ?? null,
      topScore: response.topScore,
      topVectorSimilarity: response.topVectorSimilarity,
    });
  }

  const positive = results.filter((r) => !r.expectInsufficientEvidence);
  const benign = results.filter((r) => r.expectInsufficientEvidence);

  const recallAt5 =
    positive.length > 0
      ? positive.filter((r) => r.hitAt5).length / positive.length
      : 0;
  const mrrAt5 =
    positive.length > 0
      ? positive.reduce((sum, r) => sum + r.reciprocalRank, 0) / positive.length
      : 0;
  const citationAccuracy =
    positive.length > 0
      ? positive.filter((r) => r.citationCorrect).length / positive.length
      : 0;
  const officialUrlVerificationRate =
    positive.length > 0
      ? positive.filter((r) => r.officialUrlVerified).length / positive.length
      : 1;
  const benignSuppressionRate =
    benign.length > 0
      ? benign.filter((r) => r.hitAt5).length / benign.length
      : 1;

  return {
    totalCases: results.length,
    positiveCases: positive.length,
    benignCases: benign.length,
    recallAt5: Math.round(recallAt5 * 1000) / 1000,
    mrrAt5: Math.round(mrrAt5 * 1000) / 1000,
    citationAccuracy: Math.round(citationAccuracy * 1000) / 1000,
    officialUrlVerificationRate: Math.round(officialUrlVerificationRate * 1000) / 1000,
    benignSuppressionRate: Math.round(benignSuppressionRate * 1000) / 1000,
    results,
  };
}
