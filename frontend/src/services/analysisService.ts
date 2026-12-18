import { DEMO_ANALYSIS_RESULTS } from "@/data/fixtures";
import type {
  AnalysisRequest,
  AnalysisResult,
  HistoryRecord,
  OutcomeKey,
} from "@/types/analysis";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

export interface ValidationResult {
  valid: boolean;
  empty?: boolean;
  errorKey?: "errorTextTooShort" | "errorInvalidUrl" | "errorInvalidFile";
}

export function validateAnalysisRequest(request: AnalysisRequest): ValidationResult {
  if (request.mode === "text") {
    const trimmed = (request.textContent ?? "").trim();
    if (!trimmed) {
      return { valid: false, empty: true };
    }
    if (trimmed.length < 15) {
      return { valid: false, errorKey: "errorTextTooShort" };
    }
    return { valid: true };
  }

  if (request.mode === "url") {
    const trimmed = (request.url ?? "").trim();
    if (!trimmed) {
      return { valid: false, empty: true };
    }
    try {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(normalized);
      if (!parsed.hostname.includes(".")) {
        return { valid: false, errorKey: "errorInvalidUrl" };
      }
      return { valid: true };
    } catch {
      return { valid: false, errorKey: "errorInvalidUrl" };
    }
  }

  // Screenshot mode
  const meta = request.screenshotMeta;
  if (!meta) {
    return { valid: false, empty: true };
  }
  const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
  const maxBytes = 10 * 1024 * 1024;
  if (!allowedTypes.includes(meta.mimeType) || meta.sizeBytes <= 0 || meta.sizeBytes > maxBytes) {
    return { valid: false, errorKey: "errorInvalidFile" };
  }
  return { valid: true };
}

/**
 * Masks sensitive digit sequences (phone numbers, OTPs, Aadhaar-like numbers)
 * before storing an optional local history summary.
 */
export function sanitizeSnippet(rawInput: string, maxLength = 88): string {
  const collapsed = rawInput.replace(/\s+/g, " ").trim();
  const maskedDigits = collapsed.replace(/\b\d{4,}\b/g, (digits) => {
    if (digits.length <= 4) return "XXXX";
    return `${digits.slice(0, 2)}${"X".repeat(Math.min(6, digits.length - 4))}${digits.slice(-2)}`;
  });

  if (maskedDigits.length <= maxLength) {
    return maskedDigits;
  }
  return `${maskedDigits.slice(0, maxLength - 3)}...`;
}

/**
 * Selects a demonstration fixture for Phase 2 UI previewing.
 * Never visits submitted URLs and never calls an external LLM or database.
 */
export async function analyzeSubmission(request: AnalysisRequest): Promise<AnalysisResult> {
  // Brief simulated delay so the workspace loading state can be verified cleanly
  await new Promise((resolve) => setTimeout(resolve, 450));

  let fixtureKey: OutcomeKey = "high";
  let snippetSource = "";

  if (request.mode === "text") {
    const text = (request.textContent ?? "").trim();
    snippetSource = `"${sanitizeSnippet(text)}"`;
    const lower = text.toLowerCase();
    if (text.length < 24 && !lower.includes("http") && !lower.includes("upi") && !lower.includes("otp")) {
      fixtureKey = "insufficient";
    } else if (
      lower.includes("official-portal-demo") ||
      (lower.includes("meeting") && !lower.includes("urgent") && !lower.includes("pin") && !lower.includes("otp"))
    ) {
      fixtureKey = "none";
    } else {
      fixtureKey = "high";
    }
  } else if (request.mode === "url") {
    const url = (request.url ?? "").trim();
    snippetSource = sanitizeSnippet(url);
    fixtureKey = url.toLowerCase().includes("official-portal-demo") ? "none" : "high";
  } else if (request.screenshotMeta) {
    snippetSource = `Screenshot: ${sanitizeSnippet(request.screenshotMeta.fileName, 48)}`;
    fixtureKey = "high";
  }

  const baseFixture = DEMO_ANALYSIS_RESULTS[fixtureKey];
  return {
    ...baseFixture,
    sanitizedSnippet: snippetSource || baseFixture.sanitizedSnippet,
  };
}

export function getSampleResultByOutcome(outcome: OutcomeKey): AnalysisResult {
  return DEMO_ANALYSIS_RESULTS[outcome];
}

export function toSanitizedHistoryRecord(result: AnalysisResult): HistoryRecord {
  return {
    id: `hist-${Date.now()}`,
    riskLevel: result.riskLevel,
    fixtureKey: result.fixtureKey,
    categoryLabel: result.categoryLabel ?? { en: "Demo Check", hi: "उदाहरण जांच" },
    timestampLabel: { en: "Just now", hi: "अभी-अभी" },
    sanitizedSnippet: sanitizeSnippet(result.sanitizedSnippet),
    isDemoFixture: true,
  };
}

export async function getBackendHealth(): Promise<{ ok: boolean }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, { method: "GET" });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}
