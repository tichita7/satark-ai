import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createLogger, redactString, sanitizeForLog } from "../src/utils/logger";

describe("Structured logger & sensitive-data redaction", () => {
  it("redacts database credentials, bearer tokens, mobile numbers, and Aadhaar-like numbers", () => {
    const raw =
      "Failed postgresql://satark:supersecret123@db.local:5432/satark Bearer eyJhbGciOiJIUzI1NiJ9 +91 9876543210 1234 5678 9012";
    const redacted = redactString(raw);

    assert.equal(redacted.includes("supersecret123"), false);
    assert.equal(redacted.includes("eyJhbGciOiJIUzI1NiJ9"), false);
    assert.equal(redacted.includes("9876543210"), false);
    assert.equal(redacted.includes("1234 5678 9012"), false);
    assert.match(redacted, /\[REDACTED\]/);
  });

  it("redacts sensitive object keys recursively", () => {
    const sanitized = sanitizeForLog({
      requestId: "req-123",
      password: "my-password",
      otp: "482910",
      rawMessage: "URGENT: click phishing link",
      nested: {
        apiKey: "sk-test-secret",
        safeField: "ok",
      },
    }) as Record<string, unknown>;

    assert.equal(sanitized.requestId, "req-123");
    assert.equal(sanitized.password, "[REDACTED]");
    assert.equal(sanitized.otp, "[REDACTED]");
    assert.equal(sanitized.rawMessage, "[REDACTED]");
    assert.deepEqual(sanitized.nested, {
      apiKey: "[REDACTED]",
      safeField: "ok",
    });
  });

  it("respects minimum log level and emits structured JSON", () => {
    const lines: string[] = [];
    const logger = createLogger(
      "warn",
      (line) => lines.push(line),
      (line) => lines.push(line),
    );

    logger.info("ignored_info");
    logger.warn("warn_event", { token: "secret-abc" });

    assert.equal(lines.length, 1);
    const parsed = JSON.parse(lines[0] ?? "{}") as {
      level: string;
      message: string;
      context: { token: string };
    };
    assert.equal(parsed.level, "warn");
    assert.equal(parsed.message, "warn_event");
    assert.equal(parsed.context.token, "[REDACTED]");
  });
});
