"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CheckCircleIcon,
  DeleteIcon,
  DeleteSweepIcon,
  HelpIcon,
  HistoryIcon,
  InfoIcon,
  LockIcon,
  SearchIcon,
  WarningIcon,
} from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import type { RiskLevel } from "@/types/analysis";

type RiskFilter = "all" | RiskLevel;

export default function HistoryPage() {
  const {
    preferences,
    t,
    historyItems,
    setSaveHistory,
    deleteHistoryRecord,
    clearAllHistory,
    loadDemoHistory,
  } = usePreferences();

  const lang = preferences.language;
  const [searchQuery, setSearchQuery] = useState("");
  const [activeRisk, setActiveRisk] = useState<RiskFilter>("all");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const riskChips: Array<{ id: RiskFilter; label: string }> = [
    { id: "all", label: t.history.filterAll },
    { id: "high", label: t.history.filterHigh },
    { id: "caution", label: t.history.filterCaution },
    { id: "none", label: t.history.filterNone },
    { id: "insufficient", label: t.history.filterInsufficient },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredRecords = historyItems.filter((item) => {
    const riskMatch = activeRisk === "all" || item.riskLevel === activeRisk;
    if (!riskMatch) return false;
    if (!normalizedQuery) return true;
    const text = [
      item.sanitizedSnippet,
      item.categoryLabel[lang],
      item.timestampLabel[lang],
    ]
      .join(" ")
      .toLowerCase();
    return text.includes(normalizedQuery);
  });

  function renderRiskBadge(risk: RiskLevel) {
    if (risk === "high") {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-4 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-sm"
        >
          <WarningIcon className="w-4 h-4 shrink-0" />
          <span>{t.history.filterHigh}</span>
        </span>
      );
    }
    if (risk === "caution") {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-4 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm"
        >
          <InfoIcon className="w-4 h-4 shrink-0" />
          <span>{t.history.filterCaution}</span>
        </span>
      );
    }
    if (risk === "none") {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1 px-4 py-1 rounded-full bg-safe-container text-on-safe-container font-label text-label-sm"
        >
          <CheckCircleIcon className="w-4 h-4 shrink-0" />
          <span>{t.history.filterNone}</span>
        </span>
      );
    }
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1 px-4 py-1 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm"
      >
        <HelpIcon className="w-4 h-4 shrink-0" />
        <span>{t.history.filterInsufficient}</span>
      </span>
    );
  }

  return (
    <div
      className={`max-w-[1200px] mx-auto px-4 md:px-6 py-8 md:py-12 flex flex-col gap-6 md:gap-8 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            {t.history.title}
          </h1>
          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant">
            {t.history.subtitle}
          </p>
        </div>

        <button
          type="button"
          disabled={historyItems.length === 0}
          onClick={() => setConfirmClearOpen(true)}
          className="inline-flex items-center gap-1.5 min-h-[48px] px-6 rounded-md border border-error text-error hover:bg-error-container disabled:opacity-45 disabled:hover:bg-transparent font-label text-label-lg self-start transition-colors duration-state-change cursor-pointer disabled:cursor-not-allowed"
        >
          <DeleteSweepIcon className="w-5 h-5" />
          <span>{t.history.clearAllBtn}</span>
        </button>
      </div>

      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-label={t.history.confirmClearText}
          className="rounded-md border border-error bg-error-container p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <span className="font-body text-body-md text-on-error-container">
            {t.history.confirmClearText}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearAllHistory();
                setConfirmClearOpen(false);
              }}
              className="min-h-[40px] px-4 rounded-md bg-error text-on-error font-label text-label-md cursor-pointer"
            >
              {t.history.confirmClearAction}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="min-h-[40px] px-4 rounded-md border border-outline-variant bg-surface-card text-on-surface font-label text-label-md cursor-pointer"
            >
              {t.history.cancelAction}
            </button>
          </div>
        </div>
      )}

      {/* Opt-in Privacy Notice Banner */}
      <div className="rounded-md border border-outline-variant bg-info-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-2">
          <LockIcon className="w-5 h-5 text-on-info-bg shrink-0" />
          <p className="font-body text-body-sm text-on-info-bg">
            <strong>{t.history.optInPrefix}</strong> {t.history.optInBody}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer">
          <input
            id="history-optin"
            type="checkbox"
            checked={preferences.saveHistory}
            onChange={(e) => setSaveHistory(e.target.checked)}
            className="w-5 h-5 rounded-sm accent-primary text-primary focus:ring-primary cursor-pointer"
          />
          <span className="font-label text-label-md text-on-info-bg">
            {t.history.saveHistoryLabel}
          </span>
        </label>
      </div>

      {/* Search & Risk Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative w-full md:max-w-sm flex items-center">
          <span
            aria-hidden="true"
            className="absolute left-4 text-on-surface-variant pointer-events-none"
          >
            <SearchIcon className="w-5 h-5" />
          </span>
          <input
            id="history-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={t.history.searchPlaceholder}
            placeholder={t.history.searchPlaceholder}
            className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container-low pl-11 pr-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by assessment outcome"
        >
          {riskChips.map((chip) => {
            const active = activeRisk === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveRisk(chip.id)}
                className={`min-h-[40px] px-4 rounded-full font-label text-label-md transition-colors duration-state-change cursor-pointer ${
                  active
                    ? "bg-primary text-on-primary"
                    : "border border-outline-variant bg-surface-card dark:bg-surface-container-low text-on-surface hover:border-primary"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* History List or Empty State */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-8 md:p-12 text-center flex flex-col items-center gap-3">
          <HistoryIcon className="w-9 h-9 text-on-surface-variant" />
          <h2 className="font-title text-title-lg text-on-surface">
            {t.history.emptyTitle}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-lg">
            {t.history.emptyBody}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/analyze"
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-md bg-primary text-on-primary font-label text-label-lg hover:opacity-95 transition-opacity duration-state-change"
            >
              {t.history.emptyCta}
            </Link>
            {historyItems.length === 0 && (
              <button
                type="button"
                onClick={loadDemoHistory}
                className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container text-on-surface font-label text-label-md hover:border-primary transition-colors duration-state-change cursor-pointer"
              >
                {t.history.loadDemoBtn}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filteredRecords.map((item) => (
            <article
              key={item.id}
              className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {renderRiskBadge(item.riskLevel)}
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {item.isDemoFixture ? `${t.history.demoTag} · ` : ""}
                    {item.categoryLabel[lang]} · {item.timestampLabel[lang]}
                  </span>
                </div>
                <h2 className="font-title text-title-md text-on-surface break-words">
                  {item.sanitizedSnippet}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/analyze/results?historyId=${encodeURIComponent(item.id)}`}
                  className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-md border border-outline-variant text-primary font-label text-label-md hover:border-primary transition-colors duration-state-change"
                >
                  {t.history.viewReport}
                </Link>
                <button
                  type="button"
                  aria-label={t.history.deleteRecordAria}
                  onClick={() => deleteHistoryRecord(item.id)}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-outline-variant text-on-surface-variant hover:text-error hover:border-error transition-colors duration-state-change cursor-pointer"
                >
                  <DeleteIcon className="w-5 h-5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
