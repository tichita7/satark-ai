import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { TokenVerifier } from "../auth/firebaseVerifier";
import type { UserRepository } from "../repositories/userRepository";
import { AppError } from "./errorHandler";

function extractOptionalBearerToken(req: Request): string | null {
  const header = req.header("authorization");
  if (header === undefined) {
    return null;
  }

  const trimmed = header.trim();
  if (!trimmed) {
    throw new AppError(
      "Invalid Authorization header. Expected Bearer token.",
      401,
      "INVALID_AUTH_HEADER",
    );
  }

  const match = /^Bearer\s+(.+)$/i.exec(trimmed);
  if (!match || !match[1] || !match[1].trim()) {
    throw new AppError(
      "Invalid Authorization header format. Expected Bearer <token>.",
      401,
      "INVALID_AUTH_HEADER",
    );
  }

  return match[1].trim();
}

async function authenticateBearerToken(
  token: string,
  verifier: TokenVerifier,
  userRepository: UserRepository | null,
) {
  if (!verifier.isConfigured) {
    throw new AppError(
      "Authentication service is not configured on the server.",
      503,
      "AUTH_NOT_CONFIGURED",
    );
  }

  if (!userRepository) {
    throw new AppError(
      "User database storage is unavailable for authentication.",
      503,
      "DATABASE_UNAVAILABLE",
    );
  }

  const decoded = await verifier.verifyIdToken(token);
  const account = await userRepository.syncFirebaseUser(decoded);
  return { account, authTimeSeconds: decoded.authTime };
}

/**
 * Allows guest access when no Authorization header is supplied.
 * If an Authorization header IS supplied, validates it strictly and rejects invalid/expired tokens
 * rather than silently falling back to guest mode.
 */
export function createOptionalAuthMiddleware(
  verifier: TokenVerifier,
  userRepository: UserRepository | null,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractOptionalBearerToken(req);
      if (!token) {
        req.authAccount = undefined;
        next();
        return;
      }

      const authenticated = await authenticateBearerToken(token, verifier, userRepository);
      req.authAccount = authenticated.account;
      req.authTimeSeconds = authenticated.authTimeSeconds;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function createRequireAuthMiddleware(
  verifier: TokenVerifier,
  userRepository: UserRepository | null,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractOptionalBearerToken(req);
      if (!token) {
        throw new AppError(
          "Authentication required. Please sign in to continue.",
          401,
          "AUTH_REQUIRED",
        );
      }

      const authenticated = await authenticateBearerToken(token, verifier, userRepository);
      req.authAccount = authenticated.account;
      req.authTimeSeconds = authenticated.authTimeSeconds;
      next();
    } catch (err) {
      next(err);
    }
  };
}
