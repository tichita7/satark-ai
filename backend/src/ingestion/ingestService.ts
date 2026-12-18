import crypto from "node:crypto";
import type { EmbeddingProvider } from "../ai/embeddingProvider";
import type { DatabaseClient } from "../db/pool";
import { PostgresAdvisoryRepository } from "../repositories/advisoryRepository";
import type { Logger } from "../utils/logger";
import { splitAdvisoryDocumentText } from "./chunker";
import { extractAndNormalizeDocument } from "./extractors";
import { fetchOfficialDocument, type FetchedDocumentPayload } from "./safeFetcher";
import {
  CURATED_ADVISORY_DOCUMENTS,
  CURATED_ADVISORY_SOURCES,
  type CuratedAdvisoryEntry,
} from "./sourceManifest";

/**
 * Computes a deterministic signed 53-bit-safe PostgreSQL advisory lock key for
 * serializing concurrent ingestion writes per (sourceId, canonicalUrl, language).
 */
function computeDocumentLockKey(sourceId: string, canonicalUrl: string, language: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`ingest:${sourceId}:${canonicalUrl}:${language}`)
    .digest();
  // Interpret first 63 bits as non-negative signed bigint string
  const high = digest.readUInt32BE(0) & 0x7fff_ffff;
  const low = digest.readUInt32BE(4);
  return ((BigInt(high) << 32n) | BigInt(low)).toString();
}

export interface IngestionRunOptions {
  dryRun?: boolean;
  limit?: number;
  sourceCode?: string;
  scamCategory?: string;
  documents?: readonly CuratedAdvisoryEntry[];
  fetcher?: (url: string) => Promise<FetchedDocumentPayload>;
  maxBytes?: number;
  timeoutMs?: number;
}

export interface DocumentIngestionDetail {
  externalRef: string;
  scamCategory: string;
  language: string;
  canonicalUrl: string;
  action: "inserted" | "superseded" | "skipped_unchanged" | "dry_run_new" | "dry_run_update" | "dry_run_unchanged" | "failed";
  chunkCount: number;
  contentSha256?: string;
  error?: string;
}

export interface IngestionRunReport {
  dryRun: boolean;
  processedCount: number;
  insertedCount: number;
  supersededCount: number;
  skippedUnchangedCount: number;
  failedCount: number;
  totalChunksWritten: number;
  details: DocumentIngestionDetail[];
}

export async function runCuratedIngestion(
  db: DatabaseClient,
  embeddingProvider: EmbeddingProvider | null,
  logger: Logger,
  options: IngestionRunOptions = {},
): Promise<IngestionRunReport> {
  const dryRun = options.dryRun === true;
  if (!dryRun && (!embeddingProvider || embeddingProvider.modelName === "unconfigured")) {
    throw new Error("An active EmbeddingProvider is required for non-dry-run ingestion.");
  }

  let selectedDocs = [...(options.documents ?? CURATED_ADVISORY_DOCUMENTS)];
  if (options.sourceCode) {
    selectedDocs = selectedDocs.filter((doc) => doc.sourceCode === options.sourceCode);
  }
  if (options.scamCategory) {
    selectedDocs = selectedDocs.filter((doc) => doc.scamCategory === options.scamCategory);
  }
  if (typeof options.limit === "number" && options.limit > 0) {
    selectedDocs = selectedDocs.slice(0, options.limit);
  }

  const repo = new PostgresAdvisoryRepository(db);
  const sourceIdByCode = new Map<string, string>();

  if (!dryRun) {
    for (const source of CURATED_ADVISORY_SOURCES) {
      const { id } = await repo.upsertSource(source);
      sourceIdByCode.set(source.code, id);
    }
  } else if (db.isConfigured) {
    const activeSources = await repo.listActiveSources();
    for (const s of activeSources) {
      sourceIdByCode.set(s.code, s.id);
    }
  }

  const report: IngestionRunReport = {
    dryRun,
    processedCount: 0,
    insertedCount: 0,
    supersededCount: 0,
    skippedUnchangedCount: 0,
    failedCount: 0,
    totalChunksWritten: 0,
    details: [],
  };

  const fetchDoc =
    options.fetcher ??
    ((url: string) =>
      fetchOfficialDocument(url, {
        maxBytes: options.maxBytes,
        timeoutMs: options.timeoutMs,
      }));

  for (const entry of selectedDocs) {
    report.processedCount += 1;
    try {
      const fetched = await fetchDoc(entry.canonicalUrl);
      const extracted = await extractAndNormalizeDocument({
        buffer: fetched.buffer,
        contentType: fetched.contentType,
        expectedFormat: entry.expectedFormat,
        fallbackSummary: entry.summary,
      });

      const chunks = await splitAdvisoryDocumentText(extracted.normalizedText);
      const sourceId = sourceIdByCode.get(entry.sourceCode);
      const existingActive =
        sourceId && db.isConfigured
          ? await repo.findActiveDocument(sourceId, entry.canonicalUrl, entry.language)
          : null;

      if (existingActive && existingActive.contentSha256 === extracted.contentSha256) {
        if (!dryRun) {
          await repo.touchDocumentVerified(existingActive.id);
        }
        report.skippedUnchangedCount += 1;
        report.details.push({
          externalRef: entry.externalRef,
          scamCategory: entry.scamCategory,
          language: entry.language,
          canonicalUrl: entry.canonicalUrl,
          action: dryRun ? "dry_run_unchanged" : "skipped_unchanged",
          chunkCount: chunks.length,
          contentSha256: extracted.contentSha256,
        });
        continue;
      }

      if (dryRun) {
        report.details.push({
          externalRef: entry.externalRef,
          scamCategory: entry.scamCategory,
          language: entry.language,
          canonicalUrl: entry.canonicalUrl,
          action: existingActive ? "dry_run_update" : "dry_run_new",
          chunkCount: chunks.length,
          contentSha256: extracted.contentSha256,
        });
        continue;
      }

      if (!sourceId) {
        throw new Error(`Missing source ID for manifest code ${entry.sourceCode}`);
      }

      const duplicateByHash = await repo.findDocumentByContentSha256(extracted.contentSha256);
      if (duplicateByHash) {
        report.skippedUnchangedCount += 1;
        report.details.push({
          externalRef: entry.externalRef,
          scamCategory: entry.scamCategory,
          language: entry.language,
          canonicalUrl: entry.canonicalUrl,
          action: "skipped_unchanged",
          chunkCount: chunks.length,
          contentSha256: extracted.contentSha256,
        });
        continue;
      }

      const vectors = await embeddingProvider!.embedBatch(
        chunks.map((c) => c.chunkText),
        { taskType: "retrieval_document", title: entry.title },
      );

      const embeddingModelLabel = embeddingProvider!.modelVersion;
      const embeddingDimensions = embeddingProvider!.dimensions;

      const lockKey = computeDocumentLockKey(sourceId, entry.canonicalUrl, entry.language);
      const writeOutcome = await db.withTransaction(async (tx) => {
        await tx.query("SELECT pg_advisory_xact_lock($1::bigint)", [lockKey]);
        const txRepo = new PostgresAdvisoryRepository(tx);

        // Re-verify inside lock so concurrent ingestion workers serialize cleanly
        const currentHashMatch = await txRepo.findDocumentByContentSha256(extracted.contentSha256);
        if (currentHashMatch) {
          if (currentHashMatch.status === "active") {
            await txRepo.touchDocumentVerified(currentHashMatch.id);
          }
          return { action: "skipped_unchanged" as const, chunksWritten: 0 };
        }

        const currentActive = await txRepo.findActiveDocument(
          sourceId,
          entry.canonicalUrl,
          entry.language,
        );

        const docPayload = {
          sourceId,
          externalRef: entry.externalRef,
          title: entry.title,
          language: entry.language,
          scamCategory: entry.scamCategory,
          canonicalUrl: entry.canonicalUrl,
          publishedAt: entry.publishedAtIso ? new Date(entry.publishedAtIso) : null,
          contentSha256: extracted.contentSha256,
          rawSummary: extracted.summary,
        };

        let docId: string;
        let action: "inserted" | "superseded";
        if (currentActive) {
          const res = await txRepo.supersedeAndInsertDocument(currentActive.id, docPayload);
          docId = res.id;
          action = "superseded";
        } else {
          const res = await txRepo.insertDocumentIfNew(docPayload);
          if (!res.id) {
            return { action: "skipped_unchanged" as const, chunksWritten: 0 };
          }
          docId = res.id;
          action = "inserted";
        }

        let chunksWritten = 0;
        for (let i = 0; i < chunks.length; i += 1) {
          const chunk = chunks[i];
          const vector = vectors[i];
          if (!chunk || !vector) {
            throw new Error(`Missing chunk or embedding vector at index ${i}`);
          }
          const insertedChunk = await txRepo.insertChunkIfNew({
            documentId: docId,
            chunkIndex: chunk.chunkIndex,
            chunkText: chunk.chunkText,
            chunkSha256: chunk.chunkSha256,
            tokenCount: chunk.estimatedTokenCount,
            embeddingModel: embeddingModelLabel,
            embeddingDimensions,
            embedding: vector,
          });
          if (!insertedChunk.duplicate) {
            chunksWritten += 1;
          }
        }

        return { action, chunksWritten };
      });

      if (writeOutcome.action === "inserted") {
        report.insertedCount += 1;
      } else if (writeOutcome.action === "superseded") {
        report.supersededCount += 1;
      } else {
        report.skippedUnchangedCount += 1;
      }
      report.totalChunksWritten += writeOutcome.chunksWritten;

      report.details.push({
        externalRef: entry.externalRef,
        scamCategory: entry.scamCategory,
        language: entry.language,
        canonicalUrl: entry.canonicalUrl,
        action: writeOutcome.action,
        chunkCount: writeOutcome.chunksWritten,
        contentSha256: extracted.contentSha256,
      });

      logger.info("advisory_document_ingested", {
        externalRef: entry.externalRef,
        scamCategory: entry.scamCategory,
        action: writeOutcome.action,
        chunksWritten: writeOutcome.chunksWritten,
      });
    } catch (err) {
      report.failedCount += 1;
      const message = err instanceof Error ? err.message : "Unknown ingestion error";
      report.details.push({
        externalRef: entry.externalRef,
        scamCategory: entry.scamCategory,
        language: entry.language,
        canonicalUrl: entry.canonicalUrl,
        action: "failed",
        chunkCount: 0,
        error: message,
      });
      logger.error("advisory_document_ingest_failed", {
        externalRef: entry.externalRef,
        error: message,
      });
    }
  }

  return report;
}
