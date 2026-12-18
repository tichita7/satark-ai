import type { NextFunction, Request, Response } from "express";
import type { AppConfig } from "../config/env";
import { env } from "../config/env";
import { sendError } from "../utils/apiResponse";
import { createLogger, type Logger } from "../utils/logger";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, code = "INTERNAL_ERROR", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.path}`, 404, "NOT_FOUND"));
}

interface HttpBodyParserError extends Error {
  status?: number;
  type?: string;
}

export function createErrorHandler(config: Pick<AppConfig, "nodeEnv">, logger: Logger) {
  return (err: Error, req: Request, res: Response, _next: NextFunction): void => {
    const parserErr = err as HttpBodyParserError;

    let statusCode = 500;
    let code = "INTERNAL_ERROR";
    let message = err.message;
    let details: unknown;

    if (err instanceof AppError) {
      statusCode = err.statusCode;
      code = err.code;
      details = err.details;
    } else if (parserErr.type === "entity.too.large" || parserErr.status === 413) {
      statusCode = 413;
      code = "PAYLOAD_TOO_LARGE";
      message = "Request payload exceeds the maximum allowed size.";
    } else if (parserErr instanceof SyntaxError && parserErr.status === 400) {
      statusCode = 400;
      code = "INVALID_JSON";
      message = "Malformed JSON request body.";
    } else if (err.message.includes("CORS policy")) {
      statusCode = 403;
      code = "CORS_FORBIDDEN";
    }

    if (statusCode >= 500) {
      logger.error("unhandled_server_error", {
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        statusCode,
        error: err,
      });
    }

    const safeMessage =
      statusCode >= 500 && config.nodeEnv === "production"
        ? "An unexpected internal error occurred."
        : message;

    sendError(res, statusCode, code, safeMessage, {
      requestId: req.requestId,
      details,
      stack: config.nodeEnv === "development" && statusCode >= 500 ? err.stack : undefined,
    });
  };
}

export const errorHandler = createErrorHandler(env, createLogger(env.logLevel));
