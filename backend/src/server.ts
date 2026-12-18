import http from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";

const app = createApp();
const server: http.Server = http.createServer(app);

server.listen(env.port, () => {
  console.log(
    `[satark-ai-backend] listening on http://localhost:${env.port} (${env.nodeEnv})`,
  );
});

const SHUTDOWN_TIMEOUT_MS = 10_000;
let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(`[satark-ai-backend] received ${signal}, shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error("[satark-ai-backend] graceful shutdown timed out, forcing exit");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  forceExitTimer.unref();

  server.close((err) => {
    clearTimeout(forceExitTimer);
    if (err) {
      console.error("[satark-ai-backend] error during server close:", err);
      process.exit(1);
    }
    console.log("[satark-ai-backend] server closed cleanly");
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
