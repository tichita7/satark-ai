import type { QueryExecutor } from "../db/pool";
import { formatVectorLiteral } from "../db/vector";

export interface AdvisorySourceRecord {
  id: string;
  code: string;
  name: string;
  shortName: string;
  authorityType: "government" | "regulator" | "law_enforcement" | "cert" | "other";
  officialUrl: string;
  countryCode: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertAdvisorySourceInput {
  code: string;
  name: string;
  shortName: string;
  authorityType: "government" | "regulator" | "law_enforcement" | "cert" | "other";
  officialUrl: string;
  countryCode?: string;
}

export interface InsertAdvisoryDocumentInput {
  sourceId: string;
  externalRef?: string | null;
  title: string;
  language: "en" | "hi" | "hinglish" | "multilingual";
  scamCategory: string;
  canonicalUrl: string;
  publishedAt?: Date | null;
  contentSha256: string;
  rawSummary: string;
}

export interface InsertAdvisoryChunkInput {
  documentId: string;
  chunkIndex: number;
  chunkText: string;
  chunkSha256: string;
  tokenCount?: number | null;
  embeddingModel: string;
  embeddingDimensions: number;
  embedding: readonly number[];
}

export interface AdvisoryRepository {
  upsertSource(input: UpsertAdvisorySourceInput): Promise<{ id: string }>;
  insertDocumentIfNew(
    input: InsertAdvisoryDocumentInput,
  ): Promise<{ id: string | null; duplicate: boolean }>;
  insertChunkIfNew(input: InsertAdvisoryChunkInput): Promise<{ id: string | null; duplicate: boolean }>;
  listActiveSources(): Promise<AdvisorySourceRecord[]>;
}

export class PostgresAdvisoryRepository implements AdvisoryRepository {
  constructor(private readonly db: QueryExecutor) {}

  async upsertSource(input: UpsertAdvisorySourceInput): Promise<{ id: string }> {
    const result = await this.db.query<{ id: string }>(
      `
        INSERT INTO advisory_sources (code, name, short_name, authority_type, official_url, country_code)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (code) DO UPDATE SET
          name = EXCLUDED.name,
          short_name = EXCLUDED.short_name,
          authority_type = EXCLUDED.authority_type,
          official_url = EXCLUDED.official_url,
          updated_at = NOW()
        RETURNING id
      `,
      [
        input.code,
        input.name,
        input.shortName,
        input.authorityType,
        input.officialUrl,
        input.countryCode ?? "IN",
      ],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error("Failed to upsert advisory source");
    }
    return row;
  }

  async insertDocumentIfNew(
    input: InsertAdvisoryDocumentInput,
  ): Promise<{ id: string | null; duplicate: boolean }> {
    const result = await this.db.query<{ id: string }>(
      `
        INSERT INTO advisory_documents (
          source_id, external_ref, title, language, scam_category,
          canonical_url, published_at, content_sha256, raw_summary
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT DO NOTHING
        RETURNING id
      `,
      [
        input.sourceId,
        input.externalRef ?? null,
        input.title,
        input.language,
        input.scamCategory,
        input.canonicalUrl,
        input.publishedAt ?? null,
        input.contentSha256,
        input.rawSummary,
      ],
    );
    const row = result.rows[0];
    return row ? { id: row.id, duplicate: false } : { id: null, duplicate: true };
  }

  async insertChunkIfNew(
    input: InsertAdvisoryChunkInput,
  ): Promise<{ id: string | null; duplicate: boolean }> {
    const vectorLiteral = formatVectorLiteral(input.embedding, input.embeddingDimensions);
    const result = await this.db.query<{ id: string }>(
      `
        INSERT INTO advisory_chunks (
          document_id, chunk_index, chunk_text, chunk_sha256,
          token_count, embedding_model, embedding_dimensions, embedding
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::vector)
        ON CONFLICT DO NOTHING
        RETURNING id
      `,
      [
        input.documentId,
        input.chunkIndex,
        input.chunkText,
        input.chunkSha256,
        input.tokenCount ?? null,
        input.embeddingModel,
        input.embeddingDimensions,
        vectorLiteral,
      ],
    );
    const row = result.rows[0];
    return row ? { id: row.id, duplicate: false } : { id: null, duplicate: true };
  }

  async listActiveSources(): Promise<AdvisorySourceRecord[]> {
    const result = await this.db.query<{
      id: string;
      code: string;
      name: string;
      short_name: string;
      authority_type: AdvisorySourceRecord["authorityType"];
      official_url: string;
      country_code: string;
      is_active: boolean;
      created_at: Date;
      updated_at: Date;
    }>(
      `
        SELECT id, code, name, short_name, authority_type, official_url,
               country_code, is_active, created_at, updated_at
        FROM advisory_sources
        WHERE is_active = TRUE
        ORDER BY short_name ASC
      `,
    );

    return result.rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      shortName: row.short_name,
      authorityType: row.authority_type,
      officialUrl: row.official_url,
      countryCode: row.country_code,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }
}
