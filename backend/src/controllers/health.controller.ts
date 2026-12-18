import type { NextFunction, Request, Response } from "express";
import type { AppConfig } from "../config/env";
import type { DatabaseClient } from "../db/pool";
import { getLivenessStatus, getReadinessStatus } from "../services/healthService";
import { sendSuccess } from "../utils/apiResponse";

export function createHealthController(db: DatabaseClient, config: Pick<AppConfig, "nodeEnv">) {
  return {
    getHealth(req: Request, res: Response): void {
      const payload = getLivenessStatus(config);
      sendSuccess(res, 200, { ...payload }, req.requestId);
    },

    async getReady(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const { httpStatus, payload } = await getReadinessStatus(db, config);
        res.status(httpStatus).json({
          ...payload,
          ...(req.requestId ? { requestId: req.requestId } : {}),
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
