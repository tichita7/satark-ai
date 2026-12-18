import type { QueryExecutor } from "./pool";

export interface DatabaseTargetVerificationInput {
  nodeEnv: string;
  databaseUrl: string;
  actualDatabaseName: string | undefined;
  expectedDatabaseName: string;
  actualNeonBranchId: string | null;
  expectedNeonBranchId: string | undefined;
  allowProduction?: boolean;
}

export function assertSafeDatabaseTarget(input: DatabaseTargetVerificationInput): void {
  if (!input.allowProduction && input.nodeEnv === "production") {
    throw new Error("Refusing to execute database write workflow when NODE_ENV=production.");
  }

  let parsedHost = "";
  try {
    parsedHost = new URL(input.databaseUrl).hostname.toLowerCase();
  } catch {
    throw new Error("Invalid DATABASE_URL for database target verification.");
  }

  if (!input.allowProduction && /(^|[.-])prod(uction)?([.-]|$)/i.test(parsedHost)) {
    throw new Error(
      `Refusing to execute write workflow against production-like host: ${parsedHost}`,
    );
  }

  if (input.actualDatabaseName !== input.expectedDatabaseName) {
    throw new Error(
      `Target database mismatch: expected '${input.expectedDatabaseName}', received '${input.actualDatabaseName ?? "unknown"}'.`,
    );
  }

  const expectedBranch = input.expectedNeonBranchId?.trim();
  if (input.actualNeonBranchId !== null) {
    if (!expectedBranch) {
      throw new Error(
        "EXPECTED_NEON_BRANCH_ID must be set to your verified Neon development branch ID before executing write workflows against Neon.",
      );
    }
    if (input.actualNeonBranchId !== expectedBranch) {
      throw new Error(
        `Neon branch identity mismatch: expected '${expectedBranch}', connected to '${input.actualNeonBranchId}'.`,
      );
    }
  } else if (expectedBranch) {
    throw new Error(
      `EXPECTED_NEON_BRANCH_ID was set ('${expectedBranch}'), but target PostgreSQL did not report neon.branch_id.`,
    );
  }
}

export interface VerifyDatabaseWriteOptions {
  nodeEnv: string;
  databaseUrl: string | undefined;
  expectedDatabaseName?: string;
  expectedNeonBranchId?: string;
  allowProduction?: boolean;
}

export interface VerifiedDatabaseTarget {
  databaseName: string;
  neonBranchId: string | null;
}

/**
 * Queries the active PostgreSQL database name and Neon branch identity (when running on Neon)
 * and rejects any write workflow whose target does not match explicit safety constraints.
 */
export async function verifyDatabaseWriteTarget(
  db: QueryExecutor,
  options: VerifyDatabaseWriteOptions,
): Promise<VerifiedDatabaseTarget> {
  if (!options.databaseUrl) {
    throw new Error("DATABASE_URL must be configured before running database write workflows.");
  }

  if (!options.allowProduction && options.nodeEnv === "production") {
    throw new Error("Refusing to execute database write workflow when NODE_ENV=production.");
  }

  const dbResult = await db.query<{ db: string }>("SELECT current_database() AS db");
  const actualDatabaseName = dbResult.rows[0]?.db;

  let actualNeonBranchId: string | null = null;
  try {
    const branchResult = await db.query<{ "neon.branch_id"?: string }>("SHOW neon.branch_id");
    actualNeonBranchId = branchResult.rows[0]?.["neon.branch_id"] ?? null;
  } catch {
    actualNeonBranchId = null;
  }

  assertSafeDatabaseTarget({
    nodeEnv: options.nodeEnv,
    databaseUrl: options.databaseUrl,
    actualDatabaseName,
    expectedDatabaseName: options.expectedDatabaseName?.trim() || "satark_ai",
    actualNeonBranchId,
    expectedNeonBranchId: options.expectedNeonBranchId,
    allowProduction: options.allowProduction,
  });

  return {
    databaseName: actualDatabaseName as string,
    neonBranchId: actualNeonBranchId,
  };
}
