/**
 * Validates and formats an embedding array into a pgvector literal string `[v1,v2,...]`.
 * Prevents injection by requiring every element to be a finite number and checking dimensions.
 */
export function formatVectorLiteral(embedding: readonly number[], expectedDimensions: number): string {
  if (!Number.isInteger(expectedDimensions) || expectedDimensions <= 0) {
    throw new Error(`Invalid expectedDimensions: ${expectedDimensions}`);
  }
  if (embedding.length !== expectedDimensions) {
    throw new Error(
      `Embedding dimension mismatch: expected ${expectedDimensions}, received ${embedding.length}`,
    );
  }
  const formatted = embedding.map((value, index) => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`Invalid non-finite embedding value at index ${index}`);
    }
    return String(value);
  });
  return `[${formatted.join(",")}]`;
}
