export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_PATTERN =
  /(pass(word)?|secret|token|authorization|cookie|api[-_]?key|database[-_]?url|connection[-_]?string|otp|pin|aadhaar|pan|email|firebase[-_]?uid|screenshot|image[-_]?base64|submitted[-_]?url|suspicious[-_]?url|raw[-_]?(message|text|content|url)|phone|mobile)/i;

const REDACTED = "[REDACTED]";

export function redactString(input: string): string {
  return input
    // Redact postgres/http credentials in URLs
    .replace(/(postgres(?:ql)?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, "$1[REDACTED]:[REDACTED]@")
    // Redact Google & Groq API keys
    .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bgsk_[A-Za-z0-9]{16,}\b/g, "[REDACTED_API_KEY]")
    // Redact Bearer tokens
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, "$1[REDACTED]")
    // Redact 12-digit Aadhaar-like numbers (with optional spaces/hyphens)
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "[REDACTED_ID]")
    // Redact 10-digit Indian mobile numbers or long numeric tokens
    .replace(/(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g, "[REDACTED_PHONE]");
}

export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return "[MAX_DEPTH]";
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === "string") {
    return redactString(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLog(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = REDACTED;
      } else {
        out[key] = sanitizeForLog(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

export function createLogger(
  minLevel: LogLevel = "info",
  sink: (line: string) => void = (line) => console.log(line),
  errorSink: (line: string) => void = (line) => console.error(line),
): Logger {
  function emit(level: LogLevel, message: string, context?: Record<string, unknown>): void {
    if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[minLevel]) {
      return;
    }

    const entry: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      service: "satark-ai-backend",
      message: redactString(message),
    };

    if (context && Object.keys(context).length > 0) {
      entry.context = sanitizeForLog(context);
    }

    const line = JSON.stringify(entry);
    if (level === "error" || level === "warn") {
      errorSink(line);
    } else {
      sink(line);
    }
  }

  return {
    debug: (message, context) => emit("debug", message, context),
    info: (message, context) => emit("info", message, context),
    warn: (message, context) => emit("warn", message, context),
    error: (message, context) => emit("error", message, context),
  };
}
