"use client";

import Link from "next/link";
import { usePreferences } from "./PreferencesProvider";

interface SatarkLogoProps {
  /** Visual scale of the mark and wordmark. */
  size?: "sm" | "md";
  /** Show the "Digital Safety Assistant" subtitle (hidden below lg if responsiveSubtitle is true). */
  showSubtitle?: boolean;
  /** Hide subtitle on compact mobile/tablet viewports to match Stitch mobile header and avoid 768px overflow. */
  responsiveSubtitle?: boolean;
  /** Optional link destination; defaults to "/". */
  href?: string;
}

export function SatarkShieldMark({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M20 2.5L6.5 7.5V19.5C6.5 28.5 12.2 34.5 20 37.5C27.8 34.5 33.5 28.5 33.5 19.5V7.5L20 2.5Z"
        className="fill-brand-teal stroke-transparent dark:stroke-accent/50"
        strokeWidth="1.2"
      />
      <path
        d="M23.5 13.6C22.4 12.6 20.9 12.2 19.3 12.3C16.5 12.5 14.5 14.2 14.5 16.4C14.5 18.8 16.7 19.8 20 20.4C23.3 21.0 25.5 22.1 25.5 24.6C25.5 27.0 23.2 28.8 19.8 28.8C17.8 28.8 16.1 28.1 14.9 27.0"
        stroke="#FFFFFF"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="27.2" cy="11.5" r="2.2" fill="#14B8A6" />
    </svg>
  );
}

export function SatarkLogo({
  size = "md",
  showSubtitle = true,
  responsiveSubtitle = true,
  href = "/",
}: SatarkLogoProps) {
  const { t } = usePreferences();
  const markSize =
    size === "sm" ? "w-[36px] h-[36px]" : "w-[36px] h-[36px] md:w-[40px] md:h-[40px]";
  const wordmarkClass =
    size === "sm"
      ? "font-title text-title-md text-on-surface leading-none whitespace-nowrap"
      : "font-title text-title-md md:text-title-lg text-on-surface leading-none whitespace-nowrap";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <SatarkShieldMark className={markSize} />
      <div className="flex flex-col">
        <span className={wordmarkClass}>{t.brand.name}</span>
        {showSubtitle && (
          <span
            className={`font-label text-label-sm text-on-surface-variant whitespace-nowrap ${
              responsiveSubtitle ? "hidden lg:block" : "block"
            }`}
          >
            {t.brand.subtitle}
          </span>
        )}
      </div>
    </Link>
  );
}
