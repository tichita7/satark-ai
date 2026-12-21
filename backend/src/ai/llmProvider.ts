import { z } from "zod";
import { AppError } from "../middleware/errorHandler";
import type { RetrievedAdvisoryChunk } from "../retrieval/knowledgeRetriever";

export const scamCategorySchema = z.enum([
  "digital-arrest",
  "upi",
  "banking",
  "jobs",
  "impersonation",
  "courier",
]);
export type ScamCategory = z.infer<typeof scamCategorySchema>;

export const warningIconNameSchema = z.enum([
  "schedule",
  "videocam_off",
  "badge",
  "error",
  "link",
  "payments",
]);
export type WarningIconName = z.infer<typeof warningIconNameSchema>;

export const llmRiskLevelSchema = z.enum(["high", "caution", "none", "insufficient"]);
export type LlmRiskLevel = z.infer<typeof llmRiskLevelSchema>;

export const structuredAssessmentOutputSchema = z.object({
  riskLevel: llmRiskLevelSchema,
  scamCategory: scamCategorySchema.nullable(),
  headline: z.string().trim().min(4).max(240),
  summary: z.string().trim().min(12).max(1200),
  warningSigns: z
    .array(
      z.object({
        sourceSignalCode: z.string().trim().min(1).max(80).optional(),
        icon: warningIconNameSchema,
        title: z.string().trim().min(3).max(200),
        description: z.string().trim().min(5).max(500),
      }),
    )
    .max(5),
  explanations: z
    .array(
      z.object({
        claim: z.string().trim().min(5).max(600),
        supportingDocumentId: z.string().trim().min(1).max(80),
      }),
    )
    .max(5),
  immediateActions: z
    .array(
      z.object({
        title: z.string().trim().min(3).max(180),
        description: z.string().trim().min(5).max(500),
      }),
    )
    .min(1)
    .max(5),
  actionsToAvoid: z.array(z.string().trim().min(4).max(320)).min(1).max(4),
  citedDocumentIds: z.array(z.string().trim().min(1).max(80)).max(5),
  uncertaintyNote: z.string().trim().min(8).max(500),
});

export type StructuredAssessmentOutput = z.infer<typeof structuredAssessmentOutputSchema>;

export interface SanitizedSignalSummary {
  code: string;
  severity: "high" | "medium" | "low";
  category: ScamCategory | null;
  descriptor: string;
}

/**
 * Privacy-first input contract: raw user messages, names, OTPs, phone numbers,
 * bank details, and URLs are intentionally excluded from this type.
 */
export interface StructuredAssessmentInput {
  inputMode?: "text" | "screenshot" | "url";
  sanitizedDescriptors: readonly string[];
  detectedSignals: readonly SanitizedSignalSummary[];
  candidateCategory: ScamCategory | null;
  minimumRiskFloor: LlmRiskLevel;
  retrievedAdvisories: readonly RetrievedAdvisoryChunk[];
  inputLanguage: "en" | "hi" | "hinglish" | "unknown";
  resultLanguage: "en" | "hi";
  ocrSummary?: {
    confidence: number;
    qualityStatus: string;
    detectedScripts: string;
  };
  urlSummary?: {
    scheme: string;
    usesHttps: boolean;
    hasEmbeddedCredentials: boolean;
    hasIpHost: boolean;
    hasPunycodeOrHomograph: boolean;
    isShortener: boolean;
    publicSuffix: string | null;
  };
  signal?: AbortSignal;
}

export interface LlmProviderMetadata {
  provider: string;
  model: string;
  structuredOutputs: boolean;
}

export interface LlmUsageStats {
  requestCount: number;
  dailyRequestsRemaining: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  lastLatencyMs: number | null;
}

export interface LlmProvider {
  readonly providerName: string;
  readonly modelName: string;
  getMetadata(): LlmProviderMetadata;
  getUsageStats(): LlmUsageStats;
  generateStructuredAssessment(
    input: StructuredAssessmentInput,
  ): Promise<StructuredAssessmentOutput>;
}

export class NotConfiguredLlmProvider implements LlmProvider {
  public readonly providerName = "unconfigured";
  public readonly modelName = "unconfigured";

  getMetadata(): LlmProviderMetadata {
    return {
      provider: this.providerName,
      model: this.modelName,
      structuredOutputs: false,
    };
  }

  getUsageStats(): LlmUsageStats {
    return {
      requestCount: 0,
      dailyRequestsRemaining: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      lastLatencyMs: null,
    };
  }

  async generateStructuredAssessment(): Promise<StructuredAssessmentOutput> {
    throw new AppError(
      "LLM provider is not configured.",
      501,
      "LLM_PROVIDER_NOT_CONFIGURED",
    );
  }
}
