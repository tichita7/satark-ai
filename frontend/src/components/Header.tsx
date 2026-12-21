"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { usePreferences } from "./PreferencesProvider";
import { SatarkLogo } from "./SatarkLogo";
import { ThemeToggle } from "./ThemeToggle";

export function HeaderView({ pathname }: { pathname: string }) {
  const { status, user } = useAuth();
  const { preferences, t, toggleLanguage, mounted } = usePreferences();

  const isSignedIn = mounted && status === "authenticated" && Boolean(user);
  const authButtonLabel = isSignedIn
    ? user?.displayName?.trim().split(/\s+/)[0]?.slice(0, 14) || t.nav.account
    : t.nav.signIn;

  const navItems = [
    { href: "/", label: t.nav.home },
    { href: "/analyze", label: t.nav.analyze },
    { href: "/awareness", label: t.nav.awareness },
    { href: "/history", label: t.nav.history },
    { href: "/settings", label: t.nav.settings },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-outline-variant bg-chrome-surface">
      <div className="max-w-[1200px] mx-auto px-4 lg:px-6 h-[64px] md:h-[72px] flex items-center justify-between gap-2 lg:gap-6">
        <SatarkLogo size="md" showSubtitle responsiveSubtitle />

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`whitespace-nowrap md:px-2 lg:px-4 py-2 rounded-md font-label md:text-label-md lg:text-label-lg transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive
                    ? "bg-surface-container text-primary"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.nav.langAriaLabel}
            aria-pressed={preferences.language === "hi"}
            className="whitespace-nowrap min-h-[36px] md:min-h-[40px] px-2 md:px-3 lg:px-4 rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container text-on-surface font-label text-label-sm md:text-label-md hover:bg-surface-container-low dark:hover:bg-surface-container-high transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
          >
            {t.nav.langToggleLabel}
          </button>

          <ThemeToggle />

          <Link
            href="/login"
            className="whitespace-nowrap hidden sm:inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 lg:px-4 rounded-md bg-secondary-container text-on-secondary-container font-label text-label-md hover:opacity-90 transition-opacity duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {isSignedIn && (
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-safe shrink-0"
              />
            )}
            <span>{authButtonLabel}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function Header() {
  const pathname = usePathname();
  return <HeaderView pathname={pathname} />;
}
