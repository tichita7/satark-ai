"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import {
  ArrowBackIcon,
  CheckCircleIcon,
  ErrorIcon,
  GppMaybeIcon,
  HelpIcon,
  InfoIcon,
  OpenInNewIcon,
  StopCircleIcon,
  VolumeUpIcon,
  WarningIcon,
  WarningSignIcon,
} from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { DICTIONARIES } from "@/i18n/dictionaries";
import { useActiveAnalysisResult } from "@/services/activeAnalysisStore";
import {
  fixtureToLiveResult,
  historyRecordToLiveResult,
  safeExternalHref,
} from "@/services/analysisService";
import type { Language, LiveAnalysisResult, OutcomeKey } from "@/types/analysis";

function isOutcomeKey(value: string | null | undefined): value is OutcomeKey {
  return value === "high" || value === "insufficient" || value === "none";
}

export interface AnalysisResultsViewProps {
  fixtureParam?: string | null;
  historyIdParam?: string | null;
}

export function AnalysisResultsView({
  fixtureParam,
  historyIdParam,
}: AnalysisResultsViewProps) {
  const { sessionKey } = useAuth();
  const { preferences, historyItems } = usePreferences();
  const { speaking, fallbackNotice, speak, stop } = useSpeechSynthesis();
  const inMemoryResult = useActiveAnalysisResult(sessionKey);

  const [manualOutcome, setManualOutcome] = useState<OutcomeKey | null>(null);

  const historyMatch = historyIdParam
    ? historyItems.find((item) => item.id === historyIdParam) ?? null
    : null;

  let activeResult: LiveAnalysisResult | null = null;

  if (historyIdParam && historyMatch && !manualOutcome) {
    activeResult = historyRecordToLiveResult(historyMatch, preferences.language);
  } else if (manualOutcome) {
    activeResult = fixtureToLiveResult(manualOutcome, preferences.language);
  } else if (isOutcomeKey(fixtureParam)) {
    activeResult = fixtureToLiveResult(fixtureParam, preferences.language);
  } else if (inMemoryResult) {
    activeResult = inMemoryResult;
  }

  const lang: Language = activeResult?.resultLanguage ?? preferences.language;
  const t = DICTIONARIES[lang];

  const spokenSummary = activeResult
    ? [
        activeResult.assessmentTag[lang],
        activeResult.headline,
        activeResult.summary,
        ...activeResult.actions.map((a) => `${a.title} ${a.description}`),
      ].join(". ")
    : "";

  const resultIdentityKey = activeResult?.id ?? "empty";

  useEffect(() => {
    if (preferences.autoPlayVoice && activeResult && spokenSummary) {
      speak(spokenSummary, lang);
    }
    return () => {
      stop();
    };
    // Auto-play only when entering or changing result with autoPlayVoice enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultIdentityKey, preferences.autoPlayVoice]);

  function handleToggleListen() {
    if (!spokenSummary) {
      return;
    }
    if (speaking) {
      stop();
    } else {
      speak(spokenSummary, lang);
    }
  }

  if (!activeResult) {
    return (
      <div
        className={`max-w-[1200px] mx-auto px-4 md:px-6 py-8 md:py-12 flex flex-col gap-6 ${
          lang === "hi" ? "font-hindi" : ""
        }`}
      >
        <Link
          href="/analyze"
          className="inline-flex items-center gap-1.5 text-primary font-label text-label-md hover:underline self-start"
        >
          <ArrowBackIcon className="w-4 h-4" />
          <span>{t.results.backDesktop}</span>
        </Link>

        <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-8 md:p-12 text-center flex flex-col items-center gap-4">
          <InfoIcon className="w-10 h-10 text-primary" />
          <h1 className="font-headline text-headline-md text-on-surface">
            {t.results.emptyResultTitle}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant max-w-xl">
            {t.results.emptyResultBody}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/analyze"
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-md bg-primary text-on-primary font-label text-label-lg hover:opacity-95"
            >
              {t.results.backDesktop}
            </Link>
            <button
              type="button"
              onClick={() => setManualOutcome("high")}
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container text-on-surface font-label text-label-md hover:border-primary cursor-pointer"
            >
              {t.results.previewSampleBtn}
            </button>
          </div>
        </section>
      </div>
    );
  }

  const showFixtureSwitcher = activeResult.isDemoFixture;
  const activeFixtureKey: OutcomeKey =
    activeResult.riskLevel === "high" || activeResult.riskLevel === "caution"
      ? "high"
      : activeResult.riskLevel === "none"
        ? "none"
        : "insufficient";

  const isDeterministicFallback =
    !activeResult.isDemoFixture &&
    !activeResult.isHistorySummary &&
    activeResult.meta.analysisMode === "deterministic_rag_fallback";

  const advisoryClaimsOnCards = new Set(
    activeResult.advisories
      .map((adv) => adv.supportExplanation?.[lang])
      .filter((val): val is string => Boolean(val)),
  );
  const additionalExplanations = activeResult.explanations.filter(
    (exp) => !advisoryClaimsOnCards.has(exp.claim),
  );

  return (
    <div
      className={`max-w-[1200px] mx-auto px-4 md:px-6 py-6 md:py-12 flex flex-col gap-6 md:gap-8 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      {/* Top Action Bar: Back + Listen + Sample Fixture Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/analyze"
          className="inline-flex items-center gap-1.5 text-primary font-label text-label-md md:text-label-lg hover:underline"
        >
          <ArrowBackIcon className="w-4 h-4 md:w-5 md:h-5" />
          <span className="md:hidden">{t.results.backMobile}</span>
          <span className="hidden md:inline">{t.results.backDesktop}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {showFixtureSwitcher && (
            <div
              role="group"
              aria-label="Preview sample outcome"
              className="inline-flex p-1 rounded-md bg-surface-container border border-outline-variant gap-1"
            >
              <button
                type="button"
                onClick={() => {
                  stop();
                  setManualOutcome("high");
                }}
                className={`min-h-[36px] px-2 md:px-3 rounded-sm font-label text-label-sm transition-colors duration-state-change cursor-pointer ${
                  activeFixtureKey === "high"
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
                  activeFixtureKey === "insufficient"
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
                  activeFixtureKey === "none"
                    ? "bg-surface-card dark:bg-surface-container-high text-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {t.results.outcomeNone}
              </button>
            </div>
          )}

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

      {/* Mode / Context Disclosure Banners */}
      {activeResult.isDemoFixture && (
        <div className="rounded-md border border-outline-variant bg-info-bg text-on-info-bg px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-surface-card dark:bg-surface-container text-primary">
            {t.results.demoNoticeBadge}
          </span>
          <span className="font-body text-body-sm">{t.results.demoNoticeText}</span>
        </div>
      )}

      {activeResult.isHistorySummary && (
        <div className="rounded-md border border-outline-variant bg-info-bg text-on-info-bg px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-surface-card dark:bg-surface-container text-primary">
            {t.results.historySummaryNoticeBadge}
          </span>
          <span className="font-body text-body-sm">{t.results.historySummaryNoticeText}</span>
        </div>
      )}

      {isDeterministicFallback && (
        <div className="rounded-md border border-warning bg-warning-container text-on-warning-container px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="font-label text-label-sm px-2 py-0.5 rounded-full bg-surface-card text-on-warning-container">
            {t.results.fallbackNoticeBadge}
          </span>
          <span className="font-body text-body-sm">{t.results.fallbackNoticeText}</span>
        </div>
      )}

      {fallbackNotice && (
        <div
          role="status"
          className="rounded-md border border-outline-variant bg-surface-container-low px-4 py-2 font-body text-body-sm text-on-surface-variant"
        >
          {t.results.speechFallbackNotice}
        </div>
      )}

      {/* Prominent Risk Classification Banner */}
      {activeResult.riskLevel === "high" && (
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
                {activeResult.headline}
              </h1>
              <p className="font-body text-body-md md:text-body-lg text-on-error-container max-w-3xl">
                {activeResult.summary}
              </p>
            </div>
          </div>
        </section>
      )}

      {(activeResult.riskLevel === "caution" || activeResult.riskLevel === "insufficient") && (
        <section className="rounded-lg border border-warning bg-warning-container p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="hidden md:flex w-12 h-12 rounded-full bg-warning text-on-warning items-center justify-center shrink-0">
              {activeResult.riskLevel === "caution" ? (
                <WarningIcon className="w-7 h-7" />
              ) : (
                <HelpIcon className="w-7 h-7" />
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {activeResult.riskLevel === "caution" ? (
                  <WarningIcon className="w-6 h-6 text-on-warning-container md:hidden shrink-0" />
                ) : (
                  <HelpIcon className="w-6 h-6 text-on-warning-container md:hidden shrink-0" />
                )}
                <span className="font-label text-label-md uppercase tracking-wide text-on-warning-container">
                  {activeResult.assessmentTag[lang]}
                </span>
                {activeResult.categoryLabel && (
                  <span className="px-4 py-1 rounded-full bg-surface-card dark:bg-surface-container-low text-on-surface font-label text-label-sm">
                    {t.results.categoryPrefix} {activeResult.categoryLabel[lang]}
                  </span>
                )}
              </div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-warning-container">
                {activeResult.headline}
              </h1>
              <p className="font-body text-body-md md:text-body-lg text-on-warning-container max-w-3xl">
                {activeResult.summary}
              </p>
            </div>
          </div>
        </section>
      )}

      {activeResult.riskLevel === "none" && (
        <section className="rounded-lg border border-safe bg-safe-container p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="hidden md:flex w-12 h-12 rounded-full bg-safe text-on-safe items-center justify-center shrink-0">
              <CheckCircleIcon className="w-7 h-7" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircleIcon className="w-6 h-6 text-on-safe-container md:hidden shrink-0" />
                <span className="font-label text-label-md uppercase tracking-wide text-on-safe-container">
                  {activeResult.assessmentTag[lang]}
                </span>
                {activeResult.categoryLabel && (
                  <span className="px-4 py-1 rounded-full bg-surface-card dark:bg-surface-container-low text-on-surface font-label text-label-sm">
                    {t.results.categoryPrefix} {activeResult.categoryLabel[lang]}
                  </span>
                )}
              </div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-safe-container">
                {activeResult.headline}
              </h1>
              <p className="font-body text-body-md md:text-body-lg text-on-safe-container max-w-3xl">
                {activeResult.summary}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Optional OCR / URL Technical Metadata Strip */}
      {activeResult.ocrMetadata && (
        <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">
              {t.results.ocrTitle}
            </h2>
            <div className="flex flex-wrap gap-3 font-body text-body-sm text-on-surface-variant">
              <span>
                {t.results.ocrConfidenceLabel}{" "}
                <strong className="text-on-surface">
                  {Math.round(activeResult.ocrMetadata.confidence)}%
                </strong>
              </span>
              <span>
                {t.results.ocrScriptsLabel}{" "}
                <strong className="text-on-surface uppercase">
                  {activeResult.ocrMetadata.detectedScripts}
                </strong>
              </span>
            </div>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {t.results.ocrDistinctionNote}
          </p>
          {activeResult.ocrMetadata.qualityStatus !== "good" && (
            <div className="rounded-md border border-warning bg-warning-container p-3 font-body text-body-sm text-on-warning-container">
              {t.results.ocrLowConfidenceWarning}
            </div>
          )}
        </section>
      )}

      {activeResult.urlMetadata && (
        <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-5 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">
              {t.results.urlTitle}
            </h2>
            <div className="flex flex-wrap gap-3 font-body text-body-sm text-on-surface-variant">
              <span>
                {t.results.urlSchemeLabel}{" "}
                <strong className="font-mono text-on-surface">
                  {activeResult.urlMetadata.scheme || "unknown"}
                </strong>
              </span>
              <span>
                {t.results.urlSignalCountLabel}{" "}
                <strong className="text-on-surface">
                  {activeResult.urlMetadata.detectedSignalCount}
                </strong>
              </span>
            </div>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {activeResult.urlMetadata.note}
          </p>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 items-start">
        {/* Left Column: Warning Signs, Grounded Explanations & Official Citations */}
        <div className="lg:col-span-7 flex flex-col gap-6 md:gap-8">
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
                        {sign.title}
                      </span>
                      <span className="font-body text-body-md text-on-surface-variant">
                        {sign.description}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {additionalExplanations.length > 0 && (
            <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-4">
              <h2 className="font-title text-title-lg md:font-headline md:text-headline-md text-on-surface">
                {t.results.explanationsTitle}
              </h2>
              <ul className="flex flex-col gap-3">
                {additionalExplanations.map((item, idx) => {
                  const safeHref = safeExternalHref(item.officialUrl);
                  return (
                    <li
                      key={`${item.supportingDocumentId}-${idx}`}
                      className="p-4 rounded-md bg-surface-container-low dark:bg-surface-container flex flex-col gap-1.5"
                    >
                      <p className="font-body text-body-md text-on-surface">{item.claim}</p>
                      {safeHref ? (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary font-label text-label-sm hover:underline self-start"
                        >
                          <span>{item.sourceName}</span>
                          <OpenInNewIcon className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="font-label text-label-sm text-on-surface-variant">
                          {item.sourceName}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {activeResult.advisories.length > 0 && (
            <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-4">
              <h2 className="font-title text-title-lg md:font-headline md:text-headline-md text-on-surface">
                {t.results.advisoriesTitle}
              </h2>
              <div className="flex flex-col gap-4">
                {activeResult.advisories.map((advisory) => {
                  const safeHref = safeExternalHref(advisory.url);
                  const dateOrBadge =
                    advisory.publishedDateLabel?.[lang] ?? advisory.badgeText[lang];
                  return (
                    <article
                      key={advisory.id}
                      className="p-4 md:p-5 rounded-md border border-outline-variant flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-primary">
                          {advisory.sourceName[lang]}
                        </span>
                        <span className="font-label text-label-sm text-on-surface-variant">
                          {dateOrBadge}
                        </span>
                      </div>
                      {advisory.documentTitle && (
                        <h3 className="font-title text-title-md text-on-surface">
                          {advisory.documentTitle}
                        </h3>
                      )}
                      <p className="font-body text-body-sm md:text-body-md text-on-surface">
                        {advisory.summary}
                      </p>
                      {advisory.supportExplanation && (
                        <p className="font-body text-body-sm text-on-surface-variant rounded-sm bg-surface-container-low dark:bg-surface-container px-3 py-2">
                          <strong className="text-on-surface">
                            {t.results.advisorySupportsLabel}{" "}
                          </strong>
                          {advisory.supportExplanation[lang]}
                        </p>
                      )}
                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary font-label text-label-sm hover:underline self-start pt-1"
                        >
                          <span>{advisory.linkLabel[lang]}</span>
                          <OpenInNewIcon className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Safety Actions, Actions to Avoid & Official Reporting */}
        <aside className="lg:col-span-5 flex flex-col gap-6 md:gap-8">
          <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-4">
            <h2 className="font-title text-title-lg md:font-headline md:text-headline-md text-on-surface">
              <span className="md:hidden">{t.results.actionsMobileTitle}</span>
              <span className="hidden md:inline">{t.results.actionsTitle}</span>
            </h2>
            <ol className="flex flex-col gap-4">
              {activeResult.actions.map((action) => {
                const cleanTitle = action.title.replace(/[:\s]+$/, "");
                return (
                  <li key={action.id} className="flex items-start gap-2.5">
                    <CheckCircleIcon className="w-5 h-5 text-safe mt-1 shrink-0" />
                    <span className="font-body text-body-md text-on-surface leading-relaxed">
                      <strong className="font-semibold text-on-surface">
                        {cleanTitle}:
                      </strong>{" "}
                      <span>{action.description}</span>
                    </span>
                  </li>
                );
              })}
            </ol>

            {activeResult.actionsToAvoid.length > 0 && (
              <div className="pt-4 mt-2 border-t border-outline-variant flex flex-col gap-3">
                <h3 className="font-title text-title-md text-error">
                  {t.results.actionsToAvoidTitle}
                </h3>
                <ul className="flex flex-col gap-2">
                  {activeResult.actionsToAvoid.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <ErrorIcon className="w-4 h-4 text-error mt-1 shrink-0" />
                      <span className="font-body text-body-sm md:text-body-md text-on-surface">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container p-6 md:p-8 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">
              {t.results.reportingTitle}
            </h2>
            <div className="flex flex-col gap-2">
              {activeResult.reportingResources.map((resource) => {
                const safeHref = safeExternalHref(resource.url);
                if (resource.helplineNumber && !safeHref?.startsWith("https:")) {
                  return (
                    <div
                      key={resource.id}
                      className="p-4 rounded-md bg-surface-card dark:bg-surface-container-low border border-outline-variant flex items-center justify-between gap-4"
                    >
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-on-surface">
                          {resource.name[lang]}
                        </span>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {resource.description[lang]}
                        </span>
                      </div>
                      <a
                        href={safeHref ?? `tel:${resource.helplineNumber}`}
                        className="font-mono text-mono-md px-4 py-1 rounded-md bg-primary text-on-primary shrink-0"
                      >
                        {resource.helplineNumber}
                      </a>
                    </div>
                  );
                }

                if (!safeHref) {
                  return null;
                }

                return (
                  <a
                    key={resource.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-4 rounded-md bg-surface-card dark:bg-surface-container-low border border-outline-variant hover:border-primary flex items-center justify-between gap-4 transition-colors duration-state-change"
                  >
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-on-surface">
                        {resource.name[lang]}
                      </span>
                      <span className="font-mono text-mono-md text-primary">
                        {resource.actionLabel[lang]}
                      </span>
                    </div>
                    <OpenInNewIcon className="w-5 h-5 text-primary shrink-0" />
                  </a>
                );
              })}
            </div>
          </section>

          <div className="rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container-low p-4 flex items-start gap-2">
            <InfoIcon className="w-5 h-5 text-on-surface-variant mt-1 shrink-0" />
            <div className="flex flex-col gap-1.5">
              <p className="font-body text-body-sm text-on-surface-variant">
                <strong className="text-on-surface">{t.results.disclaimerPrefix}</strong>{" "}
                {t.results.disclaimerBody}
              </p>
              {activeResult.uncertaintyNote && (
                <p className="font-body text-body-sm text-on-surface-variant">
                  {activeResult.uncertaintyNote}
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
