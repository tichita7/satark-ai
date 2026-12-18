import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "./errorHandler";

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
  skipPaths?: readonly string[];
  now?: () => number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimiterMiddleware extends RequestHandler {
  reset(): void;
  size(): number;
}

const DEFAULT_MAX_TRACKED_KEYS = 10_000;

export function createRateLimiter(options: RateLimiterOptions): RateLimiterMiddleware {
  const buckets = new Map<string, Bucket>();
  const skipSet = new Set(options.skipPaths ?? []);
  const maxTrackedKeys = Math.max(1, options.maxTrackedKeys ?? DEFAULT_MAX_TRACKED_KEYS);
  const getNow = options.now ?? (() => Date.now());

  function pruneIfNeeded(now: number): void {
    if (buckets.size < maxTrackedKeys) {
      return;
    }
    for (const [k, entry] of buckets.entries()) {
      if (now >= entry.resetAt) {
        buckets.delete(k);
      }
    }
    while (buckets.size >= maxTrackedKeys) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  const middleware = ((req: Request, res: Response, next: NextFunction): void => {
    if (skipSet.has(req.path)) {
      next();
      return;
    }

    const now = getNow();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    let bucket = buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      if (!bucket) {
        pruneIfNeeded(now);
      }
      bucket = {
        count: 0,
        resetAt: now + options.windowMs,
      };
      buckets.set(key, bucket);
    } else {
      // Refresh insertion order for LRU eviction under key pressure
      buckets.delete(key);
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, options.maxRequests - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader("RateLimit-Limit", String(options.maxRequests));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(resetSeconds));

    if (bucket.count > options.maxRequests) {
      res.setHeader("Retry-After", String(resetSeconds));
      next(
        new AppError(
          "Too many requests. Please wait before trying again.",
          429,
          "RATE_LIMIT_EXCEEDED",
        ),
      );
      return;
    }

    next();
  }) as RateLimiterMiddleware;

  middleware.reset = () => {
    buckets.clear();
  };

  middleware.size = () => buckets.size;

  return middleware;
}
