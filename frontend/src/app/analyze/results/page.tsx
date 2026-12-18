"use client";

import Link from "next/link";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowBackIcon,
  CheckCircleIcon,
  GppMaybeIcon,
  HelpIcon,
  InfoIcon,
  OpenInNewIcon,
  StopCircleIcon,
  VolumeUpIcon,
  WarningSignIcon,
} from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import { DICTIONARIES } from "@/i18n/dictionaries";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { getSampleResultByOutcome } from "@/services/analysisService";
import type { AnalysisResult, Language, OutcomeKey } from "@/types/analysis";

interface StoredDemoPayload {
  result: AnalysisResult;
  resultLanguage?: Language;
}

function isOutcomeKey(value: string | null): value is OutcomeKey {
  return value === "high" || value === "insufficient" || value === "none";
}

let cachedSessionRaw: string | null = null;
let cachedSessionPayload: StoredDemoPayload | null = null;

function readSessionDemoPayload(): StoredDemoPayload | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem("satark-last-demo-result");
    if (raw === cachedSessionRaw) {
      return cachedSessionPayload;
    }
    cachedSessionRaw = raw;
    if (!raw) {
      cachedSessionPayload = null;
      return null;
    }
    const parsed = JSON.parse(raw) as StoredDemoPayload;
    cachedSessionPayload = parsed?.result ? parsed : null;
    return cachedSessionPayload;
  } catch {
    return null;
  }
}

function subscribeNoop(): () => void {
  return () => {};
}

function AnalysisResultsContent() {
  const searchParams = useSearchParams();
  const fixtureParam = searchParams.get("fixture");
  const { preferences } = usePreferences();
  const { speaking, fallbackNotice, speak, stop } = useSpeechSynthesis();

  const [manualOutcome, setManualOutcome] = useState<OutcomeKey | null>(null);
  const selectedOutcome: OutcomeKey =
    manualOutcome ?? (isOutcomeKey(fixtureParam) ? fixtureParam : "high");

  const sessionResult = useSyncExternalStore(
    subscribeNoop,
    readSessionDemoPayload,
    () => null,
  );

  const activeResult: AnalysisResult =
    sessionResult &&
    sessionResult.result.fixtureKey === selectedOutcome &&
    !manualOutcome
      ? sessionResult.result
      : getSampleResultByOutcome(selectedOutcome);

  const lang: Language =
    sessionResult?.resultLanguage ?? preferences.language;
  const t = DICTIONARIES[lang];

  const spokenSummary = [
    activeResult.assessmentTag[lang],
    activeResult.headline[lang],
    activeResult.summary[lang],
    ...activeResult.actions.map((a) => `${a.title[lang]} ${a.description[lang]}`),
  ].join(". ");

  useEffect(() => {
    if (preferences.autoPlayVoice) {
      speak(spokenSummary, lang);
    }
    return () => {
      stop();
    };
    // Auto-play only when entering or switching outcome with autoPlayVoice enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOutcome, preferences.autoPlayVoice]);

  function handleToggleListen() {
    if (speaking) {
      stop();
    } else {
      speak(spokenSummary, lang);
    }
  }

  return (
    <div
      className={`max-w-[1200px] mx-auto px-4 md:px-6 py-6 md:py-12 flex flex-col gap-6 md:gap-8 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/analyze"
          className="inline-flex items-center gap-1 text-primary font-label text-label-md md:text-label-lg min-h-[44px] hover:underline"
        >
          <ArrowBackIcon className="w-5 h-5" />
          <span className="md:hidden">{t.results.backMobile}</span>
          <span className="hidden md:inline">{t.results.backDesktop}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {/* Outcome Example Switcher */}
          <div
            role="group"
            aria-label="Example assessment outcomes"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-surface-container border border-outline-variant"
          >
            <button
              type="button"
              onClick={() => {
                stop();
                setManualOutcome("high");
              }}
              className={`min-h-[36px] px-2 md:px-3 rounded-sm font-label text-label-sm transition-colors duration-state-change cursor-pointer ${
                selectedOutcome === "high"
                  ? "bg-surface-card dark:bg-surface-container-high text-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t.results.outcomeHigh}
            </button>
            <button
              type="button"
              onClick={() => {
                stop();
                setManualOutcome("insufficient");
              }}
              className={`min-h-[36px] px-2 md:px-3 rounded-sm font-label text-label-sm transition-colors duration-state-change cursor-pointer ${
                selectedOutcome === "insufficient"
                  ? "bg-surface-card dark:bg-surface-container-high text-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t.results.outcomeInsufficient}
            </button>
            <button
              type="button"
              onClick={() => {
                stop();
                setManualOutcome("none");
              }}
              className={`min-h-[36px] px-2 md:px-3 rounded-sm font-label text-label-sm transition-colors duration-state-change cursor-pointer ${
                selectedOutcome === "none"
                  ? "bg-surface-card dark:bg-surface-container-high text-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t.results.outcomeNone}
            </button>
          </div>

          <button
            type="button"
            aria-pressed={speaking}
            aria-label={speaking ? t.results.stopReadingDesktop : t.results.listenDesktop}
            onClick={handleToggleListen}
            className="inline-flex items-center gap-1.5 min-h-[36px] md:min-h-[44px] px-3 md:px-6 rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container-low text-on-surface font-label text-label-sm md:text-label-lg hover:bg-surface-container-low dark:hover:bg-surface-container transition-colors duration-state-change cursor-pointer"
          >
            {speaking ? (
              <StopCircleIcon className="w-5 h-5 text-primary shrink-0" />
            ) : (
              <VolumeUpIcon className="w-5 h-5 text-primary shrink-0" />
            )}
            <span className="md:hidden">
              {speaking ? t.results.stopReadingMobile : t.results.listenMobile}
            </span>
            <span className="hidden md:inline">
              {speaking ? t.results.stopReadingDesktop : t.results.listenDesktop}
            </span>
          </button>
        </div>
      </div>

      {/* Explicit Phase 2 Demonstration Fixture Banner */}
      <div className="rounded-md border border-outline-variant bg-info-bg text-on-info-bg px-4 py-2.5 flex flex-wrap items-center gap-2">
        <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-surface-card dark:bg-surface-container text-primary">
          {t.results.demoNoticeBadge}
        </span>
        <span className="font-body text-body-sm">{t.results.demoNoticeText}</span>
      </div>

      {fallbackNotice && (
        <div
          role="status"
          className="rounded-md border border-outline-variant bg-surface-container-low px-4 py-2 font-body text-body-sm text-on-surface-variant"
        >
          {t.results.speechFallbackNotice}
        </div>
      )}

      {/* Prominent Risk Classification Banner */}
      {selectedOutcome === "high" && (
        <section className="rounded-lg border border-error bg-error-container p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="hidden md:flex w-12 h-12 rounded-full bg-error text-on-error items-center justify-center shrink-0">
              <GppMaybeIcon className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <GppMaybeIcon className="w-6 h-6 text-on-error-container md:hidden shrink-0" />
                <span className="font-label text-label-md uppercase tracking-wide text-on-error-container">
                  {activeResult.assessmentTag[lang]}
                </span>
                {activeResult.categoryLabel && (
                  <span className="px-4 py-1 rounded-full bg-surface-card dark:bg-surface-container-low text-on-surface font-label text-label-sm">
                    {t.results.categoryPrefix} {activeResult.categoryLabel[lang]}
                  </span>
                )}
              </div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-error-container">
                {activeResult.headline[lang]}
              </h1>
              <p className="font-body text-body-md md:text-body-lg text-on-error-container max-w-3xl">
                {activeResult.summary[lang]}
              </p>
            </div>
          </div>
        </section>
      )}

      {selectedOutcome === "insufficient" && (
        <section className="rounded-lg border border-warning bg-warning-container p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="hidden md:flex w-12 h-12 rounded-full bg-warning text-on-warning items-center justify-center shrink-0">
              <HelpIcon className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <HelpIcon className="w-6 h-6 text-on-warning-container md:hidden shrink-0" />
                <span className="font-label text-label-md uppercase tracking-wide text-on-warning-container">
                  {activeResult.assessmentTag[lang]}
                </span>
              </div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-warning-container">
                {activeResult.headline[lang]}
              </h1>
              <p className="font-body text-body-md md:text-body-lg text-on-warning-container max-w-3xl">
                {activeResult.summary[lang]}
              </p>
            </div>
          </div>
        </section>
      )}

      {selectedOutcome === "none" && (
        <section className="rounded-lg border border-safe bg-safe-container p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="hidden md:flex w-12 h-12 rounded-full bg-safe text-on-safe items-center justify-center shrink-0">
              <CheckCircleIcon className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <CheckCircleIcon className="w-6 h-6 text-on-safe-container md:hidden shrink-0" />
                <span className="font-label text-label-md uppercase tracking-wide text-on-safe-container">
                  {activeResult.assessmentTag[lang]}
                </span>
              </div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-safe-container">
                {activeResult.headline[lang]}
              </h1>
              <p className="font-body text-body-md md:text-body-lg text-on-safe-container max-w-3xl">
                {activeResult.summary[lang]}
              </p>
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 items-start">
        {/* Left Column: Warning Signs & Evidence */}
        <div className="lg:col-span-7 flex flex-col gap-6 md:gap-8">
          {/* Detected Warning Signs */}
          <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-4">
            <h2 className="font-title text-title-lg md:font-headline md:text-headline-md text-on-surface">
              <span className="md:hidden">{t.results.warningSignsMobileTitle}</span>
              <span className="hidden md:inline">{t.results.warningSignsTitle}</span>
            </h2>

            {activeResult.warningSigns.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-variant p-4 rounded-md bg-surface-container-low dark:bg-surface-container">
                {t.results.noSignsEmptyMessage}
              </p>
            ) : (
              <ul className="flex flex-col gap-3 md:gap-4">
                {activeResult.warningSigns.map((sign) => (
                  <li
                    key={sign.id}
                    className="flex items-start gap-3 md:gap-4 p-3 md:p-4 rounded-md bg-surface-container-low dark:bg-surface-container"
                  >
                    <WarningSignIcon
                      icon={sign.icon}
                      className="w-5 h-5 md:w-[22px] md:h-[22px] text-error mt-1 shrink-0"
                    />
                    <div className="flex flex-col gap-1">
                      <span className="font-title text-title-md text-on-surface">
                        {sign.title[lang]}
                      </span>
                      <span className="font-body text-body-md text-on-surface-variant">
                        {sign.description[lang]}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Supporting Evidence with Official Citations */}
          <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-4">
            <h2 className="font-title text-title-lg md:font-headline md:text-headline-md text-on-surface">
              {t.results.advisoriesTitle}
            </h2>
            <div className="flex flex-col gap-4">
              {activeResult.advisories.map((advisory) => (
                <article
                  key={advisory.id}
                  className="p-4 rounded-md border border-outline-variant flex flex-col gap-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-primary">
                      {advisory.sourceName[lang]}
                    </span>
                    <span className="font-label text-label-sm text-on-surface-variant">
                      {advisory.badgeText[lang]}
                    </span>
                  </div>
                  <p className="font-body text-body-sm md:text-body-md text-on-surface">
                    {advisory.summary[lang]}
                  </p>
                  <a
                    href={advisory.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary font-label text-label-sm hover:underline self-start pt-1"
                  >
                    <span>{advisory.linkLabel[lang]}</span>
                    <OpenInNewIcon className="w-3.5 h-3.5" />
                  </a>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Safety Actions & Official Reporting */}
        <aside className="lg:col-span-5 flex flex-col gap-6 md:gap-8">
          <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-4">
            <h2 className="font-title text-title-lg md:font-headline md:text-headline-md text-on-surface">
              <span className="md:hidden">{t.results.actionsMobileTitle}</span>
              <span className="hidden md:inline">{t.results.actionsTitle}</span>
            </h2>
            <ol className="flex flex-col gap-4">
              {activeResult.actions.map((action) => (
                <li key={action.id} className="flex items-start gap-2">
                  <CheckCircleIcon className="w-5 h-5 text-safe mt-1 shrink-0" />
                  <span className="font-body text-body-md text-on-surface">
                    <strong>{action.title[lang]}</strong> {action.description[lang]}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container p-6 md:p-8 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">
              {t.results.reportingTitle}
            </h2>
            <div className="flex flex-col gap-2">
              <div className="p-4 rounded-md bg-surface-card dark:bg-surface-container-low border border-outline-variant flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-on-surface">
                    {t.results.helplineTitle}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {t.results.helplineSub}
                  </span>
                </div>
                <span className="font-mono text-mono-md px-4 py-1 rounded-md bg-primary text-on-primary">
                  1930
                </span>
              </div>

              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="p-4 rounded-md bg-surface-card dark:bg-surface-container-low border border-outline-variant hover:border-primary flex items-center justify-between gap-4 transition-colors duration-state-change"
              >
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-on-surface">
                    {t.results.portalTitle}
                  </span>
                  <span className="font-mono text-mono-md text-primary">
                    cybercrime.gov.in
                  </span>
                </div>
                <OpenInNewIcon className="w-5 h-5 text-primary shrink-0" />
              </a>

              <a
                href="https://sancharsaathi.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="p-4 rounded-md bg-surface-card dark:bg-surface-container-low border border-outline-variant hover:border-primary flex items-center justify-between gap-4 transition-colors duration-state-change"
              >
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-on-surface">
                    {t.results.chakshuTitle}
                  </span>
                  <span className="font-mono text-mono-md text-primary">
                    sancharsaathi.gov.in
                  </span>
                </div>
                <OpenInNewIcon className="w-5 h-5 text-primary shrink-0" />
              </a>
            </div>
          </section>

          <div className="rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container-low p-4 flex items-start gap-2">
            <InfoIcon className="w-5 h-5 text-on-surface-variant mt-1 shrink-0" />
            <p className="font-body text-body-sm text-on-surface-variant">
              <strong className="text-on-surface">{t.results.disclaimerPrefix}</strong>{" "}
              {t.results.disclaimerBody}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function AnalysisResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 font-body text-body-md text-on-surface-variant">
          Loading preview...
        </div>
      }
    >
      <AnalysisResultsContent />
    </Suspense>
  );
}
