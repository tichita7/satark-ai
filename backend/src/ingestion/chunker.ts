import crypto from "node:crypto";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

export interface DocumentChunkItem {
  chunkIndex: number;
  chunkText: string;
  chunkSha256: string;
  estimatedTokenCount: number;
}

export interface ChunkingOptions {
  chunkSize?: number;
  chunkOverlap?: number;
}

const DEFAULT_CHUNK_SIZE = 1600;
const DEFAULT_CHUNK_OVERLAP = 200;

export async function splitAdvisoryDocumentText(
  normalizedText: string,
  options: ChunkingOptions = {},
): Promise<DocumentChunkItem[]> {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: options.chunkSize ?? DEFAULT_CHUNK_SIZE,
    chunkOverlap: options.chunkOverlap ?? DEFAULT_CHUNK_OVERLAP,
    separators: ["\n\n", "\n", "। ", ". ", "? ", "! ", "; ", ", ", " ", ""],
  });

  const rawChunks = await splitter.splitText(normalizedText);
  const cleanedChunks = rawChunks
    .map((chunk) =>
      chunk
        .replace(/^[.,;:!?\s]+/, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    )
    .filter((chunk) => chunk.length >= 40);

  // Deduplicate identical slices within the same document before assigning sequential indexes
  const seenHashes = new Set<string>();
  const result: DocumentChunkItem[] = [];

  for (const chunkText of cleanedChunks) {
    const chunkSha256 = crypto.createHash("sha256").update(chunkText).digest("hex");
    if (seenHashes.has(chunkSha256)) {
      continue;
    }
    seenHashes.add(chunkSha256);

    result.push({
      chunkIndex: result.length,
      chunkText,
      chunkSha256,
      estimatedTokenCount: Math.max(1, Math.ceil(chunkText.length / 2.5)),
    });
  }

  return result;
}
