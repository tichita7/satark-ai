"use client";

import Link from "next/link";
import { usePreferences } from "./PreferencesProvider";

export function Footer() {
  const { t } = usePreferences();

  return (
    <footer className="border-t border-outline-variant bg-chrome-surface">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="font-title text-title-md text-on-surface">{t.brand.name}</span>
          <p className="font-body text-body-sm text-on-surface-variant max-w-xl">
            {t.footer.disclaimerPrefix}{" "}
            <strong className="font-mono text-mono-md font-medium text-on-surface">
              {t.footer.helplineLabel}
            </strong>{" "}
            {t.footer.orVisit}{" "}
            <strong className="font-mono text-mono-md font-medium text-on-surface">
              cybercrime.gov.in
            </strong>
            .
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 md:shrink-0"
        >
          <Link
            href="/awareness"
            className="text-on-surface-variant hover:text-primary font-label text-label-md transition-colors duration-state-change whitespace-nowrap"
          >
            {t.footer.awarenessCentre}
          </Link>
          <Link
            href="/history"
            className="text-on-surface-variant hover:text-primary font-label text-label-md transition-colors duration-state-change whitespace-nowrap"
          >
            {t.footer.analysisHistory}
          </Link>
          <Link
            href="/settings"
            className="text-on-surface-variant hover:text-primary font-label text-label-md transition-colors duration-state-change whitespace-nowrap"
          >
            {t.footer.privacySettings}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
