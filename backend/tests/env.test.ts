import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../src/config/env";
import { resolveDatabaseConnectionOptions } from "../src/db/pool";

describe("Environment configuration validation", () => {
  it("applies safe defaults when optional variables are omitted", () => {
    const config = parseEnv({});
    assert.equal(config.nodeEnv, "development");
    assert.equal(config.port, 4000);
    assert.deepEqual(config.corsOrigins, ["http://localhost:3000"]);
    assert.equal(config.databaseUrl, undefined);
    assert.equal(config.embeddingDimensions, 768);
    assert.equal(config.rateLimitMaxRequests, 60);
    assert.equal(config.dbSsl, false);
  });

  it("parses comma-separated CORS origins and valid PostgreSQL URL", () => {
    const config = parseEnv({
      NODE_ENV: "production",
      PORT: "8080",
      CORS_ORIGIN: "https://satark.example, http://localhost:3000",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/satark_ai",
      EMBEDDING_DIMENSIONS: "1024",
      DB_SSL: "true",
      TRUST_PROXY: "true",
    });

    assert.equal(config.nodeEnv, "production");
    assert.equal(config.port, 8080);
    assert.deepEqual(config.corsOrigins, ["https://satark.example", "http://localhost:3000"]);
    assert.equal(config.databaseUrl, "postgresql://user:pass@localhost:5432/satark_ai");
    assert.equal(config.embeddingDimensions, 1024);
    assert.equal(config.dbSsl, true);
    assert.equal(config.trustProxy, true);
  });

  it("rejects invalid port, database URL protocol, and embedding dimensions", () => {
    assert.throws(() => parseEnv({ PORT: "99999" }));
    assert.throws(() => parseEnv({ DATABASE_URL: "mysql://localhost:3306/db" }));
    assert.throws(() => parseEnv({ EMBEDDING_DIMENSIONS: "12" }));
    assert.throws(() => parseEnv({ REQUEST_BODY_LIMIT: "unlimited" }));
  });

  it("supports free-tier OCR_MAX_WORKERS=1 and strict verify-full TLS configuration", () => {
    const prodConfig = parseEnv({
      NODE_ENV: "production",
      CORS_ORIGIN: "https://satark-ai.vercel.app",
      TRUST_PROXY: "true",
      OCR_MAX_WORKERS: "1",
      DATABASE_URL: "postgresql://u:p@ep-prod.neon.tech:5432/satark_ai?sslmode=verify-full",
    });

    assert.equal(prodConfig.nodeEnv, "production");
    assert.equal(prodConfig.trustProxy, true);
    assert.equal(prodConfig.ocrMaxWorkers, 1);

    const sslConn = resolveDatabaseConnectionOptions(prodConfig.databaseUrl!, prodConfig.dbSsl);
    assert.deepEqual(sslConn.ssl, { rejectUnauthorized: true });
    assert.match(sslConn.connectionString, /sslmode=verify-full/);
  });
});
