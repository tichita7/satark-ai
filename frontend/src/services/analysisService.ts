import { DEMO_ANALYSIS_RESULTS } from "@/data/fixtures";
import type {
  AnalysisRequest,
  BackendSessionPayload,
  HistoryRecord,
  Language,
  LiveAnalysisResult,
  OutcomeKey,
  VerifiedReportingResource,
} from "@/types/analysis";

export const DEFAULT_API_BASE_URL = "http://localhost:4000";
export const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;
export const DEFAULT_ANALYSIS_TIMEOUT_MS = 30_000;
const BACKEND_AWAKE_CACHE_TTL_MS = 4 * 60 * 1000;

let lastBackendAwakeAtMs = 0;

export function resetBackendWakeStateForTests(): void {
  lastBackendAwakeAtMs = 0;
}

export function isLocalBackendUrl(apiBase: string): boolean {
  try {
    const host = new URL(apiBase).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export interface EnsureBackendAwakeOptions {
  signal?: AbortSignal;
  onWakingUp?: () => void;
  probeTimeoutMs?: number;
  maxTotalWaitMs?: number;
  retryDelayMs?: number;
  maxAttempts?: number;
  forcePreflight?: boolean;
}

/**
 * Probes lightweight GET /api/health with bounded retries when calling a remote
 * sleeping Render free-tier backend, avoiding duplicate POST analysis/LLM calls.
 */
export async function ensureBackendAwake(
  options: EnsureBackendAwakeOptions = {},
): Promise<void> {
  const apiBase = getApiBaseUrl();
  if (Date.now() - lastBackendAwakeAtMs < BACKEND_AWAKE_CACHE_TTL_MS) {
    return;
  }
  if (isLocalBackendUrl(apiBase) && !options.forcePreflight) {
    return;
  }

  const maxAttempts = Math.max(1, Math.min(5, options.maxAttempts ?? 4));
  const initialProbeMs = options.probeTimeoutMs ?? 3_500;
  const maxTotalWaitMs = options.maxTotalWaitMs ?? 50_000;
  const baseRetryDelayMs = options.retryDelayMs ?? 2_000;
  const startedAt = Date.now();
  let notifiedWaking = false;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (options.signal?.aborted) {
      throw new AnalysisApiError({
        message: "Analysis request was cancelled.",
        status: 499,
        code: "REQUEST_CANCELLED",
        isAborted: true,
      });
    }

    const elapsed = Date.now() - startedAt;
    const remainingBudget = maxTotalWaitMs - elapsed;
    if (remainingBudget <= 0) {
      break;
    }

    const attemptTimeout = Math.min(
      remainingBudget,
      attempt === 0 ? initialProbeMs : 14_000,
    );
    const probeCtx = createAbortSignals(options.signal, attemptTimeout);

    try {
      const res = await fetch(`${apiBase}/api/health`, {
        method: "GET",
        signal: probeCtx.signal,
      });
      if (res.ok) {
        const ct = res.headers.get("content-type") ?? "";
        if (ct.includes("application/json")) {
          const body = (await res.json()) as { status?: string };
          if (body?.status === "ok") {
            lastBackendAwakeAtMs = Date.now();
            return;
          }
        }
      }
    } catch {
      if (options.signal?.aborted) {
        throw new AnalysisApiError({
          message: "Analysis request was cancelled.",
          status: 499,
          code: "REQUEST_CANCELLED",
          isAborted: true,
        });
      }
    } finally {
      probeCtx.cleanup();
    }

    if (attempt + 1 < maxAttempts) {
      if (!notifiedWaking) {
        notifiedWaking = true;
        options.onWakingUp?.();
      }
      const delayMs = Math.min(baseRetryDelayMs * (attempt + 1), Math.max(0, maxTotalWaitMs - (Date.now() - startedAt)));
      try {
        await sleepWithAbort(delayMs, options.signal);
      } catch {
        throw new AnalysisApiError({
          message: "Analysis request was cancelled.",
          status: 499,
          code: "REQUEST_CANCELLED",
          isAborted: true,
        });
      }
    }
  }

  throw new AnalysisApiError({
    message:
      "The analysis server is still waking up or unreachable. Please wait a few seconds and try again.",
    status: 503,
    code: "SERVER_WAKING_TIMEOUT",
  });
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, "");
}

export function safeExternalHref(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.toLowerCase().startsWith("tel:")) {
    const digits = trimmed.slice(4).replace(/[^0-9+*#]/g, "");
    return digits.length >= 3 && digits.length <= 20 ? `tel:${digits}` : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export class AnalysisApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;
  readonly isAborted: boolean;
  readonly isTimeout: boolean;
  readonly isNetworkError: boolean;
  readonly retryable: boolean;

  constructor(options: {
    message: string;
    status: number;
    code: string;
    retryAfterSeconds?: number;
    isAborted?: boolean;
    isTimeout?: boolean;
    isNetworkError?: boolean;
  }) {
    super(options.message);
    this.name = "AnalysisApiError";
    this.status = options.status;
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.isAborted = Boolean(options.isAborted);
    this.isTimeout = Boolean(options.isTimeout);
    this.isNetworkError = Boolean(options.isNetworkError);
    this.retryable =
      !this.isAborted &&
      options.status !== 400 &&
      options.status !== 401 &&
      options.status !== 403 &&
      options.status !== 413 &&
      options.status !== 415 &&
      options.status !== 422;
  }
}

export function scrubPiiText(raw: string, maxLength = 320): string {
  return raw
    .replace(/\b[6-9]\d{9}\b/g, "[PHONE]")
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, "[ID]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[EMAIL]")
    .replace(/\b\d{4,6}\b/g, (digits) => (digits.length === 6 ? "[OTP]" : digits))
    .replace(/https?:\/\/[^\s]+/gi, (match) => {
      try {
        const host = new URL(match).hostname.replace(/^www\./, "");
        return `[LINK: ${host}]`;
      } catch {
        return "[LINK]";
      }
    })
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function sanitizeSnippet(raw: string): string {
  return scrubPiiText(raw, 120);
}

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function hasValidImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 12) {
    return false;
  }
  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export async function validateScreenshotFile(
  file: File,
): Promise<{ valid: true } | { valid: false; errorKey: "invalidFile" }> {
  const mime = file.type.toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mime) || file.size <= 0 || file.size > MAX_SCREENSHOT_BYTES) {
    return { valid: false, errorKey: "invalidFile" };
  }

  if (typeof file.slice === "function") {
    try {
      const headerBuffer = await file.slice(0, 12).arrayBuffer();
      const bytes = new Uint8Array(headerBuffer);
      if (!hasValidImageMagicBytes(bytes, mime)) {
        return { valid: false, errorKey: "invalidFile" };
      }
    } catch {
      return { valid: false, errorKey: "invalidFile" };
    }
  }

  return { valid: true };
}

export function validateAnalysisRequest(req: AnalysisRequest): {
  valid: boolean;
  errorKey?: "empty" | "textTooShort" | "invalidUrl" | "invalidFile";
} {
  if (req.mode === "text") {
    const trimmed = (req.textContent ?? "").trim();
    if (!trimmed) {
      return { valid: false, errorKey: "empty" };
    }
    if (trimmed.length < 15 || trimmed.length > 4000) {
      return { valid: false, errorKey: "textTooShort" };
    }
    return { valid: true };
  }

  if (req.mode === "url") {
    const trimmed = (req.url ?? "").trim();
    if (!trimmed) {
      return { valid: false, errorKey: "empty" };
    }
    if (trimmed.length < 4 || trimmed.length > 2048 || /\s/.test(trimmed)) {
      return { valid: false, errorKey: "invalidUrl" };
    }
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (!parsed.hostname.includes(".") && !/^\d+\.\d+\.\d+\.\d+$/.test(parsed.hostname)) {
        return { valid: false, errorKey: "invalidUrl" };
      }
      return { valid: true };
    } catch {
      return { valid: false, errorKey: "invalidUrl" };
    }
  }

  if (!req.screenshotMeta || !req.screenshotFile) {
    return { valid: false, errorKey: "empty" };
  }

  if (
    !ALLOWED_IMAGE_TYPES.has(req.screenshotMeta.mimeType.toLowerCase()) ||
    req.screenshotMeta.sizeBytes <= 0 ||
    req.screenshotMeta.sizeBytes > MAX_SCREENSHOT_BYTES
  ) {
    return { valid: false, errorKey: "invalidFile" };
  }

  return { valid: true };
}

function normalizeReportingResources(
  resources: VerifiedReportingResource[] | undefined,
): VerifiedReportingResource[] {
  if (resources && resources.length > 0) {
    return resources;
  }
  return [
    {
      id: "helpline-1930",
      name: {
        en: "National Financial Cyber Fraud Helpline",
        hi: "राष्ट्रीय वित्तीय साइबर धोखाधड़ी हेल्पलाइन",
      },
      actionLabel: { en: "1930", hi: "1930" },
      description: {
        en: "Call 1930 immediately to report financial cyber fraud and help freeze suspected transfers.",
        hi: "वित्तीय साइबर धोखाधड़ी की रिपोर्ट करने और संदिग्ध लेनदेन रोकने के लिए तुरंत 1930 पर कॉल करें।",
      },
      url: "tel:1930",
      helplineNumber: "1930",
    },
    {
      id: "cybercrime-portal",
      name: { en: "Cybercrime Reporting Portal", hi: "साइबर क्राइम रिपोर्टिंग पोर्टल" },
      actionLabel: { en: "cybercrime.gov.in", hi: "cybercrime.gov.in" },
      description: {
        en: "File an online complaint for financial or cyber fraud.",
        hi: "वित्तीय या साइबर धोखाधड़ी की ऑनलाइन शिकायत दर्ज करें।",
      },
      url: "https://cybercrime.gov.in",
    },
    {
      id: "chakshu-portal",
      name: { en: "Sanchar Saathi Chakshu", hi: "संचार साथी चक्षु" },
      actionLabel: { en: "sancharsaathi.gov.in", hi: "sancharsaathi.gov.in" },
      description: {
        en: "Report suspicious fraud calls, SMS, and WhatsApp numbers.",
        hi: "संदिग्ध धोखाधड़ी कॉल, SMS और WhatsApp नंबरों की रिपोर्ट करें।",
      },
      url: "https://sancharsaathi.gov.in",
    },
  ];
}

function createAbortSignals(
  callerSignal?: AbortSignal,
  timeoutMs = DEFAULT_ANALYSIS_TIMEOUT_MS,
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onCallerAbort = () => {
    controller.abort();
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

async function parseErrorResponse(response: Response): Promise<AnalysisApiError> {
  const retryAfterHeader = response.headers.get("retry-after");
  const retryAfterSeconds = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;

  let code = `HTTP_${response.status}`;
  let message = `Request failed with status ${response.status}.`;

  try {
    const payload = (await response.json()) as {
      error?: { code?: string; message?: string };
      message?: string;
    };
    if (payload?.error?.code) {
      code = payload.error.code;
    }
    if (payload?.error?.message) {
      message = payload.error.message;
    } else if (payload?.message) {
      message = payload.message;
    }
  } catch {
    // Keep status-based message when response body is non-JSON
  }

  return new AnalysisApiError({
    message,
    status: response.status,
    code,
    retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
  });
}

export interface SubmitAnalysisOptions {
  idToken?: string | null;
  signal?: AbortSignal;
  timeoutMs?: number;
  requestId?: string;
  onWakingUp?: () => void;
  forcePreflight?: boolean;
  wakeRetryDelayMs?: number;
}

export async function submitAnalysisRequest(
  req: AnalysisRequest,
  options: SubmitAnalysisOptions = {},
): Promise<LiveAnalysisResult> {
  await ensureBackendAwake({
    signal: options.signal,
    onWakingUp: options.onWakingUp,
    forcePreflight: options.forcePreflight,
    retryDelayMs: options.wakeRetryDelayMs,
  });

  const apiBase = getApiBaseUrl();
  const abortCtx = createAbortSignals(options.signal, options.timeoutMs);
  const slowNoticeTimer = options.onWakingUp
    ? setTimeout(() => {
        options.onWakingUp?.();
      }, 5_500)
    : null;

  const headers: Record<string, string> = {};
  if (options.idToken) {
    headers.Authorization = `Bearer ${options.idToken}`;
  }
  if (options.requestId) {
    headers["X-Request-Id"] = options.requestId;
  }

  try {
    let endpoint = `${apiBase}/api/analyze/text`;
    let body: BodyInit;

    if (req.mode === "text") {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({
        textContent: (req.textContent ?? "").trim(),
        resultLanguage: req.resultLanguage,
      });
    } else if (req.mode === "url") {
      endpoint = `${apiBase}/api/analyze/url`;
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({
        url: (req.url ?? "").trim(),
        resultLanguage: req.resultLanguage,
      });
    } else {
      if (!req.screenshotFile) {
        throw new AnalysisApiError({
          message: "Missing screenshot file.",
          status: 400,
          code: "MISSING_IMAGE_FILE",
        });
      }
      endpoint = `${apiBase}/api/analyze/image`;
      const formData = new FormData();
      formData.append("screenshot", req.screenshotFile);
      formData.append("resultLanguage", req.resultLanguage);
      body = formData;
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body,
      signal: abortCtx.signal,
    });

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      lastBackendAwakeAtMs = Date.now();
    }

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    const payload = (await response.json()) as {
      status?: string;
      requestId?: string;
      analysis?: LiveAnalysisResult;
    };

    if (!payload?.analysis || typeof payload.analysis.riskLevel !== "string") {
      throw new AnalysisApiError({
        message: "Received an invalid response format from the analysis server.",
        status: 502,
        code: "INVALID_RESPONSE",
      });
    }

    return {
      ...payload.analysis,
      requestId: payload.requestId ?? payload.analysis.id,
      isDemoFixture: false,
      reportingResources: normalizeReportingResources(payload.analysis.reportingResources),
    };
  } catch (err) {
    if (err instanceof AnalysisApiError) {
      throw err;
    }
    if (abortCtx.didTimeout()) {
      throw new AnalysisApiError({
        message: "Analysis request timed out before the server responded.",
        status: 504,
        code: "CLIENT_TIMEOUT",
        isTimeout: true,
      });
    }
    if (options.signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
      throw new AnalysisApiError({
        message: "Analysis request was cancelled.",
        status: 499,
        code: "REQUEST_CANCELLED",
        isAborted: true,
      });
    }
    throw new AnalysisApiError({
      message:
        "Unable to reach the Satark AI analysis server. Please check that the backend is running and try again.",
      status: 0,
      code: "NETWORK_ERROR",
      isNetworkError: true,
    });
  } finally {
    if (slowNoticeTimer) {
      clearTimeout(slowNoticeTimer);
    }
    abortCtx.cleanup();
  }
}

export async function apiSyncAuthSession(
  idToken: string,
  signal?: AbortSignal,
  timeoutMs = 25_000,
): Promise<BackendSessionPayload> {
  await ensureBackendAwake({ signal });
  const abortCtx = createAbortSignals(signal, timeoutMs);
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/auth/session`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
      signal: abortCtx.signal,
    });
    if (!response.ok) {
      throw await parseErrorResponse(response);
    }
    return (await response.json()) as BackendSessionPayload;
  } catch (err) {
    if (err instanceof AnalysisApiError) {
      throw err;
    }
    if (abortCtx.didTimeout()) {
      throw new AnalysisApiError({
        message: "Sign-in took longer than expected while connecting to the server. Please try again.",
        status: 504,
        code: "AUTH_SYNC_TIMEOUT",
        isTimeout: true,
      });
    }
    if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
      throw new AnalysisApiError({
        message: "Sign-in session check was interrupted. Please try again.",
        status: 499,
        code: "REQUEST_CANCELLED",
        isAborted: true,
      });
    }
    throw new AnalysisApiError({
      message:
        "Unable to reach the Satark AI authentication server. Please verify the backend is running and try again.",
      status: 0,
      code: "NETWORK_ERROR",
      isNetworkError: true,
    });
  } finally {
    abortCtx.cleanup();
  }
}

export async function apiUpdatePreferences(
  idToken: string,
  preferences: {
    preferredLanguage?: Language;
    preferredTheme?: "light" | "dark";
    largerReadingText?: boolean;
    autoPlayVoice?: boolean;
    displayName?: string | null;
  },
): Promise<BackendSessionPayload> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/preferences`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(preferences),
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as BackendSessionPayload;
}

export interface DeleteAccountResponsePayload {
  status: "ok";
  deleted: {
    database: boolean;
    firebase: boolean;
  };
}

export async function apiDeleteAccount(
  idToken: string,
): Promise<DeleteAccountResponsePayload> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as DeleteAccountResponsePayload;
}

export function fixtureToLiveResult(
  outcome: OutcomeKey,
  language: Language,
): LiveAnalysisResult {
  const fixture = DEMO_ANALYSIS_RESULTS[outcome];
  return {
    id: fixture.id,
    inputMode: "text",
    isDemoFixture: true,
    resultLanguage: language,
    inputLanguage: "en",
    riskLevel: fixture.riskLevel,
    scamCategory: outcome === "high" ? "digital_arrest" : null,
    assessmentTag: fixture.assessmentTag,
    categoryLabel: fixture.categoryLabel ?? null,
    headline: fixture.headline[language],
    summary: fixture.summary[language],
    warningSigns: fixture.warningSigns.map((sign) => ({
      id: sign.id,
      icon: sign.icon,
      title: sign.title[language],
      description: sign.description[language],
    })),
    explanations: [],
    actions: fixture.actions.map((action) => ({
      id: action.id,
      title: action.title[language],
      description: action.description[language],
    })),
    actionsToAvoid: [],
    advisories: fixture.advisories.map((adv) => ({
      id: adv.id,
      documentId: adv.id,
      externalRef: null,
      sourceCode: adv.id.toUpperCase(),
      sourceName: adv.sourceName,
      badgeText: adv.badgeText,
      summary: adv.summary[language],
      url: adv.url,
      linkLabel: adv.linkLabel,
    })),
    reportingResources: normalizeReportingResources(undefined),
    uncertaintyNote:
      language === "hi"
        ? "यह एक उदाहरण रिपोर्ट है। स्वचालित जांच कभी भी सुरक्षा की गारंटी नहीं देती।"
        : "Illustrative example report. Automated pattern checks can never guarantee safety.",
    sanitizedSnippet: fixture.sanitizedSnippet,
    meta: {
      analysisMode: "deterministic_rag_fallback",
      retrievalMode: "fixture_preview",
      deterministicRiskFloor: fixture.riskLevel,
      insufficientEvidence: fixture.riskLevel === "insufficient",
      stepsExecuted: 0,
      latencyMs: 0,
      llmUsed: false,
      model: null,
    },
  };
}

function resolveAssessmentTag(riskLevel: HistoryRecord["riskLevel"]) {
  switch (riskLevel) {
    case "high":
      return { en: "Assessment: High Risk", hi: "आकलन: उच्च जोखिम" };
    case "caution":
      return { en: "Assessment: Caution", hi: "आकलन: सावधानी आवश्यक" };
    case "none":
      return { en: "Assessment: No Obvious Warning Signs", hi: "आकलन: कोई स्पष्ट चेतावनी संकेत नहीं" };
    case "insufficient":
    default:
      return { en: "Assessment: Insufficient Evidence", hi: "आकलन: अपर्याप्त प्रमाण" };
  }
}

export function historyRecordToLiveResult(
  record: HistoryRecord,
  fallbackLanguage: Language,
): LiveAnalysisResult {
  if (!record.reportSummary) {
    const preview = fixtureToLiveResult(record.fixtureKey, record.resultLanguage ?? fallbackLanguage);
    return {
      ...preview,
      id: record.id,
      categoryLabel: record.categoryLabel,
      sanitizedSnippet: record.sanitizedSnippet,
      isHistorySummary: !record.isDemoFixture,
      isDemoFixture: record.isDemoFixture,
    };
  }

  return {
    id: record.id,
    inputMode: record.inputMode ?? "text",
    isDemoFixture: Boolean(record.isDemoFixture),
    isHistorySummary: true,
    resultLanguage: record.resultLanguage ?? fallbackLanguage,
    inputLanguage: "unknown",
    riskLevel: record.riskLevel,
    scamCategory: record.scamCategory ?? null,
    assessmentTag: resolveAssessmentTag(record.riskLevel),
    categoryLabel: record.categoryLabel,
    headline: record.reportSummary.headline,
    summary: record.reportSummary.summary,
    warningSigns: record.reportSummary.warningSigns,
    explanations: [],
    actions: record.reportSummary.actions,
    actionsToAvoid: record.reportSummary.actionsToAvoid,
    advisories: record.reportSummary.advisories,
    reportingResources: normalizeReportingResources(record.reportSummary.reportingResources),
    uncertaintyNote: record.reportSummary.uncertaintyNote,
    sanitizedSnippet: record.sanitizedSnippet,
    meta: {
      analysisMode: "deterministic_rag_fallback",
      retrievalMode: "local_history_summary",
      deterministicRiskFloor: record.riskLevel,
      insufficientEvidence: record.riskLevel === "insufficient",
      stepsExecuted: 0,
      latencyMs: 0,
      llmUsed: false,
      model: null,
    },
  };
}

export function toSanitizedHistoryRecord(result: LiveAnalysisResult): HistoryRecord {
  const fixtureKey: OutcomeKey =
    result.riskLevel === "high" || result.riskLevel === "caution"
      ? "high"
      : result.riskLevel === "none"
        ? "none"
        : "insufficient";

  const now = new Date();
  const formattedEn = now.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  const formattedHi = now.toLocaleString("hi-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

  const lang = result.resultLanguage;
  const categoryFallback =
    result.inputMode === "url"
      ? { en: "URL Check", hi: "URL जांच" }
      : result.inputMode === "screenshot"
        ? { en: "Screenshot Check", hi: "स्क्रीनशॉट जांच" }
        : { en: "Text Check", hi: "टेक्स्ट जांच" };

  // Never copy user-submitted text snippets (even masked) into persistent history;
  // derive the summary strictly from allowlisted classification and indicator fields.
  const categoryTitle = (result.categoryLabel?.[lang] ?? categoryFallback[lang]).slice(0, 60);
  const canonicalSignTitles = result.warningSigns
    .slice(0, 2)
    .map((s) => scrubPiiText(s.title, 48))
    .filter(Boolean);
  const allowlistedSummary =
    canonicalSignTitles.length > 0
      ? `${categoryTitle} — ${canonicalSignTitles.join("; ")}`.slice(0, 120)
      : `${categoryTitle} — ${result.assessmentTag[lang]}`.slice(0, 120);

  const allowlistedAdvisories = result.advisories
    .slice(0, 4)
    .filter((adv) => safeExternalHref(adv.url) !== null)
    .map((adv) => ({
      id: adv.id,
      documentId: adv.documentId,
      externalRef: adv.externalRef,
      sourceCode: adv.sourceCode,
      sourceName: adv.sourceName,
      ...(adv.documentTitle ? { documentTitle: scrubPiiText(adv.documentTitle, 160) } : {}),
      ...(adv.publishedAt !== undefined ? { publishedAt: adv.publishedAt } : {}),
      ...(adv.publishedDateLabel ? { publishedDateLabel: adv.publishedDateLabel } : {}),
      badgeText: adv.badgeText,
      summary: scrubPiiText(adv.summary, 360),
      ...(adv.supportExplanation
        ? {
            supportExplanation: {
              en: scrubPiiText(adv.supportExplanation.en, 240),
              hi: scrubPiiText(adv.supportExplanation.hi, 240),
            },
          }
        : {}),
      url: safeExternalHref(adv.url)!,
      linkLabel: adv.linkLabel,
    }));

  const allowlistedReporting = result.reportingResources
    .slice(0, 4)
    .filter((res) => safeExternalHref(res.url) !== null);

  return {
    id: `hist-${result.id}`,
    riskLevel: result.riskLevel,
    fixtureKey,
    categoryLabel: result.categoryLabel ?? categoryFallback,
    timestampLabel: {
      en: formattedEn,
      hi: formattedHi,
    },
    sanitizedSnippet: allowlistedSummary,
    isDemoFixture: result.isDemoFixture,
    inputMode: result.inputMode,
    resultLanguage: result.resultLanguage,
    scamCategory: result.scamCategory,
    createdAtIso: now.toISOString(),
    reportSummary: {
      headline: scrubPiiText(result.headline, 180),
      summary: scrubPiiText(result.summary, 420),
      warningSigns: result.warningSigns.slice(0, 4).map((sign) => ({
        id: sign.id,
        icon: sign.icon,
        title: scrubPiiText(sign.title, 100),
        description: scrubPiiText(sign.description, 240),
      })),
      actions: result.actions.slice(0, 4).map((act) => ({
        id: act.id,
        title: scrubPiiText(act.title, 100),
        description: scrubPiiText(act.description, 240),
      })),
      actionsToAvoid: result.actionsToAvoid
        .slice(0, 4)
        .map((item) => scrubPiiText(item, 180))
        .filter(Boolean),
      advisories: allowlistedAdvisories,
      reportingResources: allowlistedReporting,
      uncertaintyNote: scrubPiiText(result.uncertaintyNote, 240),
    },
  };
}

export async function getBackendHealth(): Promise<{
  reachable: boolean;
  status: number | null;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/health`, {
      signal: controller.signal,
    });
    return { reachable: res.ok, status: res.status };
  } catch {
    return { reachable: false, status: null };
  } finally {
    clearTimeout(timeout);
  }
}
