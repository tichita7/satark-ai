import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middleware/errorHandler";
import type {
  AnalyzeTextRequestInput,
  AnalyzeUrlRequestInput,
} from "../schemas/common.schemas";
import type { AnalysisOrchestrator } from "../services/analysisOrchestrator";
import { sendSuccess } from "../utils/apiResponse";

async function executeControllerRequest(
  req: Request,
  res: Response,
  next: NextFunction,
  handler: (requestId: string, signal: AbortSignal) => Promise<unknown>,
): Promise<void> {
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableFinished) {
      controller.abort();
    }
  };
  res.on("close", onClose);

  try {
    const requestId = req.requestId || crypto.randomUUID();
    const analysis = await handler(requestId, controller.signal);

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
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err.code === "ANALYSIS_BUSY" || err.code === "OCR_BUSY")
    ) {
      res.setHeader("Retry-After", "5");
    }
    next(err);
  } finally {
    res.off("close", onClose);
  }
}

export function createAnalyzeController(orchestrator: AnalysisOrchestrator) {
  return {
    async analyzeText(req: Request, res: Response, next: NextFunction): Promise<void> {
      const body = req.body as AnalyzeTextRequestInput;
      await executeControllerRequest(req, res, next, (requestId, signal) =>
        orchestrator.analyzeText({
          requestId,
          textContent: body.textContent,
          resultLanguage: body.resultLanguage,
          userId: req.authAccount?.user.id ?? null,
          signal,
        }),
      );
    },

    async analyzeUrl(req: Request, res: Response, next: NextFunction): Promise<void> {
      const body = req.body as AnalyzeUrlRequestInput;
      await executeControllerRequest(req, res, next, (requestId, signal) =>
        orchestrator.analyzeUrl({
          requestId,
          url: body.url,
          resultLanguage: body.resultLanguage,
          userId: req.authAccount?.user.id ?? null,
          signal,
        }),
      );
    },

    async analyzeImage(req: Request, res: Response, next: NextFunction): Promise<void> {
      const uploaded = req.uploadedScreenshot;
      if (!uploaded) {
        return next(
          new AppError(
            "Missing uploaded screenshot in multipart request.",
            400,
            "MISSING_IMAGE_FILE",
          ),
        );
      }

      const resultLanguage = req.uploadResultLanguage ?? "en";
      await executeControllerRequest(req, res, next, (requestId, signal) =>
        orchestrator.analyzeImage({
          requestId,
          imageBuffer: uploaded.buffer,
          declaredMimeType: uploaded.mimeType,
          resultLanguage,
          userId: req.authAccount?.user.id ?? null,
          signal,
        }),
      );
    },
  };
}
