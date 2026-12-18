"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { usePreferences } from "@/components/PreferencesProvider";
import { SatarkLogo } from "@/components/SatarkLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

type AuthMode = "signin" | "register";

export default function LoginPage() {
  const { preferences, t } = usePreferences();
  const lang = preferences.language;
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [submittedNotice, setSubmittedNotice] = useState(false);

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedNotice(true);
  }

  return (
    <div
      className={`min-h-screen flex flex-col justify-between p-4 md:p-6 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      {/* Minimal Auth Header */}
      <header className="max-w-[1200px] w-full mx-auto flex items-center justify-between">
        <SatarkLogo size="md" showSubtitle={false} />
        <ThemeToggle />
      </header>

      {/* Centered Auth Card */}
      <main className="w-full max-w-[460px] mx-auto my-8 md:my-12">
        <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">
              {t.login.title}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              {t.login.subtitle}
            </p>
          </div>

          {/* Mode Switcher: Sign In / Create Account */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 rounded-md bg-surface-container border border-outline-variant gap-1"
          >
            <button
              role="tab"
              type="button"
              id="tab-signin"
              aria-selected={authMode === "signin"}
              aria-controls="panel-signin"
              onClick={() => {
                setAuthMode("signin");
                setSubmittedNotice(false);
              }}
              className={`min-h-[44px] rounded-sm font-label text-label-lg transition-colors duration-state-change cursor-pointer ${
                authMode === "signin"
                  ? "bg-surface-card dark:bg-surface-container-high text-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t.login.tabSignIn}
            </button>
            <button
              role="tab"
              type="button"
              id="tab-register"
              aria-selected={authMode === "register"}
              aria-controls="panel-register"
              onClick={() => {
                setAuthMode("register");
                setSubmittedNotice(false);
              }}
              className={`min-h-[44px] rounded-sm font-label text-label-lg transition-colors duration-state-change cursor-pointer ${
                authMode === "register"
                  ? "bg-surface-card dark:bg-surface-container-high text-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t.login.tabRegister}
            </button>
          </div>

          {submittedNotice && (
            <div
              role="status"
              className="rounded-md border border-outline-variant bg-info-bg p-3 font-body text-body-sm text-on-info-bg"
            >
              {t.login.authUnavailableNotice}
            </div>
          )}

          {/* Sign In Form */}
          <form
            id="panel-signin"
            role="tabpanel"
            aria-labelledby="tab-signin"
            hidden={authMode !== "signin"}
            onSubmit={handleFormSubmit}
            className="flex flex-col gap-4"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">
                {t.login.emailPhoneLabel}
              </span>
              <input
                type="text"
                autoComplete="username"
                placeholder={t.login.emailPhonePlaceholderSignIn}
                className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">
                {t.login.passwordLabel}
              </span>
              <input
                type="password"
                autoComplete="current-password"
                placeholder={t.login.passwordPlaceholderSignIn}
                className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <button
              type="submit"
              className="inline-flex items-center justify-center min-h-[48px] w-full rounded-md bg-primary text-on-primary font-label text-label-lg mt-1 hover:opacity-95 transition-opacity duration-state-change cursor-pointer"
            >
              {t.login.signInSubmit}
            </button>
          </form>

          {/* Register Form */}
          <form
            id="panel-register"
            role="tabpanel"
            aria-labelledby="tab-register"
            hidden={authMode !== "register"}
            onSubmit={handleFormSubmit}
            className="flex flex-col gap-4"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">
                {t.login.fullNameLabel}
              </span>
              <input
                type="text"
                autoComplete="name"
                placeholder={t.login.fullNamePlaceholder}
                className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">
                {t.login.emailPhoneLabel}
              </span>
              <input
                type="text"
                autoComplete="username"
                placeholder={t.login.emailPhonePlaceholderReg}
                className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">
                {t.login.createPasswordLabel}
              </span>
              <input
                type="password"
                autoComplete="new-password"
                placeholder={t.login.createPasswordPlaceholder}
                className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>

            <button
              type="submit"
              className="inline-flex items-center justify-center min-h-[48px] w-full rounded-md bg-primary text-on-primary font-label text-label-lg mt-1 hover:opacity-95 transition-opacity duration-state-change cursor-pointer"
            >
              {t.login.registerSubmit}
            </button>
          </form>

          <div className="pt-4 border-t border-outline-variant">
            <Link
              href="/analyze"
              className="inline-flex items-center justify-center min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container text-primary font-label text-label-lg hover:border-primary transition-colors duration-state-change"
            >
              {t.login.guestContinue}
            </Link>
          </div>
        </div>
      </main>

      <footer className="text-center py-4">
        <p className="font-body text-body-sm text-on-surface-variant">
          {t.login.footerSecurityNote}
        </p>
      </footer>
    </div>
  );
}
