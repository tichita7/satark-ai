import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "./errorHandler";

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        next(
          new AppError("Invalid route parameters", 400, "VALIDATION_ERROR", {
            params: parsed.error.flatten().fieldErrors,
          }),
        );
        return;
      }
      req.params = parsed.data as Request["params"];
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        next(
          new AppError("Invalid query parameters", 400, "VALIDATION_ERROR", {
            query: parsed.error.flatten().fieldErrors,
          }),
        );
        return;
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        next(
          new AppError("Invalid request body", 400, "VALIDATION_ERROR", {
            body: parsed.error.flatten().fieldErrors,
          }),
        );
        return;
      }
      req.body = parsed.data;
    }

    next();
  };
}
