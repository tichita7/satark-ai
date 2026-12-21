import { Router, type RequestHandler } from "express";
import type { TokenVerifier } from "../auth/firebaseVerifier";
import { createAuthController } from "../controllers/auth.controller";
import { validateRequest } from "../middleware/validate";
import type { UserRepository } from "../repositories/userRepository";
import { userPreferencesUpdateSchema } from "../schemas/common.schemas";

export function createAuthRouter(
  requireAuth: RequestHandler,
  userRepository: UserRepository | null,
  tokenVerifier?: TokenVerifier,
): Router {
  const router = Router();
  const controller = createAuthController(userRepository, tokenVerifier);

  router.post("/auth/session", requireAuth, controller.syncSession);
  router.get("/auth/me", requireAuth, controller.getMe);
  router.patch(
    "/auth/preferences",
    requireAuth,
    validateRequest({ body: userPreferencesUpdateSchema }),
    controller.updatePreferences,
  );
  router.delete("/auth/me", requireAuth, controller.deleteMe);

  return router;
}
