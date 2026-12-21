import { Router, type RequestHandler } from "express";
import { createAnalyzeController } from "../controllers/analyze.controller";
import { createImageUploadMiddleware } from "../middleware/imageUpload";
import { validateRequest } from "../middleware/validate";
import {
  analyzeTextRequestSchema,
  analyzeUrlRequestSchema,
} from "../schemas/common.schemas";
import type { AnalysisOrchestrator } from "../services/analysisOrchestrator";

export interface AnalyzeRouterOptions {
  ocrMaxFileBytes?: number;
  uploadTimeoutMs?: number;
  optionalAuth?: RequestHandler;
}

export function createAnalyzeRouter(
  orchestrator: AnalysisOrchestrator,
  options: AnalyzeRouterOptions = {},
): Router {
  const router = Router();
  const controller = createAnalyzeController(orchestrator);
  const imageUpload = createImageUploadMiddleware(options.ocrMaxFileBytes ?? 10_485_760, {
    uploadTimeoutMs: options.uploadTimeoutMs,
  });
  const authMiddleware: RequestHandler =
    options.optionalAuth ?? ((_req, _res, next) => next());

  router.post(
    "/analyze/text",
    authMiddleware,
    validateRequest({ body: analyzeTextRequestSchema }),
    controller.analyzeText,
  );

  router.post(
    "/analyze/url",
    authMiddleware,
    validateRequest({ body: analyzeUrlRequestSchema }),
    controller.analyzeUrl,
  );

  router.post("/analyze/image", authMiddleware, imageUpload, controller.analyzeImage);

  return router;
}
