import Busboy from "busboy";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "../middleware/errorHandler";
import { isAllowedImageMimeType } from "../ocr/imageValidator";

export interface UploadedScreenshotFile {
  buffer: Buffer;
  mimeType: string;
  sizeBytes: number;
}

declare global {
  namespace Express {
    interface Request {
      uploadedScreenshot?: UploadedScreenshotFile;
      uploadResultLanguage?: "en" | "hi";
    }
  }
}

export interface ImageUploadMiddlewareOptions {
  uploadTimeoutMs?: number;
}

export function createImageUploadMiddleware(
  maxFileBytes: number,
  options: ImageUploadMiddlewareOptions = {},
): RequestHandler {
  const uploadTimeoutMs = Math.max(25, options.uploadTimeoutMs ?? 15_000);
  const maxTotalRequestBytes = maxFileBytes + 32_768;

  return (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.headers["content-type"] ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return next(
        new AppError(
          "Screenshot upload requires Content-Type: multipart/form-data.",
          400,
          "INVALID_MULTIPART_REQUEST",
        ),
      );
    }

    const declaredLength = Number(req.headers["content-length"]);
    if (Number.isFinite(declaredLength) && declaredLength > maxTotalRequestBytes) {
      return next(
        new AppError(
          `Multipart upload exceeds maximum size limit of ${maxFileBytes} bytes.`,
          413,
          "IMAGE_TOO_LARGE",
        ),
      );
    }

    let settled = false;
    let fileChunks: Buffer[] = [];
    let busboy: Busboy.Busboy | undefined;

    const cleanupStreams = () => {
      fileChunks = [];
      clearTimeout(uploadTimer);
      res.off("close", onResponseClose);
      req.off("aborted", onAborted);
      req.off("data", onRawRequestData);
      if (busboy) {
        req.unpipe(busboy);
      }
    };

    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      cleanupStreams();
      next(err);
    };

    const onResponseClose = () => {
      if (!settled && !res.writableFinished && !req.complete) {
        finish(new AppError("Image upload cancelled by client.", 499, "REQUEST_CANCELLED"));
      }
    };

    const onAborted = () => {
      finish(new AppError("Image upload aborted by client.", 499, "REQUEST_CANCELLED"));
    };

    let rawBytesSeen = 0;
    const onRawRequestData = (chunk: Buffer) => {
      rawBytesSeen += chunk.length;
      if (rawBytesSeen > maxTotalRequestBytes) {
        busboy?.destroy();
        finish(
          new AppError(
            `Multipart upload exceeds maximum total size limit of ${maxTotalRequestBytes} bytes.`,
            413,
            "IMAGE_TOO_LARGE",
          ),
        );
      }
    };

    const uploadTimer = setTimeout(() => {
      finish(
        new AppError(
          "Screenshot upload timed out before completing transfer.",
          408,
          "UPLOAD_TIMEOUT",
        ),
      );
      busboy?.destroy();
      req.resume();
    }, uploadTimeoutMs);
    uploadTimer.unref();

    try {
      busboy = Busboy({
        headers: req.headers,
        limits: {
          files: 1,
          fields: 5,
          parts: 6,
          fieldSize: 64,
          fileSize: maxFileBytes,
        },
      });
    } catch {
      return finish(
        new AppError("Malformed multipart upload headers.", 400, "INVALID_MULTIPART_REQUEST"),
      );
    }

    let fileReceived = false;
    let totalBytes = 0;
    let declaredMime = "";
    let hitFilesLimit = false;
    let hitPartsOrFieldsLimit = false;
    let hitFileSizeLimit = false;
    let resultLanguage: "en" | "hi" = "en";

    req.on("data", onRawRequestData);
    req.on("aborted", onAborted);
    res.on("close", onResponseClose);

    busboy.on("field", (name, val) => {
      if (name === "resultLanguage") {
        const trimmed = val.trim().toLowerCase();
        if (trimmed === "hi" || trimmed === "en") {
          resultLanguage = trimmed;
        } else {
          finish(
            new AppError("resultLanguage must be 'en' or 'hi'.", 400, "VALIDATION_ERROR"),
          );
        }
      }
    });

    busboy.on("filesLimit", () => {
      hitFilesLimit = true;
    });

    busboy.on("fieldsLimit", () => {
      hitPartsOrFieldsLimit = true;
    });

    busboy.on("partsLimit", () => {
      hitPartsOrFieldsLimit = true;
    });

    busboy.on("file", (fieldName, stream, info) => {
      if (fieldName !== "screenshot" && fieldName !== "image" && fieldName !== "file") {
        stream.resume();
        return;
      }

      if (fileReceived) {
        hitFilesLimit = true;
        stream.resume();
        return;
      }

      fileReceived = true;
      declaredMime = (info.mimeType || "").toLowerCase();

      if (!isAllowedImageMimeType(declaredMime)) {
        stream.resume();
        finish(
          new AppError(
            "Unsupported image format. Only PNG, JPEG, and WebP screenshots are accepted.",
            415,
            "UNSUPPORTED_MEDIA_TYPE",
          ),
        );
        return;
      }

      stream.on("limit", () => {
        hitFileSizeLimit = true;
        fileChunks = [];
        stream.resume();
      });

      stream.on("data", (chunk: Buffer) => {
        if (hitFileSizeLimit || settled) return;
        totalBytes += chunk.length;
        if (totalBytes > maxFileBytes) {
          hitFileSizeLimit = true;
          fileChunks = [];
          return;
        }
        fileChunks.push(chunk);
      });
    });

    busboy.on("error", () => {
      finish(new AppError("Failed to parse multipart image upload.", 400, "INVALID_MULTIPART_REQUEST"));
    });

    busboy.on("close", () => {
      if (settled) return;

      if (hitFilesLimit) {
        return finish(
          new AppError("Only one screenshot file may be uploaded per request.", 400, "TOO_MANY_FILES"),
        );
      }

      if (hitPartsOrFieldsLimit) {
        return finish(
          new AppError("Multipart request exceeded allowed field or part limits.", 400, "INVALID_MULTIPART_REQUEST"),
        );
      }

      if (hitFileSizeLimit) {
        return finish(
          new AppError(
            `Uploaded image exceeds maximum size limit of ${maxFileBytes} bytes.`,
            413,
            "IMAGE_TOO_LARGE",
          ),
        );
      }

      if (!fileReceived) {
        return finish(
          new AppError(
            "Missing non-empty screenshot file in multipart field 'screenshot'.",
            400,
            "MISSING_IMAGE_FILE",
          ),
        );
      }

      if (totalBytes === 0) {
        return finish(
          new AppError("Uploaded image file is empty.", 400, "EMPTY_IMAGE_FILE"),
        );
      }

      req.uploadedScreenshot = {
        buffer: Buffer.concat(fileChunks),
        mimeType: declaredMime,
        sizeBytes: totalBytes,
      };
      req.uploadResultLanguage = resultLanguage;
      finish();
    });

    req.pipe(busboy);
  };
}
