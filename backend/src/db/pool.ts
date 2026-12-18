import { Pool, type PoolClient, type PoolConfig, type QueryResult, type QueryResultRow } from "pg";
import type { AppConfig } from "../config/env";
import { AppError } from "../middleware/errorHandler";
import type { Logger } from "../utils/logger";

export interface QueryExecutor {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>>;
}

export interface DatabaseReadiness {
  configured: boolean;
  database: "up" | "down" | "not_configured";
  pgvector: "installed" | "missing" | "unknown";
}

export interface DatabaseClient extends QueryExecutor {
  readonly isConfigured: boolean;
  withTransaction<T>(fn: (client: QueryExecutor) => Promise<T>): Promise<T>;
  checkReadiness(): Promise<DatabaseReadiness>;
  close(): Promise<void>;
}

export interface PoolLike extends QueryExecutor {
  connect(): Promise<PoolClient>;
  end(): Promise<void>;
  on(event: "error", listener: (err: Error) => void): this;
}

export type PoolFactory = (config: PoolConfig) => PoolLike;

export interface ResolvedDatabaseSslConnection {
  connectionString: string;
  ssl: false | { rejectUnauthorized: true };
}

const LEGACY_STRICT_SSL_MODES = new Set(["prefer", "require", "verify-ca"]);

export function resolveDatabaseConnectionOptions(
  databaseUrl: string,
  dbSslFlag: boolean,
): ResolvedDatabaseSslConnection {
  try {
    const parsed = new URL(databaseUrl);
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    const libpqCompat = parsed.searchParams.get("uselibpqcompat")?.toLowerCase() === "true";

    // Upgrade pg 8.x alias modes to explicit verify-full so strict certificate verification
    // is preserved without triggering pg-connection-string deprecation warnings.
    if (!libpqCompat && sslMode && LEGACY_STRICT_SSL_MODES.has(sslMode)) {
      parsed.searchParams.set("sslmode", "verify-full");
      return {
        connectionString: parsed.toString(),
        ssl: { rejectUnauthorized: true },
      };
    }

    if (dbSslFlag) {
      if (sslMode === "disable") {
        parsed.searchParams.set("sslmode", "verify-full");
      }
      return {
        connectionString: parsed.toString(),
        ssl: { rejectUnauthorized: true },
      };
    }

    if (sslMode === "verify-full") {
      return {
        connectionString: parsed.toString(),
        ssl: { rejectUnauthorized: true },
      };
    }

    return {
      connectionString: databaseUrl,
      ssl: false,
    };
  } catch {
    return {
      connectionString: databaseUrl,
      ssl: dbSslFlag ? { rejectUnauthorized: true } : false,
    };
  }
}

export function resolveSslConfig(
  databaseUrl: string,
  dbSslFlag: boolean,
): false | { rejectUnauthorized: true } {
  return resolveDatabaseConnectionOptions(databaseUrl, dbSslFlag).ssl;
}

export function createDatabaseClient(
  config: Pick<
    AppConfig,
    "databaseUrl" | "dbPoolMax" | "dbIdleTimeoutMs" | "dbConnectionTimeoutMs" | "dbSsl"
  >,
  logger: Logger,
  poolFactory: PoolFactory = (poolConfig) => new Pool(poolConfig),
): DatabaseClient {
  if (!config.databaseUrl) {
    return {
      isConfigured: false,
      async query() {
        throw new AppError("Database connection is not configured", 503, "DATABASE_NOT_CONFIGURED");
      },
      async withTransaction() {
        throw new AppError("Database connection is not configured", 503, "DATABASE_NOT_CONFIGURED");
      },
      async checkReadiness(): Promise<DatabaseReadiness> {
        return {
          configured: false,
          database: "not_configured",
          pgvector: "unknown",
        };
      },
      async close() {
        // No-op when database is not configured
      },
    };
  }

  const { connectionString, ssl } = resolveDatabaseConnectionOptions(
    config.databaseUrl,
    config.dbSsl,
  );

  const pool = poolFactory({
    connectionString,
    max: config.dbPoolMax,
    idleTimeoutMillis: config.dbIdleTimeoutMs,
    connectionTimeoutMillis: config.dbConnectionTimeoutMs,
    ssl,
  });

  pool.on("error", (err) => {
    logger.error("pg_pool_idle_error", { error: err });
  });

  return {
    isConfigured: true,

    query<T extends QueryResultRow = QueryResultRow>(
      text: string,
      params: readonly unknown[] = [],
    ): Promise<QueryResult<T>> {
      return pool.query<T>(text, [...params]);
    },

    async withTransaction<T>(fn: (client: QueryExecutor) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const executor: QueryExecutor = {
          query<R extends QueryResultRow = QueryResultRow>(
            text: string,
            params: readonly unknown[] = [],
          ) {
            return client.query<R>(text, [...params]);
          },
        };
        const result = await fn(executor);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackErr) {
          logger.error("pg_transaction_rollback_failed", { error: rollbackErr });
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async checkReadiness(): Promise<DatabaseReadiness> {
      try {
        await pool.query("SELECT 1");
        const extResult = await pool.query<{ installed: boolean }>(
          "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = $1) AS installed",
          ["vector"],
        );
        const vectorInstalled = extResult.rows[0]?.installed === true;
        return {
          configured: true,
          database: "up",
          pgvector: vectorInstalled ? "installed" : "missing",
        };
      } catch (err) {
        logger.warn("db_readiness_check_failed", { error: err });
        return {
          configured: true,
          database: "down",
          pgvector: "unknown",
        };
      }
    },

    async close(): Promise<void> {
      await pool.end();
      logger.info("pg_pool_closed");
    },
  };
}
