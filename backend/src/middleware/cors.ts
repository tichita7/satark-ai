import cors, { type CorsOptions } from "cors";
import { env } from "../config/env";
import { AppError } from "./errorHandler";

export function createCorsMiddleware(allowedOrigins: readonly string[]) {
  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      // Allow non-browser clients (curl, health probes, server-to-server) without an Origin header
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(
        new AppError(`Origin ${origin} is not allowed by CORS policy`, 403, "CORS_FORBIDDEN"),
      );
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    exposedHeaders: [
      "X-Request-Id",
      "RateLimit-Limit",
      "RateLimit-Remaining",
      "RateLimit-Reset",
      "Retry-After",
    ],
    credentials: false,
    maxAge: 600,
  };

  return cors(corsOptions);
}

export const corsMiddleware = createCorsMiddleware(env.corsOrigins);
