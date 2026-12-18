import express, { type Express } from "express";
import { env, type AppConfig } from "./config/env";
import { createDatabaseClient, type DatabaseClient } from "./db/pool";
import { createCorsMiddleware } from "./middleware/cors";
import { createErrorHandler, notFoundHandler } from "./middleware/errorHandler";
import { createRateLimiter, type RateLimiterMiddleware } from "./middleware/rateLimiter";
import { createRequestContextMiddleware } from "./middleware/requestContext";
import { createApiRouter } from "./routes";
import { createLogger, type Logger } from "./utils/logger";

export interface AppDependencies {
  config?: AppConfig;
  logger?: Logger;
  db?: DatabaseClient;
  rateLimiter?: RateLimiterMiddleware;
}

export function createApp(deps: AppDependencies = {}): {
  app: Express;
  db: DatabaseClient;
  logger: Logger;
  config: AppConfig;
} {
  const config = deps.config ?? env;
  const logger = deps.logger ?? createLogger(config.logLevel);
  const db = deps.db ?? createDatabaseClient(config, logger);
  const rateLimiter =
    deps.rateLimiter ??
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      maxRequests: config.rateLimitMaxRequests,
      skipPaths: ["/api/health"],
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

  app.use("/api", createApiRouter(db, config));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config, logger));

  return { app, db, logger, config };
}
