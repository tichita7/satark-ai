import { Router } from "express";
import { createAnalyzeController } from "../controllers/analyze.controller";
import { validateRequest } from "../middleware/validate";
import { analyzeTextRequestSchema } from "../schemas/common.schemas";
import type { AnalysisOrchestrator } from "../services/analysisOrchestrator";

export function createAnalyzeRouter(orchestrator: AnalysisOrchestrator): Router {
  const router = Router();
  const controller = createAnalyzeController(orchestrator);

  router.post(
    "/analyze/text",
    validateRequest({ body: analyzeTextRequestSchema }),
    controller.analyzeText,
  );

  return router;
}
