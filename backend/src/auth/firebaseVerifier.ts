import crypto from "node:crypto";
import { cert, deleteApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth, type DecodedIdToken } from "firebase-admin/auth";
import { AppError } from "../middleware/errorHandler";
import type { Logger } from "../utils/logger";

export type AuthMethod = "password" | "google.com" | "unknown";

export interface DecodedAuthToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  authMethod: AuthMethod;
  authTime?: number;
}

export interface TokenVerifier {
  readonly isConfigured: boolean;
  verifyIdToken(idToken: string): Promise<DecodedAuthToken>;
  deleteFirebaseUser?(uid: string): Promise<void>;
  close?(): Promise<void>;
}

export function isFirebaseAdminConfigured(config: {
  firebaseProjectId?: string;
  firebaseClientEmail?: string;
  firebasePrivateKey?: string;
}): boolean {
  return Boolean(
    config.firebaseProjectId &&
      config.firebaseClientEmail &&
      config.firebasePrivateKey,
  );
}

function mapAuthMethod(signInProvider: unknown): AuthMethod {
  if (signInProvider === "password") {
    return "password";
  }
  if (signInProvider === "google.com") {
    return "google.com";
  }
  return "unknown";
}

function mapFirebaseAuthError(err: unknown): AppError {
  const code =
    err && typeof err === "object" && "code" in err && typeof err.code === "string"
      ? err.code
      : "";

  if (code === "auth/id-token-expired") {
    return new AppError("Your authentication session has expired. Please sign in again.", 401, "TOKEN_EXPIRED");
  }
  if (code === "auth/id-token-revoked") {
    return new AppError("Your authentication session was revoked. Please sign in again.", 401, "TOKEN_REVOKED");
  }
  if (code === "auth/user-disabled") {
    return new AppError("This user account has been disabled.", 403, "ACCOUNT_DISABLED");
  }
  if (code === "auth/user-not-found") {
    return new AppError("User authentication account no longer exists.", 401, "INVALID_AUTH_TOKEN");
  }
  if (
    code === "auth/argument-error" ||
    code === "auth/invalid-id-token" ||
    code.startsWith("auth/")
  ) {
    return new AppError("Invalid authentication token.", 401, "INVALID_AUTH_TOKEN");
  }

  return new AppError("Failed to verify authentication token.", 401, "INVALID_AUTH_TOKEN");
}

export class NotConfiguredTokenVerifier implements TokenVerifier {
  readonly isConfigured = false;

  async verifyIdToken(): Promise<DecodedAuthToken> {
    throw new AppError(
      "Authentication is not configured on the backend server yet.",
      503,
      "AUTH_NOT_CONFIGURED",
    );
  }
}

export interface FirebaseAdminVerifierConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  logger?: Logger;
}

export class FirebaseAdminTokenVerifier implements TokenVerifier {
  readonly isConfigured = true;
  private readonly app: App;
  private readonly auth: Auth;
  private readonly logger?: Logger;

  constructor(config: FirebaseAdminVerifierConfig) {
    this.logger = config.logger;
    const appName = `satark-auth-${crypto.createHash("sha256").update(config.projectId).digest("hex").slice(0, 12)}-${crypto.randomUUID().slice(0, 8)}`;
    const existing = getApps().find((candidate) => candidate.name === appName);
    this.app =
      existing ??
      initializeApp(
        {
          credential: cert({
            projectId: config.projectId,
            clientEmail: config.clientEmail,
            privateKey: config.privateKey,
          }),
          projectId: config.projectId,
        },
        appName,
      );
    this.auth = getAuth(this.app);
  }

  async verifyIdToken(idToken: string): Promise<DecodedAuthToken> {
    const trimmed = idToken.trim();
    if (!trimmed || trimmed.length > 8192) {
      throw new AppError("Invalid authentication token.", 401, "INVALID_AUTH_TOKEN");
    }

    let decoded: DecodedIdToken;
    try {
      decoded = await this.auth.verifyIdToken(trimmed, true);
    } catch (err) {
      this.logger?.warn("firebase_token_verification_failed", {
        code:
          err && typeof err === "object" && "code" in err && typeof err.code === "string"
            ? err.code
            : "unknown",
      });
      throw mapFirebaseAuthError(err);
    }

    const email = typeof decoded.email === "string" ? decoded.email.trim().toLowerCase() : "";
    if (!decoded.uid || !email) {
      throw new AppError(
        "Authenticated token is missing required user email identity.",
        401,
        "INVALID_AUTH_TOKEN",
      );
    }

    const signInProvider = decoded.firebase?.sign_in_provider;
    const displayName =
      typeof decoded.name === "string" && decoded.name.trim().length > 0
        ? decoded.name.trim().slice(0, 80)
        : null;

    return {
      uid: decoded.uid,
      email,
      emailVerified: Boolean(decoded.email_verified),
      displayName,
      authMethod: mapAuthMethod(signInProvider),
      authTime: typeof decoded.auth_time === "number" ? decoded.auth_time : undefined,
    };
  }

  async deleteFirebaseUser(uid: string): Promise<void> {
    try {
      await this.auth.deleteUser(uid);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err && typeof err.code === "string"
          ? err.code
          : "";
      if (code === "auth/user-not-found") {
        return;
      }
      this.logger?.warn("firebase_user_delete_failed", {
        code: code || "unknown",
      });
      throw new AppError(
        "Failed to delete Firebase authentication identity. Database deletion has been rolled back safely.",
        502,
        "FIREBASE_DELETE_FAILED",
      );
    }
  }

  async close(): Promise<void> {
    await deleteApp(this.app).catch(() => undefined);
  }
}

export function createTokenVerifier(
  config: {
    firebaseProjectId?: string;
    firebaseClientEmail?: string;
    firebasePrivateKey?: string;
  },
  logger?: Logger,
): TokenVerifier {
  if (!isFirebaseAdminConfigured(config)) {
    return new NotConfiguredTokenVerifier();
  }

  return new FirebaseAdminTokenVerifier({
    projectId: config.firebaseProjectId!,
    clientEmail: config.firebaseClientEmail!,
    privateKey: config.firebasePrivateKey!,
    logger,
  });
}
