export type Language = "en" | "hi";

export type AnalysisInputMode = "text" | "screenshot" | "url";

export type RiskLevel = "high" | "caution" | "none" | "insufficient";

export type OutcomeKey = "high" | "insufficient" | "none";

export type WarningIconName =
  | "schedule"
  | "videocam_off"
  | "badge"
  | "error"
  | "link"
  | "payments";

export interface ScreenshotMeta {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface AnalysisRequest {
  mode: AnalysisInputMode;
  textContent?: string;
  url?: string;
  screenshotMeta?: ScreenshotMeta;
  resultLanguage: Language;
}

export interface LocalizedCopy {
  en: string;
  hi: string;
}

export interface WarningSignItem {
  id: string;
  icon: WarningIconName;
  title: LocalizedCopy;
  description: LocalizedCopy;
}

export interface AdvisoryCitation {
  id: string;
  sourceName: LocalizedCopy;
  badgeText: LocalizedCopy;
  summary: LocalizedCopy;
  url: string;
  linkLabel: LocalizedCopy;
}

export interface SafetyActionItem {
  id: string;
  title: LocalizedCopy;
  description: LocalizedCopy;
}

export interface AnalysisResult {
  id: string;
  fixtureKey: OutcomeKey;
  isDemoFixture: true;
  riskLevel: RiskLevel;
  assessmentTag: LocalizedCopy;
  categoryLabel?: LocalizedCopy;
  headline: LocalizedCopy;
  summary: LocalizedCopy;
  warningSigns: WarningSignItem[];
  advisories: AdvisoryCitation[];
  actions: SafetyActionItem[];
  sanitizedSnippet: string;
  createdAtLabel: LocalizedCopy;
}

export interface HistoryRecord {
  id: string;
  riskLevel: RiskLevel;
  fixtureKey: OutcomeKey;
  categoryLabel: LocalizedCopy;
  timestampLabel: LocalizedCopy;
  sanitizedSnippet: string;
  isDemoFixture: boolean;
}

export type AwarenessCategoryId =
  | "digital-arrest"
  | "upi"
  | "phishing"
  | "jobs"
  | "banking"
  | "impersonation";

export type CategoryColorVariant =
  | "purple"
  | "teal"
  | "blue"
  | "orange"
  | "pink"
  | "indigo";

export interface AwarenessArticle {
  slug: string;
  categoryId: AwarenessCategoryId;
  badgeVariant: CategoryColorVariant;
  categoryLabel: LocalizedCopy;
  readTimeMinutes: number;
  updatedLabel: LocalizedCopy;
  title: LocalizedCopy;
  excerpt: LocalizedCopy;
  intro: LocalizedCopy;
  sections: Array<{
    heading: LocalizedCopy;
    body: LocalizedCopy;
  }>;
  goldenRuleTitle: LocalizedCopy;
  goldenRuleBody: LocalizedCopy;
  officialRefTitle: LocalizedCopy;
  officialRefSubtitle: LocalizedCopy;
  officialRefUrl: string;
}
