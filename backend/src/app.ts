import express, { type Express } from "express";
import { GeminiEmbeddingProvider } from "./ai/geminiEmbeddingProvider";
import { GroqLlmProvider } from "./ai/groqLlmProvider";
import { NotConfiguredLlmProvider, type LlmProvider } from "./ai/llmProvider";
import { createTokenVerifier, type TokenVerifier } from "./auth/firebaseVerifier";
import { env, type AppConfig } from "./config/env";
import { createDatabaseClient, type DatabaseClient } from "./db/pool";
import { createCorsMiddleware } from "./middleware/cors";
import { createErrorHandler, notFoundHandler } from "./middleware/errorHandler";
import { createRateLimiter, type RateLimiterMiddleware } from "./middleware/rateLimiter";
import { createRequestContextMiddleware } from "./middleware/requestContext";
import { TesseractOcrEngine, type OcrEngine } from "./ocr/ocrService";
import { PostgresAdvisoryRepository } from "./repositories/advisoryRepository";
import { PostgresAnalysisMetadataRepository } from "./repositories/analysisMetadataRepository";
import { PostgresUserRepository, type UserRepository } from "./repositories/userRepository";
import { PostgresHybridKnowledgeRetriever } from "./retrieval/hybridRetriever";
import type { KnowledgeRetriever } from "./retrieval/knowledgeRetriever";
import { createApiRouter } from "./routes";
import {
  DefaultAnalysisOrchestrator,
  type AnalysisOrchestrator,
} from "./services/analysisOrchestrator";
import { createLogger, type Logger } from "./utils/logger";

export interface AppDependencies {
  config?: AppConfig;
  logger?: Logger;
  db?: DatabaseClient;
  rateLimiter?: RateLimiterMiddleware;
  retriever?: KnowledgeRetriever;
  llmProvider?: LlmProvider | null;
  ocrEngine?: OcrEngine | null;
  orchestrator?: AnalysisOrchestrator;
  tokenVerifier?: TokenVerifier;
  userRepository?: UserRepository | null;
}

export function createApp(deps: AppDependencies = {}): {
  app: Express;
  db: DatabaseClient;
  logger: Logger;
  config: AppConfig;
  shutdownResources: () => Promise<void>;
} {
  const config = deps.config ?? env;
  const logger = deps.logger ?? createLogger(config.logLevel);
  const ownsDb = deps.db === undefined;
  const db = deps.db ?? createDatabaseClient(config, logger);
  const rateLimiter =
    deps.rateLimiter ??
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      maxRequests: config.rateLimitMaxRequests,
      skipPaths: ["/api/health"],
    });

  const embeddingProvider = config.geminiApiKey
    ? new GeminiEmbeddingProvider({
        apiKey: config.geminiApiKey,
        modelName: config.geminiEmbeddingModel,
        dimensions: config.embeddingDimensions,
        timeoutMs: config.geminiEmbeddingTimeoutMs,
        maxRetries: config.geminiEmbeddingMaxRetries,
        minIntervalMs: config.geminiEmbeddingMinIntervalMs,
        maxRequestsPerDay: config.geminiEmbeddingMaxRpd,
        logger,
      })
    : null;

  const advisoryRepo = new PostgresAdvisoryRepository(db);
  const retriever =
    deps.retriever ?? new PostgresHybridKnowledgeRetriever(advisoryRepo, embeddingProvider, logger);

  const llmProvider: LlmProvider =
    deps.llmProvider !== undefined
      ? (deps.llmProvider ?? new NotConfiguredLlmProvider())
      : config.groqApiKey
        ? new GroqLlmProvider({
            apiKey: config.groqApiKey,
            model: config.groqModel,
            baseUrl: config.groqBaseUrl,
            timeoutMs: config.groqTimeoutMs,
            maxRetries: config.groqMaxRetries,
            maxRequestsPerDay: config.groqMaxRpd,
            logger,
          })
        : new NotConfiguredLlmProvider();

  const ownsOcrEngine = deps.ocrEngine === undefined;
  const ocrEngine: OcrEngine | null =
    deps.ocrEngine !== undefined
      ? deps.ocrEngine
      : new TesseractOcrEngine({
          maxFileBytes: config.ocrMaxFileBytes,
          maxInputPixels: config.ocrMaxInputPixels,
          timeoutMs: config.ocrTimeoutMs,
          maxWorkers: config.ocrMaxWorkers,
          minConfidence: config.ocrMinConfidence,
          logger,
        });

  const metadataRepo = db.isConfigured ? new PostgresAnalysisMetadataRepository(db) : null;
  const userRepository: UserRepository | null =
    deps.userRepository !== undefined
      ? deps.userRepository
      : db.isConfigured
        ? new PostgresUserRepository(db)
        : null;
  const ownsTokenVerifier = deps.tokenVerifier === undefined;
  const tokenVerifier = deps.tokenVerifier ?? createTokenVerifier(config, logger);
  const orchestrator =
    deps.orchestrator ??
    new DefaultAnalysisOrchestrator(retriever, llmProvider, metadataRepo, {
      maxConcurrent: config.groqMaxConcurrent,
      overallTimeoutMs: config.analysisTimeoutMs,
      logger,
      persistMetadata: db.isConfigured,
      ocrEngine,
    });

  const app = express();

  app.disable("x-powered-by");
  if (config.trustProxy) {
    app.set("trust proxy", 1);
  }

  app.use(createRequestContextMiddleware(logger));
  app.use(createCorsMiddleware(config.corsOrigins));
  app.use(rateLimiter);
  app.use(express.json({ limit: config.requestBodyLimit }));
  app.use(express.urlencoded({ extended: false, limit: config.requestBodyLimit }));

  app.use("/api", createApiRouter(db, config, orchestrator, { tokenVerifier, userRepository }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config, logger));

  const shutdownResources = async (): Promise<void> => {
    if (ownsTokenVerifier) {
      await tokenVerifier.close?.();
    }
    if (ownsOcrEngine) {
      await ocrEngine?.shutdown();
    }
    if (ownsDb) {
      await db.close();
    }
  };

  return { app, db, logger, config, shutdownResources };
}
