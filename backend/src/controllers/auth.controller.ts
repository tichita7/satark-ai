import type { NextFunction, Request, Response } from "express";
import type { TokenVerifier } from "../auth/firebaseVerifier";
import { AppError } from "../middleware/errorHandler";
import type { UserAccountState, UserRepository } from "../repositories/userRepository";
import type { UserPreferencesUpdateInput } from "../schemas/common.schemas";
import { sendSuccess } from "../utils/apiResponse";

const RECENT_AUTH_MAX_AGE_SECONDS = 300;

function serializeAccount(account: UserAccountState) {
  return {
    user: {
      id: account.user.id,
      firebaseUid: account.user.firebaseUid,
      email: account.user.email,
      displayName: account.user.displayName,
      emailVerified: account.user.emailVerified,
      authProvider: account.user.authProvider,
      authMethod: account.user.authMethod,
      preferredLanguage: account.user.preferredLanguage,
      createdAt: account.user.createdAt.toISOString(),
      lastLoginAt: account.user.lastLoginAt ? account.user.lastLoginAt.toISOString() : null,
    },
    preferences: {
      preferredTheme: account.preferences.preferredTheme,
      largerReadingText: account.preferences.largerReadingText,
      autoPlayVoice: account.preferences.autoPlayVoice,
      updatedAt: account.preferences.updatedAt.toISOString(),
    },
  };
}

export function createAuthController(
  userRepository: UserRepository | null,
  tokenVerifier?: TokenVerifier,
) {
  return {
    async syncSession(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        if (!req.authAccount) {
          throw new AppError("Authentication required.", 401, "AUTH_REQUIRED");
        }
        sendSuccess(
          res,
          200,
          {
            status: "ok",
            ...serializeAccount(req.authAccount),
          },
          req.requestId,
        );
      } catch (err) {
        next(err);
      }
    },

    async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        if (!req.authAccount) {
          throw new AppError("Authentication required.", 401, "AUTH_REQUIRED");
        }
        sendSuccess(
          res,
          200,
          {
            status: "ok",
            ...serializeAccount(req.authAccount),
          },
          req.requestId,
        );
      } catch (err) {
        next(err);
      }
    },

    async updatePreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        if (!req.authAccount) {
          throw new AppError("Authentication required.", 401, "AUTH_REQUIRED");
        }
        if (!userRepository) {
          throw new AppError(
            "User database storage is unavailable.",
            503,
            "DATABASE_UNAVAILABLE",
          );
        }

        const input = req.body as UserPreferencesUpdateInput;
        const updated = await userRepository.updatePreferences(req.authAccount.user.id, input);
        req.authAccount = updated;

        sendSuccess(
          res,
          200,
          {
            status: "ok",
            ...serializeAccount(updated),
          },
          req.requestId,
        );
      } catch (err) {
        next(err);
      }
    },

    async deleteMe(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        if (!req.authAccount) {
          throw new AppError("Authentication required.", 401, "AUTH_REQUIRED");
        }
        if (!userRepository) {
          throw new AppError(
            "User database storage is unavailable.",
            503,
            "DATABASE_UNAVAILABLE",
          );
        }

        const nowSeconds = Math.floor(Date.now() / 1000);
        const authTime = req.authTimeSeconds;
        if (!authTime || nowSeconds - authTime > RECENT_AUTH_MAX_AGE_SECONDS) {
          throw new AppError(
            "For your security, please re-authenticate recently before deleting your account.",
            403,
            "REQUIRES_RECENT_AUTH",
          );
        }

        const firebaseUid = req.authAccount.user.firebaseUid;
        let firebaseDeleted = false;

        const deleted = await userRepository.deleteUser(req.authAccount.user.id, async () => {
          if (tokenVerifier?.deleteFirebaseUser && firebaseUid) {
            await tokenVerifier.deleteFirebaseUser(firebaseUid);
            firebaseDeleted = true;
          }
        });

        if (!deleted) {
          throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
        }

        sendSuccess(
          res,
          200,
          {
            status: "ok",
            deleted: {
              database: true,
              firebase: firebaseDeleted,
            },
          },
          req.requestId,
        );
      } catch (err) {
        next(err);
      }
    },
  };
}
