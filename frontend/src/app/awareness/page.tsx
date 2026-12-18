"use client";

import Link from "next/link";
import { useState } from "react";
import { CategoryBadge } from "@/components/CategoryVisuals";
import { ArrowForwardIcon, SearchIcon } from "@/components/Icons";
import { usePreferences } from "@/components/PreferencesProvider";
import { AWARENESS_ARTICLES } from "@/data/fixtures";
import type { AwarenessCategoryId } from "@/types/analysis";

type FilterValue = "all" | AwarenessCategoryId;

export default function AwarenessCentrePage() {
  const { preferences, t } = usePreferences();
  const lang = preferences.language;
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<FilterValue>("all");

  const filterChips: Array<{ id: FilterValue; label: string }> = [
    { id: "all", label: t.awareness.filterAll },
    { id: "phishing", label: t.awareness.filterPhishing },
    { id: "jobs", label: t.awareness.filterJobs },
    { id: "banking", label: t.awareness.filterBanking },
    { id: "digital-arrest", label: t.awareness.filterDigitalArrest },
    { id: "upi", label: t.awareness.filterUpi },
    { id: "impersonation", label: t.awareness.filterImpersonation },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredArticles = AWARENESS_ARTICLES.filter((article) => {
    const matchesCat =
      activeCategory === "all" || article.categoryId === activeCategory;
    if (!matchesCat) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      article.title[lang],
      article.excerpt[lang],
      article.categoryLabel[lang],
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  return (
    <div
      className={`max-w-[1200px] mx-auto px-4 md:px-6 py-6 md:py-12 flex flex-col gap-6 md:gap-8 ${
        lang === "hi" ? "font-hindi" : ""
      }`}
    >
      <div className="flex flex-col gap-1 md:gap-2 max-w-2xl">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
          <span className="md:hidden">{t.awareness.titleMobile}</span>
          <span className="hidden md:inline">{t.awareness.title}</span>
        </h1>
        <p className="font-body text-body-md md:text-body-lg text-on-surface-variant">
          <span className="md:hidden">{t.awareness.subtitleMobile}</span>
          <span className="hidden md:inline">{t.awareness.subtitle}</span>
        </p>
      </div>

      {/* Search & Category Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative w-full md:max-w-sm flex items-center">
          <span
            aria-hidden="true"
            className="absolute left-4 text-on-surface-variant pointer-events-none"
          >
            <SearchIcon className="w-5 h-5" />
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={t.awareness.searchPlaceholder}
            placeholder={t.awareness.searchPlaceholder}
            className="min-h-[48px] w-full rounded-md border border-outline-variant bg-surface-card dark:bg-surface-container-low pl-11 pr-4 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by scam category"
        >
          {filterChips.map((chip) => {
            const active = activeCategory === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveCategory(chip.id)}
                className={`min-h-[38px] md:min-h-[40px] px-4 rounded-full font-label text-label-md transition-colors duration-state-change cursor-pointer ${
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

      {/* Educational Cards Grid */}
      {filteredArticles.length === 0 ? (
        <div className="rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-12 text-center flex flex-col items-center gap-2">
          <h2 className="font-title text-title-lg text-on-surface">
            {t.awareness.emptySearchTitle}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {t.awareness.emptySearchBody}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 items-stretch">
          {filteredArticles.map((article) => (
            <Link
              key={article.slug}
              href={`/awareness/${article.slug}`}
              className="h-full rounded-lg border border-outline-variant bg-surface-card dark:bg-surface-container-low p-4 md:p-6 flex flex-col justify-between gap-4 hover:border-primary transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <CategoryBadge variant={article.badgeVariant}>
                    {article.categoryLabel[lang]}
                  </CategoryBadge>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {article.readTimeMinutes} {t.awareness.minReadSuffix}
                  </span>
                </div>
                <h2 className="font-title text-title-md md:text-title-lg text-on-surface">
                  {article.title[lang]}
                </h2>
                <p className="font-body text-body-md text-on-surface-variant hidden md:block">
                  {article.excerpt[lang]}
                </p>
              </div>

              <span className="hidden md:inline-flex font-label text-label-md text-primary items-center gap-1">
                <span>{t.awareness.readGuide}</span>
                <ArrowForwardIcon className="w-[18px] h-[18px]" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
