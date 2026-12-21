"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ArrowForwardIcon } from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import { useTheme, type Theme } from "@/components/ThemeProvider";
import type { Language } from "@/types/analysis";

export default function SettingsPage() {
  const { status, user, syncBackendPreferences } = useAuth();
  const { theme, mounted: themeMounted, setTheme } = useTheme();
  const {
    preferences,
    t,
    mounted: prefsMounted,
    setLanguage,
    setLargerText,
    setAutoPlayVoice,
    setSaveHistory,
    deleteAllSavedData,
  } = usePreferences();

  const lang = preferences.language;
  const activeTheme = themeMounted ? theme : "light";
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletedBanner, setDeletedBanner] = useState(false);

  function handleThemeChange(nextTheme: Theme) {
    setTheme(nextTheme);
    void syncBackendPreferences({ preferredTheme: nextTheme });
  }

  function handleConfirmDelete() {
    deleteAllSavedData();
    setTheme("light");
    void syncBackendPreferences({
      preferredTheme: "light",
      preferredLanguage: "en",
      largerReadingText: false,
      autoPlayVoice: false,
    });
    setConfirmDeleteOpen(false);
    setDeletedBanner(true);
  }

  return (
    <div
      className={`max-w-[880px] w-full mx-auto px-4 md:px-6 py-8 md:py-12 flex flex-col gap-6 md:gap-8 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      <div className="flex flex-col gap-1">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
          {t.settings.title}
        </h1>
        <p className="font-body text-body-md md:text-body-lg text-on-surface-variant">
          {t.settings.subtitle}
        </p>
      </div>

      {deletedBanner && (
        <div
          role="status"
          className="rounded-md border border-safe bg-safe-container p-4 font-body text-body-sm text-on-safe-container"
        >
          {t.settings.deletedFeedback}
        </div>
      )}

      {/* Language & Appearance */}
      <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-6">
        <h2 className="font-headline text-headline-sm text-on-surface">
          {t.settings.langAppearanceHeading}
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="preferred-language"
              className="font-title text-title-md text-on-surface"
            >
              {t.settings.preferredLangTitle}
            </label>
            <span className="font-body text-body-sm text-on-surface-variant">
              {t.settings.preferredLangDesc}
            </span>
          </div>
          <select
            id="preferred-language"
            value={preferences.language}
            onChange={(e) => setLanguage(e.target.value as Language)}
            className="min-h-[48px] rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container pl-4 pr-10 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="en">{t.settings.langOptionEn}</option>
            <option value="hi">{t.settings.langOptionHi}</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-title text-title-md text-on-surface">
              {t.settings.themeModeTitle}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {t.settings.themeModeDesc}
            </span>
          </div>
          <div
            role="group"
            aria-label={t.settings.themeModeTitle}
            className="inline-flex self-start p-1 rounded-md bg-surface-container border border-outline-variant gap-1"
          >
            <button
              type="button"
              aria-pressed={activeTheme === "light"}
              onClick={() => handleThemeChange("light")}
              className={`min-h-[40px] px-4 rounded-sm font-label text-label-md transition-colors duration-state-change cursor-pointer ${
                activeTheme === "light"
                  ? "bg-surface-card text-primary"
                  : "bg-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t.settings.lightBtn}
            </button>
            <button
              type="button"
              aria-pressed={activeTheme === "dark"}
              onClick={() => handleThemeChange("dark")}
              className={`min-h-[40px] px-4 rounded-sm font-label text-label-md transition-colors duration-state-change cursor-pointer ${
                activeTheme === "dark"
                  ? "bg-surface-container-high text-primary"
                  : "bg-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t.settings.darkBtn}
            </button>
          </div>
        </div>
      </section>

      {/* Accessibility Preferences */}
      <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-6">
        <h2 className="font-headline text-headline-sm text-on-surface">
          {t.settings.accessibilityHeading}
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer pb-4 border-b border-outline-variant">
          <div className="flex flex-col gap-1">
            <span className="font-title text-title-md text-on-surface">
              {t.settings.largerTextTitle}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {t.settings.largerTextDesc}
            </span>
          </div>
          <input
            type="checkbox"
            checked={preferences.largerText}
            onChange={(e) => setLargerText(e.target.checked)}
            className="w-6 h-6 rounded-sm accent-primary text-primary focus:ring-primary shrink-0 cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div className="flex flex-col gap-1">
            <span className="font-title text-title-md text-on-surface">
              {t.settings.autoPlayTitle}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {t.settings.autoPlayDesc}
            </span>
          </div>
          <input
            type="checkbox"
            checked={preferences.autoPlayVoice}
            onChange={(e) => setAutoPlayVoice(e.target.checked)}
            className="w-6 h-6 rounded-sm accent-primary text-primary focus:ring-primary shrink-0 cursor-pointer"
          />
        </label>
      </section>

      {/* Privacy & Data Controls */}
      <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-6">
        <h2 className="font-headline text-headline-sm text-on-surface">
          {t.settings.privacyHeading}
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer pb-4 border-b border-outline-variant">
          <div className="flex flex-col gap-1">
            <span className="font-title text-title-md text-on-surface">
              {t.settings.saveHistoryTitle}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {t.settings.saveHistoryDesc}
            </span>
          </div>
          <input
            type="checkbox"
            checked={preferences.saveHistory}
            onChange={(e) => setSaveHistory(e.target.checked)}
            className="w-6 h-6 rounded-sm accent-primary text-primary focus:ring-primary shrink-0 cursor-pointer"
          />
        </label>

        {/* Accessible shortcut to Analysis History (especially for mobile bottom-nav users) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant">
          <div className="flex flex-col gap-1">
            <span className="font-title text-title-md text-on-surface">
              {t.settings.historyShortcutTitle}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {t.settings.historyShortcutDesc}
            </span>
          </div>
          <Link
            href="/history"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container text-primary font-label text-label-md hover:border-primary transition-colors duration-state-change self-start sm:self-auto"
          >
            <span>{t.settings.historyShortcutBtn}</span>
            <ArrowForwardIcon className="w-4 h-4" />
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="flex flex-col gap-1">
            <span className="font-title text-title-md text-error">
              {t.settings.deleteDataTitle}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {t.settings.deleteDataDesc}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeletedBanner(false);
              setConfirmDeleteOpen(true);
            }}
            className="min-h-[44px] px-6 rounded-md border border-error text-error hover:bg-error-container font-label text-label-lg self-start transition-colors duration-state-change cursor-pointer"
          >
            {t.settings.deleteDataBtn}
          </button>
        </div>

        {confirmDeleteOpen && (
          <div
            role="alertdialog"
            aria-label={t.settings.confirmDeleteMsg}
            className="rounded-md border border-error bg-error-container p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <span className="font-body text-body-sm text-on-error-container">
              {t.settings.confirmDeleteMsg}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-[40px] px-4 rounded-md bg-error text-on-error font-label text-label-md cursor-pointer"
              >
                {t.settings.confirmDeleteBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[40px] px-4 rounded-md border border-outline-variant bg-surface-card text-on-surface font-label text-label-md cursor-pointer"
              >
                {t.settings.cancelDeleteBtn}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Account & Preference Sync Status */}
      <section className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-sm text-on-surface">
            {t.settings.accountHeading}
          </h2>
          <p className="font-title text-title-md text-on-surface">
            {prefsMounted && status === "authenticated" && user
              ? `${t.settings.signedInStatusTitle}: ${user.displayName || user.email}`
              : t.settings.guestStatusTitle}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            {prefsMounted && status === "authenticated" && user
              ? t.settings.signedInStatusDesc
              : t.settings.guestStatusDesc}
          </p>
        </div>
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container text-primary font-label text-label-md hover:border-primary transition-colors duration-state-change self-start sm:self-auto shrink-0"
        >
          <span>
            {prefsMounted && status === "authenticated" && user
              ? t.settings.manageAccountBtn
              : t.settings.signInSyncBtn}
          </span>
          <ArrowForwardIcon className="w-4 h-4" />
        </Link>
      </section>
    </div>
  );
}
