import sharp, { type Metadata } from "sharp";
import { AppError } from "../middleware/errorHandler";

export type AllowedImageMimeType = "image/png" | "image/jpeg" | "image/webp";

export interface ImageValidationOptions {
  maxFileBytes: number;
  maxInputPixels: number;
  minWidth?: number;
  minHeight?: number;
}

export interface ValidatedPreprocessedImage {
  mimeType: AllowedImageMimeType;
  sizeBytes: number;
  originalWidth: number;
  originalHeight: number;
  processedWidth: number;
  processedHeight: number;
  orientationNormalized: boolean;
  preprocessedBuffer: Buffer;
}

const ALLOWED_MIME_SET = new Set<AllowedImageMimeType>([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const SHARP_FORMAT_TO_MIME: Record<string, AllowedImageMimeType> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

/**
 * Inspects file magic bytes independently of filename or HTTP Content-Type header
 * to block spoofed MIME uploads (e.g., SVG, HTML, PDF, or executables renamed as PNG).
 */
export function detectImageMagicSignature(buffer: Buffer): AllowedImageMimeType | null {
  if (buffer.length < 12) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function isAllowedImageMimeType(mime: string): mime is AllowedImageMimeType {
  return ALLOWED_MIME_SET.has(mime.toLowerCase() as AllowedImageMimeType);
}

/**
 * Validates file signature, MIME type, size bounds, decompression pixel limits,
 * and applies EXIF orientation + contrast-normalized grayscale preprocessing for OCR.
 */
export async function validateAndPreprocessScreenshot(
  buffer: Buffer,
  declaredMimeType: string,
  options: ImageValidationOptions,
): Promise<ValidatedPreprocessedImage> {
  if (buffer.length === 0) {
    throw new AppError("Uploaded image file is empty.", 400, "EMPTY_IMAGE_FILE");
  }

  if (buffer.length > options.maxFileBytes) {
    throw new AppError(
      `Uploaded image exceeds maximum size limit of ${options.maxFileBytes} bytes.`,
      413,
      "IMAGE_TOO_LARGE",
    );
  }

  const normalizedMime = declaredMimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!isAllowedImageMimeType(normalizedMime)) {
    throw new AppError(
      "Unsupported image format. Only PNG, JPEG, and WebP screenshots are accepted.",
      415,
      "UNSUPPORTED_MEDIA_TYPE",
    );
  }

  const signatureMime = detectImageMagicSignature(buffer);
  if (!signatureMime) {
    throw new AppError(
      "File content does not match a supported PNG, JPEG, or WebP signature.",
      400,
      "INVALID_IMAGE_SIGNATURE",
    );
  }

  if (signatureMime !== normalizedMime) {
    throw new AppError(
      "Uploaded file signature does not match declared image MIME type.",
      400,
      "MIME_SIGNATURE_MISMATCH",
    );
  }

  const minWidth = options.minWidth ?? 32;
  const minHeight = options.minHeight ?? 32;

  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, {
      limitInputPixels: options.maxInputPixels,
      failOn: "error",
    }).metadata();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/pixel limit|exceeds pixel limit|too many pixels/i.test(msg)) {
      throw new AppError(
        "Image dimensions exceed maximum safe pixel limit.",
        413,
        "IMAGE_PIXEL_LIMIT_EXCEEDED",
      );
    }
    throw new AppError("Image file is corrupted or unreadable.", 400, "INVALID_IMAGE_CONTENT");
  }

  const decodedFormat = metadata.format ? SHARP_FORMAT_TO_MIME[metadata.format] : undefined;
  if (!decodedFormat || decodedFormat !== signatureMime) {
    throw new AppError(
      "Decoded image container format does not match verified signature.",
      400,
      "INVALID_IMAGE_CONTENT",
    );
  }

  const origW = metadata.width ?? 0;
  const origH = metadata.height ?? 0;
  if (origW < minWidth || origH < minHeight) {
    throw new AppError(
      `Image dimensions (${origW}x${origH}) are too small for readable screenshot analysis.`,
      400,
      "IMAGE_TOO_SMALL",
    );
  }

  if (origW * origH > options.maxInputPixels) {
    throw new AppError(
      "Image dimensions exceed maximum safe pixel limit.",
      413,
      "IMAGE_PIXEL_LIMIT_EXCEEDED",
    );
  }

  if (metadata.pages && metadata.pages > 1) {
    throw new AppError(
      "Animated or multi-frame images are not supported for screenshot OCR.",
      400,
      "ANIMATED_IMAGE_NOT_SUPPORTED",
    );
  }

  const orientationNormalized = Boolean(metadata.orientation && metadata.orientation > 1);

  try {
    // Rotate per EXIF first without enlarging into huge dimensions
    let pipeline = sharp(buffer, {
      limitInputPixels: options.maxInputPixels,
      failOn: "error",
    }).rotate();

    const rotatedMeta = await pipeline.metadata();
    const effectiveWidth = rotatedMeta.width ?? origW;

    if (effectiveWidth < 1100) {
      const targetWidth = Math.min(1800, Math.max(effectiveWidth * 2, 1100));
      pipeline = pipeline.resize({
        width: targetWidth,
        kernel: sharp.kernel.lanczos3,
      });
    } else if (effectiveWidth > 2400) {
      pipeline = pipeline.resize({
        width: 2400,
        height: 2400,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    const { data: preprocessedBuffer, info } = await pipeline
      .grayscale()
      .normalize()
      .png({ compressionLevel: 6 })
      .toBuffer({ resolveWithObject: true });

    return {
      mimeType: signatureMime,
      sizeBytes: buffer.length,
      originalWidth: origW,
      originalHeight: origH,
      processedWidth: info.width,
      processedHeight: info.height,
      orientationNormalized,
      preprocessedBuffer,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/pixel limit/i.test(msg)) {
      throw new AppError(
        "Image dimensions exceed maximum safe pixel limit.",
        413,
        "IMAGE_PIXEL_LIMIT_EXCEEDED",
      );
    }
    throw new AppError("Failed to decode or preprocess image buffer.", 400, "INVALID_IMAGE_CONTENT");
  }
}
