import crypto from "node:crypto";
import * as cheerio from "cheerio";
import { PDFParse } from "pdf-parse";
import { AppError } from "../middleware/errorHandler";

export interface ExtractedDocumentContent {
  title: string | null;
  normalizedText: string;
  contentSha256: string;
  summary: string;
}

export function normalizeUnicodeText(raw: string): string {
  return raw
    .normalize("NFC")
    // Strip zero-width joiners/markers that break tokenization, keep Devanagari & standard punctuation
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    // Strip non-printable ASCII control chars except newline and tab
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    // Collapse horizontal whitespace
    .replace(/[ \t\r\f\v]+/g, " ")
    // Collapse excessive blank lines while preserving paragraph boundaries
    .replace(/\n[ \t]*\n+/g, "\n\n")
    .trim();
}

function decodeHtmlBuffer(buffer: Buffer, contentType: string): string {
  const match = contentType.match(/charset=([a-zA-Z0-9_-]+)/i);
  const rawCharset = (match?.[1] || "utf-8").toLowerCase();
  const label =
    rawCharset === "iso-8859-1" || rawCharset === "latin1" ? "windows-1252" : rawCharset;
  try {
    return new TextDecoder(label).decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

export function extractHtmlText(
  buffer: Buffer,
  contentType = "text/html; charset=utf-8",
): { title: string | null; text: string } {
  const html = decodeHtmlBuffer(buffer, contentType);
  const $ = cheerio.load(html);

  const pageTitle = $("title").first().text().replace(/\s+/g, " ").trim() || null;

  $("script, style, noscript, iframe, svg, nav, header, footer, aside, input, select, textarea, button").remove();
  $(".breadcrumb, .breadcrumbs, .sidebar, .menu, .navbar, #header, #footer, #PdfDiv, .skip-main, .accessibility, #divLeftMenu, #divArchive, .archive, #ctl00_ContentPlaceHolder1_divLeft").remove();

  // Prefer single main article container when present, fallback to body
  const mainContainer = $("#pnlPressRelease, main, article, #content, .content").first();
  const root = mainContainer.length > 0 ? mainContainer : $("body");

  const blocks: string[] = [];
  const seenBlocks = new Set<string>();
  root.find("h1, h2, h3, h4, p, li, td, div").each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    // Skip container divs that wrap other block elements to prevent duplicate extraction
    if (tag === "div" && $(el).find("p, h1, h2, h3, h4, li, table, div").length > 0) {
      return;
    }
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text.length < 2) {
      return;
    }
    if (
      /^(skip to main content|not pressed|change language|search the website|back to previous page|all months|archives|top)$/i.test(
        text,
      ) ||
      /^(?:january|february|march|april|may|june|july|august|september|october|november|december|(?:19|20)\d{2})$/i.test(
        text,
      )
    ) {
      return;
    }
    const fingerprint = text.toLowerCase();
    if (text.length >= 20 && seenBlocks.has(fingerprint)) {
      return;
    }
    seenBlocks.add(fingerprint);
    blocks.push(text);
  });

  const combined = blocks.length > 0 ? blocks.join("\n\n") : root.text();
  return {
    title: pageTitle,
    text: combined,
  };
}

export async function extractPdfText(buffer: Buffer): Promise<{ title: string | null; text: string }> {
  const parser = new PDFParse({ data: buffer });
  try {
    const [textResult, infoResult] = await Promise.all([
      parser.getText(),
      parser.getInfo().catch(() => undefined),
    ]);
    const rawTitle = infoResult?.info?.Title;
    const title = typeof rawTitle === "string" && rawTitle.trim() ? rawTitle.trim() : null;
    // Strip pdf-parse page footer markers like "-- 3 of 40 --" and underscore/asterisk rules
    const cleanedPages = (textResult.text || "")
      .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, "\n")
      .replace(/_{3,}|\*{4,}/g, " ")
      // Collapse immediately duplicated headings common in layered poster PDFs
      .replace(/\b([A-Za-z][A-Za-z0-9\s,'’\-]{4,45}?)\s+\1\b/gi, "$1");
    return {
      title,
      text: cleanedPages,
    };
  } finally {
    await parser.destroy();
  }
}

export async function extractAndNormalizeDocument(params: {
  buffer: Buffer;
  contentType: string;
  expectedFormat: "html" | "pdf";
  fallbackSummary: string;
}): Promise<ExtractedDocumentContent> {
  const isPdf =
    params.contentType.includes("application/pdf") || params.expectedFormat === "pdf";

  const rawExtracted = isPdf
    ? await extractPdfText(params.buffer)
    : extractHtmlText(params.buffer, params.contentType);

  const normalizedText = normalizeUnicodeText(rawExtracted.text);
  if (normalizedText.length < 100) {
    throw new AppError(
      `Extracted document text too short (${normalizedText.length} chars); refusing corrupt/empty ingest.`,
      422,
      "INGEST_EMPTY_EXTRACTION",
    );
  }

  const contentSha256 = crypto.createHash("sha256").update(normalizedText).digest("hex");
  const summary =
    params.fallbackSummary.trim() || normalizedText.slice(0, 320).replace(/\n+/g, " ");

  return {
    title: rawExtracted.title,
    normalizedText,
    contentSha256,
    summary,
  };
}
