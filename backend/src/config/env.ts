import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const booleanFlagSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const databaseUrlSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine(
    (value) => {
      if (!value) return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === "postgres:" || parsed.protocol === "postgresql:";
      } catch {
        return false;
      }
    },
    { message: "DATABASE_URL must be a valid postgres:// or postgresql:// connection URL" },
  );

const optionalNonEmptyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  TRUST_PROXY: booleanFlagSchema,
  REQUEST_BODY_LIMIT: z
    .string()
    .trim()
    .regex(/^\d+(b|kb|mb)$/i, "REQUEST_BODY_LIMIT must be a size like 512kb or 1mb")
    .default("1mb"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3_600_000).default(60_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(10_000).default(60),
  DATABASE_URL: databaseUrlSchema,
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
  DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).max(60_000).default(20_000),
  DB_SSL: booleanFlagSchema,
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(64).max(4096).default(768),
  GEMINI_API_KEY: optionalNonEmptyString,
  GEMINI_EMBEDDING_MODEL: z.string().trim().min(1).default("gemini-embedding-001"),
  GEMINI_EMBEDDING_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
  GEMINI_EMBEDDING_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  GEMINI_EMBEDDING_MIN_INTERVAL_MS: z.coerce.number().int().min(0).max(30_000).default(700),
  GEMINI_EMBEDDING_MAX_RPD: z.coerce.number().int().min(1).max(1000).default(900),
  INGEST_MAX_BYTES: z.coerce.number().int().min(65_536).max(25_000_000).default(10_485_760),
  INGEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(20_000),
  GROQ_API_KEY: optionalNonEmptyString,
  GROQ_MODEL: z.string().trim().min(1).default("openai/gpt-oss-120b"),
  GROQ_BASE_URL: z
    .string()
    .trim()
    .url("GROQ_BASE_URL must be a valid HTTPS URL")
    .refine((u) => u.startsWith("https://"), "GROQ_BASE_URL must use HTTPS")
    .default("https://api.groq.com/openai/v1"),
  GROQ_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
  GROQ_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
  GROQ_MAX_CONCURRENT: z.coerce.number().int().min(1).max(20).default(3),
  GROQ_MAX_RPD: z.coerce.number().int().min(1).max(10_000).default(95),
  ANALYSIS_TIMEOUT_MS: z.coerce.number().int().min(2000).max(60_000).default(25_000),
  OCR_MAX_FILE_BYTES: z.coerce.number().int().min(65_536).max(20_971_520).default(10_485_760),
  OCR_MAX_INPUT_PIXELS: z.coerce.number().int().min(100_000).max(100_000_000).default(25_000_000),
  OCR_TIMEOUT_MS: z.coerce.number().int().min(2000).max(60_000).default(15_000),
  OCR_MAX_WORKERS: z.coerce.number().int().min(1).max(4).default(2),
  OCR_MIN_CONFIDENCE: z.coerce.number().min(0).max(100).default(35),
  FIREBASE_PROJECT_ID: optionalNonEmptyString,
  FIREBASE_CLIENT_EMAIL: optionalNonEmptyString,
  FIREBASE_PRIVATE_KEY: optionalNonEmptyString,
});

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  corsOrigins: string[];
  logLevel: "debug" | "info" | "warn" | "error";
  trustProxy: boolean;
  requestBodyLimit: string;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  databaseUrl: string | undefined;
  dbPoolMax: number;
  dbIdleTimeoutMs: number;
  dbConnectionTimeoutMs: number;
  dbSsl: boolean;
  embeddingDimensions: number;
  geminiApiKey: string | undefined;
  geminiEmbeddingModel: string;
  geminiEmbeddingTimeoutMs: number;
  geminiEmbeddingMaxRetries: number;
  geminiEmbeddingMinIntervalMs: number;
  geminiEmbeddingMaxRpd: number;
  ingestMaxBytes: number;
  ingestTimeoutMs: number;
  groqApiKey: string | undefined;
  groqModel: string;
  groqBaseUrl: string;
  groqTimeoutMs: number;
  groqMaxRetries: number;
  groqMaxConcurrent: number;
  groqMaxRpd: number;
  analysisTimeoutMs: number;
  ocrMaxFileBytes: number;
  ocrMaxInputPixels: number;
  ocrTimeoutMs: number;
  ocrMaxWorkers: number;
  ocrMinConfidence: number;
  firebaseProjectId: string | undefined;
  firebaseClientEmail: string | undefined;
  firebasePrivateKey: string | undefined;
}

export function parseEnv(rawEnv: Record<string, string | undefined>): AppConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid backend environment configuration: ${JSON.stringify(fieldErrors)}`);
  }

  const corsOrigins = parsed.data.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (corsOrigins.length === 0) {
    throw new Error("CORS_ORIGIN must include at least one allowed origin");
  }

  return {
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    corsOrigins,
    logLevel: parsed.data.LOG_LEVEL,
    trustProxy: parsed.data.TRUST_PROXY,
    requestBodyLimit: parsed.data.REQUEST_BODY_LIMIT,
    rateLimitWindowMs: parsed.data.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: parsed.data.RATE_LIMIT_MAX_REQUESTS,
    databaseUrl: parsed.data.DATABASE_URL,
    dbPoolMax: parsed.data.DB_POOL_MAX,
    dbIdleTimeoutMs: parsed.data.DB_IDLE_TIMEOUT_MS,
    dbConnectionTimeoutMs: parsed.data.DB_CONNECTION_TIMEOUT_MS,
    dbSsl: parsed.data.DB_SSL,
    embeddingDimensions: parsed.data.EMBEDDING_DIMENSIONS,
    geminiApiKey: parsed.data.GEMINI_API_KEY,
    geminiEmbeddingModel: parsed.data.GEMINI_EMBEDDING_MODEL,
    geminiEmbeddingTimeoutMs: parsed.data.GEMINI_EMBEDDING_TIMEOUT_MS,
    geminiEmbeddingMaxRetries: parsed.data.GEMINI_EMBEDDING_MAX_RETRIES,
    geminiEmbeddingMinIntervalMs: parsed.data.GEMINI_EMBEDDING_MIN_INTERVAL_MS,
    geminiEmbeddingMaxRpd: parsed.data.GEMINI_EMBEDDING_MAX_RPD,
    ingestMaxBytes: parsed.data.INGEST_MAX_BYTES,
    ingestTimeoutMs: parsed.data.INGEST_TIMEOUT_MS,
    groqApiKey: parsed.data.GROQ_API_KEY,
    groqModel: parsed.data.GROQ_MODEL,
    groqBaseUrl: parsed.data.GROQ_BASE_URL,
    groqTimeoutMs: parsed.data.GROQ_TIMEOUT_MS,
    groqMaxRetries: parsed.data.GROQ_MAX_RETRIES,
    groqMaxConcurrent: parsed.data.GROQ_MAX_CONCURRENT,
    groqMaxRpd: parsed.data.GROQ_MAX_RPD,
    analysisTimeoutMs: parsed.data.ANALYSIS_TIMEOUT_MS,
    ocrMaxFileBytes: parsed.data.OCR_MAX_FILE_BYTES,
    ocrMaxInputPixels: parsed.data.OCR_MAX_INPUT_PIXELS,
    ocrTimeoutMs: parsed.data.OCR_TIMEOUT_MS,
    ocrMaxWorkers: parsed.data.OCR_MAX_WORKERS,
    ocrMinConfidence: parsed.data.OCR_MIN_CONFIDENCE,
    firebaseProjectId: parsed.data.FIREBASE_PROJECT_ID,
    firebaseClientEmail: parsed.data.FIREBASE_CLIENT_EMAIL,
    firebasePrivateKey: parsed.data.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  };
}

function initEnv(): AppConfig {
  try {
    return parseEnv(process.env);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid environment configuration";
    console.error(JSON.stringify({ level: "error", message }));
    process.exit(1);
  }
}

export const env: AppConfig = initEnv();
