import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createWorker, type Worker } from "tesseract.js";
import engData from "@tesseract.js-data/eng";
import hinData from "@tesseract.js-data/hin";
import { AppError } from "../middleware/errorHandler";
import type { Logger } from "../utils/logger";
import {
  validateAndPreprocessScreenshot,
  type AllowedImageMimeType,
} from "./imageValidator";

export type OcrQualityStatus = "good" | "low_confidence" | "empty_or_unreadable";
export type OcrDetectedScripts = "en" | "hi" | "mixed" | "unknown";

export interface OcrSummaryMetadata {
  confidence: number;
  qualityStatus: OcrQualityStatus;
  detectedScripts: OcrDetectedScripts;
  extractedCharCount: number;
  readableWordCount: number;
  mimeType: AllowedImageMimeType;
  width: number;
  height: number;
  orientationNormalized: boolean;
  ocrDurationMs: number;
}

export interface OcrExtractionResult {
  extractedText: string;
  summary: OcrSummaryMetadata;
}

export interface OcrExtractOptions {
  declaredMimeType: string;
  signal?: AbortSignal;
}

export interface OcrEngine {
  extractText(imageBuffer: Buffer, options: OcrExtractOptions): Promise<OcrExtractionResult>;
  shutdown(): Promise<void>;
}

export interface TesseractOcrEngineOptions {
  maxFileBytes?: number;
  maxInputPixels?: number;
  timeoutMs?: number;
  maxWorkers?: number;
  minConfidence?: number;
  logger?: Logger;
}

function stagePinnedTessdataDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "satark-tessdata-"));
  fs.copyFileSync(
    path.join(engData.langPath, "eng.traineddata.gz"),
    path.join(dir, "eng.traineddata.gz"),
  );
  fs.copyFileSync(
    path.join(hinData.langPath, "hin.traineddata.gz"),
    path.join(dir, "hin.traineddata.gz"),
  );
  return dir;
}

export function normalizeExtractedOcrText(rawText: string): string {
  return rawText
    .normalize("NFC")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function evaluateOcrTextQuality(
  rawText: string,
  rawConfidence: number,
  minConfidence = 35,
): {
  extractedText: string;
  confidence: number;
  qualityStatus: OcrQualityStatus;
  detectedScripts: OcrDetectedScripts;
  extractedCharCount: number;
  readableWordCount: number;
} {
  const extractedText = normalizeExtractedOcrText(rawText);
  const confidence = Math.max(0, Math.min(100, Math.round(rawConfidence * 100) / 100));
  const latinWords = extractedText.match(/[A-Za-z]{2,}/g) ?? [];
  const devanagariWords = extractedText.match(/[\u0900-\u097F]{2,}/g) ?? [];
  const readableWords = latinWords.length + devanagariWords.length;
  const readableChars = (extractedText.match(/[A-Za-z0-9\u0900-\u097F]/g) ?? []).length;

  let detectedScripts: OcrDetectedScripts = "unknown";
  if (latinWords.length > 0 && devanagariWords.length > 0) {
    detectedScripts = "mixed";
  } else if (devanagariWords.length > 0) {
    detectedScripts = "hi";
  } else if (latinWords.length > 0) {
    detectedScripts = "en";
  }

  let qualityStatus: OcrQualityStatus = "good";
  if (readableWords < 2 || readableChars < 10) {
    qualityStatus = "empty_or_unreadable";
  } else if (confidence < minConfidence) {
    qualityStatus = "low_confidence";
  }

  return {
    extractedText,
    confidence,
    qualityStatus,
    detectedScripts,
    extractedCharCount: extractedText.length,
    readableWordCount: readableWords,
  };
}

interface PooledWorker {
  worker: Worker;
  busy: boolean;
}

export class TesseractOcrEngine implements OcrEngine {
  private readonly maxFileBytes: number;
  private readonly maxInputPixels: number;
  private readonly timeoutMs: number;
  private readonly maxWorkers: number;
  private readonly minConfidence: number;
  private readonly logger?: Logger;

  private tessdataDir: string | null = null;
  private readonly pool: PooledWorker[] = [];
  private readonly waitQueue: Array<{
    resolve: (slot: PooledWorker) => void;
    reject: (err: unknown) => void;
  }> = [];
  private creatingWorkers = 0;
  private isShuttingDown = false;

  constructor(options: TesseractOcrEngineOptions = {}) {
    this.maxFileBytes = options.maxFileBytes ?? 10_485_760;
    this.maxInputPixels = options.maxInputPixels ?? 25_000_000;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxWorkers = Math.max(1, Math.min(4, options.maxWorkers ?? 2));
    this.minConfidence = options.minConfidence ?? 35;
    this.logger = options.logger;
  }

  private ensureTessdataDir(): string {
    if (!this.tessdataDir) {
      this.tessdataDir = stagePinnedTessdataDir();
    }
    return this.tessdataDir;
  }

  private async spawnWorker(): Promise<PooledWorker> {
    const dir = this.ensureTessdataDir();
    const worker = await createWorker(["eng", "hin"], 1, {
      langPath: dir,
      cachePath: dir,
      cacheMethod: "readOnly",
      gzip: true,
    });
    if (this.isShuttingDown) {
      await worker.terminate().catch(() => {});
      throw new AppError("OCR engine is shutting down.", 503, "OCR_UNAVAILABLE");
    }
    const pooled: PooledWorker = { worker, busy: true };
    this.pool.push(pooled);
    return pooled;
  }

  private async acquireWorker(signal?: AbortSignal): Promise<PooledWorker> {
    if (this.isShuttingDown) {
      throw new AppError("OCR engine is shutting down.", 503, "OCR_UNAVAILABLE");
    }
    if (signal?.aborted) {
      throw new AppError("OCR request aborted by client.", 499, "REQUEST_CANCELLED");
    }

    const idle = this.pool.find((item) => !item.busy);
    if (idle) {
      idle.busy = true;
      return idle;
    }

    if (this.pool.length + this.creatingWorkers < this.maxWorkers) {
      this.creatingWorkers += 1;
      try {
        return await this.spawnWorker();
      } finally {
        this.creatingWorkers = Math.max(0, this.creatingWorkers - 1);
      }
    }

    const maxQueue = this.maxWorkers * 2;
    if (this.waitQueue.length >= maxQueue) {
      throw new AppError(
        "Screenshot OCR queue is full. Please retry shortly.",
        503,
        "OCR_BUSY",
      );
    }

    return new Promise<PooledWorker>((resolve, reject) => {
      const entry = { resolve, reject };
      this.waitQueue.push(entry);

      if (signal) {
        const onAbort = () => {
          const idx = this.waitQueue.indexOf(entry);
          if (idx !== -1) {
            this.waitQueue.splice(idx, 1);
            reject(new AppError("OCR request aborted while queued.", 499, "REQUEST_CANCELLED"));
          }
        };
        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }

  private releaseWorker(slot: PooledWorker, destroy = false): void {
    if (destroy) {
      const idx = this.pool.indexOf(slot);
      if (idx !== -1) {
        this.pool.splice(idx, 1);
      }
      void slot.worker.terminate().catch(() => {});
      return;
    }

    const nextWaiter = this.waitQueue.shift();
    if (nextWaiter && !this.isShuttingDown) {
      slot.busy = true;
      nextWaiter.resolve(slot);
      return;
    }

    slot.busy = false;
  }

  async extractText(imageBuffer: Buffer, options: OcrExtractOptions): Promise<OcrExtractionResult> {
    const startedAt = Date.now();
    const validated = await validateAndPreprocessScreenshot(imageBuffer, options.declaredMimeType, {
      maxFileBytes: this.maxFileBytes,
      maxInputPixels: this.maxInputPixels,
    });

    if (options.signal?.aborted) {
      throw new AppError("Screenshot analysis cancelled.", 499, "REQUEST_CANCELLED");
    }

    const slot = await this.acquireWorker(options.signal);
    let destroyWorker = false;

    try {
      const recognitionPromise = slot.worker.recognize(validated.preprocessedBuffer);
      const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
      const raceSignal = options.signal
        ? AbortSignal.any([options.signal, timeoutSignal])
        : timeoutSignal;

      const ocrOutput = await new Promise<Awaited<typeof recognitionPromise>>((resolve, reject) => {
        if (raceSignal.aborted) {
          destroyWorker = true;
          reject(
            timeoutSignal.aborted && !options.signal?.aborted
              ? new AppError("Screenshot OCR exceeded execution timeout.", 504, "OCR_TIMEOUT")
              : new AppError("Screenshot OCR cancelled.", 499, "REQUEST_CANCELLED"),
          );
          return;
        }

        const onAbort = () => {
          destroyWorker = true;
          reject(
            timeoutSignal.aborted && !options.signal?.aborted
              ? new AppError("Screenshot OCR exceeded execution timeout.", 504, "OCR_TIMEOUT")
              : new AppError("Screenshot OCR cancelled.", 499, "REQUEST_CANCELLED"),
          );
        };

        raceSignal.addEventListener("abort", onAbort, { once: true });

        recognitionPromise.then(
          (res) => {
            raceSignal.removeEventListener("abort", onAbort);
            resolve(res);
          },
          (err) => {
            raceSignal.removeEventListener("abort", onAbort);
            destroyWorker = true;
            reject(err);
          },
        );
      });

      const evaluated = evaluateOcrTextQuality(
        ocrOutput.data.text,
        ocrOutput.data.confidence,
        this.minConfidence,
      );

      const ocrDurationMs = Math.max(0, Date.now() - startedAt);
      this.logger?.info("ocr_extraction_completed", {
        mimeType: validated.mimeType,
        width: validated.originalWidth,
        height: validated.originalHeight,
        confidence: evaluated.confidence,
        qualityStatus: evaluated.qualityStatus,
        detectedScripts: evaluated.detectedScripts,
        extractedCharCount: evaluated.extractedCharCount,
        durationMs: ocrDurationMs,
      });

      return {
        extractedText: evaluated.extractedText,
        summary: {
          confidence: evaluated.confidence,
          qualityStatus: evaluated.qualityStatus,
          detectedScripts: evaluated.detectedScripts,
          extractedCharCount: evaluated.extractedCharCount,
          readableWordCount: evaluated.readableWordCount,
          mimeType: validated.mimeType,
          width: validated.originalWidth,
          height: validated.originalHeight,
          orientationNormalized: validated.orientationNormalized,
          ocrDurationMs,
        },
      };
    } catch (err) {
      destroyWorker = true;
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError("Failed to run local OCR on uploaded screenshot.", 500, "OCR_PROCESSING_ERROR");
    } finally {
      this.releaseWorker(slot, destroyWorker);
    }
  }

  async shutdown(): Promise<void> {
    this.isShuttingDown = true;
    while (this.waitQueue.length > 0) {
      const waiter = this.waitQueue.shift();
      waiter?.reject(new AppError("OCR engine stopped during server shutdown.", 503, "OCR_UNAVAILABLE"));
    }

    const workers = this.pool.splice(0, this.pool.length);
    await Promise.allSettled(workers.map((slot) => slot.worker.terminate()));

    if (this.tessdataDir) {
      try {
        fs.rmSync(this.tessdataDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors for temp directory on shutdown
      }
      this.tessdataDir = null;
    }
  }
}
