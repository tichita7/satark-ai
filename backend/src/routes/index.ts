import { Router } from "express";
import type { AppConfig } from "../config/env";
import type { DatabaseClient } from "../db/pool";
import type { AnalysisOrchestrator } from "../services/analysisOrchestrator";
import { createAnalyzeRouter } from "./analyze.routes";
import { createHealthRouter } from "./health.routes";

export function createApiRouter(
  db: DatabaseClient,
  config: Pick<AppConfig, "nodeEnv"> & { ocrMaxFileBytes?: number },
  orchestrator?: AnalysisOrchestrator,
): Router {
  const apiRouter = Router();

  apiRouter.use(createHealthRouter(db, config));
  if (orchestrator) {
    apiRouter.use(
      createAnalyzeRouter(orchestrator, {
        ocrMaxFileBytes: config.ocrMaxFileBytes,
      }),
    );
  }

  return apiRouter;
}
