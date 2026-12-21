"use client";

import Link from "next/link";
import { CategoryIconTile } from "@/components/CategoryVisuals";
import {
  ArrowForwardIcon,
  ContentPasteIcon,
  ErrorIcon,
  FactCheckIcon,
  MenuBookIcon,
  PersonOffIcon,
  PolicyIcon,
  PrivacyTipIcon,
  SearchCheckIcon,
  SupportAgentIcon,
  TranslateIcon,
  VisibilityIcon,
  VolumeUpIcon,
  WarningIcon,
} from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import { LANDING_SCAM_CATEGORIES } from "@/data/fixtures";

export default function HomePage() {
  const { preferences, t } = usePreferences();
  const lang = preferences.language;
  const isHindi = lang === "hi";

  return (
    <div className={isHindi ? "font-hindi" : undefined}>
      {/* Hero Section (mint-to-blue gradient) */}
      <section className="border-b border-outline-variant bg-gradient-to-br from-hero-mint to-info-bg dark:from-hero-mint dark:to-surface">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-6 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center">
          <div className="lg:col-span-7 flex flex-col gap-4 md:gap-6">
            <div className="inline-flex items-center gap-1 self-start px-3 md:px-4 py-1 rounded-full bg-surface-card/90 dark:bg-surface-container border border-outline-variant text-primary">
              <VisibilityIcon className="w-4 h-4 shrink-0" />
              <span className="font-label text-label-sm md:hidden">
                {t.landing.heroBadgeMobile}
              </span>
              <span className="font-label text-label-sm hidden md:inline">
                {t.landing.heroBadge}
              </span>
            </div>

            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
              {t.landing.heroHeadline}
            </h1>

            <p className="font-body text-body-md text-on-surface-variant max-w-prose text-pretty md:hidden">
              {t.landing.heroSubcopyMobile}
            </p>
            <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty hidden md:block">
              {t.landing.heroSubcopy}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <Link
                href="/analyze"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[52px] px-8 py-2 rounded-md bg-primary text-on-primary hover:opacity-95 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-[transform,opacity,background-color] duration-state-change"
              >
                <SearchCheckIcon className="w-5 h-5 shrink-0" />
                <span className="font-label text-label-lg">{t.landing.primaryCta}</span>
              </Link>

              <Link
                href="/awareness"
                className="hidden md:inline-flex items-center justify-center min-h-[52px] px-6 py-2 rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container text-on-surface hover:bg-surface-container-low dark:hover:bg-surface-container-high active:scale-[0.99] transition-[transform,background-color,border-color] duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="font-label text-label-lg">{t.landing.secondaryCta}</span>
              </Link>
            </div>

            <div className="hidden md:flex flex-wrap items-center gap-6 pt-2 text-on-surface-variant">
              <div className="flex items-center gap-1">
                <TranslateIcon className="w-[18px] h-[18px] text-primary" />
                <span className="font-body text-body-sm">{t.landing.trustLanguages}</span>
              </div>
              <div className="flex items-center gap-1">
                <PersonOffIcon className="w-[18px] h-[18px] text-primary" />
                <span className="font-body text-body-sm">{t.landing.trustGuest}</span>
              </div>
              <div className="flex items-center gap-1">
                <VolumeUpIcon className="w-[18px] h-[18px] text-primary" />
                <span className="font-body text-body-sm">{t.landing.trustAudio}</span>
              </div>
            </div>
          </div>

          {/* Hero Preview Card */}
          <div className="lg:col-span-5">
            <div className="satark-animate-enter satark-interactive-card rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-4 md:p-6 flex flex-col gap-3 md:gap-4">
              <div className="flex items-center justify-between gap-4">
                <span className="font-label text-label-sm md:text-label-md text-on-surface-variant">
                  {t.landing.exampleLabel}
                </span>
                <span
                  role="status"
                  className="satark-icon-settle inline-flex items-center gap-1 px-2 md:px-4 py-1 rounded-full bg-error-container text-on-error-container"
                >
                  <WarningIcon className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
                  <span className="font-label text-label-sm">{t.landing.highRiskBadge}</span>
                </span>
              </div>

              <div className="satark-stagger-1 rounded-sm md:rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container p-2 md:p-4">
                <p className="font-mono text-body-sm md:text-mono-md text-on-surface md:hidden">
                  {t.landing.exampleMessageMobile}
                </p>
                <p className="font-mono text-mono-md text-on-surface hidden md:block">
                  {t.landing.exampleMessage}
                </p>
              </div>

              <p className="satark-stagger-2 font-body text-body-sm text-on-surface-variant md:hidden">
                <strong className="text-on-surface">{t.landing.exampleReasonMobilePrefix}</strong>{" "}
                {t.landing.exampleReasonMobileBody}
              </p>

              <div className="hidden md:flex flex-col gap-2">
                <div className="satark-stagger-2 flex items-start gap-2">
                  <ErrorIcon className="satark-icon-settle w-5 h-5 text-error mt-1 shrink-0" />
                  <p className="font-body text-body-md text-on-surface">
                    <strong>{t.landing.exampleReasonPrefix.split(":")[0]}:</strong>
                    {t.landing.exampleReasonPrefix.split(":")[1]}{" "}
                    <span className="font-mono text-mono-md">{t.landing.exampleReasonDomainA}</span>{" "}
                    {t.landing.exampleReasonOr}{" "}
                    <span className="font-mono text-mono-md">{t.landing.exampleReasonDomainB}</span>{" "}
                    {t.landing.exampleReasonSuffix}
                  </p>
                </div>
                <div className="satark-stagger-3 flex items-start gap-2">
                  <FactCheckIcon className="satark-icon-settle w-5 h-5 text-primary mt-1 shrink-0" />
                  <p className="font-body text-body-md text-on-surface-variant">
                    <strong className="text-on-surface">{t.landing.exampleStepPrefix}</strong>{" "}
                    {t.landing.exampleStepBody}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Scam Categories */}
      <section className="max-w-[1200px] mx-auto px-4 md:px-6 py-8 md:py-16 flex flex-col gap-4 md:gap-8">
        <div className="flex flex-col gap-2 max-w-2xl">
          <h2 className="font-headline text-headline-sm md:hidden text-on-surface">
            {t.landing.scamTypesTitleMobile}
          </h2>
          <h2 className="font-headline text-headline-lg text-on-surface hidden md:block">
            {t.landing.scamTypesTitle}
          </h2>
          <p className="font-body text-body-lg text-on-surface-variant hidden md:block">
            {t.landing.scamTypesSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-2 md:gap-6 items-stretch">
          {LANDING_SCAM_CATEGORIES.map((category) => (
            <article
              key={category.id}
              className="satark-interactive-card h-full rounded-md md:rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-4 md:p-6 flex flex-col gap-2"
            >
              <CategoryIconTile variant={category.variant} icon={category.icon} />
              <h3 className="font-title text-title-md text-on-surface md:hidden">
                {category.mobileTitle[lang]}
              </h3>
              <h3 className="font-title text-title-lg text-on-surface hidden md:block">
                {category.title[lang]}
              </h3>
              <p className="font-body text-body-md text-on-surface-variant hidden md:block">
                {category.description[lang]}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Mobile Emergency Helpline Card (matches mobile/code (3).html) */}
      <section className="md:hidden mx-4 mb-6 rounded-md border border-outline-variant bg-surface-container-low dark:bg-surface-container p-4 flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-title text-title-md text-on-surface">
            {t.landing.helplineTitle}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant">
            {t.landing.helplineSub}
          </span>
        </div>
        <span className="font-mono text-mono-md px-4 py-1 rounded-md bg-primary text-on-primary">
          1930
        </span>
      </section>

      {/* How It Works */}
      <section className="bg-surface-container-low border-y border-outline-variant">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 md:py-16 flex flex-col gap-8">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              {t.landing.howTitle}
            </h2>
            <p className="font-body text-body-md md:text-body-lg text-on-surface-variant">
              {t.landing.howSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {t.landing.howSteps.map((step, index) => (
              <div
                key={step.title}
                className="satark-interactive-card rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container p-6 flex flex-col gap-4"
              >
                {index === 0 && <ContentPasteIcon className="w-7 h-7 text-primary" />}
                {index === 1 && <PolicyIcon className="w-7 h-7 text-primary" />}
                {index === 2 && <SupportAgentIcon className="w-7 h-7 text-primary" />}
                <h3 className="font-title text-title-lg text-on-surface">{step.title}</h3>
                <p className="font-body text-body-md text-on-surface-variant">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy & Awareness Strip */}
      <section className="max-w-[1200px] mx-auto px-4 md:px-6 py-12 md:py-16 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-primary">
              <PrivacyTipIcon className="w-6 h-6 shrink-0" />
              <h2 className="font-headline text-headline-md text-on-surface">
                {t.landing.privacyTitle}
              </h2>
            </div>
            <p className="font-body text-body-md text-on-surface-variant">
              {t.landing.privacyBody}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              {t.landing.privacyAdvisory}
            </p>
          </div>
          <div>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 text-primary font-label text-label-lg hover:underline"
            >
              <span>{t.landing.privacyCta}</span>
              <ArrowForwardIcon className="w-[18px] h-[18px]" />
            </Link>
          </div>
        </div>

        <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-primary">
              <MenuBookIcon className="w-6 h-6 shrink-0" />
              <h2 className="font-headline text-headline-md text-on-surface">
                {t.landing.awarenessTitle}
              </h2>
            </div>
            <p className="font-body text-body-md text-on-surface-variant">
              {t.landing.awarenessBody}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/awareness"
              className="inline-flex items-center gap-1 min-h-[44px] px-6 rounded-md bg-primary text-on-primary font-label text-label-lg hover:opacity-95 transition-opacity duration-state-change"
            >
              <span>{t.landing.awarenessBrowseCta}</span>
            </Link>
            <Link
              href="/awareness/digital-arrest-scams"
              className="inline-flex items-center gap-1 min-h-[44px] px-6 rounded-md border border-outline-variant text-on-surface font-label text-label-lg hover:bg-surface-container-low dark:hover:bg-surface-container transition-colors duration-state-change"
            >
              <span>{t.landing.awarenessDigitalArrestCta}</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
