import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { UserAccountState } from "../repositories/userRepository";
import type { Logger } from "../utils/logger";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string;
      authAccount?: UserAccountState;
      authTimeSeconds?: number;
    }
  }
}

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

export function createRequestContextMiddleware(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incomingId = req.header("x-request-id");
    const requestId =
      incomingId && SAFE_REQUEST_ID_PATTERN.test(incomingId)
        ? incomingId
        : crypto.randomUUID();

    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);

    const startTime = process.hrtime.bigint();

    res.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
      logger.info("http_request", {
        requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
      });
    });

    next();
  };
}
