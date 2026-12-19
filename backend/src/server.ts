import http from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { createDatabaseClient } from "./db/pool";
import { createLogger } from "./utils/logger";

const logger = createLogger(env.logLevel);
const db = createDatabaseClient(env, logger);
const { app, shutdownResources } = createApp({ config: env, logger, db });

const server: http.Server = http.createServer(app);

server.listen(env.port, () => {
  logger.info("server_listening", {
    port: env.port,
    environment: env.nodeEnv,
    databaseConfigured: db.isConfigured,
    embeddingDimensions: env.embeddingDimensions,
  });
});

const SHUTDOWN_TIMEOUT_MS = 10_000;
let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info("shutdown_started", { signal });

  const forceExitTimer = setTimeout(() => {
    logger.error("shutdown_timeout_forced_exit", { signal });
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  forceExitTimer.unref();

  server.close(async (err) => {
    clearTimeout(forceExitTimer);
    if (err) {
      logger.error("http_server_close_error", { error: err });
      process.exit(1);
    }

    try {
      await shutdownResources();
      logger.info("shutdown_completed");
      process.exit(0);
    } catch (dbErr) {
      logger.error("shutdown_cleanup_error", { error: dbErr });
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
