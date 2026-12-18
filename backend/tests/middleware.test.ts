import assert from "node:assert/strict";
import { describe, it } from "node:test";
import express from "express";
import { z } from "zod";
import { createApp } from "../src/app";
import { createRateLimiter } from "../src/middleware/rateLimiter";
import { validateRequest } from "../src/middleware/validate";
import { createErrorHandler, notFoundHandler } from "../src/middleware/errorHandler";
import { createRequestContextMiddleware } from "../src/middleware/requestContext";
import {
  createMockDatabaseClient,
  createSilentLogger,
  createTestConfig,
  startTestServer,
} from "./helpers";

describe("Backend middleware & API error contract", () => {
  it("propagates safe X-Request-Id and generates one when invalid", async () => {
    const config = createTestConfig();
    const { app } = createApp({
      config,
      logger: createSilentLogger(),
      db: createMockDatabaseClient({
        configured: false,
        database: "not_configured",
        pgvector: "unknown",
      }),
    });

    const server = await startTestServer(app);
    try {
      const validId = "req_1234567890";
      const res1 = await fetch(`${server.baseUrl}/api/health`, {
        headers: { "X-Request-Id": validId },
      });
      assert.equal(res1.headers.get("x-request-id"), validId);

      const res2 = await fetch(`${server.baseUrl}/api/health`, {
        headers: { "X-Request-Id": "bad id with spaces!" },
      });
      const generatedId = res2.headers.get("x-request-id");
      assert.ok(generatedId && generatedId !== "bad id with spaces!");
    } finally {
      await server.close();
    }
  });

  it("enforces restricted CORS policy and returns 403 CORS_FORBIDDEN for disallowed origins", async () => {
    const config = createTestConfig({ corsOrigins: ["http://localhost:3000"] });
    const { app } = createApp({
      config,
      logger: createSilentLogger(),
      db: createMockDatabaseClient({
        configured: false,
        database: "not_configured",
        pgvector: "unknown",
      }),
    });

    const server = await startTestServer(app);
    try {
      const allowed = await fetch(`${server.baseUrl}/api/health`, {
        headers: { Origin: "http://localhost:3000" },
      });
      assert.equal(allowed.status, 200);
      assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:3000");

      const blocked = await fetch(`${server.baseUrl}/api/health`, {
        headers: { Origin: "https://evil.example" },
      });
      assert.equal(blocked.status, 403);
      const body = (await blocked.json()) as { status: string; error: { code: string } };
      assert.equal(body.status, "error");
      assert.equal(body.error.code, "CORS_FORBIDDEN");
    } finally {
      await server.close();
    }
  });

  it("returns consistent 404, 400 INVALID_JSON, and 413 PAYLOAD_TOO_LARGE errors", async () => {
    const config = createTestConfig({ requestBodyLimit: "100b" });
    const { app } = createApp({
      config,
      logger: createSilentLogger(),
      db: createMockDatabaseClient({
        configured: false,
        database: "not_configured",
        pgvector: "unknown",
      }),
    });

    const server = await startTestServer(app);
    try {
      const notFound = await fetch(`${server.baseUrl}/api/unknown-route`);
      assert.equal(notFound.status, 404);
      const nfBody = (await notFound.json()) as { error: { code: string } };
      assert.equal(nfBody.error.code, "NOT_FOUND");

      const badJson = await fetch(`${server.baseUrl}/api/unknown-route`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      });
      assert.equal(badJson.status, 400);
      const bjBody = (await badJson.json()) as { error: { code: string } };
      assert.equal(bjBody.error.code, "INVALID_JSON");

      const tooLarge = await fetch(`${server.baseUrl}/api/unknown-route`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: "x".repeat(500) }),
      });
      assert.equal(tooLarge.status, 413);
      const tlBody = (await tooLarge.json()) as { error: { code: string } };
      assert.equal(tlBody.error.code, "PAYLOAD_TOO_LARGE");
    } finally {
      await server.close();
    }
  });

  it("enforces rate limiting with 429 RATE_LIMIT_EXCEEDED while skipping /api/health", async () => {
    const rateLimiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      skipPaths: ["/api/health"],
    });
    const config = createTestConfig();
    const { app } = createApp({
      config,
      logger: createSilentLogger(),
      db: createMockDatabaseClient({
        configured: false,
        database: "not_configured",
        pgvector: "unknown",
      }),
      rateLimiter,
    });

    const server = await startTestServer(app);
    try {
      // /api/health is skipped and stays 200 even after >2 calls
      for (let i = 0; i < 4; i++) {
        const health = await fetch(`${server.baseUrl}/api/health`);
        assert.equal(health.status, 200);
      }

      // Non-skipped route hits limit on 3rd request
      const r1 = await fetch(`${server.baseUrl}/api/ready`);
      const r2 = await fetch(`${server.baseUrl}/api/ready`);
      const r3 = await fetch(`${server.baseUrl}/api/ready`);

      assert.equal(r1.status, 503);
      assert.equal(r2.status, 503);
      assert.equal(r3.status, 429);
      assert.ok(r3.headers.get("retry-after"));
      const body = (await r3.json()) as { error: { code: string } };
      assert.equal(body.error.code, "RATE_LIMIT_EXCEEDED");
    } finally {
      await server.close();
    }
  });

  it("caps tracked rate-limiter keys at maxTrackedKeys to bound memory", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 5,
      maxTrackedKeys: 3,
    });

    const makeRes = () =>
      ({
        setHeader() {},
      }) as never;

    for (const ip of ["10.0.0.1", "10.0.0.2", "10.0.0.3", "10.0.0.4", "10.0.0.5"]) {
      limiter({ ip, path: "/api/ready", socket: {} } as never, makeRes(), () => {});
    }

    assert.equal(limiter.size(), 3);
  });

  it("validates request bodies with Zod and returns 400 VALIDATION_ERROR", async () => {
    const logger = createSilentLogger();
    const app = express();
    app.use(createRequestContextMiddleware(logger));
    app.use(express.json());
    app.post(
      "/test-validate",
      validateRequest({
        body: z.object({
          language: z.enum(["en", "hi"]),
        }),
      }),
      (_req, res) => res.status(200).json({ status: "ok" }),
    );
    app.use(notFoundHandler);
    app.use(createErrorHandler({ nodeEnv: "test" }, logger));

    const server = await startTestServer(app);
    try {
      const invalid = await fetch(`${server.baseUrl}/test-validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: "fr" }),
      });
      assert.equal(invalid.status, 400);
      const body = (await invalid.json()) as { error: { code: string } };
      assert.equal(body.error.code, "VALIDATION_ERROR");

      const valid = await fetch(`${server.baseUrl}/test-validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: "hi" }),
      });
      assert.equal(valid.status, 200);
    } finally {
      await server.close();
    }
  });
});
