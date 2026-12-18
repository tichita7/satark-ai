"use client";

import Link from "next/link";
import { CategoryBadge } from "@/components/CategoryVisuals";
import { ArrowBackIcon } from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import type { AwarenessArticle } from "@/types/analysis";

export function AwarenessArticleView({ article }: { article: AwarenessArticle }) {
  const { preferences, t } = usePreferences();
  const lang = preferences.language;

  return (
    <div
      className={`max-w-[1200px] mx-auto px-4 md:px-6 py-8 md:py-12 flex flex-col gap-6 md:gap-8 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      <div>
        <Link
          href="/awareness"
          className="inline-flex items-center gap-1 text-primary font-label text-label-lg min-h-[44px] hover:underline"
        >
          <ArrowBackIcon className="w-5 h-5" />
          <span>{t.article.backToCentre}</span>
        </Link>
      </div>

      <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-8 rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 md:p-12 flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge variant={article.badgeVariant}>
              {article.categoryLabel[lang]}
            </CategoryBadge>
            <span className="font-body text-body-sm text-on-surface-variant">
              {article.readTimeMinutes} {t.awareness.minReadSuffix} ·{" "}
              {article.updatedLabel[lang]}
            </span>
          </div>

          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface text-balance">
            {article.title[lang]}
          </h1>

          <p className="font-body text-body-md md:text-body-lg text-on-surface-variant max-w-prose">
            {article.intro[lang]}
          </p>

          <hr className="border-outline-variant" />

          {article.sections.map((section) => (
            <section key={section.heading.en} className="flex flex-col gap-2 max-w-prose">
              <h2 className="font-headline text-headline-sm text-on-surface">
                {section.heading[lang]}
              </h2>
              <p className="font-body text-body-md md:text-body-lg text-on-surface">
                {section.body[lang]}
              </p>
            </section>
          ))}

          <div className="rounded-md bg-safe-container p-6 flex flex-col gap-1">
            <span className="font-title text-title-md text-on-safe-container">
              {article.goldenRuleTitle[lang]}
            </span>
            <p className="font-body text-body-md text-on-safe-container">
              {article.goldenRuleBody[lang]}
            </p>
          </div>
        </div>

        {/* Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <div className="rounded-lg border border-outline-variant bg-surface-container-low dark:bg-surface-container p-6 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">
              {t.article.ctaTitle}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              {t.article.ctaBody}
            </p>
            <Link
              href="/analyze"
              className="inline-flex items-center justify-center gap-1 min-h-[48px] px-6 rounded-md bg-primary text-on-primary font-label text-label-lg hover:opacity-95 transition-opacity duration-state-change"
            >
              <span>{t.article.ctaButton}</span>
            </Link>
          </div>

          <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-6 flex flex-col gap-1">
            <span className="font-label text-label-sm text-primary uppercase tracking-wider">
              {t.article.officialRefLabel}
            </span>
            <a
              href={article.officialRefUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-title text-title-md text-on-surface underline hover:text-primary"
            >
              {article.officialRefTitle[lang]}
            </a>
            <span className="font-body text-body-sm text-on-surface-variant">
              {article.officialRefSubtitle[lang]}
            </span>
          </div>
        </aside>
      </article>
    </div>
  );
}
