import { Router } from "express";
import type { AppConfig } from "../config/env";
import type { DatabaseClient } from "../db/pool";
import { createHealthRouter } from "./health.routes";

export function createApiRouter(
  db: DatabaseClient,
  config: Pick<AppConfig, "nodeEnv">,
): Router {
  const apiRouter = Router();

  apiRouter.use(createHealthRouter(db, config));

  return apiRouter;
}
