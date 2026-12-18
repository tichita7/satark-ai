import type { Response } from "express";

export interface ApiErrorBody {
  status: "error";
  requestId?: string;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiSuccessBody<T extends Record<string, unknown>> {
  status: "ok" | "ready";
  requestId?: string;
  data?: never;
}

export function sendSuccess<T extends Record<string, unknown>>(
  res: Response,
  statusCode: number,
  payload: T,
  requestId?: string,
): void {
  res.status(statusCode).json({
    ...payload,
    ...(requestId ? { requestId } : {}),
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  options?: { requestId?: string; details?: unknown; stack?: string },
): void {
  const body: ApiErrorBody & { stack?: string } = {
    status: "error",
    ...(options?.requestId ? { requestId: options.requestId } : {}),
    error: {
      code,
      message,
      ...(options?.details !== undefined ? { details: options.details } : {}),
    },
    ...(options?.stack ? { stack: options.stack } : {}),
  };

  res.status(statusCode).json(body);
}
