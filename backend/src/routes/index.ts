import { Router } from "express";
import type { TokenVerifier } from "../auth/firebaseVerifier";
import type { AppConfig } from "../config/env";
import type { DatabaseClient } from "../db/pool";
import { createOptionalAuthMiddleware, createRequireAuthMiddleware } from "../middleware/auth";
import type { UserRepository } from "../repositories/userRepository";
import type { AnalysisOrchestrator } from "../services/analysisOrchestrator";
import { createAnalyzeRouter } from "./analyze.routes";
import { createAuthRouter } from "./auth.routes";
import { createHealthRouter } from "./health.routes";

export interface ApiRouterDeps {
  tokenVerifier?: TokenVerifier;
  userRepository?: UserRepository | null;
}

export function createApiRouter(
  db: DatabaseClient,
  config: Pick<AppConfig, "nodeEnv"> & { ocrMaxFileBytes?: number },
  orchestrator?: AnalysisOrchestrator,
  authDeps: ApiRouterDeps = {},
): Router {
  const apiRouter = Router();

  apiRouter.use(createHealthRouter(db, config));

  const optionalAuth = authDeps.tokenVerifier
    ? createOptionalAuthMiddleware(authDeps.tokenVerifier, authDeps.userRepository ?? null)
    : undefined;

  if (authDeps.tokenVerifier) {
    const requireAuth = createRequireAuthMiddleware(
      authDeps.tokenVerifier,
      authDeps.userRepository ?? null,
    );
    apiRouter.use(
      createAuthRouter(requireAuth, authDeps.userRepository ?? null, authDeps.tokenVerifier),
    );
  }

  if (orchestrator) {
    apiRouter.use(
      createAnalyzeRouter(orchestrator, {
        ocrMaxFileBytes: config.ocrMaxFileBytes,
        optionalAuth,
      }),
    );
  }

  return apiRouter;
}
