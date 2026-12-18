import { Router } from "express";
import type { AppConfig } from "../config/env";
import { createHealthController } from "../controllers/health.controller";
import type { DatabaseClient } from "../db/pool";

export function createHealthRouter(
  db: DatabaseClient,
  config: Pick<AppConfig, "nodeEnv">,
): Router {
  const router = Router();
  const controller = createHealthController(db, config);

  router.get("/health", controller.getHealth);
  router.get("/ready", controller.getReady);

  return router;
}
