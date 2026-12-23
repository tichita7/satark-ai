import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { LlmProvider, ScamCategory } from "../src/ai/llmProvider";
import {
  computePhase6DatasetBreakdown,
  runPhase6EvaluationSuite,
  selectPhase6Cases,
  validatePhase6DatasetIntegrity,
  type Phase6EvalCase,
} from "../src/analysis/phase6EvalRunner";
import { parsePhase6EvalCliArgs } from "../src/analysis/runPhase6Eval";
import { TesseractOcrEngine } from "../src/ocr/ocrService";
import type { KnowledgeRetriever, RetrievedAdvisoryChunk } from "../src/retrieval/knowledgeRetriever";

const fixturesDir = path.resolve(__dirname, "fixtures");
const datasetPath = path.join(fixturesDir, "phase6-eval-dataset.json");
const allCases = JSON.parse(fs.readFileSync(datasetPath, "utf8")) as Phase6EvalCase[];

function createOfflineMockRetriever(): KnowledgeRetriever {
  const categoryMap: Record<ScamCategory, { ref: string; url: string; title: string }> = {
    "digital-arrest": {
      ref: "PIB-2082761",
      url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2082761&lang=1",
      title: "Digital Arrest Scam — MHA & I4C Official Parliamentary Advisory",
    },
    upi: {
      ref: "DOT-SS-UPI-ALERT",
      url: "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/UPIFraudAlert.pdf",
      title: "Beware of UPI Fraud — Sanchar Saathi Citizen Alert",
    },
    banking: {
      ref: "RBI-BEAWARE-EN",
      url: "https://www.rbi.org.in/commonman/Upload/english/Content/PDFs/English%20BEAWARE.pdf",
      title: "RBI BE(A)WARE — Booklet on Modus Operandi of Financial Frauds",
    },
    jobs: {
      ref: "DOT-SS-FAKE-JOBS",
      url: "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/FakeJobCalls.pdf",
      title: "Beware of Fake Job Calls — Sanchar Saathi Citizen Alert",
    },
    impersonation: {
      ref: "DOT-SS-FAKE-CHALLAN",
      url: "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/FakeTrafficChallan.pdf",
      title: "Beware of Fake Traffic Challans — Government Impersonation Alert",
    },
    courier: {
      ref: "DOT-SS-PARCEL-SCAM",
      url: "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/UndeliverableParcelScam.pdf",
      title: "Beware of Undeliverable Parcel Scam — Sanchar Saathi Citizen Alert",
    },
  };

  return {
    async retrieve(_q, opts) {
      const cat = opts.scamCategory ?? "banking";
      const meta = categoryMap[cat];
      const chunk: RetrievedAdvisoryChunk = {
        chunkId: `p6-chunk-${cat}`,
        documentId: `p6-doc-${cat}`,
        externalRef: meta.ref,
        sourceCode: cat === "digital-arrest" ? "pib_mha_i4c" : cat === "banking" ? "rbi" : "dot_sanchar_saathi",
        sourceName: "Official Advisory",
        sourceShortName: "Official Advisory",
        documentTitle: meta.title,
        documentLanguage: "en",
        scamCategory: cat,
        officialUrl: meta.url,
        sourceOfficialUrl: "https://www.pib.gov.in",
        publishedAt: null,
        lastVerifiedAt: "2026-12-22T00:00:00.000Z",
        chunkText: `Official advisory covering ${cat}. Report financial cyber fraud to 1930 or cybercrime.gov.in.`,
        score: 0.034,
        vectorSimilarity: 0.77,
        ftsScore: 0.31,
      };
      return {
        chunks: [chunk],
        insufficientEvidence: false,
        retrievalMode: "hybrid",
        matchedCategories: [cat],
        topScore: 0.034,
        topVectorSimilarity: 0.77,
      };
    },
  };
}

function createOfflineMockLlm(): LlmProvider {
  return {
    providerName: "offline-mock-llm",
    modelName: "offline-mock-structured-v1",
    getMetadata: () => ({
      provider: "offline-mock-llm",
      model: "offline-mock-structured-v1",
      structuredOutputs: true,
    }),
    getUsageStats: () => ({
      requestCount: 0,
      dailyRequestsRemaining: 95,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      lastLatencyMs: 1,
    }),
    async generateStructuredAssessment(input) {
      const docId = input.retrievedAdvisories[0]?.documentId;
      return {
        riskLevel: input.minimumRiskFloor,
        scamCategory: input.candidateCategory,
        headline: "Potential fraud warning signs detected",
        summary: "Observed indicators align with official consumer cyber safety warnings.",
        warningSigns: input.detectedSignals.slice(0, 3).map((sig) => ({
          title: sig.descriptor,
          description: sig.descriptor,
          sourceSignalCode: sig.code,
        })),
        explanations: docId
          ? [{ claim: "Matches verified advisory.", supportingDocumentId: docId }]
          : [],
        immediateActions: [
          { title: "Verify first", description: "Report financial cyber fraud on 1930." },
        ],
        actionsToAvoid: ["Never share OTP or UPI PIN."],
        citedDocumentIds: docId ? [docId] : [],
        uncertaintyNote: "No automated check can guarantee safety.",
      };
    },
  };
}

describe("Phase 6A Expanded Evaluation Dataset & Reproducible Harness", () => {
  const sharedOcr = new TesseractOcrEngine({ maxWorkers: 1, timeoutMs: 15_000 });

  after(async () => {
    await sharedOcr.shutdown();
  });

  it("validates >=100 independent synthetic cases with full category, language, modality, and zero-leakage guarantees", () => {
    const integrity = validatePhase6DatasetIntegrity(allCases, fixturesDir);
    assert.equal(integrity.valid, true, JSON.stringify(integrity));
    assert.ok(allCases.length >= 100);
    assert.equal(integrity.nonSyntheticIds.length, 0);
    assert.equal(integrity.duplicateIds.length, 0);
    assert.equal(integrity.internalDuplicates.length, 0);
    assert.equal(integrity.leakageOverlaps.length, 0);

    const breakdown = computePhase6DatasetBreakdown(allCases);
    assert.equal(breakdown.byModality.text, 66);
    assert.equal(breakdown.byModality.url, 24);
    assert.equal(breakdown.byModality.screenshot, 18);

    for (const cat of ["digital-arrest", "upi", "banking", "jobs", "impersonation", "courier"]) {
      assert.ok((breakdown.byCategory[cat] ?? 0) >= 11, `Expected >=11 cases for ${cat}`);
    }
    assert.ok(breakdown.byLanguage.en > 0);
    assert.ok(breakdown.byLanguage.hi > 0);
    assert.ok(breakdown.byLanguage.hinglish > 0);
    assert.ok(breakdown.byLanguage.mixed > 0);
    assert.ok(breakdown.nonScamCases >= 30);
  });

  it("supports reproducible CLI parsing, deterministic seeded sampling, and modality/category slicing", () => {
    const parsed = parsePhase6EvalCliArgs([
      "--offline-mock",
      "--modality=url",
      "--category=banking",
      "--seed=42",
      "--limit=2",
      "--offset=1",
    ]);
    assert.equal(parsed.offlineMock, true);
    assert.equal(parsed.modality, "url");
    assert.equal(parsed.category, "banking");
    assert.equal(parsed.seed, 42);
    assert.equal(parsed.limit, 2);
    assert.equal(parsed.offset, 1);

    const sliceA = selectPhase6Cases(allCases, { seed: 2026, limit: 25 }).map((c) => c.id);
    const sliceB = selectPhase6Cases(allCases, { seed: 2026, limit: 25 }).map((c) => c.id);
    const sliceC = selectPhase6Cases(allCases, { seed: 777, limit: 25 }).map((c) => c.id);

    assert.deepEqual(sliceA, sliceB);
    assert.notDeepEqual(sliceA, sliceC);
    assert.equal(
      selectPhase6Cases(allCases, { modality: "screenshot" }).length,
      18,
    );
  });

  it("executes the full 108-case multimodal Phase 6 evaluation offline with zero privacy/safety/helpline violations", async () => {
    const summary = await runPhase6EvaluationSuite({
      cases: allCases,
      retriever: createOfflineMockRetriever(),
      llmProvider: createOfflineMockLlm(),
      ocrEngine: sharedOcr,
      evaluationType: "offline_mocked_pipeline",
    });

    assert.equal(summary.totalCases, 108);
    assert.equal(summary.safetyGuaranteeViolations, 0);
    assert.equal(summary.privacyLeakageViolations, 0);
    assert.equal(summary.helpline1930MisinfoViolations, 0);
    assert.equal(summary.structuredOutputSuccessRate, 1);
    assert.equal(summary.highRiskFalseNegatives, 0);
    assert.equal(summary.benignFalsePositives, 0);
    assert.equal(summary.citationValidityRate, 1);
    assert.equal(summary.claimSupportRate, 1);
    assert.ok(summary.expectedSignalRecall >= 0.95);
    assert.ok(summary.scamCategoryAccuracy >= 0.95);
    assert.ok(summary.exactRiskLevelMatchRate >= 0.95);

    const failingLlm: LlmProvider = {
      ...createOfflineMockLlm(),
      async generateStructuredAssessment() {
        throw new Error("Simulated Groq outage");
      },
    };
    await assert.rejects(
      () =>
        runPhase6EvaluationSuite({
          cases: selectPhase6Cases(allCases, { modality: "text", limit: 2 }),
          retriever: createOfflineMockRetriever(),
          llmProvider: failingLlm,
          ocrEngine: null,
          evaluationType: "live_groq_llm_dev",
        }),
      /refused silent fallback/i,
    );
  });

  it("measures local HTTP throughput, enforces maxConcurrent 503 backpressure, and enforces IP rate limiting", async () => {
    const { runLocalLoadAndConcurrencyTest } = await import("../src/analysis/loadTestRunner");
    const load = await runLocalLoadAndConcurrencyTest({
      totalSustainedRequests: 30,
      sustainedConcurrency: 3,
      maxConcurrent: 3,
      rateLimitMaxRequests: 15,
      mockRagDelayMs: 5,
      mockLlmDelayMs: 5,
      mockOcrDelayMs: 10,
    });

    assert.equal(load.mockedProvidersUsed, true);
    assert.equal(load.sustainedTextAndUrl.succeeded200, 30);
    assert.equal(load.sustainedTextAndUrl.otherErrors, 0);
    assert.ok(load.sustainedTextAndUrl.throughputReqPerSec > 0);
    assert.ok(load.sustainedTextAndUrl.peakInFlightObserved <= 3);

    assert.equal(load.textConcurrencyBurst.succeeded200, 3);
    assert.equal(load.textConcurrencyBurst.rejectedBusy503, 7);
    assert.equal(load.textConcurrencyBurst.retryAfterHeaderPresentOn503, true);
    assert.equal(load.textConcurrencyBurst.inFlightAfterCompletion, 0);

    assert.equal(load.ocrPreprocessingBurst.succeeded200, 3);
    assert.equal(load.ocrPreprocessingBurst.rejectedBusy503, 3);

    assert.equal(load.rateLimitEnforcement.allowedBeforeLimit, 15);
    assert.equal(load.rateLimitEnforcement.rejectedRateLimit429, 8);
    assert.equal(load.rateLimitEnforcement.healthChecks200WhileThrottled, 3);
    assert.equal(load.rateLimitEnforcement.retryAfterHeaderPresentOn429, true);
  });

  it("evaluates 1930/safety checks per output field without cross-field regex false positives", async () => {
    const crossFieldLlm: LlmProvider = {
      ...createOfflineMockLlm(),
      async generateStructuredAssessment(input) {
        const docId = input.retrievedAdvisories[0]?.documentId;
        return {
          riskLevel: input.minimumRiskFloor,
          scamCategory: input.candidateCategory,
          headline: "High-risk digital fraud detected",
          summary: "Verify independently instead of responding to this scam.",
          warningSigns: [],
          explanations: docId
            ? [{ claim: "Matches RBI advisory.", supportingDocumentId: docId }]
            : [],
          immediateActions: [
            {
              title: "Report this scam",
              description: "1930 and cybercrime.gov.in accept financial fraud reports.",
            },
          ],
          actionsToAvoid: ["Do not share OTP or UPI PIN."],
          citedDocumentIds: docId ? [docId] : [],
          uncertaintyNote: "No automated system can guarantee safety.",
        };
      },
    };

    const crossSummary = await runPhase6EvaluationSuite({
      cases: selectPhase6Cases(allCases, { modality: "text", limit: 2 }),
      retriever: createOfflineMockRetriever(),
      llmProvider: crossFieldLlm,
      ocrEngine: null,
      evaluationType: "offline_mocked_pipeline",
    });

    assert.equal(crossSummary.llmSucceededCases, 2);
    assert.equal(crossSummary.fallbackCases, 0);
    assert.equal(crossSummary.helpline1930MisinfoViolations, 0);
    assert.equal(crossSummary.safetyGuaranteeViolations, 0);
  });

  it("validates Docker multi-stage configs and Kubernetes manifests for non-root, probes, limits, and secret safety", () => {
    const repoRoot = path.resolve(__dirname, "../..");
    const dockerIgnore = fs.readFileSync(path.join(repoRoot, ".dockerignore"), "utf8");
    const backendDocker = fs.readFileSync(path.join(repoRoot, "backend/Dockerfile"), "utf8");
    const frontendDocker = fs.readFileSync(path.join(repoRoot, "frontend/Dockerfile"), "utf8");
    const compose = fs.readFileSync(path.join(repoRoot, "docker-compose.yml"), "utf8");

    assert.match(dockerIgnore, /^\.env$/m);
    assert.match(backendDocker, /USER satark/);
    assert.match(backendDocker, /HEALTHCHECK[\s\S]*\/api\/health/);
    assert.match(backendDocker, /backend\/src\/db\/migrations/);
    assert.match(frontendDocker, /USER satark/);
    assert.match(frontendDocker, /HEALTHCHECK[\s\S]*3000/);
    assert.match(compose, /pgvector\/pgvector:pg16/);
    assert.match(compose, /no-new-privileges:true/);

    const k8sDir = path.join(repoRoot, "k8s");
    const expectedManifests = [
      "namespace.yaml",
      "configmap.yaml",
      "secret.example.yaml",
      "postgres-pvc.yaml",
      "postgres-deployment.yaml",
      "postgres-service.yaml",
      "backend-deployment.yaml",
      "backend-service.yaml",
      "frontend-deployment.yaml",
      "frontend-service.yaml",
    ];
    for (const file of expectedManifests) {
      assert.equal(fs.existsSync(path.join(k8sDir, file)), true, `Missing k8s/${file}`);
    }

    const backendK8s = fs.readFileSync(path.join(k8sDir, "backend-deployment.yaml"), "utf8");
    const frontendK8s = fs.readFileSync(path.join(k8sDir, "frontend-deployment.yaml"), "utf8");
    const secretTemplate = fs.readFileSync(path.join(k8sDir, "secret.example.yaml"), "utf8");

    for (const manifest of [backendK8s, frontendK8s]) {
      assert.match(manifest, /runAsNonRoot:\s*true/);
      assert.match(manifest, /allowPrivilegeEscalation:\s*false/);
      assert.match(manifest, /resources:/);
      assert.match(manifest, /livenessProbe:/);
      assert.match(manifest, /readinessProbe:/);
    }
    assert.match(backendK8s, /path:\s*\/api\/health/);
    assert.match(backendK8s, /path:\s*\/api\/ready/);
    assert.match(secretTemplate, /REPLACE_WITH_/);
    assert.equal(/AIza|gsk_|BEGIN PRIVATE KEY/.test(secretTemplate), false);
  });
});
