import type { QueryExecutor } from "../db/pool";
import type { AnalysisMetadataCreateInput } from "../schemas/common.schemas";

export interface AnalysisMetadataRecord {
  id: string;
  requestId: string;
  inputMode: "text" | "screenshot" | "url";
  inputLanguage: "en" | "hi" | "hinglish" | "unknown";
  resultLanguage: "en" | "hi";
  riskLevel: "high" | "caution" | "none" | "insufficient";
  scamCategory: string | null;
  advisoryMatchCount: number;
  latencyMs: number | null;
  isGuest: boolean;
  createdAt: Date;
}

export interface AnalysisMetadataRepository {
  record(input: AnalysisMetadataCreateInput): Promise<{ id: string }>;
}

/**
 * Stores strictly non-PII aggregate analysis metadata.
 * Raw user messages, screenshots, URLs, OTPs, and phone numbers are never accepted or stored.
 */
export class PostgresAnalysisMetadataRepository implements AnalysisMetadataRepository {
  constructor(private readonly db: QueryExecutor) {}

  async record(input: AnalysisMetadataCreateInput): Promise<{ id: string }> {
    const result = await this.db.query<{ id: string }>(
      `
        INSERT INTO analysis_metadata (
          request_id, input_mode, input_language, result_language,
          risk_level, scam_category, advisory_match_count, latency_ms,
          is_guest, user_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id
      `,
      [
        input.requestId,
        input.inputMode,
        input.inputLanguage,
        input.resultLanguage,
        input.riskLevel,
        input.scamCategory ?? null,
        input.advisoryMatchCount,
        input.latencyMs ?? null,
        input.isGuest,
        input.userId ?? null,
      ],
    );

    const row = result.rows[0];
    if (!row) {
      throw new Error("Failed to insert analysis metadata");
    }
    return row;
  }
}
