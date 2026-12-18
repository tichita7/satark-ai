import type { AppConfig } from "../config/env";
import type { DatabaseClient, DatabaseReadiness } from "../db/pool";

export interface LivenessPayload {
  status: "ok";
  service: "satark-ai-backend";
  environment: AppConfig["nodeEnv"];
  timestamp: string;
  uptimeSeconds: number;
}

export interface ReadinessPayload {
  status: "ready" | "not_ready";
  service: "satark-ai-backend";
  environment: AppConfig["nodeEnv"];
  timestamp: string;
  checks: {
    database: DatabaseReadiness["database"];
    pgvector: DatabaseReadiness["pgvector"];
  };
}

export function getLivenessStatus(config: Pick<AppConfig, "nodeEnv">): LivenessPayload {
  return {
    status: "ok",
    service: "satark-ai-backend",
    environment: config.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  };
}

export async function getReadinessStatus(
  db: DatabaseClient,
  config: Pick<AppConfig, "nodeEnv">,
): Promise<{ httpStatus: 200 | 503; payload: ReadinessPayload }> {
  const dbCheck = await db.checkReadiness();
  const isReady = dbCheck.database === "up" && dbCheck.pgvector === "installed";

  return {
    httpStatus: isReady ? 200 : 503,
    payload: {
      status: isReady ? "ready" : "not_ready",
      service: "satark-ai-backend",
      environment: config.nodeEnv,
      timestamp: new Date().toISOString(),
      checks: {
        database: dbCheck.database,
        pgvector: dbCheck.pgvector,
      },
    },
  };
}
