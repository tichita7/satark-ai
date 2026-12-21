import http from "node:http";
import type { Express } from "express";
import type { AppConfig } from "../src/config/env";
import type { DatabaseClient, DatabaseReadiness, QueryExecutor } from "../src/db/pool";
import {
  assertSafeDatabaseTarget,
  type DatabaseTargetVerificationInput,
} from "../src/db/safetyGuard";
import type { Logger } from "../src/utils/logger";

export function createTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: "test",
    port: 0,
    corsOrigins: ["http://localhost:3000"],
    logLevel: "error",
    trustProxy: false,
    requestBodyLimit: "1kb",
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 5,
    databaseUrl: undefined,
    dbPoolMax: 5,
    dbIdleTimeoutMs: 10_000,
    dbConnectionTimeoutMs: 2_000,
    dbSsl: false,
    embeddingDimensions: 768,
    geminiApiKey: undefined,
    geminiEmbeddingModel: "gemini-embedding-001",
    geminiEmbeddingTimeoutMs: 15_000,
    geminiEmbeddingMaxRetries: 2,
    geminiEmbeddingMinIntervalMs: 0,
    geminiEmbeddingMaxRpd: 900,
    ingestMaxBytes: 10_485_760,
    ingestTimeoutMs: 20_000,
    groqApiKey: undefined,
    groqModel: "openai/gpt-oss-120b",
    groqBaseUrl: "https://api.groq.com/openai/v1",
    groqTimeoutMs: 15_000,
    groqMaxRetries: 1,
    groqMaxConcurrent: 3,
    groqMaxRpd: 95,
    analysisTimeoutMs: 25_000,
    ocrMaxFileBytes: 10_485_760,
    ocrMaxInputPixels: 25_000_000,
    ocrTimeoutMs: 15_000,
    ocrMaxWorkers: 2,
    ocrMinConfidence: 35,
    firebaseProjectId: undefined,
    firebaseClientEmail: undefined,
    firebasePrivateKey: undefined,
    ...overrides,
  };
}

export function createSilentLogger(): Logger {
  return {
    debug() {},
    info() {},
    warn() {},
    error() {},
  };
}

export function createMockDatabaseClient(
  readiness: DatabaseReadiness,
  options?: {
    queryImpl?: QueryExecutor["query"];
  },
): DatabaseClient {
  const queryImpl: QueryExecutor["query"] =
    options?.queryImpl ??
    (async () => ({
      command: "SELECT",
      rowCount: 0,
      oid: 0,
      fields: [],
      rows: [],
    }));

  return {
    isConfigured: readiness.configured,
    query: queryImpl,
    async withTransaction<T>(fn: (client: QueryExecutor) => Promise<T>): Promise<T> {
      return fn({ query: queryImpl });
    },
    async checkReadiness(): Promise<DatabaseReadiness> {
      return readiness;
    },
    async close(): Promise<void> {},
  };
}

export async function startTestServer(app: Express): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to resolve ephemeral server address");
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export type IntegrationTargetGuardInput = DatabaseTargetVerificationInput;

export function verifyIntegrationDatabaseTarget(input: IntegrationTargetGuardInput): void {
  assertSafeDatabaseTarget(input);
}
