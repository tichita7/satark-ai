"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import {
  ChatBubbleIcon,
  CloudUploadIcon,
  ErrorIcon,
  ImageIcon,
  InboxIcon,
  LinkIcon,
  LockIcon,
  PersonOffIcon,
  ShieldLockIcon,
  SpinnerIcon,
} from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import { WORKSPACE_SAMPLES } from "@/data/fixtures";
import { setActiveAnalysisResult } from "@/services/activeAnalysisStore";
import {
  AnalysisApiError,
  submitAnalysisRequest,
  toSanitizedHistoryRecord,
  validateAnalysisRequest,
  validateScreenshotFile,
} from "@/services/analysisService";
import type { AnalysisInputMode, Language, ScreenshotMeta } from "@/types/analysis";

type FeedbackState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "cancelled" }
  | { kind: "validation_error"; messageKey: "errorTextTooShort" | "errorInvalidUrl" | "errorInvalidFile" }
  | { kind: "api_error"; message: string; retryable: boolean; retryAfterSeconds?: number };

export interface AnalyzeWorkspaceViewProps {
  onNavigate: (href: string) => void;
  initialText?: string;
}

export function AnalyzeWorkspaceView({
  onNavigate,
  initialText = WORKSPACE_SAMPLES[0]?.sampleText ?? "",
}: AnalyzeWorkspaceViewProps) {
  const { sessionKey, getIdToken } = useAuth();
  const { preferences, t, addHistoryRecord } = usePreferences();
  const lang = preferences.language;

  const [mode, setMode] = useState<AnalysisInputMode>("text");
  const [textContent, setTextContent] = useState<string>(initialText);
  const [urlValue, setUrlValue] = useState<string>("");
  const [screenshotMeta, setScreenshotMeta] = useState<ScreenshotMeta | undefined>(undefined);
  const [screenshotFile, setScreenshotFile] = useState<File | undefined>(undefined);
  const [resultLangOverride, setResultLangOverride] = useState<Language | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>({ kind: "idle" });
  const [wakingUp, setWakingUp] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sessionKeyRef = useRef(sessionKey);

  useEffect(() => {
    if (sessionKeyRef.current !== sessionKey) {
      sessionKeyRef.current = sessionKey;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      inFlightRef.current = false;
    }
  }, [sessionKey]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const resultLanguage = resultLangOverride ?? preferences.language;

  function handleTabChange(nextMode: AnalysisInputMode) {
    if (inFlightRef.current) {
      return;
    }
    setMode(nextMode);
    setFeedback({ kind: "idle" });
  }

  async function handleFileSelection(file: File | undefined) {
    if (!file) {
      return;
    }
    const validation = await validateScreenshotFile(file);
    if (!validation.valid) {
      setScreenshotMeta(undefined);
      setScreenshotFile(undefined);
      setFeedback({ kind: "validation_error", messageKey: "errorInvalidFile" });
      return;
    }
    setScreenshotFile(file);
    setScreenshotMeta({
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });
    setFeedback({ kind: "idle" });
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    void handleFileSelection(event.target.files?.[0]);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    void handleFileSelection(event.dataTransfer.files?.[0]);
  }

  function handleCancelRequest() {
    abortControllerRef.current?.abort();
  }

  async function handleSubmit() {
    if (inFlightRef.current) {
      return;
    }

    const request = {
      mode,
      textContent: mode === "text" ? textContent : undefined,
      url: mode === "url" ? urlValue : undefined,
      screenshotMeta: mode === "screenshot" ? screenshotMeta : undefined,
      screenshotFile: mode === "screenshot" ? screenshotFile : undefined,
      resultLanguage,
    };

    const validation = validateAnalysisRequest(request);
    if (!validation.valid) {
      if (validation.errorKey === "empty") {
        setFeedback({ kind: "empty" });
      } else {
        const messageKey =
          validation.errorKey === "invalidUrl"
            ? "errorInvalidUrl"
            : validation.errorKey === "invalidFile"
              ? "errorInvalidFile"
              : "errorTextTooShort";
        setFeedback({
          kind: "validation_error",
          messageKey,
        });
      }
      return;
    }

    const submissionSessionKey = sessionKeyRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    inFlightRef.current = true;
    setWakingUp(false);
    setFeedback({ kind: "loading" });

    try {
      const idToken = await getIdToken();
      if (sessionKeyRef.current !== submissionSessionKey || controller.signal.aborted) {
        return;
      }

      const liveResult = await submitAnalysisRequest(request, {
        idToken,
        signal: controller.signal,
        onWakingUp: () => setWakingUp(true),
      });

      if (sessionKeyRef.current !== submissionSessionKey) {
        return;
      }

      setActiveAnalysisResult(liveResult, submissionSessionKey);
      addHistoryRecord(toSanitizedHistoryRecord(liveResult));
      onNavigate("/analyze/results");
    } catch (err) {
      if (sessionKeyRef.current !== submissionSessionKey) {
        return;
      }
      if (err instanceof AnalysisApiError) {
        if (err.isAborted) {
          setFeedback({ kind: "cancelled" });
          return;
        }
        setFeedback({
          kind: "api_error",
          message: err.message,
          retryable: err.retryable,
          retryAfterSeconds: err.retryAfterSeconds,
        });
        return;
      }
      setFeedback({
        kind: "api_error",
        message: "Unable to complete analysis right now. Please try again.",
        retryable: true,
      });
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setWakingUp(false);
      inFlightRef.current = false;
    }
  }

  function handleSelectSample(sampleText: string) {
    setMode("text");
    setTextContent(sampleText);
    setFeedback({ kind: "idle" });
  }

  return (
    <div
      className={`max-w-[1200px] mx-auto px-4 md:px-6 py-6 md:py-12 flex flex-col gap-6 md:gap-8 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      {/* Page Heading + Guest Access Badge */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            <span className="md:hidden">{t.analyze.titleMobile}</span>
            <span className="hidden md:inline">{t.analyze.title}</span>
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant">
            <span className="md:hidden">{t.analyze.subtitleMobile}</span>
            <span className="hidden md:inline">{t.analyze.subtitle}</span>
          </p>
        </div>

        <div className="hidden md:inline-flex items-center gap-1 px-4 py-1 rounded-full bg-info-bg text-on-info-bg self-start">
          <PersonOffIcon className="w-4 h-4 shrink-0" />
          <span className="font-label text-label-sm">{t.analyze.guestBadge}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Input Card */}
        <section className="lg:col-span-8 rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-4 md:p-8 flex flex-col gap-6">
          {/* Three Input Tabs */}
          <div>
            <div
              role="tablist"
              aria-label="Analysis input method"
              className="grid grid-cols-3 p-1 rounded-md bg-surface-container border border-outline-variant gap-1"
            >
              <button
                role="tab"
                type="button"
                id="tab-text"
                aria-selected={mode === "text"}
                aria-controls="panel-text"
                onClick={() => handleTabChange("text")}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[48px] px-2 md:px-4 py-1 rounded-sm font-label text-label-md md:text-label-lg transition-colors duration-state-change cursor-pointer ${
                  mode === "text"
                    ? "bg-surface-card dark:bg-surface-container-high text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <ChatBubbleIcon className="w-[18px] h-[18px] md:w-5 md:h-5 shrink-0" />
                <span>{t.analyze.tabText}</span>
              </button>

              <button
                role="tab"
                type="button"
                id="tab-screenshot"
                aria-selected={mode === "screenshot"}
                aria-controls="panel-screenshot"
                onClick={() => handleTabChange("screenshot")}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[48px] px-2 md:px-4 py-1 rounded-sm font-label text-label-md md:text-label-lg transition-colors duration-state-change cursor-pointer ${
                  mode === "screenshot"
                    ? "bg-surface-card dark:bg-surface-container-high text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <ImageIcon className="w-[18px] h-[18px] md:w-5 md:h-5 shrink-0" />
                <span className="md:hidden">{t.analyze.tabScreenshotMobile}</span>
                <span className="hidden md:inline">{t.analyze.tabScreenshot}</span>
              </button>

              <button
                role="tab"
                type="button"
                id="tab-url"
                aria-selected={mode === "url"}
                aria-controls="panel-url"
                onClick={() => handleTabChange("url")}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[48px] px-2 md:px-4 py-1 rounded-sm font-label text-label-md md:text-label-lg transition-colors duration-state-change cursor-pointer ${
                  mode === "url"
                    ? "bg-surface-card dark:bg-surface-container-high text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <LinkIcon className="w-[18px] h-[18px] md:w-5 md:h-5 shrink-0" />
                <span>{t.analyze.tabUrl}</span>
              </button>
            </div>

            {/* Panel 1: Text Input */}
            <div
              role="tabpanel"
              id="panel-text"
              aria-labelledby="tab-text"
              hidden={mode !== "text"}
              className="mt-6 flex flex-col gap-4"
            >
              <label htmlFor="scam-message-input" className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">
                  <span className="md:hidden">{t.analyze.textLabelMobile}</span>
                  <span className="hidden md:inline">{t.analyze.textLabel}</span>
                </span>
                <textarea
                  id="scam-message-input"
                  rows={6}
                  value={textContent}
                  onChange={(e) => {
                    setTextContent(e.target.value);
                    if (feedback.kind !== "idle") setFeedback({ kind: "idle" });
                  }}
                  placeholder={t.analyze.textPlaceholder}
                  className="w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container p-4 font-body text-body-md md:text-body-lg text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </label>
            </div>

            {/* Panel 2: Screenshot Upload */}
            <div
              role="tabpanel"
              id="panel-screenshot"
              aria-labelledby="tab-screenshot"
              hidden={mode !== "screenshot"}
              className="mt-6 flex flex-col gap-4"
            >
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-lg border-2 border-dashed p-8 md:p-12 flex flex-col items-center text-center gap-4 transition-colors duration-state-change ${
                  isDragging
                    ? "border-primary bg-primary-container/20"
                    : "border-outline-variant bg-surface-container-low dark:bg-surface-container"
                }`}
              >
                <div className="w-14 h-14 rounded-full bg-surface-card dark:bg-surface-container-high flex items-center justify-center text-primary">
                  <CloudUploadIcon className="w-7 h-7" />
                </div>

                <div className="flex flex-col gap-1">
                  <p className="font-title text-title-md text-on-surface">
                    {t.analyze.uploadTitle}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                    {t.analyze.uploadHint}
                  </p>
                </div>

                <label className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container-high text-on-surface font-label text-label-lg cursor-pointer hover:bg-surface-container-low transition-colors duration-state-change">
                  <span>{t.analyze.uploadBtn}</span>
                  <input
                    type="file"
                    aria-label={t.analyze.uploadBtn}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {screenshotMeta && (
                  <div className="mt-2 rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container-low px-4 py-2 flex items-center gap-3">
                    <span className="font-body text-body-sm text-on-surface">
                      <strong>{t.analyze.uploadSelected}</strong> {screenshotMeta.fileName} (
                      {Math.max(1, Math.round(screenshotMeta.sizeBytes / 1024))} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setScreenshotMeta(undefined);
                        setScreenshotFile(undefined);
                      }}
                      className="font-label text-label-sm text-error hover:underline cursor-pointer"
                    >
                      {t.analyze.uploadClear}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Panel 3: URL Input */}
            <div
              role="tabpanel"
              id="panel-url"
              aria-labelledby="tab-url"
              hidden={mode !== "url"}
              className="mt-6 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="scam-url-input"
                  className="font-label text-label-md text-on-surface"
                >
                  {t.analyze.urlLabel}
                </label>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="absolute left-4 text-on-surface-variant pointer-events-none"
                  >
                    <LinkIcon className="w-5 h-5" />
                  </span>
                  <input
                    id="scam-url-input"
                    type="url"
                    inputMode="url"
                    aria-describedby="scam-url-hint"
                    value={urlValue}
                    onChange={(e) => {
                      setUrlValue(e.target.value);
                      if (feedback.kind !== "idle") setFeedback({ kind: "idle" });
                    }}
                    placeholder={t.analyze.urlPlaceholder}
                    className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container pl-11 pr-4 py-2 font-mono text-mono-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <span id="scam-url-hint" className="font-body text-body-sm text-on-surface-variant">
                  {t.analyze.urlHint}
                </span>
              </div>
            </div>
          </div>

          {/* Dynamic State Feedback Areas */}
          {feedback.kind === "loading" && (
            <div
              role="status"
              className="rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4">
                <SpinnerIcon className="w-6 h-6 text-primary animate-spin shrink-0" />
                <div aria-live="polite" className="flex flex-col gap-1">
                  <span className="font-title text-title-md text-on-surface">
                    {wakingUp ? t.analyze.wakingTitle : t.analyze.loadingTitle}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {wakingUp ? t.analyze.wakingBody : t.analyze.loadingBody}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelRequest}
                className="min-h-[40px] px-4 rounded-md border border-outline-variant bg-surface-card text-on-surface font-label text-label-md hover:border-error hover:text-error transition-colors duration-state-change self-start sm:self-auto shrink-0 cursor-pointer"
              >
                {t.analyze.cancelBtn}
              </button>
            </div>
          )}

          {feedback.kind === "cancelled" && (
            <div
              role="status"
              className="rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container p-4 font-body text-body-sm text-on-surface-variant"
            >
              {t.analyze.cancelledNotice}
            </div>
          )}

          {feedback.kind === "empty" && (
            <div className="rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container p-6 flex items-start gap-4">
              <InboxIcon className="w-6 h-6 text-on-surface-variant shrink-0" />
              <div className="flex flex-col gap-1">
                <span className="font-title text-title-md text-on-surface">
                  {t.analyze.emptyTitle}
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {t.analyze.emptyBody}
                </span>
              </div>
            </div>
          )}

          {feedback.kind === "validation_error" && (
            <div
              role="alert"
              className="rounded-md border border-error bg-error-container p-6 flex items-start gap-4"
            >
              <ErrorIcon className="w-6 h-6 text-on-error-container shrink-0" />
              <div className="flex flex-col gap-1">
                <span className="font-title text-title-md text-on-error-container">
                  {t.analyze.errorTitle}
                </span>
                <span className="font-body text-body-sm text-on-error-container">
                  {t.analyze[feedback.messageKey]}
                </span>
              </div>
            </div>
          )}

          {feedback.kind === "api_error" && (
            <div
              role="alert"
              className="rounded-md border border-error bg-error-container p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <ErrorIcon className="w-6 h-6 text-on-error-container shrink-0" />
                <div className="flex flex-col gap-1">
                  <span className="font-title text-title-md text-on-error-container">
                    {t.analyze.apiErrorTitle}
                  </span>
                  <span className="font-body text-body-sm text-on-error-container">
                    {feedback.message}
                    {feedback.retryAfterSeconds
                      ? ` (Retry after ${feedback.retryAfterSeconds}s)`
                      : ""}
                  </span>
                </div>
              </div>
              {feedback.retryable && (
                <button
                  type="button"
                  onClick={() => void handleSubmit()}
                  className="min-h-[40px] px-4 rounded-md bg-error text-on-error font-label text-label-md hover:opacity-95 shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  {t.analyze.retryBtn}
                </button>
              )}
            </div>
          )}

          {/* Language Selection & Primary Analyze Action */}
          <div className="pt-4 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <label
                htmlFor="analysis-lang"
                className="font-label text-label-md text-on-surface"
              >
                {t.analyze.resultLanguageLabel}
              </label>
              <select
                id="analysis-lang"
                value={resultLanguage}
                onChange={(e) => setResultLangOverride(e.target.value as Language)}
                className="min-h-[44px] rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container pl-4 pr-10 py-1 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="en">{t.analyze.langOptionEn}</option>
                <option value="hi">{t.analyze.langOptionHi}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={feedback.kind === "loading"}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-8 py-2 rounded-md bg-primary text-on-primary hover:opacity-95 disabled:opacity-70 transition-colors duration-state-change font-label text-label-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ShieldLockIcon className="w-5 h-5 shrink-0" />
              <span>{t.analyze.analyzeBtn}</span>
            </button>
          </div>
        </section>

        {/* Sidebar: Illustrative Examples & Guest Mode Notice */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">
              {t.analyze.examplesTitle}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              {t.analyze.examplesSubtitle}
            </p>
            <div className="flex flex-col gap-2">
              {WORKSPACE_SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleSelectSample(sample.sampleText)}
                  className="text-left p-4 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container hover:border-primary flex flex-col gap-1 transition-colors duration-state-change cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span
                    className={`font-label text-label-md text-primary ${
                      sample.isHindiSample ? "font-hindi" : ""
                    }`}
                  >
                    {sample.title[lang]}
                  </span>
                  <span
                    className={`font-body text-body-sm text-on-surface-variant ${
                      sample.isHindiSample ? "font-hindi" : ""
                    }`}
                  >
                    {sample.subtitle[lang]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container p-6 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-primary">
              <LockIcon className="w-5 h-5 shrink-0" />
              <h3 className="font-title text-title-md text-on-surface">
                {t.analyze.guestTipsTitle}
              </h3>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              {t.analyze.guestTipsBody}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
