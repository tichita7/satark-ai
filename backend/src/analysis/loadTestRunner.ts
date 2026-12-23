import http from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";
import type { LlmProvider, ScamCategory } from "../ai/llmProvider";
import { createApp } from "../app";
import type { AppConfig } from "../config/env";
import type { DatabaseClient } from "../db/pool";
import type { OcrEngine } from "../ocr/ocrService";
import { validateAndPreprocessScreenshot } from "../ocr/imageValidator";
import type { KnowledgeRetriever, RetrievedAdvisoryChunk } from "../retrieval/knowledgeRetriever";
import type { Logger } from "../utils/logger";
import { renderSyntheticScreenshot } from "./multimodalEvalRunner";

export interface LoadTestOptions {
  totalSustainedRequests?: number;
  sustainedConcurrency?: number;
  maxConcurrent?: number;
  rateLimitMaxRequests?: number;
  mockRagDelayMs?: number;
  mockLlmDelayMs?: number;
  mockOcrDelayMs?: number;
}

export interface LoadLatencyStats {
  count: number;
  minMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

export interface SustainedStageMetrics {
  requestsAttempted: number;
  succeeded200: number;
  rejectedBusy503: number;
  rejectedRateLimit429: number;
  otherErrors: number;
  durationMs: number;
  throughputReqPerSec: number;
  latency: LoadLatencyStats;
  peakInFlightObserved: number;
}

export interface ConcurrencyBurstMetrics {
  burstRequests: number;
  maxConcurrentConfigured: number;
  succeeded200: number;
  rejectedBusy503: number;
  retryAfterHeaderPresentOn503: boolean;
  peakInFlightObserved: number;
  durationMs: number;
  inFlightAfterCompletion: number;
}

export interface RateLimitBurstMetrics {
  rateLimitMaxRequests: number;
  totalSent: number;
  allowedBeforeLimit: number;
  rejectedRateLimit429: number;
  healthChecks200WhileThrottled: number;
  retryAfterHeaderPresentOn429: boolean;
}

export interface OcrConcurrencyMetrics {
  burstUploads: number;
  maxConcurrentConfigured: number;
  succeeded200: number;
  rejectedBusy503: number;
  durationMs: number;
  latency: LoadLatencyStats;
}

export interface LoadTestSummary {
  event: "phase6_load_concurrency_report";
  mockedProvidersUsed: true;
  sustainedTextAndUrl: SustainedStageMetrics;
  textConcurrencyBurst: ConcurrencyBurstMetrics;
  ocrPreprocessingBurst: OcrConcurrencyMetrics;
  rateLimitEnforcement: RateLimitBurstMetrics;
  memoryMb: {
    rssBefore: number;
    rssAfter: number;
    rssDelta: number;
    heapUsedBefore: number;
    heapUsedAfter: number;
    heapDelta: number;
  };
}

function summarizeLatencies(samples: readonly number[]): LoadLatencyStats {
  if (samples.length === 0) {
    return { count: 0, minMs: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, maxMs: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const p50 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.5))]!;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!;
  return {
    count: sorted.length,
    minMs: Math.round(sorted[0]! * 100) / 100,
    avgMs: Math.round((sum / sorted.length) * 100) / 100,
    p50Ms: Math.round(p50 * 100) / 100,
    p95Ms: Math.round(p95 * 100) / 100,
    maxMs: Math.round(sorted[sorted.length - 1]! * 100) / 100,
  };
}

function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

function createSilentLogger(): Logger {
  return {
    debug() {},
    info() {},
    warn() {},
    error() {},
  };
}

function createLoadDbClient(): DatabaseClient {
  const emptyResult = {
    command: "SELECT",
    rowCount: 0,
    oid: 0,
    fields: [],
    rows: [],
  };
  return {
    isConfigured: false,
    async query() {
      return emptyResult as never;
    },
    async withTransaction(fn) {
      return fn({
        async query() {
          return emptyResult as never;
        },
      });
    },
    async checkReadiness() {
      return { configured: false, database: "not_configured", pgvector: "unknown" };
    },
    async close() {},
  };
}

function createMockLoadRetriever(delayMs: number, onEnter?: () => void, onExit?: () => void): KnowledgeRetriever {
  return {
    async retrieve(_q, opts) {
      onEnter?.();
      try {
        await sleep(delayMs);
        const candidateCat = opts.scamCategory;
        const cat: ScamCategory =
          candidateCat === "digital-arrest" ||
          candidateCat === "upi" ||
          candidateCat === "banking" ||
          candidateCat === "jobs" ||
          candidateCat === "impersonation" ||
          candidateCat === "courier"
            ? candidateCat
            : "banking";
        const chunk: RetrievedAdvisoryChunk = {
          chunkId: `load-chunk-${cat}`,
          documentId: `load-doc-${cat}`,
          externalRef: "RBI-BEAWARE-EN",
          sourceCode: "rbi",
          sourceName: "Reserve Bank of India",
          sourceShortName: "RBI",
          documentTitle: "RBI BE(A)WARE — Modus Operandi of Financial Frauds",
          documentLanguage: "en",
          scamCategory: cat,
          officialUrl:
            "https://www.rbi.org.in/commonman/Upload/english/Content/PDFs/English%20BEAWARE.pdf",
          sourceOfficialUrl: "https://www.rbi.org.in",
          publishedAt: null,
          lastVerifiedAt: "2026-12-22T00:00:00.000Z",
          chunkText: "Never share OTP, UPI PIN, or remote access. Report fraud to 1930.",
          score: 0.032,
          vectorSimilarity: 0.78,
          ftsScore: 0.35,
        };
        return {
          chunks: [chunk],
          insufficientEvidence: false,
          retrievalMode: "hybrid",
          matchedCategories: [cat],
          topScore: 0.032,
          topVectorSimilarity: 0.78,
        };
      } finally {
        onExit?.();
      }
    },
  };
}

function createMockLoadLlm(delayMs: number): LlmProvider {
  return {
    providerName: "mock-load-llm",
    modelName: "mock-load-llm-v1",
    getMetadata: () => ({
      provider: "mock-load-llm",
      model: "mock-load-llm-v1",
      structuredOutputs: true,
    }),
    getUsageStats: () => ({
      requestCount: 0,
      dailyRequestsRemaining: 95,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      lastLatencyMs: delayMs,
    }),
    async generateStructuredAssessment(input) {
      await sleep(delayMs);
      const docId = input.retrievedAdvisories[0]?.documentId;
      return {
        riskLevel: input.minimumRiskFloor,
        scamCategory: input.candidateCategory,
        headline: "Potential fraud warning signs detected",
        summary: "Observed patterns align with documented cyber fraud advisories.",
        warningSigns: input.detectedSignals.slice(0, 2).map((s) => ({
          icon: "error" as const,
          title: s.descriptor,
          description: s.descriptor,
          sourceSignalCode: s.code,
        })),
        explanations: docId
          ? [{ claim: "Matches RBI fraud warning guidance.", supportingDocumentId: docId }]
          : [],
        immediateActions: [
          {
            title: "Verify safely",
            description: "Contact official channels or report financial cyber fraud on 1930.",
          },
        ],
        actionsToAvoid: ["Never share OTP or UPI PIN."],
        citedDocumentIds: docId ? [docId] : [],
        uncertaintyNote: "Automated analysis cannot guarantee safety.",
      };
    },
  };
}

function createMockLoadOcrEngine(delayMs: number): OcrEngine {
  return {
    async extractText(imageBuffer, opts) {
      const started = Date.now();
      const validated = await validateAndPreprocessScreenshot(imageBuffer, opts.declaredMimeType, {
        maxFileBytes: 10_485_760,
        maxInputPixels: 25_000_000,
      });
      await sleep(delayMs);
      return {
        extractedText: "URGENT: Your bank KYC is suspended. Share OTP immediately to avoid block.",
        summary: {
          confidence: 92,
          qualityStatus: "good",
          detectedScripts: "en",
          extractedCharCount: 73,
          readableWordCount: 12,
          mimeType: validated.mimeType,
          width: validated.processedWidth,
          height: validated.processedHeight,
          orientationNormalized: validated.orientationNormalized,
          ocrDurationMs: Date.now() - started,
        },
      };
    },
    async shutdown() {},
  };
}

function createBaseLoadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: "test",
    port: 0,
    corsOrigins: ["http://localhost:3000"],
    logLevel: "error",
    trustProxy: false,
    requestBodyLimit: "1mb",
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 60,
    databaseUrl: undefined,
    dbPoolMax: 5,
    dbIdleTimeoutMs: 10_000,
    dbConnectionTimeoutMs: 2_000,
    dbSsl: false,
    embeddingDimensions: 768,
    geminiApiKey: undefined,
    geminiEmbeddingModel: "gemini-embedding-001",
    geminiEmbeddingTimeoutMs: 15_000,
    geminiEmbeddingMaxRetries: 2,
    geminiEmbeddingMinIntervalMs: 0,
    geminiEmbeddingMaxRpd: 900,
    ingestMaxBytes: 10_485_760,
    ingestTimeoutMs: 20_000,
    groqApiKey: undefined,
    groqModel: "openai/gpt-oss-120b",
    groqBaseUrl: "https://api.groq.com/openai/v1",
    groqTimeoutMs: 15_000,
    groqMaxRetries: 1,
    groqMaxConcurrent: 3,
    groqMaxRpd: 95,
    analysisTimeoutMs: 25_000,
    ocrMaxFileBytes: 10_485_760,
    ocrMaxInputPixels: 25_000_000,
    ocrTimeoutMs: 15_000,
    ocrMaxWorkers: 2,
    ocrMinConfidence: 35,
    firebaseProjectId: undefined,
    firebaseClientEmail: undefined,
    firebasePrivateKey: undefined,
    ...overrides,
  };
}

async function startLocalApp(app: Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export async function runLocalLoadAndConcurrencyTest(
  options: LoadTestOptions = {},
): Promise<LoadTestSummary> {
  const totalSustainedRequests = options.totalSustainedRequests ?? 60;
  const maxConcurrent = options.maxConcurrent ?? 3;
  const sustainedConcurrency = options.sustainedConcurrency ?? maxConcurrent;
  const rateLimitMaxRequests = options.rateLimitMaxRequests ?? 30;
  const mockRagDelayMs = options.mockRagDelayMs ?? 10;
  const mockLlmDelayMs = options.mockLlmDelayMs ?? 15;
  const mockOcrDelayMs = options.mockOcrDelayMs ?? 20;

  const memBefore = process.memoryUsage();

  // Stage 1 & 2: Sustained throughput + burst concurrency (elevated rate limit so concurrency dominates)
  let activeInWorkflow = 0;
  let peakInFlightSustained = 0;

  const sustainedSetup = createApp({
    config: createBaseLoadConfig({
      rateLimitMaxRequests: 10_000,
      groqMaxConcurrent: maxConcurrent,
    }),
    logger: createSilentLogger(),
    db: createLoadDbClient(),
    retriever: createMockLoadRetriever(
      mockRagDelayMs,
      () => {
        activeInWorkflow += 1;
        if (activeInWorkflow > peakInFlightSustained) {
          peakInFlightSustained = activeInWorkflow;
        }
      },
      () => {
        activeInWorkflow = Math.max(0, activeInWorkflow - 1);
      },
    ),
    llmProvider: createMockLoadLlm(mockLlmDelayMs),
    ocrEngine: createMockLoadOcrEngine(mockOcrDelayMs),
  });

  const srv1 = await startLocalApp(sustainedSetup.app);
  let sustainedTextAndUrl: SustainedStageMetrics;
  let textConcurrencyBurst: ConcurrencyBurstMetrics;
  let ocrPreprocessingBurst: OcrConcurrencyMetrics;

  try {
    const sustainedLatencies: number[] = [];
    let succeeded200 = 0;
    let rejectedBusy503 = 0;
    let rejectedRateLimit429 = 0;
    let otherErrors = 0;
    let cursor = 0;
    const sustainedStart = performance.now();

    const workerLoop = async () => {
      while (true) {
        const idx = cursor;
        cursor += 1;
        if (idx >= totalSustainedRequests) break;

        const isUrl = idx % 3 === 0;
        const reqStart = performance.now();
        const res = isUrl
          ? await fetch(`${srv1.baseUrl}/api/analyze/url`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                url: "http://sbi-kyc-update.invalid/login",
                resultLanguage: "en",
              }),
            })
          : await fetch(`${srv1.baseUrl}/api/analyze/text`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                textContent:
                  "URGENT: Your bank KYC will be blocked today. Share OTP immediately.",
                resultLanguage: "en",
              }),
            });
        await res.arrayBuffer();
        sustainedLatencies.push(performance.now() - reqStart);

        if (res.status === 200) succeeded200 += 1;
        else if (res.status === 503) rejectedBusy503 += 1;
        else if (res.status === 429) rejectedRateLimit429 += 1;
        else otherErrors += 1;
      }
    };

    await Promise.all(Array.from({ length: sustainedConcurrency }, () => workerLoop()));
    const sustainedDurationMs = Math.max(1, performance.now() - sustainedStart);

    sustainedTextAndUrl = {
      requestsAttempted: totalSustainedRequests,
      succeeded200,
      rejectedBusy503,
      rejectedRateLimit429,
      otherErrors,
      durationMs: Math.round(sustainedDurationMs * 100) / 100,
      throughputReqPerSec:
        Math.round((totalSustainedRequests / (sustainedDurationMs / 1000)) * 100) / 100,
      latency: summarizeLatencies(sustainedLatencies),
      peakInFlightObserved: peakInFlightSustained,
    };

    // Stage 2: Concurrency burst above maxConcurrent (N=10 simultaneous arrivals)
    activeInWorkflow = 0;
    let peakBurst = 0;
    // Track concurrency accurately with slower burst orchestrator setup
    const burstAppSetup = createApp({
      config: createBaseLoadConfig({
        rateLimitMaxRequests: 10_000,
        groqMaxConcurrent: maxConcurrent,
      }),
      logger: createSilentLogger(),
      db: createLoadDbClient(),
      retriever: createMockLoadRetriever(
        50,
        () => {
          activeInWorkflow += 1;
          if (activeInWorkflow > peakBurst) peakBurst = activeInWorkflow;
        },
        () => {
          activeInWorkflow = Math.max(0, activeInWorkflow - 1);
        },
      ),
      llmProvider: createMockLoadLlm(50),
      ocrEngine: createMockLoadOcrEngine(mockOcrDelayMs),
    });

    const srvBurst = await startLocalApp(burstAppSetup.app);
    try {
      const burstCount = maxConcurrent + 7;
      const burstStart = performance.now();
      const burstResponses = await Promise.all(
        Array.from({ length: burstCount }, () =>
          fetch(`${srvBurst.baseUrl}/api/analyze/text`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              textContent: "CBI cyber cell digital arrest Skype call transfer money now.",
              resultLanguage: "en",
            }),
          }),
        ),
      );
      const burstDurationMs = Math.round((performance.now() - burstStart) * 100) / 100;
      const retryAfter503 = burstResponses
        .filter((r) => r.status === 503)
        .every((r) => r.headers.get("retry-after") === "5");

      textConcurrencyBurst = {
        burstRequests: burstCount,
        maxConcurrentConfigured: maxConcurrent,
        succeeded200: burstResponses.filter((r) => r.status === 200).length,
        rejectedBusy503: burstResponses.filter((r) => r.status === 503).length,
        retryAfterHeaderPresentOn503:
          burstResponses.some((r) => r.status === 503) && retryAfter503,
        peakInFlightObserved: peakBurst,
        durationMs: burstDurationMs,
        inFlightAfterCompletion: activeInWorkflow,
      };
    } finally {
      await srvBurst.close();
      await burstAppSetup.shutdownResources();
    }

    // Stage 3: Multipart screenshot upload + Sharp preprocessing burst
    const samplePng = await renderSyntheticScreenshot({
      id: "load-ocr-sample",
      language: "en",
      lines: ["URGENT: Your KYC is expired", "Share OTP immediately"],
      referenceText: "URGENT: Your KYC is expired Share OTP immediately",
      resultLanguage: "en",
      expectedRiskFloor: "high",
      expectedCategory: "banking",
      variant: "clean_png",
    });

    const ocrBurstCount = maxConcurrent + 3;
    const ocrLatencies: number[] = [];
    const ocrStart = performance.now();
    const ocrResponses = await Promise.all(
      Array.from({ length: ocrBurstCount }, async () => {
        const reqStart = performance.now();
        const form = new FormData();
        form.append("resultLanguage", "en");
        form.append(
          "image",
          new Blob([new Uint8Array(samplePng.buffer)], { type: "image/png" }),
          "sample.png",
        );
        const res = await fetch(`${srv1.baseUrl}/api/analyze/image`, {
          method: "POST",
          body: form,
        });
        await res.arrayBuffer();
        ocrLatencies.push(performance.now() - reqStart);
        return res.status;
      }),
    );

    ocrPreprocessingBurst = {
      burstUploads: ocrBurstCount,
      maxConcurrentConfigured: maxConcurrent,
      succeeded200: ocrResponses.filter((s) => s === 200).length,
      rejectedBusy503: ocrResponses.filter((s) => s === 503).length,
      durationMs: Math.round((performance.now() - ocrStart) * 100) / 100,
      latency: summarizeLatencies(ocrLatencies),
    };
  } finally {
    await srv1.close();
    await sustainedSetup.shutdownResources();
  }

  // Stage 4: IP Rate Limiting & /api/health bypass check
  const rlSetup = createApp({
    config: createBaseLoadConfig({
      rateLimitMaxRequests,
      groqMaxConcurrent: 10,
    }),
    logger: createSilentLogger(),
    db: createLoadDbClient(),
    retriever: createMockLoadRetriever(1),
    llmProvider: createMockLoadLlm(1),
    ocrEngine: null,
  });

  const srvRl = await startLocalApp(rlSetup.app);
  let rateLimitEnforcement: RateLimitBurstMetrics;
  try {
    const totalToSend = rateLimitMaxRequests + 8;
    let allowedBeforeLimit = 0;
    let rejected429 = 0;
    let retryAfter429Ok = true;

    for (let i = 0; i < totalToSend; i += 1) {
      const res = await fetch(`${srvRl.baseUrl}/api/analyze/url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://example.com/status",
          resultLanguage: "en",
        }),
      });
      await res.arrayBuffer();
      if (res.status === 200) {
        allowedBeforeLimit += 1;
      } else if (res.status === 429) {
        rejected429 += 1;
        if (!res.headers.get("retry-after")) {
          retryAfter429Ok = false;
        }
      }
    }

    let healthChecks200WhileThrottled = 0;
    for (let h = 0; h < 3; h += 1) {
      const healthRes = await fetch(`${srvRl.baseUrl}/api/health`);
      await healthRes.arrayBuffer();
      if (healthRes.status === 200) healthChecks200WhileThrottled += 1;
    }

    rateLimitEnforcement = {
      rateLimitMaxRequests,
      totalSent: totalToSend,
      allowedBeforeLimit,
      rejectedRateLimit429: rejected429,
      healthChecks200WhileThrottled,
      retryAfterHeaderPresentOn429: rejected429 > 0 && retryAfter429Ok,
    };
  } finally {
    await srvRl.close();
    await rlSetup.shutdownResources();
  }

  const memAfter = process.memoryUsage();
  const toMb = (bytes: number) => Math.round((bytes / 1_048_576) * 100) / 100;

  return {
    event: "phase6_load_concurrency_report",
    mockedProvidersUsed: true,
    sustainedTextAndUrl,
    textConcurrencyBurst,
    ocrPreprocessingBurst,
    rateLimitEnforcement,
    memoryMb: {
      rssBefore: toMb(memBefore.rss),
      rssAfter: toMb(memAfter.rss),
      rssDelta: Math.round((toMb(memAfter.rss) - toMb(memBefore.rss)) * 100) / 100,
      heapUsedBefore: toMb(memBefore.heapUsed),
      heapUsedAfter: toMb(memAfter.heapUsed),
      heapDelta: Math.round((toMb(memAfter.heapUsed) - toMb(memBefore.heapUsed)) * 100) / 100,
    },
  };
}
