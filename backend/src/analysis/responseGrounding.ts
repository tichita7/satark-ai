import type {
  LlmRiskLevel,
  ScamCategory,
  StructuredAssessmentOutput,
  WarningIconName,
} from "../ai/llmProvider";
import type { OcrSummaryMetadata } from "../ocr/ocrService";
import type { RetrievedAdvisoryChunk } from "../retrieval/knowledgeRetriever";
import type { UrlSummaryMetadata } from "../url/urlSecurityAnalyzer";
import {
  selectVerifiedReportingResources,
  type LocalizedText,
  type VerifiedReportingResource,
} from "./reportingAllowlist";
import {
  CATEGORY_LABELS,
  RISK_ASSESSMENT_TAGS,
  type LocalSignalDetectionResult,
} from "./scamSignalDetector";

export interface GroundedAdvisoryCitation {
  id: string;
  documentId: string;
  externalRef: string | null;
  sourceCode: string;
  sourceName: LocalizedText;
  documentTitle?: string;
  publishedAt?: string | null;
  publishedDateLabel?: LocalizedText | null;
  badgeText: LocalizedText;
  summary: string;
  supportExplanation?: LocalizedText;
  url: string;
  linkLabel: LocalizedText;
}

export interface GroundedAnalysisResponse {
  id: string;
  inputMode: "text" | "screenshot" | "url";
  isDemoFixture: false;
  resultLanguage: "en" | "hi";
  inputLanguage: "en" | "hi" | "hinglish" | "unknown";
  riskLevel: LlmRiskLevel;
  scamCategory: ScamCategory | null;
  assessmentTag: LocalizedText;
  categoryLabel: LocalizedText | null;
  headline: string;
  summary: string;
  warningSigns: Array<{
    id: string;
    icon: WarningIconName;
    title: string;
    description: string;
  }>;
  explanations: Array<{
    claim: string;
    supportingDocumentId: string;
    officialUrl: string;
    sourceName: string;
  }>;
  actions: Array<{
    id: string;
    title: string;
    description: string;
  }>;
  actionsToAvoid: string[];
  advisories: GroundedAdvisoryCitation[];
  reportingResources: VerifiedReportingResource[];
  uncertaintyNote: string;
  sanitizedSnippet: string;
  ocrMetadata?: OcrSummaryMetadata;
  urlMetadata?: UrlSummaryMetadata;
  meta: {
    analysisMode:
      | "agentic_llm_rag"
      | "deterministic_rag_fallback"
      | "early_exit_no_signals"
      | "fail_closed_privacy_block"
      | "insufficient_ocr_text"
      | "malformed_url";
    retrievalMode: string;
    deterministicRiskFloor: LlmRiskLevel;
    insufficientEvidence: boolean;
    stepsExecuted: number;
    latencyMs: number;
    llmUsed: boolean;
    model: string | null;
  };
}

const RISK_ORDER: Record<LlmRiskLevel, number> = {
  none: 0,
  insufficient: 1,
  caution: 2,
  high: 3,
};

const FORBIDDEN_GUARANTEE_REGEX =
  /\b(100%\s*safe|guaranteed\s*safe|completely\s*safe|definitely\s*safe|totally\s*safe|completely\s*legitimate|verified\s*safe|zero\s*risk)\b|शत-?प्रतिशत\s*सुरक्षित|पूरी\s*तरह\s*सुरक्षित|बिल्कुल\s*सुरक्षित/gi;

const INLINE_URL_REGEX = /(?:https?:\/\/|www\.)\S+/gi;

const NEGATION_BEFORE_REGEX =
  /(?:\b(?:not|never|cannot|can't|no|neither|nor|hardly)\b[^.!?]{0,28}|नहीं\s*)$/i;
const NEGATION_AFTER_REGEX = /^[^.!?।\n]{0,30}(?:नहीं|not\s+guaranteed)/i;

function isNegatedSafetyMatch(text: string, offset: number, matchLen: number): boolean {
  const before = text.slice(Math.max(0, offset - 35), offset);
  const after = text.slice(offset + matchLen, offset + matchLen + 35);
  return NEGATION_BEFORE_REGEX.test(before) || NEGATION_AFTER_REGEX.test(after);
}

export function hasAffirmativeSafetyGuarantee(text: string): boolean {
  const regex = new RegExp(FORBIDDEN_GUARANTEE_REGEX.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (!isNegatedSafetyMatch(text, match.index, match[0].length)) {
      return true;
    }
  }
  return false;
}

export function maxRiskSeverity(a: LlmRiskLevel, b: LlmRiskLevel): LlmRiskLevel {
  return RISK_ORDER[a] >= RISK_ORDER[b] ? a : b;
}

const PROTECTED_RESOURCES =
  "(?:1930|155260|cybercrime\\.gov\\.in|sancharsaathi\\.gov\\.in)";

const OFFICIAL_PROHIBITION_REGEX = new RegExp(
  `(?:\\b(?:do\\s+not\\s+(?:call|use|visit|trust)|don't\\s+(?:call|use|visit|trust)|avoid\\s+(?:calling|visiting|using|trusting)|never\\s+(?:call|trust|use|visit)|skip)\\b[^.!?।]{0,45}\\b${PROTECTED_RESOURCES}\\b|(?:कॉल\\s*(?:न|मत)\\s*करें|भरोसा\\s*न\\s*करें)[^.!?।]{0,35}${PROTECTED_RESOURCES}|${PROTECTED_RESOURCES}[^.!?।]{0,45}(?:पर\\s+कॉल\\s*(?:न|मत)\\s*करें|पर\\s+भरोसा\\s*न\\s*करें|से\\s+बचें))`,
  "i",
);

const OFFICIAL_ATTRIBUTIVE_MISINFO_REGEX = new RegExp(
  `(?:\\b(?:fake|scam|fraud(?:ulent)?|suspicious|bogus|malicious|phishing|unverified|spoo?f(?:ed)?)\\b\\s+(?:(?:the|a|an|this|that|alleged|cyber|cybercrime|government|gov|national)\\s+){0,2}(?:(?:helpline|number|portal|website|site|link|callers?)\\s+)?\\b${PROTECTED_RESOURCES}\\b|(?:नकली|फ़र्ज़ी|फर्जी|संदिग्ध)\\s+(?:(?:सरकारी|राष्ट्रीय|साइबर)\\s+)?(?:(?:हेल्पलाइन|नंबर|पोर्टल|वेबसाइट)\\s+)?${PROTECTED_RESOURCES})`,
  "i",
);

const OFFICIAL_PREDICATIVE_MISINFO_REGEX = new RegExp(
  `(?:\\b${PROTECTED_RESOURCES}\\b(?:\\s+(?:and\\s+${PROTECTED_RESOURCES}|helpline|number|portal|website|site|callers?)){0,3}\\s+(?:is|are|was|were|be|looks?|seems?|appears?|may\\s+be|might\\s+be|could\\s+be)\\s+(?:a\\s+|an\\s+|completely\\s+|totally\\s+|known\\s+|actually\\s+)?(?:fake|scam(?:mer)?s?|fraud(?:ulent)?|suspicious|bogus|malicious|phishing|unverified|spoo?f(?:ed)?)\\b|(?:${PROTECTED_RESOURCES})(?:\\s+(?:हेल्पलाइन|नंबर|पोर्टल|वेबसाइट)){0,2}\\s+(?:एक\\s+|कोई\\s+)?(?:नकली|फ़र्ज़ी|फर्जी|संदिग्ध|धोखाधड़ी\\s*(?:वाला|वाली|है|नंबर|हेल्पलाइन)))`,
  "i",
);

const SAFE_HELPLINE_NEGATION_REGEX =
  /\b(?:not\s+fake|not\s+a\s+scam|genuine|official|authentic|verified)\b|आधिकारिक|सत्यापित|असली/i;

export function containsOfficialResourceMisinformation(text: string): boolean {
  const match =
    OFFICIAL_PROHIBITION_REGEX.exec(text) ??
    OFFICIAL_ATTRIBUTIVE_MISINFO_REGEX.exec(text) ??
    OFFICIAL_PREDICATIVE_MISINFO_REGEX.exec(text);
  if (!match) {
    return false;
  }
  const windowStart = Math.max(0, match.index - 24);
  const windowEnd = Math.min(text.length, match.index + match[0].length + 24);
  const excerpt = text.slice(windowStart, windowEnd);
  return !SAFE_HELPLINE_NEGATION_REGEX.test(excerpt);
}

export function scrubUnsafeClaims(text: string, lang: "en" | "hi"): string {
  const replacementLabel =
    lang === "hi" ? "नीचे दिया गया आधिकारिक पोर्टल" : "the official portal listed below";
  const withoutUrls = text.replace(INLINE_URL_REGEX, replacementLabel);
  return withoutUrls.replace(FORBIDDEN_GUARANTEE_REGEX, (match, _p1, offset: number, full: string) => {
    if (isNegatedSafetyMatch(full, offset, match.length)) {
      return match;
    }
    return lang === "hi"
      ? "अनिश्चित (सुरक्षा का भरोसा नहीं)"
      : "unverified (safety cannot be assured)";
  });
}

function formatPublishedDateLabel(publishedAt: string | null): LocalizedText | null {
  if (!publishedAt) {
    return null;
  }
  const date = new Date(publishedAt);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const enDate = date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const hiDate = date.toLocaleDateString("hi-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return {
    en: `Published ${enDate}`,
    hi: `प्रकाशित ${hiDate}`,
  };
}

function isNoisyExtractionText(text: string): boolean {
  if (!text) return true;
  if (/Skip to main content|Table of Contents|Subject Page No|Posted On:|RK\/VV\/|Press Releases \(\d+/i.test(text)) {
    return true;
  }
  // Legacy non-Unicode Devanagari PDF font artifacts (broken halant/matra spacing)
  if (/\u093F\u0938\u094D\s+\u0924\u0941|\u0915\u093E\u0930\u094D\u0923|\u0926\u0942\s+\u0930\u0938\u0902\u091A\u093E\u0930/.test(text)) {
    return true;
  }
  // Visual poster fragments with excessive uppercase words or underscores
  const alphaWords = text.split(/\s+/).filter(Boolean);
  const uppercaseWords = alphaWords.filter((w) => w.length >= 3 && w === w.toUpperCase() && /[A-Z]/.test(w));
  return alphaWords.length >= 6 && uppercaseWords.length / alphaWords.length > 0.45;
}

function extractCleanSentenceExcerpt(rawChunk: string, maxChars = 280): string | null {
  const cleaned = rawChunk
    .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, " ")
    .replace(/_{3,}|\*{4,}/g, " ")
    .replace(/^[.,;:!?\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || isNoisyExtractionText(cleaned)) {
    return null;
  }

  const sentences = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && !isNoisyExtractionText(s));

  if (sentences.length === 0) {
    return null;
  }

  let combined = "";
  for (const sentence of sentences) {
    const candidate = combined ? `${combined} ${sentence}` : sentence;
    if (candidate.length > maxChars) {
      break;
    }
    combined = candidate;
  }

  if (combined) {
    return combined;
  }

  // Single first sentence fits cleanly on word boundary if longer than maxChars
  const first = sentences[0]!;
  if (first.length <= maxChars) {
    return first;
  }
  const cut = first.slice(0, maxChars).replace(/\s+\S*$/, "").trim();
  return cut ? `${cut}…` : null;
}

function buildSourceGroundedSummary(chunk: RetrievedAdvisoryChunk): string {
  const docSummary = chunk.documentSummary?.replace(/\s+/g, " ").trim() ?? "";
  const cleanExcerpt = extractCleanSentenceExcerpt(chunk.chunkText, 240);

  if (docSummary) {
    if (
      cleanExcerpt &&
      docSummary.length < 180 &&
      !docSummary.toLowerCase().includes(cleanExcerpt.slice(0, 32).toLowerCase()) &&
      docSummary.length + cleanExcerpt.length + 1 <= 360
    ) {
      const normalizedDocSummary = /[.!?।]$/.test(docSummary) ? docSummary : `${docSummary}.`;
      return `${normalizedDocSummary} ${cleanExcerpt}`;
    }
    return /[.!?।]$/.test(docSummary) ? docSummary : `${docSummary}.`;
  }

  if (cleanExcerpt) {
    return cleanExcerpt;
  }

  return `${chunk.documentTitle} — Official advisory published by ${chunk.sourceName}.`;
}

function buildSupportExplanation(params: {
  chunk: RetrievedAdvisoryChunk;
  matchingClaim?: string;
  finalCategory: ScamCategory | null;
}): LocalizedText {
  if (params.matchingClaim) {
    return {
      en: params.matchingClaim,
      hi: params.matchingClaim,
    };
  }

  const category = params.finalCategory
    ? CATEGORY_LABELS[params.finalCategory]
    : {
        en: "digital fraud indicators",
        hi: "डिजिटल धोखाधड़ी संकेतों",
      };

  return {
    en: `Supports this assessment with verified ${params.chunk.sourceShortName} guidance addressing ${category.en.toLowerCase()}.`,
    hi: `${params.chunk.sourceShortName} की सत्यापित सलाह से ${category.hi} से जुड़े संकेतों की पुष्टि होती है।`,
  };
}

export function formatGroundedAdvisories(
  chunks: readonly RetrievedAdvisoryChunk[],
  preferredDocIds?: readonly string[],
  context?: {
    explanations?: readonly { claim: string; supportingDocumentId: string }[];
    finalCategory?: ScamCategory | null;
  },
): GroundedAdvisoryCitation[] {
  const preferredSet =
    preferredDocIds && preferredDocIds.length > 0 ? new Set(preferredDocIds) : null;

  const selected = preferredSet
    ? chunks.filter((chunk) => preferredSet.has(chunk.documentId))
    : [];
  const finalChunks = selected.length > 0 ? selected : chunks.slice(0, 3);

  const explanationByDocId = new Map<string, string>();
  for (const exp of context?.explanations ?? []) {
    if (!explanationByDocId.has(exp.supportingDocumentId)) {
      explanationByDocId.set(exp.supportingDocumentId, exp.claim);
    }
  }

  return finalChunks.slice(0, 3).map((chunk) => {
    const publishedLabel = formatPublishedDateLabel(chunk.publishedAt);
    const matchingClaim = explanationByDocId.get(chunk.documentId);

    return {
      id: chunk.externalRef ?? chunk.documentId,
      documentId: chunk.documentId,
      externalRef: chunk.externalRef,
      sourceCode: chunk.sourceCode,
      sourceName: {
        en: chunk.sourceName,
        hi: chunk.sourceName,
      },
      documentTitle: chunk.documentTitle,
      publishedAt: chunk.publishedAt,
      publishedDateLabel: publishedLabel,
      badgeText: publishedLabel ?? {
        en: "Official Advisory",
        hi: "आधिकारिक सलाह",
      },
      summary: buildSourceGroundedSummary(chunk),
      supportExplanation: buildSupportExplanation({
        chunk,
        matchingClaim,
        finalCategory: context?.finalCategory ?? null,
      }),
      url: chunk.officialUrl,
      linkLabel: {
        en: `Read official advisory (${chunk.sourceShortName})`,
        hi: `आधिकारिक सलाह पढ़ें (${chunk.sourceShortName})`,
      },
    };
  });
}

export function buildDeterministicAssessment(params: {
  signalsResult: LocalSignalDetectionResult;
  retrievedChunks: readonly RetrievedAdvisoryChunk[];
  resultLanguage: "en" | "hi";
  inputMode?: "text" | "screenshot" | "url";
  blockedByPrivacy?: boolean;
  unreadableOcr?: boolean;
  malformedUrl?: boolean;
  ocrSummary?: OcrSummaryMetadata;
}): StructuredAssessmentOutput {
  const lang = params.resultLanguage;
  const { minimumRiskFloor, primaryCategory, signals } = params.signalsResult;

  if (params.unreadableOcr) {
    return {
      riskLevel: "insufficient",
      scamCategory: null,
      headline:
        lang === "hi"
          ? "स्क्रीनशॉट से पर्याप्त स्पष्ट पाठ नहीं पढ़ा जा सका"
          : "Could not extract enough readable text from this screenshot",
      summary:
        lang === "hi"
          ? "चित्र धुंधला, बहुत छोटा या बिना पाठ का हो सकता है। स्पष्ट स्क्रीनशॉट दोबारा अपलोड करें या संदेश का पाठ सीधे पेस्ट करें।"
          : "The uploaded screenshot appears blurry, blank, or low-contrast. Upload a clearer screenshot or paste the message text directly.",
      warningSigns: [],
      explanations: [],
      immediateActions: [
        {
          title: lang === "hi" ? "स्पष्ट स्क्रीनशॉट या टेक्स्ट जांचें:" : "Retry with clearer image or text:",
          description:
            lang === "hi"
              ? "संदेश को ज़ूम करके साफ स्क्रीनशॉट अपलोड करें या मुख्य पाठ कॉपी-पेस्ट करें।"
              : "Upload an uncropped high-contrast screenshot or paste the message text in Text mode.",
        },
      ],
      actionsToAvoid: [
        lang === "hi"
          ? "जब तक स्रोत सत्यापित न हो, किसी भी लिंक, QR या OTP अनुरोध पर भरोसा न करें।"
          : "Never tap links, scan QR codes, or share OTPs/PINs from an unverified screenshot.",
      ],
      citedDocumentIds: [],
      uncertaintyNote:
        lang === "hi"
          ? `OCR गुणवत्ता स्थिति: ${params.ocrSummary?.qualityStatus ?? "empty_or_unreadable"}। पठनीय पाठ के बिना सुरक्षा या जोखिम की पुष्टि नहीं की जा सकती।`
          : `OCR quality status: ${params.ocrSummary?.qualityStatus ?? "empty_or_unreadable"}. No message can be guaranteed safe without readable inspection.`,
    };
  }

  if (params.malformedUrl) {
    return {
      riskLevel: "insufficient",
      scamCategory: null,
      headline:
        lang === "hi"
          ? "दिया गया URL स्वरूप अमान्य या अधूरा है"
          : "Submitted URL format is incomplete or invalid",
      summary:
        lang === "hi"
          ? "सतर्क AI इस लिंक की संरचना की जांच नहीं कर सका और सुरक्षा कारणों से किसी भी बाहरी लिंक को नहीं खोलता।"
          : "Satark AI could not parse a complete web domain from the submitted string and never visits external links automatically.",
      warningSigns: [],
      explanations: [],
      immediateActions: [
        {
          title: lang === "hi" ? "पूरा लिंक जांचें:" : "Check the complete link:",
          description:
            lang === "hi"
              ? "यदि आपने अनजान स्रोत से लिंक प्राप्त किया है, तो उसे खोलने के बजाय सीधे बैंक या आधिकारिक वेबसाइट पर जाएं।"
              : "Verify directly by typing your bank or government agency's official website instead of copying partial links.",
        },
      ],
      actionsToAvoid: [
        lang === "hi"
          ? "अधूरे या अज्ञात लिंक को ब्राउज़र में खोलकर विवरण न भरें।"
          : "Do not open unfamiliar or truncated links or enter banking details.",
      ],
      citedDocumentIds: [],
      uncertaintyNote:
        lang === "hi"
          ? "अधूरे URL के आधार पर कोई सुरक्षा गारंटी नहीं दी जा सकती।"
          : "No safety assurance can be made from a malformed or unparsed URL.",
    };
  }

  if (params.blockedByPrivacy) {
    return {
      riskLevel: "insufficient",
      scamCategory: null,
      headline:
        lang === "hi"
          ? "प्राइवेसी सुरक्षा जांच के कारण पूर्ण विश्लेषण रोका गया"
          : "Full automated check paused by privacy safeguard",
      summary:
        lang === "hi"
          ? "संदेश में ऐसे संवेदनशील या अमान्य पैटर्न मिले जिन्हें सुरक्षित रूप से अलग नहीं किया जा सका। सतर्क AI कच्चे निजी डेटा को बाहरी AI सेवाओं को नहीं भेजता।"
          : "Input contained sensitive or control patterns that could not be safely sanitized. Satark AI fails closed and never transmits raw user text externally.",
      warningSigns: [],
      explanations: [],
      immediateActions: [
        {
          title: lang === "hi" ? "आधिकारिक वेबसाइट स्वयं जांचें:" : "Verify independently:",
          description:
            lang === "hi"
              ? "लिंक पर क्लिक न करें; बैंक या सरकारी सेवा के लिए स्वयं आधिकारिक वेबसाइट या 1930 हेल्पलाइन का उपयोग करें।"
              : "Do not tap unfamiliar links; contact your bank or call 1930 directly if money or urgency is involved.",
        },
      ],
      actionsToAvoid: [
        lang === "hi"
          ? "किसी भी अनजान व्यक्ति के साथ OTP, PIN या पासवर्ड साझा न करें।"
          : "Never share OTPs, UPI PINs, passwords, or remote-access permissions.",
      ],
      citedDocumentIds: [],
      uncertaintyNote:
        lang === "hi"
          ? "सीमित स्थानीय जांच के आधार पर कोई सुरक्षा गारंटी नहीं दी जा सकती।"
          : "No safety guarantee can be made from blocked or incomplete inspection.",
    };
  }

  if (minimumRiskFloor === "none" || minimumRiskFloor === "insufficient") {
    const isPaymentClaim = Boolean(params.signalsResult.isPaymentNotificationClaim);
    const isPaymentScreenshot = params.inputMode === "screenshot" && isPaymentClaim;

    if (isPaymentScreenshot) {
      return {
        riskLevel: "insufficient",
        scamCategory: null,
        headline:
          lang === "hi"
            ? "भुगतान सूचना स्क्रीनशॉट की पुष्टि केवल OCR से नहीं हो सकती"
            : "Payment notification screenshot cannot be verified by OCR alone",
        summary:
          lang === "hi"
            ? `इस स्क्रीनशॉट के पाठ में स्पष्ट धोखाधड़ी के शब्द नहीं मिले। हालांकि OCR केवल चित्र में दिखने वाला टेक्स्ट पढ़ सकता है (स्पष्टता ${params.ocrSummary?.confidence ?? 0}%)—यह प्रमाणित नहीं कर सकता कि बैंक या UPI खाते में वास्तव में पैसे आए हैं।`
            : `No obvious fraud wording was found in the extracted text, and OCR clarity (${params.ocrSummary?.confidence ?? 0}%) only measures text legibility—not payment authenticity. Screenshots can be altered or staged, so OCR cannot verify real bank or UPI settlement.`,
        warningSigns: [],
        explanations: [],
        immediateActions: [
          {
            title:
              lang === "hi"
                ? "आधिकारिक बैंक या UPI ऐप में शेष राशि जांचें"
                : "Verify directly in your official bank or UPI app",
            description:
              lang === "hi"
                ? "सामान सौंपने या किसी 'गलती से भेजे गए पैसे' को वापस करने से पहले अपना बैंक स्टेटमेंट या पासबुक स्वयं खोलकर देखें।"
                : "Open your official mobile banking app, passbook, or UPI transaction history directly before releasing goods or sending any refund.",
          },
          {
            title:
              lang === "hi"
                ? "भुगतान की वास्तविक स्थिति की प्रतीक्षा करें"
                : "Confirm settled balance before acting",
            description:
              lang === "hi"
                ? "केवल किसी व्यक्ति द्वारा भेजे गए स्क्रीनशॉट या SMS पर भरोसा न करें; बैंक विवरण में वास्तविक क्रेडिट जांचें।"
                : "Never rely solely on a forwarded notification screenshot—confirm actual cleared funds in your account statement.",
          },
        ],
        actionsToAvoid: [
          lang === "hi"
            ? "केवल स्क्रीनशॉट देखकर UPI PIN न डालें, OTP साझा न करें, और तुरंत 'रिफंड' न भेजें।"
            : "Do not enter your UPI PIN, share OTPs, or transfer money back based solely on a payment screenshot.",
        ],
        citedDocumentIds: [],
        uncertaintyNote:
          lang === "hi"
            ? "OCR पठनीयता और भुगतान की वैधता अलग हैं; सतर्क AI स्क्रीनशॉट से लेनदेन के असली होने की पुष्टि नहीं करता।"
            : "OCR readability is separate from payment authenticity. Satark AI does not classify all payment alerts as scams, nor can it verify bank settlement.",
      };
    }

    const isPaymentTextOnly = isPaymentClaim && params.inputMode !== "screenshot";
    return {
      riskLevel: isPaymentTextOnly ? "insufficient" : minimumRiskFloor,
      scamCategory: null,
      headline: isPaymentTextOnly
        ? lang === "hi"
          ? "बिना स्वतंत्र बैंक जांच के भुगतान संदेश की पुष्टि नहीं की जा सकती"
          : "Standalone payment notification cannot be confirmed without checking your bank app"
        : minimumRiskFloor === "insufficient"
          ? lang === "hi"
            ? "जोखिम तय करने के लिए पर्याप्त संकेत नहीं मिले"
            : "Not enough context to assess scam risk reliably"
          : lang === "hi"
            ? "सामान्य घोटाला पैटर्न नहीं मिले — फिर भी सावधान रहें"
            : "No common scam warning patterns detected — still verify independently",
      summary: isPaymentTextOnly
        ? lang === "hi"
          ? "इस भुगतान संदेश में सामान्य धोखाधड़ी के संकेत नहीं मिले, लेकिन केवल टेक्स्ट या सूचना से वास्तविक बैंक क्रेडिट की पुष्टि नहीं होती। आगे बढ़ने से पहले आधिकारिक बैंक या UPI ऐप जांचें।"
          : "No obvious scam patterns were matched in this payment alert, though plain text notifications alone cannot prove actual bank settlement. Confirm the credit directly inside your official bank or UPI app."
        : minimumRiskFloor === "insufficient"
          ? lang === "hi"
            ? "दिया गया इनपुट बहुत छोटा या अधूरा है। बिना पूरे संदर्भ के संभावित जोखिम या प्रामाणिकता की पुष्टि नहीं की जा सकती।"
            : "The submitted input has too little context to verify intent. Always treat unexpected requests for money, links, or personal details with caution."
          : params.inputMode === "url"
            ? lang === "hi"
              ? "स्थानीय URL संरचना जांच में सामान्य फ़िशिंग संकेत नहीं मिले, लेकिन सतर्क AI वेबसाइट को खोलकर नहीं देखता और किसी भी लिंक के सुरक्षित होने की गारंटी नहीं देता।"
              : "Static local URL heuristics did not detect common phishing indicators. Satark AI never visits or scans live websites and cannot guarantee that any URL is safe."
            : lang === "hi"
              ? "स्थानीय जांच में सामान्य डिजिटल धोखाधड़ी के स्पष्ट संकेत नहीं मिले, लेकिन कोई भी प्रणाली किसी संदेश के सुरक्षित होने की गारंटी नहीं दे सकती।"
              : "Local pattern checks did not find strong fraud indicators, though automated checks cannot guarantee that any message or sender is safe or authentic.",
      warningSigns: [],
      explanations: [],
      immediateActions: isPaymentTextOnly
        ? [
            {
              title:
                lang === "hi"
                  ? "आधिकारिक बैंक या UPI ऐप से जांचें"
                  : "Check your official bank or UPI app directly",
              description:
                lang === "hi"
                  ? "लेनदेन की वास्तविक स्थिति की पुष्टि अपने आधिकारिक बैंकिंग ऐप में पासबुक/इतिहास से करें।"
                  : "Open your bank app or UPI transaction history independently to confirm whether the transaction actually cleared.",
            },
          ]
        : [
            {
              title: lang === "hi" ? "अलग माध्यम से पुष्टि करें" : "Verify via an independent channel",
              description:
                lang === "hi"
                  ? "यदि संदेश में पैसे, खाता जानकारी या लिंक की बात है, तो आधिकारिक ऐप या पहले से सेव नंबर से पुष्टि करें।"
                  : "If the sender later asks for money, personal details, or urgent action, verify using a trusted official number.",
            },
          ],
      actionsToAvoid: [
        lang === "hi"
          ? "अनिश्चित स्थिति में OTP, UPI PIN या निजी दस्तावेज़ न भेजें।"
          : "Never share OTPs, UPI PINs, or ID numbers based solely on an unverified message.",
      ],
      citedDocumentIds: [],
      uncertaintyNote:
        lang === "hi"
          ? "सतर्क AI किसी भी संदेश के पूरी तरह सुरक्षित होने की गारंटी नहीं देता।"
          : "Satark AI cannot guarantee that any message, caller, or URL is genuine or safe.",
    };
  }

  const categoryTitle = primaryCategory ? CATEGORY_LABELS[primaryCategory][lang] : "";
  const isHigh = minimumRiskFloor === "high";

  const headline = isHigh
    ? lang === "hi"
      ? `${categoryTitle || "डिजिटल धोखाधड़ी"} के मज़बूत चेतावनी संकेत मिले`
      : `Strong warning signs of ${categoryTitle || "digital scam"} detected`
    : lang === "hi"
      ? "संदिग्ध संकेत मिले — आगे बढ़ने से पहले जांच करें"
      : "Caution advised: suspicious indicators detected";

  const topDoc = params.retrievedChunks[0];
  const citedIds = topDoc ? params.retrievedChunks.slice(0, 2).map((c) => c.documentId) : [];
  const explanations = topDoc
    ? [
        {
          claim:
            lang === "hi"
              ? `${topDoc.sourceShortName} की सलाह ऐसे ही धोखाधड़ी के तरीकों और आधिकारिक रिपोर्टिंग कदमों की पुष्टि करती है।`
              : `Official guidance from ${topDoc.sourceShortName} aligns with these fraud patterns and recommends strict non-disclosure.`,
          supportingDocumentId: topDoc.documentId,
        },
      ]
    : [];

  return {
    riskLevel: minimumRiskFloor,
    scamCategory: primaryCategory,
    headline,
    summary:
      lang === "hi"
        ? `इस संदेश में ${signals.length} चेतावनी संकेत मिले हैं (${signals.map((s) => s.title.hi).slice(0, 2).join("; ")})। कोई भी कदम उठाने या पैसे भेजने से पहले आधिकारिक स्रोत से पुष्टि करें।`
        : `Detected ${signals.length} fraud warning indicator(s): ${signals.map((s) => s.title.en).slice(0, 2).join("; ")}. Pause and verify independently before replying, clicking, or transferring money.`,
    warningSigns: signals.slice(0, 5).map((s) => ({
      icon: s.icon,
      title: s.title[lang],
      description: s.description[lang],
    })),
    explanations,
    immediateActions: [
      {
        title: lang === "hi" ? "रुकें और संवाद रोकें:" : "Pause and stop engaging:",
        description:
          lang === "hi"
            ? "दबाव में आकर तुरंत जवाब न दें; कॉल काटें या विश्वसनीय परिवारजन से सलाह लें।"
            : "Do not respond under pressure; end the call or check calmly with a trusted family member.",
      },
      {
        title: lang === "hi" ? "आधिकारिक हेल्पलाइन से जांचें:" : "Verify via official channels:",
        description:
          lang === "hi"
            ? "किसी भी वित्तीय नुकसान या संदिग्ध कॉल की रिपोर्ट 1930 या आधिकारिक सरकारी पोर्टल पर करें।"
            : "If targeted or financially affected, call 1930 or report via the verified government portals listed below.",
      },
    ],
    actionsToAvoid: [
      lang === "hi"
        ? "UPI PIN, OTP, CVV या बैंक पासवर्ड साझा न करें और अज्ञात APK डाउनलोड न करें।"
        : "Do not enter UPI PIN, share OTP/CVV, install unknown APKs, or join screen-sharing sessions.",
    ],
    citedDocumentIds: citedIds,
    uncertaintyNote:
      lang === "hi"
        ? "यह आकलन स्थानीय पैटर्न और उपलब्ध सलाहों पर आधारित है; अनजान संदेशों के प्रति सतर्क रहें।"
        : "Automated risk assessments support awareness only and cannot guarantee authenticity or safety.",
  };
}

function isWarningSignGroundedToSignals(params: {
  sign: StructuredAssessmentOutput["warningSigns"][number];
  detectedCodes: ReadonlySet<string>;
  signals: readonly LocalSignalDetectionResult["signals"][number][];
}): boolean {
  if (params.detectedCodes.size === 0) {
    return false;
  }

  if (params.sign.sourceSignalCode) {
    if (!params.detectedCodes.has(params.sign.sourceSignalCode)) {
      return false;
    }
  }

  const combined = `${params.sign.title} ${params.sign.description}`;
  if (
    /\b(skype|video[\s_-]?call|stay on camera)\b|वीडियो\s*कॉल/i.test(combined) &&
    !params.detectedCodes.has("video_call_coercion")
  ) {
    return false;
  }
  if (
    /\b(fake badge|police uniform|forged id card|forged badge)\b|नकली\s*(बैज|वर्दी|आईडी)/i.test(
      combined,
    )
  ) {
    return false;
  }
  if (
    /\b(upi[\s_-]?pin|qr\s*(code|scan)|collect\s*request)\b|यूपीआई\s*पिन/i.test(combined) &&
    !params.detectedCodes.has("upi_pin_for_receipt")
  ) {
    return false;
  }
  if (
    /\b(anydesk|teamviewer|quicksupport|screen[\s_-]?shar(?:e|ing)|\.apk)\b|स्क्रीन\s*शेयर/i.test(
      combined,
    ) &&
    !params.detectedCodes.has("remote_access_or_sideloaded_apk") &&
    !params.detectedCodes.has("url_suspicious_download_apk")
  ) {
    return false;
  }

  return true;
}

function normalizeActionTitle(rawTitle: string): string {
  return rawTitle.trim().replace(/[:\s]+$/, "");
}

function assessmentContainsOfficialMisinfo(assessment: StructuredAssessmentOutput): boolean {
  const texts: string[] = [
    assessment.headline,
    assessment.summary,
    assessment.uncertaintyNote,
    ...assessment.warningSigns.flatMap((s) => [s.title, s.description]),
    ...assessment.explanations.map((e) => e.claim),
    ...assessment.immediateActions.flatMap((a) => [a.title, a.description]),
    ...assessment.actionsToAvoid,
  ];
  return texts.some((text) => containsOfficialResourceMisinformation(text));
}

export function finalizeGroundedResponse(params: {
  requestId: string;
  inputMode?: "text" | "screenshot" | "url";
  resultLanguage: "en" | "hi";
  signalsResult: LocalSignalDetectionResult;
  retrievedChunks: readonly RetrievedAdvisoryChunk[];
  assessment: StructuredAssessmentOutput;
  insufficientEvidence: boolean;
  analysisMode: GroundedAnalysisResponse["meta"]["analysisMode"];
  retrievalMode: string;
  stepsExecuted: number;
  latencyMs: number;
  llmUsed: boolean;
  modelName: string | null;
  ocrMetadata?: OcrSummaryMetadata;
  urlMetadata?: UrlSummaryMetadata;
}): GroundedAnalysisResponse {
  const lang = params.resultLanguage;
  const retrievedMap = new Map(params.retrievedChunks.map((c) => [c.documentId, c]));

  let activeAssessment = params.assessment;
  let effectiveAnalysisMode = params.analysisMode;
  let effectiveLlmUsed = params.llmUsed;
  let effectiveModelName = params.modelName;

  // Enforce deterministic safe fallback if LLM output misrepresents official 1930 / gov portals
  if (params.llmUsed && assessmentContainsOfficialMisinfo(params.assessment)) {
    activeAssessment = buildDeterministicAssessment({
      signalsResult: params.signalsResult,
      retrievedChunks: params.retrievedChunks,
      resultLanguage: lang,
      inputMode: params.inputMode,
      ocrSummary: params.ocrMetadata,
    });
    effectiveAnalysisMode = "deterministic_rag_fallback";
    effectiveLlmUsed = false;
    effectiveModelName = null;
  }

  // Deterministic warning floor cannot be downgraded by LLM reasoning
  const enforcedRiskLevel = maxRiskSeverity(
    params.signalsResult.minimumRiskFloor,
    activeAssessment.riskLevel,
  );

  const finalCategory = activeAssessment.scamCategory ?? params.signalsResult.primaryCategory;

  // Reject any fabricated document IDs not present in retrievedChunks
  const verifiedCitedIds = activeAssessment.citedDocumentIds.filter((id) =>
    retrievedMap.has(id),
  );
  const verifiedExplanations = activeAssessment.explanations
    .filter((exp) => retrievedMap.has(exp.supportingDocumentId))
    .map((exp) => {
      const chunk = retrievedMap.get(exp.supportingDocumentId)!;
      return {
        claim: scrubUnsafeClaims(exp.claim, lang),
        supportingDocumentId: chunk.documentId,
        officialUrl: chunk.officialUrl,
        sourceName: chunk.sourceName,
      };
    });

  const groundedAdvisories =
    params.insufficientEvidence || params.retrievedChunks.length === 0
      ? []
      : formatGroundedAdvisories(params.retrievedChunks, verifiedCitedIds, {
          explanations: verifiedExplanations,
          finalCategory,
        });

  const reportingResources = selectVerifiedReportingResources(finalCategory, enforcedRiskLevel);

  // Strictly validate LLM warning signs against actually detected signals in user input
  const detectedCodes = new Set(params.signalsResult.signals.map((s) => s.code));
  const groundedLlmSigns: Array<{
    id: string;
    icon: GroundedAnalysisResponse["warningSigns"][number]["icon"];
    title: string;
    description: string;
  }> = [];
  const seenCodes = new Set<string>();

  for (let idx = 0; idx < activeAssessment.warningSigns.length; idx += 1) {
    const sign = activeAssessment.warningSigns[idx]!;
    if (
      !isWarningSignGroundedToSignals({
        sign,
        detectedCodes,
        signals: params.signalsResult.signals,
      })
    ) {
      continue;
    }
    if (sign.sourceSignalCode) {
      if (seenCodes.has(sign.sourceSignalCode)) {
        continue;
      }
      seenCodes.add(sign.sourceSignalCode);
    }
    groundedLlmSigns.push({
      id: `sign-${groundedLlmSigns.length + 1}`,
      icon: sign.icon,
      title: scrubUnsafeClaims(sign.title, lang),
      description: scrubUnsafeClaims(sign.description, lang),
    });
  }

  const finalWarningSigns =
    detectedCodes.size === 0
      ? []
      : groundedLlmSigns.length > 0
        ? groundedLlmSigns
        : params.signalsResult.signals.slice(0, 5).map((s) => ({
            id: s.id,
            icon: s.icon,
            title: s.title[lang],
            description: s.description[lang],
          }));

  return {
    id: params.requestId,
    inputMode: params.inputMode ?? "text",
    isDemoFixture: false,
    resultLanguage: lang,
    inputLanguage: params.signalsResult.inputLanguage,
    riskLevel: enforcedRiskLevel,
    scamCategory: finalCategory,
    assessmentTag: RISK_ASSESSMENT_TAGS[enforcedRiskLevel],
    categoryLabel: finalCategory ? CATEGORY_LABELS[finalCategory] : null,
    headline: scrubUnsafeClaims(activeAssessment.headline, lang),
    summary: scrubUnsafeClaims(activeAssessment.summary, lang),
    warningSigns: finalWarningSigns,
    explanations: verifiedExplanations,
    actions: activeAssessment.immediateActions.map((act, idx) => ({
      id: `action-${idx + 1}`,
      title: normalizeActionTitle(scrubUnsafeClaims(act.title, lang)),
      description: scrubUnsafeClaims(act.description, lang).trim(),
    })),
    actionsToAvoid: activeAssessment.actionsToAvoid.map((a) => scrubUnsafeClaims(a, lang)),
    advisories: groundedAdvisories,
    reportingResources,
    uncertaintyNote: scrubUnsafeClaims(activeAssessment.uncertaintyNote, lang),
    sanitizedSnippet: params.signalsResult.sanitizedSnippet,
    ...(params.ocrMetadata ? { ocrMetadata: params.ocrMetadata } : {}),
    ...(params.urlMetadata ? { urlMetadata: params.urlMetadata } : {}),
    meta: {
      analysisMode: effectiveAnalysisMode,
      retrievalMode: params.retrievalMode,
      deterministicRiskFloor: params.signalsResult.minimumRiskFloor,
      insufficientEvidence: params.insufficientEvidence,
      stepsExecuted: params.stepsExecuted,
      latencyMs: params.latencyMs,
      llmUsed: effectiveLlmUsed,
      model: effectiveModelName,
    },
  };
}
