import { AppError } from "../middleware/errorHandler";

export type QueryScamCategoryHint =
  | "digital-arrest"
  | "upi"
  | "banking"
  | "jobs"
  | "impersonation"
  | "courier";

export interface SanitizedScamQuery {
  sanitizedQuery: string;
  ftsKeywords: string[];
  matchedCategories: QueryScamCategoryHint[];
  detectedSignals: string[];
  embeddingAllowed: boolean;
  sanitizationGuaranteed: boolean;
  blockReason?: string;
}

interface PatternRule {
  id: string;
  category: QueryScamCategoryHint;
  patterns: RegExp[];
  canonicalDescriptor: string;
  ftsTerms: string[];
}

const PATTERN_RULES: readonly PatternRule[] = [
  {
    id: "digital_arrest",
    category: "digital-arrest",
    patterns: [
      /\bdigital[\s_-]?arrest\b/i,
      /\b(cbi|ed|ncb|narcotics|cyber[\s_-]?cell|cyber[\s_-]?police|crime[\s_-]?branch|customs[\s_-]?officer|trai)\b/i,
      /\b(skype|video[\s_-]?call|stay on (camera|video)|money laundering|fir|arrest warrant|summons|supreme court)\b/i,
      /डिजिटल\s*अरेस्ट|सीबीआई|नारकोटिक्स|गिरफ्तार|गिरफ्तारी|वीडियो\s*कॉल|वारंट|पुलिस\s*केस|थाना|मनी\s*लॉन्ड्रिंग|कस्टम्स/u,
      /\b(giraftar|giraftari|thana|video call pe ruko|case darj|warrant)\b/i,
    ],
    canonicalDescriptor:
      "digital arrest law enforcement CBI police customs video call coercion helpline 1930 डिजिटल अरेस्ट गिरफ्तारी",
    ftsTerms: [
      "digital",
      "arrest",
      "cbi",
      "police",
      "customs",
      "video",
      "call",
      "coercion",
      "impersonation",
      "1930",
      "trai",
      "डिजिटल",
      "अरेस्ट",
      "पुलिस",
    ],
  },
  {
    id: "upi_qr_fraud",
    category: "upi",
    patterns: [
      /\b(upi[\s_-]?pin|collect[\s_-]?request|scan[\s_-]?qr|qr[\s_-]?code|jump[\s_-]?deposit)\b/i,
      /\b(receive money|accept refund|cashback|olx|quikr|buyer advance|enter pin|approve payment)\b/i,
      /यूपीआई|पिन\s*(डाल|दर्ज|भेज)|क्यूआर\s*कोड|पैसे\s*(पाने|प्राप्त|रिसीव)|कलेक्ट\s*रिक्वेस्ट|कैशबैक|रिफंड/u,
      /\b(upi|pin daal|pin dalo|paise receive|paise milenge|qr scan|refund pin|collect req)\b/i,
    ],
    canonicalDescriptor:
      "UPI PIN fraud collect request QR code scan receiving money refund trap jump deposit यूपीआई पिन क्यूआर कोड धोखाधड़ी",
    ftsTerms: [
      "upi",
      "pin",
      "qr",
      "collect",
      "request",
      "refund",
      "cashback",
      "receive",
      "payment",
      "fraud",
      "deposit",
      "यूपीआई",
      "पिन",
    ],
  },
  {
    id: "banking_kyc_phishing",
    category: "banking",
    patterns: [
      /\b(kyc|re-?kyc|pan[\s_-]?update|aadhaar[\s_-]?update|account[\s_-]?(block|suspend|freeze|deactivat|hold))\b/i,
      /\b(otp|cvv|atm[\s_-]?pin|netbanking|debit[\s_-]?card|credit[\s_-]?card|sim[\s_-]?swap|vishing)\b/i,
      /\b(electricity[\s_-]?bill|power[\s_-]?disconnect|gas[\s_-]?disconnect|loan[\s_-]?app|instant[\s_-]?loan)\b/i,
      /\b(\.apk|anydesk|teamviewer|quicksupport|screen[\s_-]?shar(e|ing)|remote[\s_-]?access)\b/i,
      /केवाईसी|खाता\s*(बंद|ब्लॉक|फ्रीज)|ओटीपी|सीवीवी|बिजली\s*(बिल|कट|कनेक्शन)|पैन\s*कार्ड|लोन\s*ऐप|क्रेडिट\s*कार्ड/u,
      /\b(khata band|khata block|bijli bill|bijli kat|kyc update|otp share|loan app)\b/i,
    ],
    canonicalDescriptor:
      "bank KYC update phishing OTP CVV loan app remote access APK credit card electricity disconnection RBI BEAWARE केवाईसी खाता बंद ओटीपी धोखाधड़ी",
    ftsTerms: [
      "kyc",
      "otp",
      "bank",
      "account",
      "blocked",
      "phishing",
      "vishing",
      "loan",
      "card",
      "credit",
      "electricity",
      "apk",
      "fraud",
      "rbi",
      "केवाईसी",
      "ओटीपी",
      "धोखाधड़ी",
    ],
  },
  {
    id: "fake_job_task",
    category: "jobs",
    patterns: [
      /\b(part[\s_-]?time|work[\s_-]?from[\s_-]?home|wfh|job[\s_-]?offer|recruitment|like[\s_-]?video|youtube[\s_-]?task)\b/i,
      /\b(telegram[\s_-]?task|prepaid[\s_-]?task|daily[\s_-]?(income|earning)|guaranteed[\s_-]?return|trading[\s_-]?tip|investment[\s_-]?group)\b/i,
      /पार्ट\s*टाइम|घर\s*बैठे|नौकरी|ऑनलाइन\s*टास्क|टेलीग्राम|रोज़\s*कमाई|निवेश|मुनाफा/u,
      /\b(ghar baithe|part time|naukri|roj kamai|task complete|paise double|deposit karo)\b/i,
    ],
    canonicalDescriptor:
      "fake job calls part time work from home task investment scam recruitment fee telegram फ्रॉड नौकरी टास्क निवेश",
    ftsTerms: [
      "job",
      "jobs",
      "part",
      "time",
      "telegram",
      "task",
      "investment",
      "recruitment",
      "salary",
      "deposit",
      "scam",
      "नौकरी",
    ],
  },
  {
    id: "impersonation_challan",
    category: "impersonation",
    patterns: [
      /\b(impersonat|sextortion|traffic[\s_-]?challan|e-?challan|parivahan|unpaid[\s_-]?challan)\b/i,
      /\b(boss|manager|relative|friend|hospital|emergency[\s_-]?transfer|lost[\s_-]?phone|new[\s_-]?number|helpline)\b/i,
      /ट्रैफिक\s*चालान|ई-?चालान|अर्जेंट\s*पैसे|नया\s*नंबर|सेक्सटॉर्शन|प्रतिरूपण|अधिकारी\s*बनकर/u,
      /\b(challan|naya number|emergency paise|jaldi bhejo|hospital me)\b/i,
    ],
    canonicalDescriptor:
      "government impersonation fake traffic challan emergency money transfer sextortion telecom fraud Chakshu ट्रैफिक चालान प्रतिरूपण",
    ftsTerms: [
      "impersonation",
      "challan",
      "traffic",
      "sextortion",
      "chakshu",
      "telecom",
      "fraud",
      "emergency",
      "government",
      "चालान",
    ],
  },
  {
    id: "courier_parcel",
    category: "courier",
    patterns: [
      /\b(parcel|courier|undelivered|undeliverable|customs[\s_-]?duty|customs[\s_-]?fee|address[\s_-]?update)\b/i,
      /\b(india[\s_-]?post|speed[\s_-]?post|fedex|dhl|bluedart|package[\s_-]?held|dispatch)\b/i,
      /पार्सल|कूरियर|डिलीवरी|कस्टम्स\s*शुल्क|इंडिया\s*पोस्ट|पता\s*अपडेट/u,
      /\b(parcel ruka|customs fee|address update karo|delivery fail)\b/i,
    ],
    canonicalDescriptor:
      "undeliverable parcel courier customs fee fraud SMS tracking link India Post FedEx पार्सल कूरियर शुल्क धोखाधड़ी",
    ftsTerms: [
      "parcel",
      "courier",
      "undeliverable",
      "customs",
      "delivery",
      "address",
      "fee",
      "tracking",
      "scam",
      "पार्सल",
    ],
  },
];

const URL_TOKEN_SIGNALS: ReadonlyArray<{ pattern: RegExp; signal: string; descriptor: string; fts: string[] }> = [
  {
    pattern: /(kyc|bank|sbi|hdfc|icici|axis|kotak|pan|card|verify|update)/i,
    signal: "financial_verification_lure_in_url",
    descriptor: "bank KYC phishing link credential theft",
    fts: ["kyc", "bank", "phishing"],
  },
  {
    pattern: /(upi|pay|refund|cashback|reward|claim)/i,
    signal: "payment_reward_lure_in_url",
    descriptor: "UPI payment reward phishing link",
    fts: ["upi", "payment", "refund", "cashback"],
  },
  {
    pattern: /(challan|parivahan|e-?challan|traffic)/i,
    signal: "traffic_challan_lure_in_url",
    descriptor: "fake traffic challan payment link impersonation",
    fts: ["challan", "traffic", "impersonation"],
  },
  {
    pattern: /(parcel|post|courier|track|customs|delivery)/i,
    signal: "parcel_delivery_lure_in_url",
    descriptor: "undeliverable parcel tracking customs fee phishing link",
    fts: ["parcel", "courier", "delivery", "customs"],
  },
  {
    pattern: /(job|hiring|career|task|income|invest)/i,
    signal: "job_investment_lure_in_url",
    descriptor: "fake job task investment link scam",
    fts: ["job", "task", "investment"],
  },
  {
    pattern: /\.apk(\b|$)/i,
    signal: "apk_payload_url",
    descriptor: "malicious Android APK banking fraud",
    fts: ["apk", "malware", "fraud"],
  },
  {
    pattern: /(bit\.ly|tinyurl\.com|t\.co|rb\.gy|cutt\.ly|is\.gd|shorturl)/i,
    signal: "shortened_url",
    descriptor: "shortened phishing link",
    fts: ["phishing", "link"],
  },
];

const URL_HEURISTIC_DESCRIPTORS: Record<string, { descriptor: string; fts: string[] }> = {
  dangerous_non_web_scheme: {
    descriptor: "suspicious phishing URL banking credential scam",
    fts: ["phishing", "link", "fraud"],
  },
  embedded_url_credentials_at_trick: {
    descriptor: "deceptive phishing link credential spoofing fraud",
    fts: ["phishing", "fraud", "link"],
  },
  raw_ip_address_host: {
    descriptor: "unverified raw IP phishing link fraud",
    fts: ["phishing", "fraud"],
  },
  unicode_homograph_or_punycode: {
    descriptor: "lookalike domain homograph phishing impersonation scam",
    fts: ["impersonation", "phishing", "fraud"],
  },
  brand_impersonation_or_typosquat: {
    descriptor: "official brand impersonation phishing link scam",
    fts: ["impersonation", "phishing", "fraud"],
  },
  misleading_subdomain_hierarchy: {
    descriptor: "misleading subdomain impersonation phishing link",
    fts: ["impersonation", "phishing", "link"],
  },
  android_apk_download_url: {
    descriptor: "malicious Android APK banking fraud",
    fts: ["apk", "malware", "fraud"],
  },
  url_shortener_hides_destination: {
    descriptor: "shortened phishing link",
    fts: ["phishing", "link"],
  },
  high_abuse_risk_tld: {
    descriptor: "unverified suspicious domain phishing warning",
    fts: ["phishing", "link"],
  },
  phishing_lure_in_path_or_query: {
    descriptor: "phishing verification refund lure link",
    fts: ["phishing", "kyc", "upi", "refund"],
  },
  percent_encoding_or_backslash_obfuscation: {
    descriptor: "obfuscated phishing link evasion fraud",
    fts: ["phishing", "fraud"],
  },
};

const ALLOWED_CANONICAL_DESCRIPTORS = new Set<string>([
  ...PATTERN_RULES.map((rule) => rule.canonicalDescriptor),
  ...URL_TOKEN_SIGNALS.map((rule) => rule.descriptor),
  ...Object.values(URL_HEURISTIC_DESCRIPTORS).map((entry) => entry.descriptor),
]);

const ALLOWED_FTS_TOKENS = new Set<string>([
  ...PATTERN_RULES.flatMap((rule) => rule.ftsTerms),
  ...URL_TOKEN_SIGNALS.flatMap((rule) => rule.fts),
  ...Object.values(URL_HEURISTIC_DESCRIPTORS).flatMap((entry) => entry.fts),
]);

// Hard PII detection patterns applied BEFORE and AFTER synthesis to enforce fail-closed guarantees
const URL_DETECT_REGEX = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|in|org|net|xyz|top|tk|ml|ga|cf|info|biz|co|gov|io|apk)(?:\/\S*)?/gi;
const EMAIL_OR_VPA_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g;
const DIGIT_RUN_REGEX = /\b\d{4,}\b/g;

function extractLocalSignals(rawTexts: readonly string[], mode: "text" | "url"): {
  signals: string[];
  extraDescriptors: string[];
  extraFtsTerms: string[];
} {
  const combinedText = rawTexts.join(" ");
  const signals: string[] = [];
  const extraDescriptors: string[] = [];
  const extraFtsTerms: string[] = [];

  if (mode === "url" || URL_DETECT_REGEX.test(combinedText)) {
    URL_DETECT_REGEX.lastIndex = 0;
    signals.push("contains_url_stripped_locally");
    const matches = combinedText.match(URL_DETECT_REGEX) ?? (mode === "url" ? [combinedText] : []);
    for (const urlSample of matches) {
      if (/\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(urlSample)) {
        signals.push("ip_literal_url");
      }
      for (const rule of URL_TOKEN_SIGNALS) {
        if (rule.pattern.test(urlSample)) {
          signals.push(rule.signal);
          extraDescriptors.push(rule.descriptor);
          extraFtsTerms.push(...rule.fts);
        }
      }
    }
  }

  if (/(?:\+91[\s-]?)?\b[6-9]\d{9}\b/.test(combinedText)) {
    signals.push("phone_number_redacted");
  }
  if (/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/.test(combinedText)) {
    signals.push("aadhaar_like_id_redacted");
  }
  if (/\b[A-Z]{5}\d{4}[A-Z]\b/.test(combinedText)) {
    signals.push("pan_like_id_redacted");
  }
  if (EMAIL_OR_VPA_REGEX.test(combinedText)) {
    EMAIL_OR_VPA_REGEX.lastIndex = 0;
    signals.push("email_or_upi_handle_redacted");
  }
  if (/\b(immediately|urgent|within \d+ hours|today only|last warning|तुरंत|अभी|वरना|अंतिम चेतावनी)\b/i.test(combinedText)) {
    signals.push("urgency_pressure_language");
  }

  return {
    signals: [...new Set(signals)],
    extraDescriptors: [...new Set(extraDescriptors)],
    extraFtsTerms: [...new Set(extraFtsTerms)],
  };
}

/**
 * Independent fail-closed post-check verifying that synthesized output contains ONLY
 * predefined, locally vetted scam descriptors and ZERO user credentials, URLs, emails/VPAs,
 * or arbitrary >=4-digit numbers.
 */
export function verifyZeroPiiInSynthesizedQuery(query: string): boolean {
  if (!query) return true;
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(query)) {
    return false;
  }
  URL_DETECT_REGEX.lastIndex = 0;
  if (URL_DETECT_REGEX.test(query)) {
    return false;
  }
  EMAIL_OR_VPA_REGEX.lastIndex = 0;
  if (EMAIL_OR_VPA_REGEX.test(query) || query.includes("@")) {
    return false;
  }
  const digitRuns = query.match(DIGIT_RUN_REGEX) ?? [];
  for (const run of digitRuns) {
    if (run !== "1930") {
      return false;
    }
  }
  const segments = query.split(" | ");
  for (const segment of segments) {
    if (!ALLOWED_CANONICAL_DESCRIPTORS.has(segment)) {
      return false;
    }
  }
  return true;
}

/**
 * Converts user input into a canonical, strictly non-PII scam-pattern query locally.
 * Never transmits raw user text, OTPs, names, phone numbers, VPAs, or submitted URLs
 * to external embedding providers. Fails closed if sanitization cannot be guaranteed.
 */
export function sanitizeScamQuery(input: {
  text: string;
  mode: "text" | "url";
}): SanitizedScamQuery {
  if (typeof input.text !== "string") {
    throw new AppError("Query text must be a string", 400, "INVALID_QUERY");
  }

  const trimmed = input.text.normalize("NFC").trim();
  const normalizedNfkc = input.text.normalize("NFKC").trim();
  if (trimmed.length < 3) {
    throw new AppError("Query text is too short to analyze", 400, "QUERY_TOO_SHORT");
  }
  if (trimmed.length > 8000) {
    throw new AppError("Query text exceeds maximum allowed length", 400, "QUERY_TOO_LONG");
  }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(trimmed)) {
    return {
      sanitizedQuery: "",
      ftsKeywords: [],
      matchedCategories: [],
      detectedSignals: ["disallowed_control_characters"],
      embeddingAllowed: false,
      sanitizationGuaranteed: false,
      blockReason: "Input contained disallowed control characters; failed closed.",
    };
  }

  const variants = trimmed === normalizedNfkc ? [trimmed] : [trimmed, normalizedNfkc];
  const matchedRules = PATTERN_RULES.filter((rule) =>
    rule.patterns.some((pattern) => variants.some((candidate) => pattern.test(candidate))),
  );
  const localSignals = extractLocalSignals(variants, input.mode);

  const matchedCategories = [...new Set(matchedRules.map((rule) => rule.category))];
  const descriptorParts = [
    ...new Set([
      ...matchedRules.map((rule) => rule.canonicalDescriptor),
      ...localSignals.extraDescriptors,
    ]),
  ].filter((part) => ALLOWED_CANONICAL_DESCRIPTORS.has(part));
  const ftsKeywords = [
    ...new Set([
      ...matchedRules.flatMap((rule) => rule.ftsTerms),
      ...localSignals.extraFtsTerms,
    ]),
  ].filter((term) => ALLOWED_FTS_TOKENS.has(term));

  // If no fraud indicators or URL scam patterns matched at all, do not emit any user content externally.
  if (descriptorParts.length === 0) {
    return {
      sanitizedQuery: "",
      ftsKeywords: [],
      matchedCategories: [],
      detectedSignals: localSignals.signals,
      embeddingAllowed: false,
      sanitizationGuaranteed: true,
    };
  }

  const synthesized = descriptorParts.join(" | ");
  if (!verifyZeroPiiInSynthesizedQuery(synthesized)) {
    return {
      sanitizedQuery: "",
      ftsKeywords: [],
      matchedCategories: [],
      detectedSignals: [...localSignals.signals, "post_sanitization_guard_triggered"],
      embeddingAllowed: false,
      sanitizationGuaranteed: false,
      blockReason: "Post-sanitization verification failed; blocked external transmission.",
    };
  }

  return {
    sanitizedQuery: synthesized,
    ftsKeywords,
    matchedCategories,
    detectedSignals: localSignals.signals,
    embeddingAllowed: true,
    sanitizationGuaranteed: true,
  };
}

/**
 * Synthesizes a zero-PII advisory lookup query strictly from local URL heuristic codes
 * and inferred category hints without ever forwarding raw URLs, domains, or query strings.
 */
export function synthesizeQueryFromUrlSignals(input: {
  signalCodes: readonly string[];
  categoryHint: QueryScamCategoryHint | null;
  hasInvisibleOrControlChars?: boolean;
}): SanitizedScamQuery {
  if (input.hasInvisibleOrControlChars) {
    return {
      sanitizedQuery: "",
      ftsKeywords: [],
      matchedCategories: [],
      detectedSignals: ["disallowed_control_characters"],
      embeddingAllowed: false,
      sanitizationGuaranteed: false,
      blockReason: "URL contained disallowed control or invisible characters; failed closed.",
    };
  }

  const descriptorParts: string[] = [];
  const ftsTerms = new Set<string>();

  if (input.categoryHint) {
    const categoryRule = PATTERN_RULES.find((r) => r.category === input.categoryHint);
    if (categoryRule) {
      descriptorParts.push(categoryRule.canonicalDescriptor);
      for (const t of categoryRule.ftsTerms) ftsTerms.add(t);
    }
  }

  for (const code of input.signalCodes) {
    const entry = URL_HEURISTIC_DESCRIPTORS[code];
    if (entry) {
      descriptorParts.push(entry.descriptor);
      for (const t of entry.fts) ftsTerms.add(t);
    }
  }

  const uniqueDescriptors = [...new Set(descriptorParts)].filter((d) =>
    ALLOWED_CANONICAL_DESCRIPTORS.has(d),
  );
  const allowedFts = [...ftsTerms].filter((t) => ALLOWED_FTS_TOKENS.has(t));

  if (uniqueDescriptors.length === 0) {
    return {
      sanitizedQuery: "",
      ftsKeywords: allowedFts,
      matchedCategories: input.categoryHint ? [input.categoryHint] : [],
      detectedSignals: [...input.signalCodes],
      embeddingAllowed: false,
      sanitizationGuaranteed: true,
    };
  }

  const synthesized = uniqueDescriptors.join(" | ");
  if (!verifyZeroPiiInSynthesizedQuery(synthesized)) {
    return {
      sanitizedQuery: "",
      ftsKeywords: [],
      matchedCategories: [],
      detectedSignals: [...input.signalCodes, "post_sanitization_guard_triggered"],
      embeddingAllowed: false,
      sanitizationGuaranteed: false,
      blockReason: "Post-sanitization verification failed on URL signal descriptors.",
    };
  }

  return {
    sanitizedQuery: synthesized,
    ftsKeywords: allowedFts,
    matchedCategories: input.categoryHint ? [input.categoryHint] : [],
    detectedSignals: [...input.signalCodes],
    embeddingAllowed: true,
    sanitizationGuaranteed: true,
  };
}
