import { z } from "zod";

export const supportedLanguageSchema = z.enum(["en", "hi"]);

export const inputLanguageSchema = z.enum(["en", "hi", "hinglish", "unknown"]);

export const analysisInputModeSchema = z.enum(["text", "screenshot", "url"]);

export const riskLevelSchema = z.enum(["high", "caution", "none", "insufficient"]);

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
  offset: z.coerce.number().int().min(0).default(0),
});

export const analysisMetadataCreateSchema = z.object({
  requestId: z.string().trim().min(8).max(64),
  inputMode: analysisInputModeSchema,
  inputLanguage: inputLanguageSchema.default("unknown"),
  resultLanguage: supportedLanguageSchema.default("en"),
  riskLevel: riskLevelSchema,
  scamCategory: z.string().trim().min(1).max(100).nullable().optional(),
  advisoryMatchCount: z.number().int().min(0).default(0),
  latencyMs: z.number().int().min(0).nullable().optional(),
  isGuest: z.boolean().default(true),
  userId: z.string().uuid().nullable().optional(),
});

export type AnalysisMetadataCreateInput = z.infer<typeof analysisMetadataCreateSchema>;

export const analyzeTextRequestSchema = z.object({
  textContent: z
    .string()
    .trim()
    .min(15, "Please provide at least 15 characters of text to analyze.")
    .max(4000, "Submitted text must not exceed 4,000 characters."),
  resultLanguage: supportedLanguageSchema.default("en"),
});

export type AnalyzeTextRequestInput = z.infer<typeof analyzeTextRequestSchema>;

export const analyzeUrlRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .min(4, "Please provide a valid URL or domain to inspect.")
    .max(2048, "Submitted URL must not exceed 2,048 characters."),
  resultLanguage: supportedLanguageSchema.default("en"),
});

export type AnalyzeUrlRequestInput = z.infer<typeof analyzeUrlRequestSchema>;
