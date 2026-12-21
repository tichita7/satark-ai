import "./setupDom";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { AnalysisResultsView } from "@/components/AnalysisResultsView";
import { AnalyzeWorkspaceView } from "@/components/AnalyzeWorkspaceView";
import {
  AuthContext,
  AuthProvider,
  mapAuthErrorMessage,
  type AuthContextValue,
} from "@/components/AuthProvider";
import { HeaderView } from "@/components/Header";
import {
  DEFAULT_PREFERENCES,
  PreferencesProvider,
  getHistoryStorageKey,
  getPreferencesStorageKey,
} from "@/components/PreferencesProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { DICTIONARIES } from "@/i18n/dictionaries";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import HistoryPage from "@/app/history/page";
import LoginPage from "@/app/login/page";
import SettingsPage from "@/app/settings/page";
import {
  clearActiveAnalysisResult,
  getActiveAnalysisResult,
  setActiveAnalysisResult,
} from "@/services/activeAnalysisStore";
import {
  AnalysisApiError,
  apiSyncAuthSession,
  ensureBackendAwake,
  fixtureToLiveResult,
  resetBackendWakeStateForTests,
  safeExternalHref,
  sanitizeSnippet,
  submitAnalysisRequest,
  toSanitizedHistoryRecord,
  validateAnalysisRequest,
  validateScreenshotFile,
} from "@/services/analysisService";
import type { LiveAnalysisResult } from "@/types/analysis";

const SAMPLE_LIVE_RESPONSE: LiveAnalysisResult = {
  id: "analysis-live-1",
  requestId: "req-live-1",
  inputMode: "text",
  isDemoFixture: false,
  resultLanguage: "en",
  inputLanguage: "en",
  riskLevel: "high",
  scamCategory: "digital-arrest",
  assessmentTag: { en: "Assessment: High Risk", hi: "आकलन: उच्च जोखिम" },
  categoryLabel: { en: "Digital Arrest", hi: "डिजिटल अरेस्ट" },
  headline: "Strong signs of a digital arrest impersonation scam",
  summary: "Claiming police video interrogation with urgency matches documented fraud tactics.",
  warningSigns: [
    {
      id: "ws-1",
      icon: "gavel",
      title: "Fake legal threat",
      description: "Police do not conduct video-call arrests.",
    },
  ],
  explanations: [
    {
      claim: "Official agencies do not arrest over Skype or WhatsApp.",
      supportingDocumentId: "doc-i4c-1",
      officialUrl: "https://cybercrime.gov.in",
      sourceName: "I4C",
    },
    {
      claim: "Unsafe citation link should not become an anchor.",
      supportingDocumentId: "doc-bad-1",
      officialUrl: "javascript:alert(1)",
      sourceName: "Untrusted Ref",
    },
  ],
  actions: [
    {
      id: "act-1",
      title: "Disconnect immediately",
      description: "Do not transfer verification funds.",
    },
  ],
  actionsToAvoid: ["Never pay any bail or verification deposit"],
  advisories: [
    {
      id: "adv-safe",
      documentId: "doc-i4c-1",
      externalRef: "I4C-2025",
      sourceCode: "I4C",
      sourceName: { en: "I4C / MHA", hi: "I4C / MHA" },
      documentTitle: "Digital Arrest Scam — MHA & I4C Official Advisory",
      publishedAt: "2024-12-10T11:06:00.000Z",
      publishedDateLabel: { en: "Published 10 Dec 2024", hi: "प्रकाशित 10 दिसम्बर 2024" },
      badgeText: { en: "Published 10 Dec 2024", hi: "प्रकाशित 10 दिसम्बर 2024" },
      summary: "MHA and I4C clarify that law enforcement agencies never interrogate or arrest citizens via Skype or WhatsApp.",
      supportExplanation: {
        en: "Official agencies do not arrest over Skype or WhatsApp.",
        hi: "आधिकारिक एजेंसियां Skype या WhatsApp पर गिरफ्तारी नहीं करतीं।",
      },
      url: "https://cybercrime.gov.in",
      linkLabel: { en: "Read official advisory (I4C)", hi: "आधिकारिक सलाह पढ़ें (I4C)" },
    },
    {
      id: "adv-xss",
      documentId: "doc-xss",
      externalRef: null,
      sourceCode: "BAD",
      sourceName: { en: "Blocked XSS", hi: "Blocked XSS" },
      badgeText: { en: "Filtered", hi: "फ़िल्टर" },
      summary: "Should still render summary safely without unsafe href.",
      url: "javascript:alert(document.cookie)",
      linkLabel: { en: "Bad link", hi: "Bad link" },
    },
  ],
  reportingResources: [
    {
      id: "helpline-1930",
      name: { en: "National Cybercrime Helpline", hi: "राष्ट्रीय साइबर क्राइम हेल्पलाइन" },
      actionLabel: { en: "1930", hi: "1930" },
      description: { en: "Call immediately", hi: "तुरंत कॉल करें" },
      url: "tel:1930",
      helplineNumber: "1930",
    },
  ],
  uncertaintyNote: "Automated checks highlight risk patterns and cannot guarantee safety.",
  sanitizedSnippet: "secret-user-fragment-never-persist [PHONE]",
  ocrMetadata: {
    confidence: 28,
    qualityStatus: "low_confidence",
    detectedScripts: "mixed",
    extractedCharCount: 42,
    readableWordCount: 7,
    mimeType: "image/png",
    width: 800,
    height: 400,
    orientationNormalized: false,
    ocrDurationMs: 120,
  },
  urlMetadata: {
    scheme: "https",
    validSyntax: true,
    publicSuffix: "example",
    hasEmbeddedCredentials: false,
    hasIpHost: false,
    hasPunycodeOrHomograph: false,
    isShortener: false,
    usesHttps: true,
    detectedSignalCount: 2,
    note: "Matched 2 heuristic brand-impersonation indicators without fetching URL.",
  },
  meta: {
    analysisMode: "agentic_llm_rag",
    retrievalMode: "hybrid_rrf",
    deterministicRiskFloor: "high",
    insufficientEvidence: false,
    stepsExecuted: 4,
    latencyMs: 312,
    llmUsed: true,
    model: "openai/gpt-oss-120b",
  },
};

function makeFakeAuthContext(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: "guest",
    configured: true,
    sessionKey: "guest",
    user: null,
    accountPreferences: null,
    emailVerified: false,
    error: null,
    clearError() {},
    async getIdToken() {
      return null;
    },
    async signInWithGoogle() {
      return false;
    },
    async signInWithEmail() {
      return false;
    },
    async registerWithEmail() {
      return false;
    },
    async resendVerificationEmail() {
      return true;
    },
    async refreshVerificationStatus() {
      return true;
    },
    async sendPasswordReset() {
      return true;
    },
    async signOut() {},
    async deleteAccountData() {
      return { status: "deleted" };
    },
    async syncBackendPreferences() {},
    ...overrides,
  };
}

function renderWithProviders(
  ui: React.ReactElement,
  authOverride?: Partial<AuthContextValue>,
) {
  if (authOverride) {
    const value = makeFakeAuthContext(authOverride);
    return render(
      <ThemeProvider>
        <AuthContext.Provider value={value}>
          <PreferencesProvider>{ui}</PreferencesProvider>
        </AuthContext.Provider>
      </ThemeProvider>,
    );
  }

  return render(
    <ThemeProvider>
      <AuthProvider>
        <PreferencesProvider>{ui}</PreferencesProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("Phase 5 Frontend Components, Workflows, Privacy, Auth & Accessibility", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.documentElement.className = "";
    document.documentElement.lang = "en";
    clearActiveAnalysisResult();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
  });

  it("drives Text, Screenshot, and URL analysis workflows in AnalyzeWorkspaceView with guest & authenticated requests", async () => {
    const fetchCalls: Array<{ url: string; auth: string | null; body: unknown }> = [];
    const navigations: string[] = [];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      fetchCalls.push({
        url: String(input),
        auth: headers.get("Authorization"),
        body: init?.body,
      });
      return new Response(
        JSON.stringify({
          status: "ok",
          requestId: `req-${fetchCalls.length}`,
          analysis: { ...SAMPLE_LIVE_RESPONSE, id: `live-${fetchCalls.length}` },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    // 1. Signed-in text submission
    const first = renderWithProviders(
      <AnalyzeWorkspaceView onNavigate={(href) => navigations.push(href)} />,
      {
        status: "authenticated",
        sessionKey: "user:alice",
        async getIdToken() {
          return "alice-token-1";
        },
        user: {
          id: "u-alice",
          firebaseUid: "alice",
          email: "alice@example.in",
          displayName: "Alice",
          emailVerified: true,
          authProvider: "firebase",
          authMethod: "google.com",
          preferredLanguage: "en",
          createdAt: "2026-12-19T00:00:00Z",
          lastLoginAt: null,
        },
      },
    );

    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.analyze.analyzeBtn }));
    await waitFor(() => {
      assert.equal(navigations.length, 1);
    });
    assert.equal(navigations[0], "/analyze/results");
    assert.equal(fetchCalls[0]?.url.endsWith("/api/analyze/text"), true);
    assert.equal(fetchCalls[0]?.auth, "Bearer alice-token-1");
    assert.equal(getActiveAnalysisResult("user:alice")?.id, "live-1");
    first.unmount();

    // 2. Guest URL and Screenshot submissions in UI
    renderWithProviders(<AnalyzeWorkspaceView onNavigate={(href) => navigations.push(href)} />);

    // URL workflow
    fireEvent.click(screen.getByRole("tab", { name: "URL" }));
    fireEvent.change(screen.getByLabelText(DICTIONARIES.en.analyze.urlLabel), {
      target: { value: "https://sbi-kyc-update.example/login" },
    });
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.analyze.analyzeBtn }));
    await waitFor(() => {
      assert.equal(navigations.length, 2);
    });
    assert.equal(fetchCalls[1]?.url.endsWith("/api/analyze/url"), true);
    assert.equal(fetchCalls[1]?.auth, null);

    // Screenshot multipart upload workflow
    fireEvent.click(screen.getByRole("tab", { name: /Screenshot/i }));
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const validFile = new File([pngBytes], "scam-notice.png", { type: "image/png" });
    const fileInput = screen.getByLabelText(DICTIONARIES.en.analyze.uploadBtn) as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    await waitFor(() => {
      assert.ok(screen.getByText(/scam-notice\.png/));
    });
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.analyze.analyzeBtn }));
    await waitFor(() => {
      assert.equal(navigations.length, 3);
    });
    assert.equal(fetchCalls[2]?.url.endsWith("/api/analyze/image"), true);
    assert.ok(fetchCalls[2]?.body instanceof FormData);
  });

  it("handles loading, duplicate click prevention, cancellation, backend error retry, and session switch mid-flight in AnalyzeWorkspaceView", async () => {
    const navigations: string[] = [];
    let resolvePendingFetch: ((res: Response) => void) | null = null;
    let fetchCount = 0;

    globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) => {
      fetchCount += 1;
      return new Promise<Response>((resolve, reject) => {
        resolvePendingFetch = resolve;
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }) as typeof fetch;

    const view = renderWithProviders(
      <AnalyzeWorkspaceView onNavigate={(href) => navigations.push(href)} />,
    );

    const submitBtn = screen.getByRole("button", { name: DICTIONARIES.en.analyze.analyzeBtn });
    // Rapid duplicate clicks only send 1 request
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    await waitFor(() => {
      assert.equal(fetchCount, 1);
      assert.ok(screen.getByText(DICTIONARIES.en.analyze.loadingTitle));
    });

    // User clicks Cancel check
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.analyze.cancelBtn }));
    await waitFor(() => {
      assert.ok(screen.getByText(DICTIONARIES.en.analyze.cancelledNotice));
    });
    assert.equal(navigations.length, 0);

    // Next attempt hits server 429 rate limit -> shows error and Retry button without mock fallback
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          status: "error",
          error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many analysis requests." },
        }),
        { status: 429, headers: { "Retry-After": "12", "Content-Type": "application/json" } },
      )) as typeof fetch;

    fireEvent.click(submitBtn);
    await waitFor(() => {
      assert.ok(screen.getByText(/Too many analysis requests\. \(Retry after 12s\)/));
      assert.ok(screen.getByRole("button", { name: DICTIONARIES.en.analyze.retryBtn }));
    });
    assert.equal(navigations.length, 0);

    // Session switch during in-flight request aborts and ignores stale response
    let staleResolved = false;
    globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        resolvePendingFetch = (res: Response) => {
          staleResolved = true;
          resolve(res);
        };
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      })) as typeof fetch;

    fireEvent.click(submitBtn);
    await waitFor(() => {
      assert.ok(screen.getByText(DICTIONARIES.en.analyze.loadingTitle));
    });

    // Switch session from guest -> user:bob before fetch resolves
    const bobAuth = makeFakeAuthContext({
      status: "authenticated",
      sessionKey: "user:bob",
      user: {
        id: "u-bob",
        firebaseUid: "bob",
        email: "bob@example.in",
        displayName: "Bob",
        emailVerified: true,
        authProvider: "firebase",
        authMethod: "password",
        preferredLanguage: "en",
        createdAt: "2026-12-19T00:00:00Z",
        lastLoginAt: null,
      },
    });
    view.rerender(
      <ThemeProvider>
        <AuthContext.Provider value={bobAuth}>
          <PreferencesProvider>
            <AnalyzeWorkspaceView onNavigate={(href) => navigations.push(href)} />
          </PreferencesProvider>
        </AuthContext.Provider>
      </ThemeProvider>,
    );

    if (resolvePendingFetch && !staleResolved) {
      (resolvePendingFetch as (r: Response) => void)(
        new Response(JSON.stringify({ status: "ok", analysis: SAMPLE_LIVE_RESPONSE }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(navigations.length, 0);
    assert.equal(getActiveAnalysisResult("user:bob"), null);
  });

  it("renders AnalysisResultsView live data, OCR/URL warnings, speech playback, and blocks unsafe XSS links", () => {
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [],
        speak() {},
        cancel() {},
      },
      configurable: true,
    });

    setActiveAnalysisResult(SAMPLE_LIVE_RESPONSE, "guest");
    const { container } = renderWithProviders(<AnalysisResultsView />);

    assert.ok(screen.getByText(SAMPLE_LIVE_RESPONSE.headline));
    assert.ok(screen.getByText("Digital Arrest Scam — MHA & I4C Official Advisory"));
    assert.ok(screen.getByText("Published 10 Dec 2024"));
    assert.ok(screen.getByText(DICTIONARIES.en.results.advisorySupportsLabel));
    // Claim already attached to advisory card should not be duplicated in Explanations section
    assert.equal(
      screen.getAllByText("Official agencies do not arrest over Skype or WhatsApp.").length,
      1,
    );
    assert.ok(screen.getByText(DICTIONARIES.en.results.ocrLowConfidenceWarning));
    assert.ok(screen.getByText(SAMPLE_LIVE_RESPONSE.urlMetadata!.note));
    assert.ok(screen.getByText("Never pay any bail or verification deposit"));

    // Verify safe links render and unsafe javascript: links do NOT exist anywhere in DOM
    const anchors = Array.from(container.querySelectorAll("a"));
    const hrefs = anchors.map((a) => a.getAttribute("href") ?? "");
    assert.equal(hrefs.some((h) => h.startsWith("javascript:")), false);
    assert.ok(hrefs.includes("https://cybercrime.gov.in/"));
    assert.ok(hrefs.includes("tel:1930"));

    // Toggle read-aloud button
    const listenBtn = screen.getByRole("button", {
      name: DICTIONARIES.en.results.listenDesktop,
    });
    fireEvent.click(listenBtn);
    assert.ok(
      screen.getByRole("button", { name: DICTIONARIES.en.results.stopReadingDesktop }),
    );
  });

  it("blocks spoofed image signatures, validates URLs, and rejects unsafe external href schemes", async () => {
    const fakePngWithJpegMagic = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])],
      "spoof.png",
      { type: "image/png" },
    );
    assert.equal((await validateScreenshotFile(fakePngWithJpegMagic)).valid, false);

    assert.equal(
      validateAnalysisRequest({ mode: "url", url: "not a valid url", resultLanguage: "en" }).valid,
      false,
    );
    assert.equal(safeExternalHref("javascript:alert(1)"), null);
    assert.equal(safeExternalHref("data:text/html,<script>alert(1)</script>"), null);
    assert.equal(safeExternalHref("http://insecure.example.com"), null);
    assert.equal(safeExternalHref("https://cybercrime.gov.in"), "https://cybercrime.gov.in/");
    assert.equal(safeExternalHref("tel:1930"), "tel:1930");
  });

  it("persists strictly allowlisted history summaries (never user/masked input text) and isolates across sessions", () => {
    const rawUserMarker = "secret-user-fragment-never-persist";
    const historyRecord = toSanitizedHistoryRecord({
      ...SAMPLE_LIVE_RESPONSE,
      sanitizedSnippet: `${rawUserMarker} [PHONE]`,
    });

    assert.equal(JSON.stringify(historyRecord).includes(rawUserMarker), false);
    assert.equal(historyRecord.sanitizedSnippet, "Digital Arrest — Fake legal threat");

    // Direct localStorage tampering with unsafe advisory href is stripped on read
    window.localStorage.setItem(
      getPreferencesStorageKey("user:alice"),
      JSON.stringify({ ...DEFAULT_PREFERENCES, saveHistory: true }),
    );
    window.localStorage.setItem(
      getHistoryStorageKey("user:alice"),
      JSON.stringify([
        {
          ...historyRecord,
          reportSummary: {
            ...historyRecord.reportSummary,
            advisories: [
              {
                id: "bad-local",
                documentId: "d1",
                externalRef: null,
                sourceCode: "BAD",
                sourceName: { en: "Bad", hi: "Bad" },
                badgeText: { en: "Bad", hi: "Bad" },
                summary: "tampered",
                url: "javascript:alert(1)",
                linkLabel: { en: "bad", hi: "bad" },
              },
            ],
          },
        },
      ]),
    );
    window.localStorage.setItem(getHistoryStorageKey("user:bob"), JSON.stringify([]));

    // Bob sees nothing from Alice
    const bobView = renderWithProviders(<HistoryPage />, {
      status: "authenticated",
      sessionKey: "user:bob",
      user: {
        id: "uuid-bob",
        firebaseUid: "bob",
        email: "bob@example.in",
        displayName: "Bob",
        emailVerified: true,
        authProvider: "firebase",
        authMethod: "password",
        preferredLanguage: "en",
        createdAt: "2026-12-19T00:00:00Z",
        lastLoginAt: null,
      },
    });
    assert.ok(screen.getByText("No analysis records"));
    bobView.unmount();

    // Alice sees her allowlisted summary and can filter & delete
    renderWithProviders(<HistoryPage />, {
      status: "authenticated",
      sessionKey: "user:alice",
      user: {
        id: "uuid-alice",
        firebaseUid: "alice",
        email: "alice@example.in",
        displayName: "Alice",
        emailVerified: true,
        authProvider: "firebase",
        authMethod: "google.com",
        preferredLanguage: "en",
        createdAt: "2026-12-19T00:00:00Z",
        lastLoginAt: null,
      },
    });
    assert.ok(screen.getByText(historyRecord.sanitizedSnippet));
    fireEvent.click(screen.getByLabelText("Delete this record"));
    assert.ok(screen.getByText("No analysis records"));
  });

  it("handles HeaderView language toggle, SettingsPage accessibility controls, and LoginPage account deletion with recent re-auth", async () => {
    // 1. HeaderView language toggle updates DOM lang & nav labels
    const headerView = renderWithProviders(<HeaderView pathname="/analyze" />);
    assert.ok(screen.getByRole("link", { name: "Sign in" }));
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.nav.langAriaLabel }));
    await waitFor(() => {
      assert.equal(document.documentElement.lang, "hi");
      assert.ok(screen.getByRole("link", { name: "साइन इन" }));
    });
    headerView.unmount();

    // 2. SettingsPage controls
    window.localStorage.clear();
    document.documentElement.lang = "en";
    const settingsView = renderWithProviders(<SettingsPage />);
    const checkboxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    assert.equal(checkboxes[2]?.checked, false);
    fireEvent.click(checkboxes[0]!);
    assert.equal(document.documentElement.classList.contains("reading-large"), true);
    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    assert.equal(document.documentElement.classList.contains("dark"), true);
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.settings.deleteDataBtn }));
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.settings.confirmDeleteBtn }));
    await waitFor(() => {
      assert.equal(document.documentElement.classList.contains("reading-large"), false);
      assert.ok(screen.getByText(DICTIONARIES.en.settings.deletedFeedback));
    });
    settingsView.unmount();

    // 3. LoginPage complete account deletion & password re-auth challenge
    let deleteCallCount = 0;
    const passwordsReceived: Array<string | undefined> = [];
    renderWithProviders(<LoginPage />, {
      status: "authenticated",
      sessionKey: "user:pw-user",
      emailVerified: true,
      user: {
        id: "uuid-pw",
        firebaseUid: "pw-user",
        email: "user@example.in",
        displayName: "Rohan",
        emailVerified: true,
        authProvider: "firebase",
        authMethod: "password",
        preferredLanguage: "en",
        createdAt: "2026-12-19T00:00:00Z",
        lastLoginAt: null,
      },
      async deleteAccountData(opts) {
        deleteCallCount += 1;
        passwordsReceived.push(opts?.password);
        if (!opts?.password) {
          return { status: "requires_recent_auth", authMethod: "password" };
        }
        return { status: "deleted" };
      },
    });

    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.login.deleteAccountBtn }));
    fireEvent.click(
      screen.getByRole("button", { name: DICTIONARIES.en.login.confirmDeleteAccountBtn }),
    );
    await waitFor(() => {
      assert.equal(deleteCallCount, 1);
      assert.ok(screen.getByLabelText(DICTIONARIES.en.login.reauthPasswordLabel));
    });

    fireEvent.change(screen.getByLabelText(DICTIONARIES.en.login.reauthPasswordLabel), {
      target: { value: "MySecret123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: DICTIONARIES.en.login.confirmDeleteAccountBtn }),
    );
    await waitFor(() => {
      assert.equal(deleteCallCount, 2);
      assert.deepEqual(passwordsReceived, [undefined, "MySecret123"]);
      assert.ok(screen.getByText(DICTIONARIES.en.login.deletedAccountNotice));
    });
  });

  it("handles API timeouts, speech synthesis fallback, and EN/HI dictionary parity", async () => {
    globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      })) as typeof fetch;

    await assert.rejects(
      () =>
        submitAnalysisRequest(
          { mode: "text", textContent: "Bank KYC alert submit OTP pin now", resultLanguage: "en" },
          { timeoutMs: 20 },
        ),
      (err: unknown) => err instanceof AnalysisApiError && err.isTimeout === true,
    );

    const enSections = Object.keys(DICTIONARIES.en).sort();
    const hiSections = Object.keys(DICTIONARIES.hi).sort();
    assert.deepEqual(enSections, hiSections);
    for (const section of enSections as Array<keyof typeof DICTIONARIES.en>) {
      assert.deepEqual(
        Object.keys(DICTIONARIES.en[section]).sort(),
        Object.keys(DICTIONARIES.hi[section]).sort(),
      );
    }

    assert.equal(
      sanitizeSnippet("Call 9876543210 OTP 123456"),
      "Call [PHONE] OTP [OTP]",
    );
    const preview = fixtureToLiveResult("high", "hi");
    assert.equal(preview.isDemoFixture, true);
    assert.equal(preview.resultLanguage, "hi");

    // Verify useSpeechSynthesis fallback cleanly
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [{ lang: "en-IN", name: "EN" } as SpeechSynthesisVoice],
        speak() {},
        cancel() {},
      },
      configurable: true,
    });
    function SpeechTest() {
      const { speaking, fallbackNotice, speak, stop } = useSpeechSynthesis();
      return (
        <div>
          <span data-testid="sp">{String(speaking)}</span>
          <span data-testid="fb">{String(fallbackNotice)}</span>
          <button type="button" onClick={() => speak("नमस्ते", "hi")}>
            Go
          </button>
          <button type="button" onClick={stop}>
            Halt
          </button>
        </div>
      );
    }
    render(<SpeechTest />);
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    assert.equal(screen.getByTestId("sp").textContent, "true");
    assert.equal(screen.getByTestId("fb").textContent, "true");
    fireEvent.click(screen.getByRole("button", { name: "Halt" }));
    assert.equal(screen.getByTestId("sp").textContent, "false");
  });

  it("replaces raw AbortError / signal-aborted auth errors and timeout responses with user-friendly sign-in messages", async () => {
    const rawChromeAbort = new DOMException("signal is aborted without reason", "AbortError");
    const friendlyFromAbort = mapAuthErrorMessage(rawChromeAbort);
    assert.equal(/signal is aborted/i.test(friendlyFromAbort), false);
    assert.ok(friendlyFromAbort.includes("interrupted or timed out"));

    assert.ok(
      mapAuthErrorMessage({ code: "auth/unauthorized-domain" }).includes("not authorized"),
    );
    assert.ok(
      mapAuthErrorMessage({ code: "auth/cancelled-popup-request" }).includes("superseded"),
    );

    // Timeout during apiSyncAuthSession maps cleanly to AUTH_SYNC_TIMEOUT
    globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("signal is aborted without reason", "AbortError"));
        });
      })) as typeof fetch;

    await assert.rejects(
      () => apiSyncAuthSession("fb-jwt-token", undefined, 15),
      (err: unknown) => {
        assert.ok(err instanceof AnalysisApiError);
        assert.equal(err.code, "AUTH_SYNC_TIMEOUT");
        assert.equal(/signal is aborted/i.test(err.message), false);
        assert.equal(/signal is aborted/i.test(mapAuthErrorMessage(err)), false);
        return true;
      },
    );
  });

  it("renders OCR authenticity note, clean action title spacing, separate Satark AI password clarity, partial deletion handling, and opt-in history persistence across refresh", async () => {
    // 1. Dictionary safety check: no placeholder leakage
    const serializedDict = JSON.stringify(DICTIONARIES);
    assert.equal(/preview fixture/i.test(serializedDict), false);
    assert.equal(/verified portal below/i.test(serializedDict), false);
    assert.equal(serializedDict.includes("उदाहरण पूर्वावलोकन"), true); // Demo fixture badge label only

    // 2. Results view OCR distinction + clean action colon spacing
    setActiveAnalysisResult(
      {
        ...SAMPLE_LIVE_RESPONSE,
        riskLevel: "insufficient",
        actions: [
          {
            id: "act-colon",
            title: "Verify in official app:",
            description: "Check real bank balance inside your bank app directly.",
          },
        ],
      },
      "guest",
    );
    const resView = renderWithProviders(<AnalysisResultsView />);
    assert.ok(screen.getByText(DICTIONARIES.en.results.ocrDistinctionNote));
    assert.ok(screen.getByText("Verify in official app:"));
    assert.equal(resView.container.textContent?.includes("Verify in official app::"), false);
    assert.ok(
      resView.container.textContent?.includes(
        "Verify in official app: Check real bank balance inside your bank app directly.",
      ),
    );
    resView.unmount();

    // 3. LoginPage clarifies separate Satark AI password & handles partial_failure account deletion
    const loginGuest = renderWithProviders(<LoginPage />, { status: "guest" });
    assert.ok(screen.getAllByText(DICTIONARIES.en.login.separatePasswordNote).length >= 1);
    loginGuest.unmount();

    const loginPartialFail = renderWithProviders(<LoginPage />, {
      status: "authenticated",
      sessionKey: "user:partial-user",
      emailVerified: true,
      user: {
        id: "uuid-partial",
        firebaseUid: "partial-user",
        email: "partial@example.in",
        displayName: "Partial",
        emailVerified: true,
        authProvider: "firebase",
        authMethod: "google.com",
        preferredLanguage: "en",
        createdAt: "2026-12-19T00:00:00Z",
        lastLoginAt: null,
      },
      async deleteAccountData() {
        return {
          status: "partial_failure",
          message: "Firebase account was removed, but clearing server profile failed.",
        };
      },
    });
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.en.login.deleteAccountBtn }));
    fireEvent.click(
      screen.getByRole("button", { name: DICTIONARIES.en.login.confirmDeleteAccountBtn }),
    );
    await waitFor(() => {
      assert.ok(
        screen.getByText(/Firebase account was removed, but clearing server profile failed\./i),
      );
    });
    loginPartialFail.unmount();

    // 4. Opt-in history does NOT retroactively save previous active result, and persists across refresh
    window.localStorage.clear();
    setActiveAnalysisResult(SAMPLE_LIVE_RESPONSE, "guest");
    const settingsBeforeOptIn = renderWithProviders(<SettingsPage />);
    const toggles = screen.getAllByRole("checkbox") as HTMLInputElement[];
    assert.equal(toggles[2]?.checked, false);
    // Turning on Save history must not retroactively save earlier active result
    fireEvent.click(toggles[2]!);
    settingsBeforeOptIn.unmount();

    const historyEmpty = renderWithProviders(<HistoryPage />);
    assert.ok(screen.getByText(DICTIONARIES.en.history.emptyTitle));
    historyEmpty.unmount();

    // Manually save new opted-in guest history record, unmount & remount to verify persistence across refresh
    const savedRecord = toSanitizedHistoryRecord(SAMPLE_LIVE_RESPONSE);
    window.localStorage.setItem(
      getHistoryStorageKey("guest"),
      JSON.stringify([savedRecord]),
    );
    const historyAfterRefresh = renderWithProviders(<HistoryPage />);
    assert.ok(screen.getByText(savedRecord.sanitizedSnippet));
    historyAfterRefresh.unmount();
  });

  it("toggles password visibility on sign-in, registration, and re-auth inputs with EN/HI aria-labels and verifies charcoal dark tokens + reduced-motion CSS", async () => {
    // 1. Sign-in & registration password toggles default to hidden, toggle cleanly, and reset on tab switch
    const loginView = renderWithProviders(<LoginPage />, { status: "guest" });
    const signInInput = loginView.container.querySelector("#signin-password") as HTMLInputElement;
    const registerInput = loginView.container.querySelector("#register-password") as HTMLInputElement;
    assert.ok(signInInput);
    assert.ok(registerInput);
    assert.equal(signInInput.type, "password");
    assert.equal(registerInput.type, "password");

    // Sign-in password toggle defaults to hidden
    const signInToggleBtn = screen.getByRole("button", {
      name: DICTIONARIES.en.login.showPasswordAria,
    });
    fireEvent.click(signInToggleBtn);
    assert.equal(signInInput.type, "text");
    assert.ok(
      screen.getByRole("button", { name: DICTIONARIES.en.login.hidePasswordAria }),
    );

    // Switching tabs resets visibility back to hidden and exposes registration toggle
    fireEvent.click(screen.getByRole("tab", { name: DICTIONARIES.en.login.tabRegister }));
    assert.equal(signInInput.type, "password");
    assert.equal(registerInput.type, "password");

    const regToggleBtn = screen.getByRole("button", {
      name: DICTIONARIES.en.login.showPasswordAria,
    });
    fireEvent.click(regToggleBtn);
    assert.equal(registerInput.type, "text");
    loginView.unmount();

    // 2. Hindi accessibility labels & confirm-password re-auth dialog toggle
    window.localStorage.setItem(
      getPreferencesStorageKey("user:reauth-hi"),
      JSON.stringify({ ...DEFAULT_PREFERENCES, language: "hi" }),
    );
    const reauthView = renderWithProviders(<LoginPage />, {
      status: "authenticated",
      sessionKey: "user:reauth-hi",
      emailVerified: true,
      user: {
        id: "uuid-hi",
        firebaseUid: "reauth-hi",
        email: "rohan@example.in",
        displayName: "रोहन",
        emailVerified: true,
        authProvider: "firebase",
        authMethod: "password",
        preferredLanguage: "hi",
        createdAt: "2026-12-19T00:00:00Z",
        lastLoginAt: null,
      },
      async deleteAccountData() {
        return { status: "requires_recent_auth", authMethod: "password" };
      },
    });
    fireEvent.click(screen.getByRole("button", { name: DICTIONARIES.hi.login.deleteAccountBtn }));
    fireEvent.click(
      screen.getByRole("button", { name: DICTIONARIES.hi.login.confirmDeleteAccountBtn }),
    );
    await waitFor(() => {
      assert.ok(reauthView.container.querySelector("#reauth-password"));
    });
    const reauthInput = reauthView.container.querySelector("#reauth-password") as HTMLInputElement;
    assert.equal(reauthInput.type, "password");
    const hiShowBtn = screen.getByRole("button", { name: DICTIONARIES.hi.login.showPasswordAria });
    fireEvent.click(hiShowBtn);
    assert.equal(reauthInput.type, "text");
    assert.ok(
      screen.getByRole("button", { name: DICTIONARIES.hi.login.hidePasswordAria }),
    );
    reauthView.unmount();

    // 3. Neutral charcoal dark palette + prefers-reduced-motion + landing preview animations exist cleanly
    const globalsCss = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    for (const token of ["#0D0F12", "#171A1F", "#20242B", "#30363D", "#F1F5F9", "#2DD4BF"]) {
      assert.ok(globalsCss.includes(token), `Expected dark palette token ${token} in globals.css`);
    }
    assert.ok(globalsCss.includes("@media (prefers-reduced-motion: reduce)"));
    assert.ok(globalsCss.includes(".satark-animate-enter"));

    const homeSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/page.tsx"),
      "utf8",
    );
    assert.ok(homeSource.includes("satark-animate-enter"));
    assert.ok(homeSource.includes("satark-stagger-1"));
    assert.ok(homeSource.includes("satark-icon-settle"));
  });

  it("recovers cleanly from Render cold-start 502s using bounded health retries without duplicating analysis calls", async () => {
    resetBackendWakeStateForTests();
    let healthCalls = 0;
    let analyzePostCalls = 0;
    let wakingNotified = 0;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/health")) {
        healthCalls += 1;
        if (healthCalls < 3) {
          // Simulate Render sleeping proxy 502 HTML page before backend wakes up
          return new Response("<html>Bad Gateway</html>", {
            status: 502,
            headers: { "Content-Type": "text/html" },
          });
        }
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/api/analyze/text")) {
        analyzePostCalls += 1;
        return new Response(JSON.stringify({ status: "ok", analysis: SAMPLE_LIVE_RESPONSE }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    await ensureBackendAwake({
      forcePreflight: true,
      retryDelayMs: 5,
      onWakingUp: () => {
        wakingNotified += 1;
      },
    });
    assert.equal(healthCalls, 3);
    assert.equal(wakingNotified, 1);

    const res = await submitAnalysisRequest(
      { mode: "text", textContent: "CBI officer digital arrest Skype demand", resultLanguage: "en" },
      { forcePreflight: true },
    );
    assert.equal(res.riskLevel, "high");
    // Health cache skips extra probe & POST /api/analyze/text fires exactly once
    assert.equal(healthCalls, 3);
    assert.equal(analyzePostCalls, 1);

    // When backend remains unreachable during wake-up, reject cleanly with zero POST analysis calls
    resetBackendWakeStateForTests();
    healthCalls = 0;
    analyzePostCalls = 0;
    globalThis.fetch = (async () =>
      new Response("Service waking", { status: 503, headers: { "Content-Type": "text/html" } })) as typeof fetch;

    await assert.rejects(
      () =>
        submitAnalysisRequest(
          { mode: "text", textContent: "CBI officer digital arrest Skype demand", resultLanguage: "en" },
          { forcePreflight: true, wakeRetryDelayMs: 5, timeoutMs: 100 },
        ),
      (err: unknown) =>
        err instanceof AnalysisApiError &&
        err.code === "SERVER_WAKING_TIMEOUT" &&
        err.retryable === true,
    );
    assert.equal(analyzePostCalls, 0);

    // Cancellation during wake-up stops immediately with REQUEST_CANCELLED
    resetBackendWakeStateForTests();
    const abortCtrl = new AbortController();
    abortCtrl.abort();
    await assert.rejects(
      () => ensureBackendAwake({ forcePreflight: true, signal: abortCtrl.signal }),
      (err: unknown) => err instanceof AnalysisApiError && err.isAborted === true,
    );
  });
});
