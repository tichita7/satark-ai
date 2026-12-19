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
  badgeText: LocalizedText;
  summary: string;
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

export function scrubUnsafeClaims(text: string, lang: "en" | "hi"): string {
  const withoutUrls = text.replace(INLINE_URL_REGEX, "[verified portal below]");
  return withoutUrls.replace(FORBIDDEN_GUARANTEE_REGEX, (match, _p1, offset: number, full: string) => {
    if (isNegatedSafetyMatch(full, offset, match.length)) {
      return match;
    }
    return lang === "hi"
      ? "अनिश्चित (सुरक्षा का भरोसा नहीं)"
      : "unverified (safety cannot be assured)";
  });
}

export function formatGroundedAdvisories(
  chunks: readonly RetrievedAdvisoryChunk[],
  preferredDocIds?: readonly string[],
): GroundedAdvisoryCitation[] {
  const preferredSet =
    preferredDocIds && preferredDocIds.length > 0 ? new Set(preferredDocIds) : null;

  const selected = preferredSet
    ? chunks.filter((chunk) => preferredSet.has(chunk.documentId))
    : [];
  const finalChunks = selected.length > 0 ? selected : chunks.slice(0, 3);

  return finalChunks.slice(0, 3).map((chunk) => ({
    id: chunk.externalRef ?? chunk.documentId,
    documentId: chunk.documentId,
    externalRef: chunk.externalRef,
    sourceCode: chunk.sourceCode,
    sourceName: {
      en: chunk.sourceName,
      hi: chunk.sourceName,
    },
    badgeText: {
      en: `${chunk.sourceShortName} · Verified Advisory`,
      hi: `${chunk.sourceShortName} · सत्यापित सलाह`,
    },
    summary: chunk.chunkText.slice(0, 260).replace(/\s+/g, " ").trim(),
    url: chunk.officialUrl,
    linkLabel: {
      en: `Read official advisory (${chunk.sourceShortName})`,
      hi: `आधिकारिक सलाह पढ़ें (${chunk.sourceShortName})`,
    },
  }));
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
    return {
      riskLevel: minimumRiskFloor,
      scamCategory: null,
      headline:
        minimumRiskFloor === "insufficient"
          ? lang === "hi"
            ? "जोखिम तय करने के लिए पर्याप्त संकेत नहीं मिले"
            : "Not enough context to assess scam risk reliably"
          : lang === "hi"
            ? "सामान्य घोटाला पैटर्न नहीं मिले — फिर भी सावधान रहें"
            : "No common scam warning patterns detected — still verify independently",
      summary:
        minimumRiskFloor === "insufficient"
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
      immediateActions: [
        {
          title: lang === "hi" ? "अलग माध्यम से पुष्टि करें:" : "Verify via an independent channel:",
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

  // Deterministic warning floor cannot be downgraded by LLM reasoning
  const enforcedRiskLevel = maxRiskSeverity(
    params.signalsResult.minimumRiskFloor,
    params.assessment.riskLevel,
  );

  const finalCategory = params.assessment.scamCategory ?? params.signalsResult.primaryCategory;

  // Reject any fabricated document IDs not present in retrievedChunks
  const verifiedCitedIds = params.assessment.citedDocumentIds.filter((id) =>
    retrievedMap.has(id),
  );
  const verifiedExplanations = params.assessment.explanations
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
      : formatGroundedAdvisories(params.retrievedChunks, verifiedCitedIds);

  const reportingResources = selectVerifiedReportingResources(finalCategory, enforcedRiskLevel);

  // Merge deterministic high-severity warning signs if LLM omitted them
  const llmSigns = params.assessment.warningSigns.map((sign, idx) => ({
    id: `sign-${idx + 1}`,
    icon: sign.icon,
    title: scrubUnsafeClaims(sign.title, lang),
    description: scrubUnsafeClaims(sign.description, lang),
  }));

  const finalWarningSigns =
    llmSigns.length > 0
      ? llmSigns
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
    headline: scrubUnsafeClaims(params.assessment.headline, lang),
    summary: scrubUnsafeClaims(params.assessment.summary, lang),
    warningSigns: finalWarningSigns,
    explanations: verifiedExplanations,
    actions: params.assessment.immediateActions.map((act, idx) => ({
      id: `action-${idx + 1}`,
      title: scrubUnsafeClaims(act.title, lang),
      description: scrubUnsafeClaims(act.description, lang),
    })),
    actionsToAvoid: params.assessment.actionsToAvoid.map((a) => scrubUnsafeClaims(a, lang)),
    advisories: groundedAdvisories,
    reportingResources,
    uncertaintyNote: scrubUnsafeClaims(params.assessment.uncertaintyNote, lang),
    sanitizedSnippet: params.signalsResult.sanitizedSnippet,
    ...(params.ocrMetadata ? { ocrMetadata: params.ocrMetadata } : {}),
    ...(params.urlMetadata ? { urlMetadata: params.urlMetadata } : {}),
    meta: {
      analysisMode: params.analysisMode,
      retrievalMode: params.retrievalMode,
      deterministicRiskFloor: params.signalsResult.minimumRiskFloor,
      insufficientEvidence: params.insufficientEvidence,
      stepsExecuted: params.stepsExecuted,
      latencyMs: params.latencyMs,
      llmUsed: params.llmUsed,
      model: params.modelName,
    },
  };
}
