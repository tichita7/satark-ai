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

export interface ExistingDocumentRecord {
  id: string;
  status: "active" | "superseded" | "archived";
  contentSha256: string;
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

export interface ChunkSearchCandidate {
  chunkId: string;
  documentId: string;
  externalRef: string | null;
  sourceCode: string;
  sourceName: string;
  sourceShortName: string;
  documentTitle: string;
  documentLanguage: "en" | "hi" | "hinglish" | "multilingual";
  scamCategory: string;
  officialUrl: string;
  sourceOfficialUrl: string;
  publishedAt: Date | null;
  lastVerifiedAt: Date;
  documentSummary?: string | null;
  chunkText: string;
  vectorSimilarity: number;
  ftsScore: number;
}

export interface AdvisoryRepository {
  upsertSource(input: UpsertAdvisorySourceInput): Promise<{ id: string }>;
  findActiveDocument(
    sourceId: string,
    canonicalUrl: string,
    language: "en" | "hi" | "hinglish" | "multilingual",
  ): Promise<ExistingDocumentRecord | null>;
  findDocumentByContentSha256(contentSha256: string): Promise<ExistingDocumentRecord | null>;
  touchDocumentVerified(documentId: string): Promise<void>;
  insertDocumentIfNew(
    input: InsertAdvisoryDocumentInput,
  ): Promise<{ id: string | null; duplicate: boolean }>;
  supersedeAndInsertDocument(
    previousDocumentId: string,
    newInput: InsertAdvisoryDocumentInput,
  ): Promise<{ id: string }>;
  insertChunkIfNew(input: InsertAdvisoryChunkInput): Promise<{ id: string | null; duplicate: boolean }>;
  listActiveSources(): Promise<AdvisorySourceRecord[]>;
  searchChunksByVector(params: {
    embedding: readonly number[];
    embeddingDimensions: number;
    embeddingModel?: string;
    scamCategory?: string;
    limit: number;
  }): Promise<ChunkSearchCandidate[]>;
  searchChunksByFullText(params: {
    ftsTokens: readonly string[];
    scamCategory?: string;
    limit: number;
  }): Promise<ChunkSearchCandidate[]>;
}

const TOKEN_SAFE_PATTERN = /^[\p{L}\p{M}\p{N}_-]+$/u;

export function buildSafeOrTsQuery(tokens: readonly string[]): string | null {
  const cleaned = [...new Set(tokens)]
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length >= 2 && TOKEN_SAFE_PATTERN.test(token));

  if (cleaned.length === 0) {
    return null;
  }
  return cleaned.slice(0, 24).join(" | ");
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

  async findActiveDocument(
    sourceId: string,
    canonicalUrl: string,
    language: "en" | "hi" | "hinglish" | "multilingual",
  ): Promise<ExistingDocumentRecord | null> {
    const result = await this.db.query<{
      id: string;
      status: "active" | "superseded" | "archived";
      content_sha256: string;
    }>(
      `
        SELECT id, status, content_sha256
        FROM advisory_documents
        WHERE source_id = $1
          AND canonical_url = $2
          AND language = $3
          AND status = 'active'
        LIMIT 1
      `,
      [sourceId, canonicalUrl, language],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      status: row.status,
      contentSha256: row.content_sha256,
    };
  }

  async findDocumentByContentSha256(contentSha256: string): Promise<ExistingDocumentRecord | null> {
    const result = await this.db.query<{
      id: string;
      status: "active" | "superseded" | "archived";
      content_sha256: string;
    }>(
      `
        SELECT id, status, content_sha256
        FROM advisory_documents
        WHERE content_sha256 = $1
        LIMIT 1
      `,
      [contentSha256],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      status: row.status,
      contentSha256: row.content_sha256,
    };
  }

  async touchDocumentVerified(documentId: string): Promise<void> {
    await this.db.query(
      `
        UPDATE advisory_documents
        SET last_verified_at = NOW(), updated_at = NOW()
        WHERE id = $1
      `,
      [documentId],
    );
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

  async supersedeAndInsertDocument(
    previousDocumentId: string,
    newInput: InsertAdvisoryDocumentInput,
  ): Promise<{ id: string }> {
    await this.db.query(
      `
        UPDATE advisory_documents
        SET status = 'superseded',
            superseded_at = NOW(),
            updated_at = NOW()
        WHERE id = $1
      `,
      [previousDocumentId],
    );

    const inserted = await this.db.query<{ id: string }>(
      `
        INSERT INTO advisory_documents (
          source_id, external_ref, title, language, scam_category,
          canonical_url, published_at, content_sha256, raw_summary, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active')
        RETURNING id
      `,
      [
        newInput.sourceId,
        newInput.externalRef ?? null,
        newInput.title,
        newInput.language,
        newInput.scamCategory,
        newInput.canonicalUrl,
        newInput.publishedAt ?? null,
        newInput.contentSha256,
        newInput.rawSummary,
      ],
    );

    const row = inserted.rows[0];
    if (!row) {
      throw new Error("Failed to insert superseding advisory document");
    }

    await this.db.query(
      `
        UPDATE advisory_documents
        SET superseded_by = $2,
            updated_at = NOW()
        WHERE id = $1
      `,
      [previousDocumentId, row.id],
    );

    return row;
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

  async searchChunksByVector(params: {
    embedding: readonly number[];
    embeddingDimensions: number;
    embeddingModel?: string;
    scamCategory?: string;
    limit: number;
  }): Promise<ChunkSearchCandidate[]> {
    const vectorLiteral = formatVectorLiteral(params.embedding, params.embeddingDimensions);
    const queryParams: unknown[] = [vectorLiteral, params.limit, params.embeddingDimensions];
    const filters: string[] = [
      "d.status = 'active'",
      "s.is_active = TRUE",
      "c.embedding IS NOT NULL",
      "c.embedding_dimensions = $3",
    ];
    if (params.embeddingModel) {
      queryParams.push(params.embeddingModel);
      filters.push(`c.embedding_model = $${queryParams.length}`);
    }
    if (params.scamCategory) {
      queryParams.push(params.scamCategory);
      filters.push(`d.scam_category = $${queryParams.length}`);
    }

    const result = await this.db.query<{
      chunk_id: string;
      document_id: string;
      external_ref: string | null;
      source_code: string;
      source_name: string;
      source_short_name: string;
      document_title: string;
      document_language: "en" | "hi" | "hinglish" | "multilingual";
      scam_category: string;
      official_url: string;
      source_official_url: string;
      published_at: Date | null;
      last_verified_at: Date;
      document_summary: string;
      chunk_text: string;
      vector_similarity: number;
    }>(
      `
        SELECT
          c.id AS chunk_id,
          d.id AS document_id,
          d.external_ref,
          s.code AS source_code,
          s.name AS source_name,
          s.short_name AS source_short_name,
          d.title AS document_title,
          d.language AS document_language,
          d.scam_category,
          d.canonical_url AS official_url,
          s.official_url AS source_official_url,
          d.published_at,
          d.last_verified_at,
          d.raw_summary AS document_summary,
          c.chunk_text,
          (1 - (c.embedding <=> $1::vector))::float8 AS vector_similarity
        FROM advisory_chunks c
        INNER JOIN advisory_documents d ON d.id = c.document_id
        INNER JOIN advisory_sources s ON s.id = d.source_id
        WHERE ${filters.join("\n          AND ")}
        ORDER BY c.embedding <=> $1::vector ASC
        LIMIT $2
      `,
      queryParams,
    );

    return result.rows.map((row) => ({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      externalRef: row.external_ref,
      sourceCode: row.source_code,
      sourceName: row.source_name,
      sourceShortName: row.source_short_name,
      documentTitle: row.document_title,
      documentLanguage: row.document_language,
      scamCategory: row.scam_category,
      officialUrl: row.official_url,
      sourceOfficialUrl: row.source_official_url,
      publishedAt: row.published_at,
      lastVerifiedAt: row.last_verified_at,
      documentSummary: row.document_summary,
      chunkText: row.chunk_text,
      vectorSimilarity: row.vector_similarity,
      ftsScore: 0,
    }));
  }

  async searchChunksByFullText(params: {
    ftsTokens: readonly string[];
    scamCategory?: string;
    limit: number;
  }): Promise<ChunkSearchCandidate[]> {
    const tsQueryText = buildSafeOrTsQuery(params.ftsTokens);
    if (!tsQueryText) {
      return [];
    }

    const queryParams: unknown[] = [tsQueryText, params.limit];
    const categoryClause = params.scamCategory ? "AND d.scam_category = $3" : "";
    if (params.scamCategory) {
      queryParams.push(params.scamCategory);
    }

    const result = await this.db.query<{
      chunk_id: string;
      document_id: string;
      external_ref: string | null;
      source_code: string;
      source_name: string;
      source_short_name: string;
      document_title: string;
      document_language: "en" | "hi" | "hinglish" | "multilingual";
      scam_category: string;
      official_url: string;
      source_official_url: string;
      published_at: Date | null;
      last_verified_at: Date;
      document_summary: string;
      chunk_text: string;
      fts_score: number;
    }>(
      `
        SELECT
          c.id AS chunk_id,
          d.id AS document_id,
          d.external_ref,
          s.code AS source_code,
          s.name AS source_name,
          s.short_name AS source_short_name,
          d.title AS document_title,
          d.language AS document_language,
          d.scam_category,
          d.canonical_url AS official_url,
          s.official_url AS source_official_url,
          d.published_at,
          d.last_verified_at,
          d.raw_summary AS document_summary,
          c.chunk_text,
          ts_rank_cd(c.search_tsv, to_tsquery('simple', $1))::float8 AS fts_score
        FROM advisory_chunks c
        INNER JOIN advisory_documents d ON d.id = c.document_id
        INNER JOIN advisory_sources s ON s.id = d.source_id
        WHERE d.status = 'active'
          AND s.is_active = TRUE
          AND c.search_tsv @@ to_tsquery('simple', $1)
          ${categoryClause}
        ORDER BY fts_score DESC
        LIMIT $2
      `,
      queryParams,
    );

    return result.rows.map((row) => ({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      externalRef: row.external_ref,
      sourceCode: row.source_code,
      sourceName: row.source_name,
      sourceShortName: row.source_short_name,
      documentTitle: row.document_title,
      documentLanguage: row.document_language,
      scamCategory: row.scam_category,
      officialUrl: row.official_url,
      sourceOfficialUrl: row.source_official_url,
      publishedAt: row.published_at,
      lastVerifiedAt: row.last_verified_at,
      documentSummary: row.document_summary,
      chunkText: row.chunk_text,
      vectorSimilarity: 0,
      ftsScore: row.fts_score,
    }));
  }
}
