import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = "INTERNAL_ERROR") {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, "NOT_FOUND"));
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const isAppError = err instanceof AppError;
  const isCorsError = err.message.includes("CORS policy");

  const statusCode = isAppError ? err.statusCode : isCorsError ? 403 : 500;
  const code = isAppError ? err.code : isCorsError ? "CORS_FORBIDDEN" : "INTERNAL_ERROR";

  const payload: Record<string, unknown> = {
    status: "error",
    error: {
      code,
      message: statusCode >= 500 && env.nodeEnv === "production"
        ? "An unexpected internal error occurred."
        : err.message,
    },
  };

  if (env.nodeEnv === "development" && statusCode >= 500) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}
