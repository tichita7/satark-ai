import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { AnalyzeTextRequestInput } from "../schemas/common.schemas";
import type { AnalysisOrchestrator } from "../services/analysisOrchestrator";
import { sendSuccess } from "../utils/apiResponse";

export function createAnalyzeController(orchestrator: AnalysisOrchestrator) {
  return {
    async analyzeText(req: Request, res: Response, next: NextFunction): Promise<void> {
      const controller = new AbortController();
      const onClose = () => {
        if (!res.writableFinished) {
          controller.abort();
        }
      };
      res.on("close", onClose);

      try {
        const body = req.body as AnalyzeTextRequestInput;
        const requestId = req.requestId || crypto.randomUUID();
        const analysis = await orchestrator.analyzeText({
          requestId,
          textContent: body.textContent,
          resultLanguage: body.resultLanguage,
          signal: controller.signal,
        });

        if (!res.writableEnded) {
          sendSuccess(
            res,
            200,
            {
              status: "ok",
              analysis,
            },
            requestId,
          );
        }
      } catch (err) {
        if (err && typeof err === "object" && "code" in err && err.code === "ANALYSIS_BUSY") {
          res.setHeader("Retry-After", "5");
        }
        next(err);
      } finally {
        res.off("close", onClose);
      }
    },
  };
}
