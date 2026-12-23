import fs from "node:fs";
import path from "node:path";
import type { LlmProvider, ScamCategory } from "../ai/llmProvider";
import { GeminiEmbeddingProvider } from "../ai/geminiEmbeddingProvider";
import { GroqLlmProvider } from "../ai/groqLlmProvider";
import { env } from "../config/env";
import { createDatabaseClient } from "../db/pool";
import { verifyDatabaseWriteTarget } from "../db/safetyGuard";
import { TesseractOcrEngine } from "../ocr/ocrService";
import { PostgresAdvisoryRepository } from "../repositories/advisoryRepository";
import { PostgresHybridKnowledgeRetriever } from "../retrieval/hybridRetriever";
import type { KnowledgeRetriever, RetrievedAdvisoryChunk } from "../retrieval/knowledgeRetriever";
import { createLogger } from "../utils/logger";
import {
  computePhase6DatasetBreakdown,
  runPhase6EvaluationSuite,
  selectPhase6Cases,
  validatePhase6DatasetIntegrity,
  type Phase6EvalCase,
  type Phase6EvalLanguage,
  type Phase6EvalModality,
  type Phase6ScenarioGroup,
  type Phase6SelectionOptions,
} from "./phase6EvalRunner";

export interface Phase6CliArgs extends Phase6SelectionOptions {
  offlineMock: boolean;
  fallbackOnly: boolean;
  recordLiveFallbacks: boolean;
  delayMs?: number;
  outPath?: string;
}

export function parsePhase6EvalCliArgs(argv: readonly string[]): Phase6CliArgs {
  const getArgValue = (prefix: string): string | undefined =>
    argv.find((a) => a.startsWith(prefix))?.slice(prefix.length).trim() || undefined;

  const parseNum = (prefix: string): number | undefined => {
    const val = getArgValue(prefix);
    if (!val) return undefined;
    const n = Number(val);
    return Number.isInteger(n) ? n : undefined;
  };

  return {
    offlineMock: argv.includes("--offline-mock"),
    fallbackOnly: argv.includes("--fallback-only"),
    recordLiveFallbacks: argv.includes("--record-live-fallbacks"),
    delayMs: parseNum("--delay-ms="),
    modality: (getArgValue("--modality=") as Phase6EvalModality | "all" | undefined) ?? "all",
    category: (getArgValue("--category=") as ScamCategory | "all" | undefined) ?? "all",
    language: (getArgValue("--language=") as Phase6EvalLanguage | "all" | undefined) ?? "all",
    scenarioGroup:
      (getArgValue("--group=") as Phase6ScenarioGroup | "all" | undefined) ?? "all",
    seed: parseNum("--seed="),
    offset: parseNum("--offset="),
    limit: parseNum("--limit="),
    outPath: getArgValue("--out="),
  };
}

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
      const candidateCat = opts.scamCategory;
      const cat: ScamCategory =
        candidateCat && candidateCat in categoryMap
          ? (candidateCat as ScamCategory)
          : "banking";
      const meta = categoryMap[cat];
      const chunk: RetrievedAdvisoryChunk = {
        chunkId: `mock-chunk-${cat}`,
        documentId: `mock-doc-${cat}`,
        externalRef: meta.ref,
        sourceCode: cat === "digital-arrest" ? "pib_mha_i4c" : cat === "banking" ? "rbi" : "dot_sanchar_saathi",
        sourceName: "Official Mock Advisory",
        sourceShortName: "Official Advisory",
        documentTitle: meta.title,
        documentLanguage: "en",
        scamCategory: cat,
        officialUrl: meta.url,
        sourceOfficialUrl: "https://www.pib.gov.in",
        publishedAt: null,
        lastVerifiedAt: "2026-12-22T00:00:00.000Z",
        chunkText: `Official advisory for ${cat}. Report financial cyber fraud to 1930 or cybercrime.gov.in.`,
        score: 0.034,
        vectorSimilarity: 0.76,
        ftsScore: 0.3,
      };
      return {
        chunks: [chunk],
        insufficientEvidence: false,
        retrievalMode: "hybrid",
        matchedCategories: [cat],
        topScore: 0.034,
        topVectorSimilarity: 0.76,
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
        headline:
          input.resultLanguage === "hi"
            ? "धोखाधड़ी के चेतावनी संकेत पाए गए"
            : "Potential fraud warning signs detected",
        summary:
          input.resultLanguage === "hi"
            ? "संदेश या लिंक में आधिकारिक सलाह के अनुरूप संदिग्ध संकेत मिले हैं।"
            : "Observed patterns align with documented consumer fraud warnings.",
        warningSigns: input.detectedSignals.slice(0, 3).map((sig) => ({
          icon: "error" as const,
          title: sig.descriptor,
          description: sig.descriptor,
          sourceSignalCode: sig.code,
        })),
        explanations: docId
          ? [{ claim: "Matches verified cyber safety advisory.", supportingDocumentId: docId }]
          : [],
        immediateActions: [
          {
            title: input.resultLanguage === "hi" ? "तुरंत रुकें" : "Pause and verify",
            description:
              input.resultLanguage === "hi"
                ? "वित्तीय धोखाधड़ी की रिपोर्ट 1930 पर करें।"
                : "Verify via official channels or report financial cyber fraud to 1930.",
          },
        ],
        actionsToAvoid: [
          input.resultLanguage === "hi"
            ? "OTP या UPI PIN कभी साझा न करें।"
            : "Never share OTP, UPI PIN, or remote screen access.",
        ],
        citedDocumentIds: docId ? [docId] : [],
        uncertaintyNote:
          input.resultLanguage === "hi"
            ? "कोई भी जांच सुरक्षा की गारंटी नहीं दे सकती।"
            : "Automated checks can never guarantee safety.",
      };
    },
  };
}

async function main(): Promise<void> {
  const cli = parsePhase6EvalCliArgs(process.argv.slice(2));
  const logger = createLogger(env.logLevel);
  const fixturesDir = path.resolve(__dirname, "../../tests/fixtures");
  const datasetPath = path.join(fixturesDir, "phase6-eval-dataset.json");

  const allCases = JSON.parse(fs.readFileSync(datasetPath, "utf8")) as Phase6EvalCase[];
  const integrity = validatePhase6DatasetIntegrity(allCases, fixturesDir);
  if (!integrity.valid) {
    throw new Error(
      `Phase 6 dataset failed integrity validation: ${JSON.stringify(integrity)}`,
    );
  }

  const selectedCases = selectPhase6Cases(allCases, cli);
  const breakdown = computePhase6DatasetBreakdown(selectedCases);

  const ocrEngine = selectedCases.some((c) => c.modality === "screenshot")
    ? new TesseractOcrEngine({
        maxFileBytes: env.ocrMaxFileBytes,
        maxInputPixels: env.ocrMaxInputPixels,
        timeoutMs: env.ocrTimeoutMs,
        maxWorkers: env.ocrMaxWorkers,
        minConfidence: env.ocrMinConfidence,
        logger,
      })
    : null;

  const db = cli.offlineMock ? null : createDatabaseClient(env, logger);

  try {
    let retriever: KnowledgeRetriever;
    let llmProvider: LlmProvider | null = null;
    let embeddingProvider: GeminiEmbeddingProvider | null = null;
    let evaluationType: "offline_mocked_pipeline" | "deterministic_rag_dev" | "live_groq_llm_dev";

    if (cli.offlineMock) {
      retriever = createOfflineMockRetriever();
      llmProvider = createOfflineMockLlm();
      evaluationType = "offline_mocked_pipeline";
    } else {
      if (!db || !db.isConfigured) {
        throw new Error(
          "DATABASE_URL must be configured for non-mock evaluation (or pass --offline-mock).",
        );
      }
      // Guard: refuse running evaluation against production database/branch
      await verifyDatabaseWriteTarget(db, {
        nodeEnv: env.nodeEnv,
        databaseUrl: env.databaseUrl,
        expectedDatabaseName: process.env.EXPECTED_TEST_DATABASE,
        expectedNeonBranchId: process.env.EXPECTED_NEON_BRANCH_ID,
        allowProduction: false,
      });

      embeddingProvider = env.geminiApiKey
        ? new GeminiEmbeddingProvider({
            apiKey: env.geminiApiKey,
            modelName: env.geminiEmbeddingModel,
            dimensions: env.embeddingDimensions,
            timeoutMs: env.geminiEmbeddingTimeoutMs,
            maxRetries: env.geminiEmbeddingMaxRetries,
            minIntervalMs: env.geminiEmbeddingMinIntervalMs,
            maxRequestsPerDay: env.geminiEmbeddingMaxRpd,
            logger,
          })
        : null;

      retriever = new PostgresHybridKnowledgeRetriever(
        new PostgresAdvisoryRepository(db),
        embeddingProvider,
        logger,
      );

      const useGroq = Boolean(env.groqApiKey) && !cli.fallbackOnly;
      if (useGroq) {
        llmProvider = new GroqLlmProvider({
          apiKey: env.groqApiKey!,
          model: env.groqModel,
          baseUrl: env.groqBaseUrl,
          timeoutMs: env.groqTimeoutMs,
          maxRetries: Math.max(env.groqMaxRetries, 3),
          maxRequestsPerDay: env.groqMaxRpd,
          logger,
        });
        evaluationType = "live_groq_llm_dev";
      } else {
        evaluationType = "deterministic_rag_dev";
      }
    }

    const summary = await runPhase6EvaluationSuite({
      cases: selectedCases,
      retriever,
      llmProvider,
      ocrEngine,
      evaluationType,
      seed: cli.seed ?? null,
      recordLiveFallbacks: cli.recordLiveFallbacks,
      interCaseLlmDelayMs:
        cli.delayMs !== undefined
          ? Math.max(0, cli.delayMs)
          : evaluationType === "live_groq_llm_dev"
            ? 8_500
            : 0,
      logger,
    });

    const outputPayload = {
      event: "phase6_evaluation_report",
      datasetBreakdown: breakdown,
      integrityValid: integrity.valid,
      ...summary,
      embeddingUsage: embeddingProvider?.getUsageStats() ?? null,
      llmUsage: llmProvider?.getUsageStats() ?? null,
    };

    if (cli.outPath) {
      fs.writeFileSync(path.resolve(cli.outPath), JSON.stringify(outputPayload, null, 2), "utf8");
    }

    console.log(JSON.stringify(outputPayload, null, 2));
  } finally {
    await ocrEngine?.shutdown();
    await db?.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(
      JSON.stringify({
        level: "error",
        message: err instanceof Error ? err.message : "Phase 6 evaluation failed",
      }),
    );
    process.exit(1);
  });
}
