import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApp } from "../src/app";
import {
  createMockDatabaseClient,
  createSilentLogger,
  createTestConfig,
  startTestServer,
} from "./helpers";

describe("Health & Readiness endpoints", () => {
  it("GET /api/health returns 200 liveness status", async () => {
    const { app } = createApp({
      config: createTestConfig(),
      logger: createSilentLogger(),
      db: createMockDatabaseClient({
        configured: false,
        database: "not_configured",
        pgvector: "unknown",
      }),
    });

    const server = await startTestServer(app);
    try {
      const res = await fetch(`${server.baseUrl}/api/health`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        status: string;
        service: string;
        environment: string;
        requestId: string;
      };
      assert.equal(body.status, "ok");
      assert.equal(body.service, "satark-ai-backend");
      assert.equal(body.environment, "test");
      assert.ok(body.requestId);
    } finally {
      await server.close();
    }
  });

  it("GET /api/ready returns 200 when database is up and pgvector is installed", async () => {
    const { app } = createApp({
      config: createTestConfig(),
      logger: createSilentLogger(),
      db: createMockDatabaseClient({
        configured: true,
        database: "up",
        pgvector: "installed",
      }),
    });

    const server = await startTestServer(app);
    try {
      const res = await fetch(`${server.baseUrl}/api/ready`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        status: string;
        checks: { database: string; pgvector: string };
      };
      assert.equal(body.status, "ready");
      assert.deepEqual(body.checks, { database: "up", pgvector: "installed" });
    } finally {
      await server.close();
    }
  });

  it("GET /api/ready returns 503 when database is not configured, missing pgvector, or down", async () => {
    const states = [
      { configured: false, database: "not_configured" as const, pgvector: "unknown" as const },
      { configured: true, database: "up" as const, pgvector: "missing" as const },
      { configured: true, database: "down" as const, pgvector: "unknown" as const },
    ];

    for (const readiness of states) {
      const { app } = createApp({
        config: createTestConfig(),
        logger: createSilentLogger(),
        db: createMockDatabaseClient(readiness),
      });

      const server = await startTestServer(app);
      try {
        const res = await fetch(`${server.baseUrl}/api/ready`);
        assert.equal(res.status, 503);
        const body = (await res.json()) as {
          status: string;
          checks: { database: string; pgvector: string };
        };
        assert.equal(body.status, "not_ready");
        assert.equal(body.checks.database, readiness.database);
        assert.equal(body.checks.pgvector, readiness.pgvector);
      } finally {
        await server.close();
      }
    }
  });
});
