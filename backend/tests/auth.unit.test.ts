import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApp } from "../src/app";
import {
  isFirebaseAdminConfigured,
  NotConfiguredTokenVerifier,
  type DecodedAuthToken,
  type TokenVerifier,
} from "../src/auth/firebaseVerifier";
import { parseEnv } from "../src/config/env";
import { AppError } from "../src/middleware/errorHandler";
import type { AnalysisMetadataRepository } from "../src/repositories/analysisMetadataRepository";
import type { UserAccountState, UserRepository } from "../src/repositories/userRepository";
import type { KnowledgeRetriever } from "../src/retrieval/knowledgeRetriever";
import type { AnalysisMetadataCreateInput, UserPreferencesUpdateInput } from "../src/schemas/common.schemas";
import { DefaultAnalysisOrchestrator } from "../src/services/analysisOrchestrator";
import { createLogger } from "../src/utils/logger";
import {
  createMockDatabaseClient,
  createSilentLogger,
  createTestConfig,
  startTestServer,
} from "./helpers";

function createFakeUserRepository(): {
  repo: UserRepository;
  deletedIds: string[];
} {
  const usersByUid = new Map<string, UserAccountState>();
  const deletedIds: string[] = [];

  const repo: UserRepository = {
    async syncFirebaseUser(token: DecodedAuthToken): Promise<UserAccountState> {
      const existing = usersByUid.get(token.uid);
      if (existing) {
        existing.user.email = token.email;
        existing.user.emailVerified = token.emailVerified;
        existing.user.lastLoginAt = new Date();
        return existing;
      }

      const created: UserAccountState = {
        user: {
          id: `00000000-0000-4000-8000-${String(usersByUid.size + 1).padStart(12, "0")}`,
          firebaseUid: token.uid,
          email: token.email,
          displayName: token.displayName,
          emailVerified: token.emailVerified,
          authProvider: "firebase",
          authMethod: token.authMethod,
          preferredLanguage: "en",
          createdAt: new Date("2026-12-19T00:00:00Z"),
          lastLoginAt: new Date("2026-12-19T00:00:00Z"),
        },
        preferences: {
          preferredTheme: "light",
          largerReadingText: false,
          autoPlayVoice: false,
          updatedAt: new Date("2026-12-19T00:00:00Z"),
        },
      };
      usersByUid.set(token.uid, created);
      return created;
    },

    async getUserById(userId: string): Promise<UserAccountState | null> {
      for (const account of usersByUid.values()) {
        if (account.user.id === userId) {
          return account;
        }
      }
      return null;
    },

    async updatePreferences(
      userId: string,
      input: UserPreferencesUpdateInput,
    ): Promise<UserAccountState> {
      for (const account of usersByUid.values()) {
        if (account.user.id === userId) {
          if (input.preferredLanguage !== undefined) {
            account.user.preferredLanguage = input.preferredLanguage;
          }
          if (input.displayName !== undefined) {
            account.user.displayName = input.displayName;
          }
          if (input.preferredTheme !== undefined) {
            account.preferences.preferredTheme = input.preferredTheme;
          }
          if (input.largerReadingText !== undefined) {
            account.preferences.largerReadingText = input.largerReadingText;
          }
          if (input.autoPlayVoice !== undefined) {
            account.preferences.autoPlayVoice = input.autoPlayVoice;
          }
          account.preferences.updatedAt = new Date();
          return account;
        }
      }
      throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
    },

    async deleteUser(userId: string, beforeCommit?: () => Promise<void>): Promise<boolean> {
      for (const [uid, account] of usersByUid.entries()) {
        if (account.user.id === userId) {
          if (beforeCommit) {
            await beforeCommit();
          }
          usersByUid.delete(uid);
          deletedIds.push(userId);
          return true;
        }
      }
      return false;
    },
  };

  return { repo, deletedIds };
}

function createFakeTokenVerifier(options?: {
  failFirebaseDelete?: boolean;
  deletedFirebaseUids?: string[];
}): TokenVerifier {
  const deletedFirebaseUids = options?.deletedFirebaseUids ?? [];
  return {
    isConfigured: true,
    async verifyIdToken(idToken: string): Promise<DecodedAuthToken> {
      if (idToken === "valid-google-token") {
        return {
          uid: "fb-uid-google-1",
          email: "ananya.sharma@example.in",
          emailVerified: true,
          displayName: "Ananya Sharma",
          authMethod: "google.com",
          authTime: Math.floor(Date.now() / 1000) - 30,
        };
      }
      if (idToken === "stale-auth-token") {
        return {
          uid: "fb-uid-google-1",
          email: "ananya.sharma@example.in",
          emailVerified: true,
          displayName: "Ananya Sharma",
          authMethod: "google.com",
          authTime: Math.floor(Date.now() / 1000) - 3600,
        };
      }
      if (idToken === "revoked-token") {
        throw new AppError(
          "Your authentication session was revoked. Please sign in again.",
          401,
          "TOKEN_REVOKED",
        );
      }
      if (idToken === "expired-token") {
        throw new AppError(
          "Your authentication session has expired. Please sign in again.",
          401,
          "TOKEN_EXPIRED",
        );
      }
      throw new AppError("Invalid authentication token.", 401, "INVALID_AUTH_TOKEN");
    },
    async deleteFirebaseUser(uid: string): Promise<void> {
      if (options?.failFirebaseDelete) {
        throw new AppError(
          "Failed to delete Firebase authentication identity. Database deletion has been rolled back safely.",
          502,
          "FIREBASE_DELETE_FAILED",
        );
      }
      deletedFirebaseUids.push(uid);
    },
  };
}

const emptyRetriever: KnowledgeRetriever = {
  async retrieve() {
    return {
      mode: "keyword_fallback_empty",
      candidates: [],
      insufficientEvidence: true,
    };
  },
};

describe("Phase 5 Backend Authentication & User Preferences", () => {
  it("parses Firebase env vars and normalizes escaped newlines cleanly", () => {
    const cfg = parseEnv({
      NODE_ENV: "test",
      CORS_ORIGIN: "http://localhost:3000",
      FIREBASE_PROJECT_ID: "satark-ai-test",
      FIREBASE_CLIENT_EMAIL: "firebase-adminsdk@satark-ai-test.iam.gserviceaccount.com",
      FIREBASE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
    });

    assert.equal(isFirebaseAdminConfigured(cfg), true);
    assert.ok(cfg.firebasePrivateKey?.includes("\nABC\n"));
  });

  it("rejects unauthenticated requests to /api/auth/me and invalid Authorization headers everywhere", async () => {
    const { repo } = createFakeUserRepository();
    const verifier = createFakeTokenVerifier();
    const orchestrator = new DefaultAnalysisOrchestrator(emptyRetriever, null, null, {
      persistMetadata: false,
      logger: createSilentLogger(),
    });

    const { app } = createApp({
      config: createTestConfig({ rateLimitMaxRequests: 50 }),
      logger: createSilentLogger(),
      db: createMockDatabaseClient({ configured: true, connected: true, latencyMs: 1 }),
      retriever: emptyRetriever,
      llmProvider: null,
      ocrEngine: null,
      orchestrator,
      tokenVerifier: verifier,
      userRepository: repo,
    });

    const server = await startTestServer(app);
    try {
      const meUnauth = await fetch(`${server.baseUrl}/api/auth/me`);
      assert.equal(meUnauth.status, 401);
      const meUnauthBody = (await meUnauth.json()) as { error: { code: string } };
      assert.equal(meUnauthBody.error.code, "AUTH_REQUIRED");

      // Invalid header format must fail with 401 even on guest-capable /api/analyze/text
      const badHeaderRes = await fetch(`${server.baseUrl}/api/analyze/text`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Basic dXNlcjpwYXNz",
        },
        body: JSON.stringify({
          textContent: "Dear customer your bank KYC is expired urgent",
          resultLanguage: "en",
        }),
      });
      assert.equal(badHeaderRes.status, 401);
      const badHeaderBody = (await badHeaderRes.json()) as { error: { code: string } };
      assert.equal(badHeaderBody.error.code, "INVALID_AUTH_HEADER");

      // Expired / forged bearer token must be rejected cleanly and NEVER downgraded to guest
      const expiredAnalyze = await fetch(`${server.baseUrl}/api/analyze/text`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer expired-token",
        },
        body: JSON.stringify({
          textContent: "Dear customer your bank KYC is expired urgent",
          resultLanguage: "en",
        }),
      });
      assert.equal(expiredAnalyze.status, 401);
      const expiredBody = (await expiredAnalyze.json()) as { error: { code: string } };
      assert.equal(expiredBody.error.code, "TOKEN_EXPIRED");
    } finally {
      await server.close();
    }
  });

  it("returns 503 AUTH_NOT_CONFIGURED on auth routes or supplied bearer token when Firebase Admin is unconfigured", async () => {
    const { repo } = createFakeUserRepository();
    const orchestrator = new DefaultAnalysisOrchestrator(emptyRetriever, null, null, {
      persistMetadata: false,
      logger: createSilentLogger(),
    });

    const { app } = createApp({
      config: createTestConfig({ rateLimitMaxRequests: 50 }),
      logger: createSilentLogger(),
      db: createMockDatabaseClient({ configured: true, connected: true, latencyMs: 1 }),
      retriever: emptyRetriever,
      llmProvider: null,
      ocrEngine: null,
      orchestrator,
      tokenVerifier: new NotConfiguredTokenVerifier(),
      userRepository: repo,
    });

    const server = await startTestServer(app);
    try {
      const sessionRes = await fetch(`${server.baseUrl}/api/auth/session`, {
        method: "POST",
        headers: {
          Authorization: "Bearer some-token",
        },
      });
      assert.equal(sessionRes.status, 503);
      const sessionBody = (await sessionRes.json()) as { error: { code: string } };
      assert.equal(sessionBody.error.code, "AUTH_NOT_CONFIGURED");

      // Guest analysis without Authorization header still succeeds normally
      const guestRes = await fetch(`${server.baseUrl}/api/analyze/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          textContent: "Urgent bank KYC expired enter OTP pin now or account blocked",
          resultLanguage: "en",
        }),
      });
      assert.equal(guestRes.status, 200);
    } finally {
      await server.close();
    }
  });

  it("syncs Firebase user sessions, updates preferences, links metadata without trusting spoofed userId, and deletes account", async () => {
    const { repo, deletedIds } = createFakeUserRepository();
    const recordedMetadata: AnalysisMetadataCreateInput[] = [];
    const metadataRepo: AnalysisMetadataRepository = {
      async record(input) {
        recordedMetadata.push(input);
        return { id: `meta-${recordedMetadata.length}` };
      },
    };

    const orchestrator = new DefaultAnalysisOrchestrator(emptyRetriever, null, metadataRepo, {
      persistMetadata: true,
      logger: createSilentLogger(),
    });

    const logs: string[] = [];
    const logger = createLogger("info", (line) => logs.push(line), (line) => logs.push(line));
    const deletedFirebaseUids: string[] = [];

    const { app } = createApp({
      config: createTestConfig({ rateLimitMaxRequests: 50 }),
      logger,
      db: createMockDatabaseClient({ configured: true, connected: true, latencyMs: 1 }),
      retriever: emptyRetriever,
      llmProvider: null,
      ocrEngine: null,
      orchestrator,
      tokenVerifier: createFakeTokenVerifier({ deletedFirebaseUids }),
      userRepository: repo,
    });

    const server = await startTestServer(app);
    try {
      // 1. Sync Firebase session
      const sessionRes = await fetch(`${server.baseUrl}/api/auth/session`, {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-google-token",
        },
      });
      assert.equal(sessionRes.status, 200);
      const sessionBody = (await sessionRes.json()) as {
        user: { id: string; email: string; authMethod: string; preferredLanguage: string };
        preferences: { preferredTheme: string; largerReadingText: boolean };
      };
      assert.equal(sessionBody.user.email, "ananya.sharma@example.in");
      assert.equal(sessionBody.user.authMethod, "google.com");
      assert.equal(sessionBody.preferences.preferredTheme, "light");

      // 2. Update preferences via PATCH /api/auth/preferences
      const patchRes = await fetch(`${server.baseUrl}/api/auth/preferences`, {
        method: "PATCH",
        headers: {
          Authorization: "Bearer valid-google-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          preferredLanguage: "hi",
          preferredTheme: "dark",
          largerReadingText: true,
          autoPlayVoice: true,
        }),
      });
      assert.equal(patchRes.status, 200);
      const patchBody = (await patchRes.json()) as {
        user: { preferredLanguage: string };
        preferences: { preferredTheme: string; largerReadingText: boolean; autoPlayVoice: boolean };
      };
      assert.equal(patchBody.user.preferredLanguage, "hi");
      assert.equal(patchBody.preferences.preferredTheme, "dark");
      assert.equal(patchBody.preferences.largerReadingText, true);
      assert.equal(patchBody.preferences.autoPlayVoice, true);

      // Reject invalid preferences payload
      const invalidPatch = await fetch(`${server.baseUrl}/api/auth/preferences`, {
        method: "PATCH",
        headers: {
          Authorization: "Bearer valid-google-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(invalidPatch.status, 400);

      // 3. Authenticated analysis ignores any client-spoofed userId and records verified DB userId
      const analyzeAuth = await fetch(`${server.baseUrl}/api/analyze/text`, {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-google-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          textContent: "Join Skype video call within 2 hours for Mumbai Customs digital arrest.",
          resultLanguage: "en",
          userId: "99999999-9999-4999-9999-999999999999",
        }),
      });
      assert.equal(analyzeAuth.status, 200);
      assert.equal(recordedMetadata.length, 1);
      assert.equal(recordedMetadata[0]?.isGuest, false);
      assert.equal(recordedMetadata[0]?.userId, sessionBody.user.id);

      // 4. Guest analysis records isGuest: true & null userId
      const analyzeGuest = await fetch(`${server.baseUrl}/api/analyze/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          textContent: "Urgent bank KYC expired enter OTP pin now or account blocked",
          resultLanguage: "en",
          userId: sessionBody.user.id,
        }),
      });
      assert.equal(analyzeGuest.status, 200);
      assert.equal(recordedMetadata.length, 2);
      assert.equal(recordedMetadata[1]?.isGuest, true);
      assert.equal(recordedMetadata[1]?.userId, null);

      // 5. Reject revoked token & stale authTime on DELETE /api/auth/me
      const revokedMe = await fetch(`${server.baseUrl}/api/auth/me`, {
        headers: { Authorization: "Bearer revoked-token" },
      });
      assert.equal(revokedMe.status, 401);
      const revokedBody = (await revokedMe.json()) as { error: { code: string } };
      assert.equal(revokedBody.error.code, "TOKEN_REVOKED");

      const staleDel = await fetch(`${server.baseUrl}/api/auth/me`, {
        method: "DELETE",
        headers: { Authorization: "Bearer stale-auth-token" },
      });
      assert.equal(staleDel.status, 403);
      const staleBody = (await staleDel.json()) as { error: { code: string } };
      assert.equal(staleBody.error.code, "REQUIRES_RECENT_AUTH");
      assert.equal(deletedIds.length, 0);

      // 6. Fresh auth deletes both Firebase UID and DB user
      const delRes = await fetch(`${server.baseUrl}/api/auth/me`, {
        method: "DELETE",
        headers: {
          Authorization: "Bearer valid-google-token",
        },
      });
      assert.equal(delRes.status, 200);
      const delBody = (await delRes.json()) as {
        deleted: { database: boolean; firebase: boolean };
      };
      assert.equal(delBody.deleted.database, true);
      assert.equal(delBody.deleted.firebase, true);
      assert.deepEqual(deletedIds, [sessionBody.user.id]);
      assert.deepEqual(deletedFirebaseUids, ["fb-uid-google-1"]);

      // Verify logs never leaked email or bearer token
      const combinedLogs = logs.join("\n");
      assert.equal(combinedLogs.includes("ananya.sharma@example.in"), false);
      assert.equal(combinedLogs.includes("valid-google-token"), false);
    } finally {
      await server.close();
    }
  });

  it("rolls back database deletion cleanly when Firebase identity removal fails", async () => {
    const { repo, deletedIds } = createFakeUserRepository();
    const orchestrator = new DefaultAnalysisOrchestrator(emptyRetriever, null, null, {
      persistMetadata: false,
      logger: createSilentLogger(),
    });

    const { app } = createApp({
      config: createTestConfig({ rateLimitMaxRequests: 50 }),
      logger: createSilentLogger(),
      db: createMockDatabaseClient({ configured: true, connected: true, latencyMs: 1 }),
      retriever: emptyRetriever,
      llmProvider: null,
      ocrEngine: null,
      orchestrator,
      tokenVerifier: createFakeTokenVerifier({ failFirebaseDelete: true }),
      userRepository: repo,
    });

    const server = await startTestServer(app);
    try {
      const sessionRes = await fetch(`${server.baseUrl}/api/auth/session`, {
        method: "POST",
        headers: { Authorization: "Bearer valid-google-token" },
      });
      assert.equal(sessionRes.status, 200);
      const sessionBody = (await sessionRes.json()) as { user: { id: string } };

      const delFail = await fetch(`${server.baseUrl}/api/auth/me`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-google-token" },
      });
      assert.equal(delFail.status, 502);
      const delFailBody = (await delFail.json()) as { error: { code: string } };
      assert.equal(delFailBody.error.code, "FIREBASE_DELETE_FAILED");
      assert.equal(deletedIds.length, 0);

      // Account remains intact in repository for safe retry
      const stillExists = await repo.getUserById(sessionBody.user.id);
      assert.ok(stillExists);
    } finally {
      await server.close();
    }
  });
});
