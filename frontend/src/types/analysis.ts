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
  | "payments"
  | "domain_verification_off"
  | "gavel"
  | "password"
  | "qr_code_scanner"
  | "link_off"
  | "person_alert";

export type OcrQualityStatus = "good" | "low_confidence" | "empty_or_unreadable";
export type OcrDetectedScripts = "en" | "hi" | "mixed" | "unknown";

export interface OcrSummaryMetadata {
  confidence: number;
  qualityStatus: OcrQualityStatus;
  detectedScripts: OcrDetectedScripts;
  extractedCharCount: number;
  readableWordCount: number;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
  orientationNormalized: boolean;
  ocrDurationMs: number;
}

export interface UrlSummaryMetadata {
  scheme: string;
  validSyntax: boolean;
  publicSuffix: string | null;
  hasEmbeddedCredentials: boolean;
  hasIpHost: boolean;
  hasPunycodeOrHomograph: boolean;
  isShortener: boolean;
  usesHttps: boolean;
  detectedSignalCount: number;
  note: string;
}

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
  screenshotFile?: File;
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

export interface GroundedExplanationItem {
  claim: string;
  supportingDocumentId: string;
  officialUrl: string;
  sourceName: string;
}

export interface GroundedAdvisoryCitation {
  id: string;
  documentId: string;
  externalRef: string | null;
  sourceCode: string;
  sourceName: LocalizedCopy;
  documentTitle?: string;
  publishedAt?: string | null;
  publishedDateLabel?: LocalizedCopy | null;
  badgeText: LocalizedCopy;
  summary: string;
  supportExplanation?: LocalizedCopy;
  url: string;
  linkLabel: LocalizedCopy;
}

export interface VerifiedReportingResource {
  id: string;
  name: LocalizedCopy;
  actionLabel: LocalizedCopy;
  description: LocalizedCopy;
  url: string;
  helplineNumber?: string;
}

export interface AnalysisMeta {
  analysisMode:
    | "agentic_llm_rag"
    | "deterministic_rag_fallback"
    | "early_exit_no_signals"
    | "fail_closed_privacy_block"
    | "insufficient_ocr_text"
    | "malformed_url";
  retrievalMode: string;
  deterministicRiskFloor: RiskLevel;
  insufficientEvidence: boolean;
  stepsExecuted: number;
  latencyMs: number;
  llmUsed: boolean;
  model: string | null;
}

export interface LiveAnalysisResult {
  id: string;
  requestId?: string;
  inputMode: AnalysisInputMode;
  isDemoFixture: boolean;
  isHistorySummary?: boolean;
  resultLanguage: Language;
  inputLanguage: "en" | "hi" | "hinglish" | "unknown";
  riskLevel: RiskLevel;
  scamCategory: string | null;
  assessmentTag: LocalizedCopy;
  categoryLabel: LocalizedCopy | null;
  headline: string;
  summary: string;
  warningSigns: Array<{
    id: string;
    icon: WarningIconName;
    title: string;
    description: string;
  }>;
  explanations: GroundedExplanationItem[];
  actions: Array<{
    id: string;
    title: string;
    description: string;
  }>;
  actionsToAvoid: string[];
  advisories: GroundedAdvisoryCitation[];
  reportingResources: VerifiedReportingResource[];
  uncertaintyNote: string;
  sanitizedSnippet: string;
  ocrMetadata?: OcrSummaryMetadata;
  urlMetadata?: UrlSummaryMetadata;
  meta: AnalysisMeta;
}

export interface HistoryReportSummary {
  headline: string;
  summary: string;
  warningSigns: Array<{
    id: string;
    icon: WarningIconName;
    title: string;
    description: string;
  }>;
  actions: Array<{
    id: string;
    title: string;
    description: string;
  }>;
  actionsToAvoid: string[];
  advisories: GroundedAdvisoryCitation[];
  reportingResources: VerifiedReportingResource[];
  uncertaintyNote: string;
}

export interface HistoryRecord {
  id: string;
  riskLevel: RiskLevel;
  fixtureKey: OutcomeKey;
  categoryLabel: LocalizedCopy;
  timestampLabel: LocalizedCopy;
  sanitizedSnippet: string;
  isDemoFixture: boolean;
  inputMode?: AnalysisInputMode;
  resultLanguage?: Language;
  scamCategory?: string | null;
  createdAtIso?: string;
  reportSummary?: HistoryReportSummary;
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

export interface AuthenticatedUserProfile {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string | null;
  emailVerified: boolean;
  authProvider: "local" | "firebase";
  authMethod: "password" | "google.com" | "unknown";
  preferredLanguage: Language;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AccountPreferencesRecord {
  preferredTheme: "light" | "dark";
  largerReadingText: boolean;
  autoPlayVoice: boolean;
  updatedAt: string;
}

export interface BackendSessionPayload {
  status: "ok";
  user: AuthenticatedUserProfile;
  preferences: AccountPreferencesRecord;
}
