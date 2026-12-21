"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import {
  ErrorIcon,
  FactCheckIcon,
  SpinnerIcon,
  VisibilityIcon,
  VisibilityOffIcon,
  WarningIcon,
} from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import { SatarkLogo } from "@/components/SatarkLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

type AuthMode = "signin" | "register";

function PasswordVisibilityButton({
  visible,
  showLabel,
  hideLabel,
  disabled,
  onToggle,
}: {
  visible: boolean;
  showLabel: string;
  hideLabel: string;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-label={visible ? hideLabel : showLabel}
      aria-pressed={visible}
      className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-10 h-10 rounded-sm text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 transition-colors duration-state-change cursor-pointer"
    >
      {visible ? (
        <VisibilityOffIcon className="w-[18px] h-[18px]" />
      ) : (
        <VisibilityIcon className="w-[18px] h-[18px]" />
      )}
    </button>
  );
}

export default function LoginPage() {
  const { preferences, t } = usePreferences();
  const {
    status,
    configured,
    user,
    emailVerified,
    error,
    clearError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshVerificationStatus,
    sendPasswordReset,
    signOut,
    deleteAccountData,
  } = useAuth();

  const lang = preferences.language;
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [needsReauthPassword, setNeedsReauthPassword] = useState(false);
  const [reauthPassword, setReauthPassword] = useState("");
  const [showReauthPassword, setShowReauthPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function resetMessages() {
    clearError();
    setLocalError(null);
    setStatusNotice(null);
  }

  async function handleConfirmAccountDelete() {
    resetMessages();
    setBusy(true);
    try {
      const outcome = await deleteAccountData(
        needsReauthPassword && reauthPassword ? { password: reauthPassword } : undefined,
      );
      if (outcome.status === "deleted") {
        setConfirmDeleteAccount(false);
        setNeedsReauthPassword(false);
        setReauthPassword("");
        setShowReauthPassword(false);
        setStatusNotice(t.login.deletedAccountNotice);
      } else if (outcome.status === "requires_recent_auth") {
        setNeedsReauthPassword(true);
        setLocalError(t.login.reauthPasswordPrompt);
      } else if (outcome.message) {
        setLocalError(outcome.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    resetMessages();
    setBusy(true);
    try {
      await signInWithGoogle();
    } finally {
      setBusy(false);
    }
  }

  async function handleSignInSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetMessages();
    const trimmedEmail = signInEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setLocalError(t.login.emailRequiredError);
      return;
    }
    if (signInPassword.length < 6) {
      setLocalError(t.login.passwordTooShortError);
      return;
    }
    setBusy(true);
    try {
      await signInWithEmail(trimmedEmail, signInPassword);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetMessages();
    const trimmedEmail = registerEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setLocalError(t.login.emailRequiredError);
      return;
    }
    if (registerPassword.length < 6) {
      setLocalError(t.login.passwordTooShortError);
      return;
    }
    setBusy(true);
    try {
      const ok = await registerWithEmail({
        email: trimmedEmail,
        password: registerPassword,
        displayName: fullName.trim() || undefined,
      });
      if (ok) {
        setStatusNotice(t.login.verifySentFeedback);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword() {
    resetMessages();
    const candidateEmail = signInEmail.trim();
    if (!candidateEmail || !candidateEmail.includes("@")) {
      setLocalError(t.login.emailRequiredError);
      return;
    }
    setBusy(true);
    try {
      const ok = await sendPasswordReset(candidateEmail);
      if (ok) {
        setStatusNotice(t.login.resetSentFeedback);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    resetMessages();
    setBusy(true);
    try {
      const ok = await resendVerificationEmail();
      if (ok) {
        setStatusNotice(t.login.verifySentFeedback);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRefreshVerification() {
    resetMessages();
    setBusy(true);
    try {
      await refreshVerificationStatus();
    } finally {
      setBusy(false);
    }
  }

  const displayedError = localError || error;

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
          {status === "authenticated" && user ? (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-headline-md text-on-surface">
                  {t.login.signedInTitle}
                </h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  {user.displayName ? `${user.displayName} · ` : ""}
                  {user.email}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {emailVerified ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-safe-container text-on-safe-container font-label text-label-sm">
                    <FactCheckIcon className="w-4 h-4" />
                    <span>{t.login.verifiedBadge}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    <WarningIcon className="w-4 h-4" />
                    <span>{t.login.unverifiedBadge}</span>
                  </span>
                )}
              </div>

              {!emailVerified && (
                <div className="rounded-md border border-warning bg-warning-container p-4 flex flex-col gap-3">
                  <p className="font-body text-body-sm text-on-warning-container">
                    {t.login.verifyBannerBody}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendVerification}
                      className="min-h-[38px] px-4 rounded-md bg-primary text-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      {t.login.resendVerifyBtn}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRefreshVerification}
                      className="min-h-[38px] px-4 rounded-md border border-outline-variant bg-surface-card text-on-surface font-label text-label-md cursor-pointer"
                    >
                      {t.login.refreshVerifyBtn}
                    </button>
                  </div>
                </div>
              )}

              {statusNotice && (
                <div
                  role="status"
                  className="rounded-md border border-safe bg-safe-container p-3 font-body text-body-sm text-on-safe-container"
                >
                  {statusNotice}
                </div>
              )}

              {displayedError && (
                <div
                  role="alert"
                  className="rounded-md border border-error bg-error-container p-3 flex items-start gap-2 font-body text-body-sm text-on-error-container"
                >
                  <ErrorIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{displayedError}</span>
                </div>
              )}

              <div className="flex flex-col gap-3">
                <Link
                  href="/analyze"
                  className="inline-flex items-center justify-center min-h-[48px] w-full rounded-md bg-primary text-on-primary font-label text-label-lg hover:opacity-95 transition-opacity duration-state-change"
                >
                  {t.login.goToAnalyzeBtn}
                </Link>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void signOut()}
                  className="inline-flex items-center justify-center min-h-[44px] w-full rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container text-on-surface font-label text-label-md hover:border-primary transition-colors duration-state-change cursor-pointer"
                >
                  {t.login.signOutBtn}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    resetMessages();
                    setConfirmDeleteAccount(true);
                  }}
                  className="inline-flex items-center justify-center min-h-[44px] w-full rounded-md border border-error text-error hover:bg-error-container font-label text-label-md transition-colors duration-state-change cursor-pointer"
                >
                  {t.login.deleteAccountBtn}
                </button>
              </div>

              {confirmDeleteAccount && (
                <div
                  role="alertdialog"
                  aria-label={t.login.deleteAccountConfirmTitle}
                  className="rounded-md border border-error bg-error-container p-4 flex flex-col gap-3"
                >
                  <p className="font-title text-title-sm text-on-error-container">
                    {t.login.deleteAccountConfirmTitle}
                  </p>
                  <p className="font-body text-body-sm text-on-error-container">
                    {t.login.deleteAccountConfirmBody}
                  </p>

                  {needsReauthPassword && (
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-error-container">
                        {t.login.reauthPasswordLabel}
                      </span>
                      <div className="relative">
                        <input
                          id="reauth-password"
                          type={showReauthPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={reauthPassword}
                          onChange={(e) => setReauthPassword(e.target.value)}
                          disabled={busy}
                          placeholder={t.login.passwordPlaceholderSignIn}
                          className="min-h-[44px] w-full rounded-md border border-error bg-surface-card text-on-surface pl-3 pr-12 py-1.5 font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                        />
                        <PasswordVisibilityButton
                          visible={showReauthPassword}
                          showLabel={t.login.showPasswordAria}
                          hideLabel={t.login.hidePasswordAria}
                          disabled={busy}
                          onToggle={() => setShowReauthPassword((prev) => !prev)}
                        />
                      </div>
                    </label>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || (needsReauthPassword && reauthPassword.length < 6)}
                      onClick={() => void handleConfirmAccountDelete()}
                      className="min-h-[40px] px-4 rounded-md bg-error text-on-error font-label text-label-md disabled:opacity-60 cursor-pointer"
                    >
                      {t.login.confirmDeleteAccountBtn}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setConfirmDeleteAccount(false);
                        setNeedsReauthPassword(false);
                        setReauthPassword("");
                        setShowReauthPassword(false);
                      }}
                      className="min-h-[40px] px-4 rounded-md border border-outline-variant bg-surface-card text-on-surface font-label text-label-md cursor-pointer"
                    >
                      {t.login.cancelDeleteAccountBtn}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-headline-md text-on-surface">
                  {t.login.title}
                </h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  {t.login.subtitle}
                </p>
              </div>

              {!configured && (
                <div
                  role="status"
                  className="rounded-md border border-outline-variant bg-info-bg p-3 font-body text-body-sm text-on-info-bg"
                >
                  {t.login.authUnavailableNotice}
                </div>
              )}

              {status === "loading" && configured && (
                <div
                  role="status"
                  className="rounded-md border border-outline-variant bg-surface-container-low p-3 flex items-center gap-2 font-body text-body-sm text-on-surface-variant"
                >
                  <SpinnerIcon className="w-4 h-4 animate-spin text-primary shrink-0" />
                  <span>...</span>
                </div>
              )}

              <button
                type="button"
                disabled={!configured || busy}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex items-center justify-center gap-3 min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container text-on-surface font-label text-label-lg hover:border-primary disabled:opacity-50 transition-colors duration-state-change cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.24 1.25-.97 2.31-2.06 3.02l3.33 2.58c1.94-1.79 3.06-4.43 3.06-7.57 0-.73-.07-1.43-.19-2.11H12z"
                  />
                  <path
                    fill="#4285F4"
                    d="M5.27 14.28A7.1 7.1 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.39H1.93A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.28 5.38l3.99-3.1z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.28 6.62l3.99 3.1C6.22 6.86 8.87 4.75 12 4.75z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.33-2.58c-1.08.72-2.46 1.15-4.6 1.15-3.13 0-5.78-2.11-6.73-4.96l-3.99 3.1C3.26 21.31 7.31 24 12 24z"
                  />
                </svg>
                <span>{t.login.googleSignInBtn}</span>
              </button>

              <div className="flex items-center gap-3 text-on-surface-variant">
                <div className="h-px flex-1 bg-outline-variant" />
                <span className="font-body text-body-sm">{t.login.orDivider}</span>
                <div className="h-px flex-1 bg-outline-variant" />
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
                    setShowSignInPassword(false);
                    setShowRegisterPassword(false);
                    resetMessages();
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
                    setShowSignInPassword(false);
                    setShowRegisterPassword(false);
                    resetMessages();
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

              {statusNotice && (
                <div
                  role="status"
                  className="rounded-md border border-safe bg-safe-container p-3 font-body text-body-sm text-on-safe-container"
                >
                  {statusNotice}
                </div>
              )}

              {displayedError && (
                <div
                  role="alert"
                  className="rounded-md border border-error bg-error-container p-3 flex items-start gap-2 font-body text-body-sm text-on-error-container"
                >
                  <ErrorIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{displayedError}</span>
                </div>
              )}

              {/* Sign In Form */}
              <form
                id="panel-signin"
                role="tabpanel"
                aria-labelledby="tab-signin"
                hidden={authMode !== "signin"}
                onSubmit={(e) => void handleSignInSubmit(e)}
                className="flex flex-col gap-4"
              >
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">
                    {t.login.emailPhoneLabel}
                  </span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    disabled={!configured || busy}
                    placeholder={t.login.emailPhonePlaceholderSignIn}
                    className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="signin-password" className="font-label text-label-md text-on-surface">
                      {t.login.passwordLabel}
                    </label>
                    <button
                      type="button"
                      disabled={!configured || busy}
                      onClick={() => void handleForgotPassword()}
                      className="font-label text-label-sm text-primary hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {t.login.forgotPasswordBtn}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="signin-password"
                      type={showSignInPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      disabled={!configured || busy}
                      placeholder={t.login.passwordPlaceholderSignIn}
                      className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container pl-4 pr-12 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                    />
                    <PasswordVisibilityButton
                      visible={showSignInPassword}
                      showLabel={t.login.showPasswordAria}
                      hideLabel={t.login.hidePasswordAria}
                      disabled={!configured || busy}
                      onToggle={() => setShowSignInPassword((prev) => !prev)}
                    />
                  </div>
                </div>

                <p className="font-body text-body-sm text-on-surface-variant">
                  {t.login.separatePasswordNote}
                </p>

                <button
                  type="submit"
                  disabled={!configured || busy}
                  className="inline-flex items-center justify-center min-h-[48px] w-full rounded-md bg-primary text-on-primary font-label text-label-lg mt-1 hover:opacity-95 disabled:opacity-50 transition-opacity duration-state-change cursor-pointer"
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
                onSubmit={(e) => void handleRegisterSubmit(e)}
                className="flex flex-col gap-4"
              >
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">
                    {t.login.fullNameLabel}
                  </span>
                  <input
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={!configured || busy}
                    placeholder={t.login.fullNamePlaceholder}
                    className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">
                    {t.login.emailPhoneLabel}
                  </span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    disabled={!configured || busy}
                    placeholder={t.login.emailPhonePlaceholderReg}
                    className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container px-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">
                    {t.login.createPasswordLabel}
                  </span>
                  <div className="relative">
                    <input
                      id="register-password"
                      type={showRegisterPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={registerPassword}
                      onChange={(e) => setRegisterPassword(e.target.value)}
                      disabled={!configured || busy}
                      placeholder={t.login.createPasswordPlaceholder}
                      className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container pl-4 pr-12 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                    />
                    <PasswordVisibilityButton
                      visible={showRegisterPassword}
                      showLabel={t.login.showPasswordAria}
                      hideLabel={t.login.hidePasswordAria}
                      disabled={!configured || busy}
                      onToggle={() => setShowRegisterPassword((prev) => !prev)}
                    />
                  </div>
                </label>

                <p className="font-body text-body-sm text-on-surface-variant">
                  {t.login.separatePasswordNote}
                </p>

                <button
                  type="submit"
                  disabled={!configured || busy}
                  className="inline-flex items-center justify-center min-h-[48px] w-full rounded-md bg-primary text-on-primary font-label text-label-lg mt-1 hover:opacity-95 disabled:opacity-50 transition-opacity duration-state-change cursor-pointer"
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
            </>
          )}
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
