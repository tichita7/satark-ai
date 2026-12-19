import { parse as parseTld } from "tldts";
import type {
  LlmRiskLevel,
  SanitizedSignalSummary,
  ScamCategory,
  WarningIconName,
} from "../ai/llmProvider";
import type { LocalizedText } from "../analysis/reportingAllowlist";
import type { DetectedWarningSignal } from "../analysis/scamSignalDetector";

export interface UrlSummaryMetadata {
  scheme: string;
  validSyntax: boolean;
  publicSuffix: string | null;
  hasEmbeddedCredentials: boolean;
  hasIpHost: boolean;
  hasPunycodeOrHomograph: boolean;
  isShortener: boolean;
  usesHttps: boolean;
  detectedSignalCount: number;
  note: string;
}

export interface UrlHeuristicAnalysisResult {
  validSyntax: boolean;
  malformedReason?: string;
  scheme: string;
  sanitizedSnippet: string;
  /** Strictly non-PII synthetic keyword summary used only for local signal/RAG lookup. */
  sanitizedRetrievalText: string;
  signals: DetectedWarningSignal[];
  signalSummaries: SanitizedSignalSummary[];
  primaryCategory: ScamCategory | null;
  minimumRiskFloor: LlmRiskLevel;
  requiresKnowledgeLookup: boolean;
  urlSummary: UrlSummaryMetadata;
}

interface BrandProtectionRule {
  brandToken: string;
  aliases: readonly string[];
  category: ScamCategory;
  officialDomains: readonly string[];
}

const PROTECTED_BRANDS: readonly BrandProtectionRule[] = [
  {
    brandToken: "sbi",
    aliases: ["sbi", "onlinesbi", "yono", "statebank"],
    category: "banking",
    officialDomains: ["sbi.co.in", "onlinesbi.sbi", "sbi.bank.in", "yonobusiness.sbi"],
  },
  {
    brandToken: "hdfc",
    aliases: ["hdfc", "hdfcbank"],
    category: "banking",
    officialDomains: ["hdfcbank.com", "hdfc.com"],
  },
  {
    brandToken: "icici",
    aliases: ["icici", "icicibank"],
    category: "banking",
    officialDomains: ["icicibank.com"],
  },
  {
    brandToken: "axis",
    aliases: ["axisbank"],
    category: "banking",
    officialDomains: ["axisbank.com"],
  },
  {
    brandToken: "kotak",
    aliases: ["kotak", "kotakbank"],
    category: "banking",
    officialDomains: ["kotak.com", "kotakbank.com"],
  },
  {
    brandToken: "rbi",
    aliases: ["rbi", "reservebank"],
    category: "banking",
    officialDomains: ["rbi.org.in"],
  },
  {
    brandToken: "npci",
    aliases: ["npci", "bhimupi"],
    category: "upi",
    officialDomains: ["npci.org.in", "bhimupi.org.in"],
  },
  {
    brandToken: "paytm",
    aliases: ["paytm"],
    category: "upi",
    officialDomains: ["paytm.com"],
  },
  {
    brandToken: "phonepe",
    aliases: ["phonepe"],
    category: "upi",
    officialDomains: ["phonepe.com"],
  },
  {
    brandToken: "parivahan",
    aliases: ["parivahan", "echallan", "vahan"],
    category: "impersonation",
    officialDomains: ["parivahan.gov.in", "echallan.parivahan.gov.in", "morth.nic.in"],
  },
  {
    brandToken: "cybercrime",
    aliases: ["cybercrime", "i4c", "sancharsaathi", "chakshu"],
    category: "digital-arrest",
    officialDomains: ["cybercrime.gov.in", "sancharsaathi.gov.in", "mha.gov.in", "dot.gov.in"],
  },
  {
    brandToken: "uidai",
    aliases: ["uidai", "aadhaar", "aadhar"],
    category: "banking",
    officialDomains: ["uidai.gov.in"],
  },
  {
    brandToken: "incometax",
    aliases: ["incometax", "efiling"],
    category: "banking",
    officialDomains: ["incometax.gov.in", "incometaxindia.gov.in"],
  },
  {
    brandToken: "indiapost",
    aliases: ["indiapost", "speedpost", "bluedart", "fedex", "dhl"],
    category: "courier",
    officialDomains: ["indiapost.gov.in", "bluedart.com", "fedex.com", "dhl.com"],
  },
];

const URL_SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "rb.gy",
  "cutt.ly",
  "is.gd",
  "shorturl.at",
  "ow.ly",
  "goo.gl",
  "t.ly",
  "rebrand.ly",
  "tiny.cc",
  "v.gd",
  "buff.ly",
]);

const RISKY_TLDS = new Set([
  "xyz",
  "top",
  "tk",
  "ml",
  "ga",
  "cf",
  "gq",
  "click",
  "link",
  "info",
  "biz",
  "zip",
  "mov",
  "apk",
  "buzz",
  "work",
]);

const DANGEROUS_NON_WEB_SCHEMES = new Set(["javascript", "data", "vbscript", "file"]);

const STANDARD_PORTS = new Set(["", "80", "443"]);

function normalizeLookalikes(label: string): string {
  return label
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/5/g, "s")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w");
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i]![0] = i;
  for (let j = 0; j <= n; j += 1) dp[0]![j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[m]![n]!;
}

function isNumericOrHexIpHost(host: string): boolean {
  const bare = host.replace(/^\[|\]$/g, "").trim();
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(bare)) return true;
  if (/^(?:0x[0-9a-f]{6,}|0[0-7]{8,}|\d{8,12})$/i.test(bare)) return true;
  if (/^[0-9a-f:]+$/i.test(bare) && bare.includes(":")) return true;
  return false;
}

function makeSignal(params: {
  id: string;
  code: string;
  severity: "high" | "medium" | "low";
  icon: WarningIconName;
  category: ScamCategory | null;
  enTitle: string;
  hiTitle: string;
  enDesc: string;
  hiDesc: string;
  descriptor: string;
}): DetectedWarningSignal {
  return {
    id: params.id,
    code: params.code,
    severity: params.severity,
    icon: params.icon,
    category: params.category,
    title: { en: params.enTitle, hi: params.hiTitle } as LocalizedText,
    description: { en: params.enDesc, hi: params.hiDesc } as LocalizedText,
    descriptor: params.descriptor,
  };
}

/**
 * Strips credentials, query values, fragments, and long digits so URL echoes
 * in UI responses or logs never expose tokens, account numbers, or PII.
 */
export function buildMaskedUrlSnippet(rawInput: string, parsed?: URL | null, maxLength = 96): string {
  if (!parsed) {
    const cleaned = rawInput
      .replace(/[\x00-\x1F\x7F]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/([^:@/\s]+):([^@/\s]+)@/g, "[creds-masked]@")
      .replace(/\?[^#\s]*/g, "?[query-masked]")
      .replace(/#\S*/g, "")
      .replace(/\b\d{4,}\b/g, "XXXX");
    return cleaned.length <= maxLength ? cleaned : `${cleaned.slice(0, maxLength - 3)}...`;
  }

  const credsPrefix = parsed.username || parsed.password ? "[creds-masked]@" : "";
  const portPart = parsed.port ? `:${parsed.port}` : "";
  const pathPart = (parsed.pathname || "/").replace(/\b\d{4,}\b/g, "XXXX");
  const queryPart = parsed.search ? "?[query-masked]" : "";
  const composed = `${parsed.protocol}//${credsPrefix}${parsed.hostname}${portPart}${pathPart}${queryPart}`;
  return composed.length <= maxLength ? composed : `${composed.slice(0, maxLength - 3)}...`;
}

/**
 * Purely local static heuristic inspection of user-submitted URLs.
 * Never performs DNS lookups, TCP connections, HTTP fetches, or redirects.
 */
export function analyzeUrlHeuristics(rawInput: string): UrlHeuristicAnalysisResult {
  const trimmed = rawInput.normalize("NFC").trim();
  const hasInvisibleChars = /[\u200B-\u200D\uFEFF\x00-\x1F\x7F]/.test(trimmed);
  const deControlledForScheme = trimmed.replace(/[\t\r\n]/g, "");

  const schemeMatch = deControlledForScheme.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  const explicitScheme = schemeMatch ? schemeMatch[1]!.toLowerCase() : null;

  if (explicitScheme && DANGEROUS_NON_WEB_SCHEMES.has(explicitScheme)) {
    const dangerSignal = makeSignal({
      id: "url-dangerous-scheme",
      code: "dangerous_non_web_scheme",
      severity: "high",
      icon: "link",
      category: "banking",
      enTitle: `Unsafe '${explicitScheme}:' link scheme detected`,
      hiTitle: `असुरक्षित '${explicitScheme}:' लिंक स्कीम मिली`,
      enDesc:
        "Executable or inline URI schemes can run hidden scripts or spoof pages instead of opening a standard web portal.",
      hiDesc:
        "ये विशेष लिंक स्कीम सामान्य वेबसाइट खोलने के बजाय छिपा कोड या नकली पृष्ठ चला सकती हैं।",
      descriptor: "Dangerous non-web URI scheme (javascript/data/file/vbscript).",
    });

    return {
      validSyntax: false,
      malformedReason: `Unsupported or dangerous URI scheme '${explicitScheme}:'`,
      scheme: explicitScheme,
      sanitizedSnippet: `${explicitScheme}:[masked-payload]`,
      sanitizedRetrievalText: "phishing link kyc bank otp fraud",
      signals: [dangerSignal],
      signalSummaries: [
        {
          code: dangerSignal.code,
          severity: dangerSignal.severity,
          category: dangerSignal.category,
          descriptor: dangerSignal.descriptor,
        },
      ],
      primaryCategory: "banking",
      minimumRiskFloor: "high",
      requiresKnowledgeLookup: true,
      urlSummary: {
        scheme: explicitScheme,
        validSyntax: false,
        publicSuffix: null,
        hasEmbeddedCredentials: false,
        hasIpHost: false,
        hasPunycodeOrHomograph: false,
        isShortener: false,
        usesHttps: false,
        detectedSignalCount: 1,
        note: "Static heuristic check only; link was not fetched or executed.",
      },
    };
  }

  const candidate = explicitScheme ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      validSyntax: false,
      malformedReason: "Submitted string could not be parsed as a valid web URL.",
      scheme: explicitScheme ?? "unknown",
      sanitizedSnippet: buildMaskedUrlSnippet(trimmed, null),
      sanitizedRetrievalText: "",
      signals: [],
      signalSummaries: [],
      primaryCategory: null,
      minimumRiskFloor: "insufficient",
      requiresKnowledgeLookup: false,
      urlSummary: {
        scheme: explicitScheme ?? "unknown",
        validSyntax: false,
        publicSuffix: null,
        hasEmbeddedCredentials: trimmed.includes("@"),
        hasIpHost: false,
        hasPunycodeOrHomograph: false,
        isShortener: false,
        usesHttps: false,
        detectedSignalCount: 0,
        note: "Static heuristic check only; malformed URL could not be inspected completely.",
      },
    };
  }

  if (!parsed.hostname || (!parsed.hostname.includes(".") && !isNumericOrHexIpHost(parsed.hostname))) {
    return {
      validSyntax: false,
      malformedReason: "URL host lacks a valid domain structure.",
      scheme: parsed.protocol.replace(":", ""),
      sanitizedSnippet: buildMaskedUrlSnippet(trimmed, parsed),
      sanitizedRetrievalText: "",
      signals: [],
      signalSummaries: [],
      primaryCategory: null,
      minimumRiskFloor: "insufficient",
      requiresKnowledgeLookup: false,
      urlSummary: {
        scheme: parsed.protocol.replace(":", ""),
        validSyntax: false,
        publicSuffix: null,
        hasEmbeddedCredentials: Boolean(parsed.username || parsed.password),
        hasIpHost: false,
        hasPunycodeOrHomograph: false,
        isShortener: false,
        usesHttps: parsed.protocol === "https:",
        detectedSignalCount: 0,
        note: "Static heuristic check only; host structure incomplete.",
      },
    };
  }

  const signals: DetectedWarningSignal[] = [];
  const retrievalTerms = new Set<string>();
  const scheme = parsed.protocol.replace(":", "").toLowerCase();
  const hostname = parsed.hostname.toLowerCase();
  const tldInfo = parseTld(hostname, { allowPrivateDomains: true });
  const registrableDomain = tldInfo.domain?.toLowerCase() ?? hostname;
  const subdomain = tldInfo.subdomain?.toLowerCase() ?? "";
  const publicSuffix = tldInfo.publicSuffix?.toLowerCase() ?? null;

  // Inspect raw authority portion before URL parser normalizes punycode
  const withoutScheme = candidate.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, "");
  const rawAuthority = (withoutScheme.split(/[/?#]/)[0] ?? "").toLowerCase();
  const rawHost = rawAuthority.includes("@")
    ? rawAuthority.slice(rawAuthority.lastIndexOf("@") + 1)
    : rawAuthority;

  const hasNonAsciiInHost = /[^\x20-\x7E]/.test(rawHost);
  const hasPunycodeLabel = hostname.split(".").some((label) => label.startsWith("xn--"));
  const hasMixedNonAsciiScripts =
    /[\u0400-\u04FF\u0370-\u03FF]/.test(rawHost) && /[a-z]/i.test(rawHost);
  const hasPunycodeOrHomograph = hasNonAsciiInHost || hasPunycodeLabel || hasMixedNonAsciiScripts;

  const hasEmbeddedCredentials =
    Boolean(parsed.username || parsed.password) || rawAuthority.includes("@");
  const hasIpHost = Boolean(tldInfo.isIp || isNumericOrHexIpHost(hostname));
  const isShortener = URL_SHORTENERS.has(registrableDomain) || URL_SHORTENERS.has(hostname);
  const hasRawWhitespaceInUrl = /\s/.test(trimmed);

  if (scheme !== "https" && scheme !== "http") {
    signals.push(
      makeSignal({
        id: "url-non-http-scheme",
        code: "non_http_protocol",
        severity: "high",
        icon: "link",
        category: null,
        enTitle: `Unusual protocol '${scheme}://' used for web link`,
        hiTitle: `वेब लिंक में असामान्य प्रोटोकॉल '${scheme}://' का उपयोग`,
        enDesc: "Consumer banking and government portals use standard https:// links.",
        hiDesc: "वैध बैंकिंग और सरकारी पोर्टल हमेशा मानक https:// लिंक का उपयोग करते हैं।",
        descriptor: "Non-HTTPS non-standard URL scheme.",
      }),
    );
  } else if (scheme === "http" && explicitScheme === "http") {
    signals.push(
      makeSignal({
        id: "url-plaintext-http",
        code: "plaintext_http_protocol",
        severity: "medium",
        icon: "link",
        category: null,
        enTitle: "Unencrypted HTTP connection (missing HTTPS)",
        hiTitle: "बिना एन्क्रिप्शन वाला HTTP लिंक (HTTPS नहीं है)",
        enDesc:
          "Genuine payment, KYC, or government services require encrypted HTTPS connections.",
        hiDesc:
          "असली भुगतान, KYC या सरकारी सेवाओं के लिए सुरक्षित HTTPS आवश्यक होता है।",
        descriptor: "Unencrypted http:// URL lacking TLS.",
      }),
    );
  }

  if (parsed.port && !STANDARD_PORTS.has(parsed.port)) {
    signals.push(
      makeSignal({
        id: "url-unusual-port",
        code: "suspicious_nonstandard_port",
        severity: "medium",
        icon: "link",
        category: null,
        enTitle: `Unusual custom port (:${parsed.port}) in link`,
        hiTitle: `लिंक में असामान्य कस्टम पोर्ट (:${parsed.port})`,
        enDesc:
          "Official websites operate on standard web ports (443) and rarely expose port numbers in SMS or WhatsApp links.",
        hiDesc:
          "आधिकारिक वेबसाइटें मानक वेब पोर्ट (443) पर चलती हैं और संदेश में कस्टम पोर्ट नहीं देतीं।",
        descriptor: "Non-standard network port included in URL.",
      }),
    );
  }

  if (hasEmbeddedCredentials) {
    signals.push(
      makeSignal({
        id: "url-embedded-creds",
        code: "embedded_url_credentials_at_trick",
        severity: "high",
        icon: "error",
        category: "banking",
        enTitle: "Embedded '@' credential/destination deception in URL",
        hiTitle: "लिंक में '@' चिह्न से असली वेबसाइट छिपाने की कोशिश",
        enDesc:
          "An '@' symbol before a hostname can disguise a malicious host to look like a trusted bank or government domain.",
        hiDesc:
          "URL में '@' चिह्न का उपयोग असली धोखाधड़ी डोमेन को छिपाकर विश्वसनीय नाम दिखाने के लिए किया जाता है।",
        descriptor: "Embedded username/password or @ authority deception in URL.",
      }),
    );
    retrievalTerms.add("phishing");
    retrievalTerms.add("kyc");
  }

  if (hasIpHost) {
    signals.push(
      makeSignal({
        id: "url-ip-host",
        code: "raw_ip_address_host",
        severity: "high",
        icon: "link",
        category: "banking",
        enTitle: "Link points directly to a raw IP address instead of a domain name",
        hiTitle: "लिंक डोमेन नाम के बजाय सीधे IP पते पर ले जाता है",
        enDesc:
          "Legitimate Indian banks, courier services, and government portals do not ask consumers to log in via raw IP addresses.",
        hiDesc:
          "वैध भारतीय बैंक, कूरियर कंपनियाँ और सरकारी विभाग कभी भी सीधे IP पते वाला लिंक नहीं भेजते।",
        descriptor: "Raw IPv4/IPv6 or numeric IP address host used in URL.",
      }),
    );
    retrievalTerms.add("phishing");
  }

  if (hasPunycodeOrHomograph) {
    signals.push(
      makeSignal({
        id: "url-homograph-punycode",
        code: "unicode_homograph_or_punycode",
        severity: "high",
        icon: "error",
        category: "impersonation",
        enTitle: "Lookalike Unicode characters or Punycode ('xn--') domain detected",
        hiTitle: "मिलते-जुलते नकली अक्षर (Unicode/Punycode 'xn--') वाला डोमेन",
        enDesc:
          "Scammers register Internationalized Domain Names (IDNs) with lookalike foreign letters to imitate official portals.",
        hiDesc:
          "धोखेबाज़ असली वेबसाइट जैसा दिखने के लिए मिलती-जुलती अन्य लिपि के अक्षरों (xn--) वाला डोमेन बनाते हैं।",
        descriptor: "Unicode homograph or xn-- Punycode domain impersonation indicator.",
      }),
    );
    retrievalTerms.add("impersonation");
    retrievalTerms.add("phishing");
  }

  if (isShortener) {
    signals.push(
      makeSignal({
        id: "url-shortener",
        code: "url_shortener_hides_destination",
        severity: "medium",
        icon: "link",
        category: null,
        enTitle: "Shortened link conceals actual destination website",
        hiTitle: "छोटा (Shortened) लिंक असली वेबसाइट को छिपाता है",
        enDesc:
          "Satark AI never clicks or expands unknown shortened links; do not tap unexpected short URLs for KYC, refunds, or parcels.",
        hiDesc:
          "सतर्क AI अनजान छोटे लिंक नहीं खोलता; KYC, रिफंड या पार्सल के लिए ऐसे लिंक पर क्लिक न करें।",
        descriptor: "URL shortener service hiding final destination domain.",
      }),
    );
    retrievalTerms.add("phishing");
  }

  // Brand impersonation & typosquatting checked cleanly against eTLD+1 allowlist
  const normalizedHostLabels = hostname
    .split(".")
    .map((lbl) => normalizeLookalikes(lbl));
  const fullHostAndPath = `${hostname}${parsed.pathname.toLowerCase()}`;

  for (const brand of PROTECTED_BRANDS) {
    const isOfficial = brand.officialDomains.includes(registrableDomain);
    if (isOfficial) continue;

    const exactAliasMatch = brand.aliases.some(
      (alias) =>
        hostname.includes(alias) ||
        normalizedHostLabels.some((lbl) => lbl.includes(alias)),
    );

    const fuzzyTyposquat = normalizedHostLabels.some((lbl) => {
      const tokens = lbl.split(/[-_]/).filter((t) => t.length >= 4);
      return tokens.some((tok) =>
        brand.aliases.some(
          (alias) =>
            alias.length >= 4 &&
            Math.abs(tok.length - alias.length) <= 1 &&
            levenshtein(tok, alias) === 1,
        ),
      );
    });

    const govBrandPathImpersonation =
      fullHostAndPath.includes(brand.brandToken) &&
      brand.brandToken.length >= 4 &&
      !isOfficial &&
      RISKY_TLDS.has(publicSuffix ?? "");

    if (exactAliasMatch || fuzzyTyposquat || govBrandPathImpersonation) {
      signals.push(
        makeSignal({
          id: `url-brand-impersonation-${brand.brandToken}`,
          code: "brand_impersonation_or_typosquat",
          severity: "high",
          icon: "badge",
          category: brand.category,
          enTitle: `Domain imitates '${brand.brandToken.toUpperCase()}' outside official websites`,
          hiTitle: `आधिकारिक वेबसाइट से बाहर '${brand.brandToken.toUpperCase()}' की नकल वाला डोमेन`,
          enDesc: `The registered domain does not belong to official ${brand.brandToken.toUpperCase()} portals (${brand.officialDomains.join(", ")}).`,
          hiDesc: `यह पंजीकृत डोमेन आधिकारिक ${brand.brandToken.toUpperCase()} वेबसाइट (${brand.officialDomains.join(", ")}) का हिस्सा नहीं है।`,
          descriptor: `Brand impersonation or lookalike domain targeting ${brand.brandToken}.`,
        }),
      );
      retrievalTerms.add(brand.brandToken);
      retrievalTerms.add("phishing");
      break;
    }
  }

  // Misleading deep subdomain structure or gov/bank markers tucked into subdomain
  const subLabels = subdomain ? subdomain.split(".").filter(Boolean) : [];
  const hasDeceptiveSubdomain =
    subLabels.length >= 3 ||
    /\b(?:gov-in|nic-in|co-in|online-?sbi|rbi-?gov|secure-?login|verify-?kyc)\b/i.test(subdomain);
  if (hasDeceptiveSubdomain) {
    signals.push(
      makeSignal({
        id: "url-misleading-subdomain",
        code: "misleading_subdomain_hierarchy",
        severity: "high",
        icon: "link",
        category: "impersonation",
        enTitle: "Misleading subdomain structure disguises true domain owner",
        hiTitle: "भ्रामक सबडोमेन संरचना असली डोमेन मालिक को छिपाती है",
        enDesc:
          "Putting trusted names or 'gov-in' before the main registered domain is a common phishing trick.",
        hiDesc:
          "मुख्य डोमेन से पहले विश्वसनीय नाम या 'gov-in' जोड़ना फ़िशिंग का आम तरीका है।",
        descriptor: "Deceptive multi-level subdomain masquerading before untrusted root domain.",
      }),
    );
    retrievalTerms.add("impersonation");
    retrievalTerms.add("phishing");
  }

  // Executable APK download or risky promotional TLD
  const lowerPath = parsed.pathname.toLowerCase();
  const isApkDownload = /\.apk$/i.test(lowerPath) || /\.apk$/i.test(hostname);
  const topLabel = publicSuffix?.split(".").pop() ?? hostname.split(".").pop() ?? "";
  if (isApkDownload) {
    signals.push(
      makeSignal({
        id: "url-apk-payload",
        code: "android_apk_download_url",
        severity: "high",
        icon: "error",
        category: "banking",
        enTitle: "Link points directly to an Android '.apk' installer file",
        hiTitle: "लिंक सीधे Android '.apk' ऐप फ़ाइल डाउनलोड करवाता है",
        enDesc:
          "Unknown .apk files sent via WhatsApp or SMS often steal banking OTPs and permissions.",
        hiDesc:
          "WhatsApp या SMS से भेजी गई अनजान .apk फ़ाइलें बैंकिंग OTP और फोन नियंत्रण चुरा सकती हैं।",
        descriptor: "malicious Android APK banking fraud download URL.",
      }),
    );
    retrievalTerms.add("apk");
    retrievalTerms.add("banking");
  } else if (RISKY_TLDS.has(topLabel)) {
    signals.push(
      makeSignal({
        id: "url-risky-tld",
        code: "high_abuse_risk_tld",
        severity: "medium",
        icon: "link",
        category: null,
        enTitle: `Top-level domain '.${topLabel}' is commonly abused in disposable scam links`,
        hiTitle: `'.${topLabel}' डोमेन एक्सटेंशन अक्सर अस्थायी फ्रॉड लिंक में देखा जाता है`,
        enDesc:
          "Indian banks and government services do not operate consumer portals on disposable .xyz/.top/.tk domains.",
        hiDesc:
          "भारतीय बैंक और सरकारी विभाग .xyz/.top/.tk जैसे अस्थायी डोमेन का उपयोग नहीं करते।",
        descriptor: `High-abuse disposable top-level domain .${topLabel}.`,
      }),
    );
  }

  const isOfficialProtectedDomain = PROTECTED_BRANDS.some((b) =>
    b.officialDomains.includes(registrableDomain),
  );

  // Phishing path/query lure tokens (skip standard service paths on genuine HTTPS official portals)
  const pathAndQuery = `${parsed.pathname}${parsed.search}`.toLowerCase();
  const phishingLureMatch = pathAndQuery.match(
    /(kyc|re-?kyc|verify|otp|pin|cvv|challan|parivahan|customs|parcel|refund|cashback|reward|claim|loan|telegram|task|update-?pan|blocked)/i,
  );
  if (
    phishingLureMatch &&
    !(isOfficialProtectedDomain && scheme === "https" && !isApkDownload && !hasEmbeddedCredentials && !hasPunycodeOrHomograph)
  ) {
    const matchedWord = phishingLureMatch[1]!.toLowerCase();
    let categoryHint: ScamCategory | null = "banking";
    if (/challan|parivahan/.test(matchedWord)) categoryHint = "impersonation";
    else if (/customs|parcel/.test(matchedWord)) categoryHint = "courier";
    else if (/refund|cashback|reward|pin/.test(matchedWord)) categoryHint = "upi";
    else if (/telegram|task/.test(matchedWord)) categoryHint = "jobs";

    signals.push(
      makeSignal({
        id: "url-phishing-path-lure",
        code: "phishing_lure_in_path_or_query",
        severity: "medium",
        icon: "payments",
        category: categoryHint,
        enTitle: "URL path/query contains urgent verification, refund, or fee terms",
        hiTitle: "लिंक के पते में सत्यापन, रिफंड या शुल्क जैसे संदिग्ध शब्द हैं",
        enDesc:
          "Phishing links frequently include words like 'kyc', 'verify', 'refund', 'challan', or 'customs' to urge quick submission.",
        hiDesc:
          "फ़िशिंग लिंक अक्सर 'kyc', 'verify', 'refund', 'challan' या 'customs' जैसे शब्दों का सहारा लेते हैं।",
        descriptor: "Phishing path/query lure soliciting verification, refund, or fee payment.",
      }),
    );
    retrievalTerms.add(matchedWord);
  }

  // Encoding / obfuscation indicators (percent encoding in host, double encoding, backslashes, invisible chars)
  const hasEncodingObfuscation =
    /%[0-9a-f]{2}/i.test(rawHost) ||
    /%25[0-9a-f]{2}/i.test(candidate) ||
    withoutScheme.includes("\\") ||
    hasInvisibleChars ||
    hasRawWhitespaceInUrl ||
    (rawAuthority.match(/@/g)?.length ?? 0) > 1;
  if (hasEncodingObfuscation) {
    signals.push(
      makeSignal({
        id: "url-obfuscation",
        code: "percent_encoding_or_backslash_obfuscation",
        severity: "high",
        icon: "error",
        category: null,
        enTitle: "Encoded or obfuscated characters hidden inside URL structure",
        hiTitle: "URL संरचना में छिपे हुए या एन्कोडेड भ्रामक अक्षर मिले",
        enDesc:
          "Heavy percent-encoding, backslashes, or invisible characters are used to evade security checks and disguise destinations.",
        hiDesc:
          "सुरक्षा जांच से बचने और असली पता छिपाने के लिए एन्कोडिंग या अदृश्य अक्षरों का उपयोग किया जाता है।",
        descriptor: "Percent-encoded, backslash, or invisible character obfuscation in URL.",
      }),
    );
    retrievalTerms.add("phishing");
  }

  const highCount = signals.filter((s) => s.severity === "high").length;
  const mediumCount = signals.filter((s) => s.severity === "medium").length;

  let minimumRiskFloor: LlmRiskLevel = "none";
  if (highCount >= 1 || mediumCount >= 2) {
    minimumRiskFloor = "high";
  } else if (mediumCount === 1) {
    minimumRiskFloor = "caution";
  }

  const categoryWeights = new Map<ScamCategory, number>();
  for (const s of signals) {
    if (s.category) {
      categoryWeights.set(
        s.category,
        (categoryWeights.get(s.category) ?? 0) + (s.severity === "high" ? 2 : 1),
      );
    }
  }

  let primaryCategory: ScamCategory | null = null;
  let bestWeight = 0;
  for (const [cat, wt] of categoryWeights.entries()) {
    if (wt > bestWeight) {
      bestWeight = wt;
      primaryCategory = cat;
    }
  }

  // Synthesize strictly non-PII retrieval text if signals exist (never forward raw URL)
  const sanitizedRetrievalText =
    signals.length > 0
      ? [
          ...signals.map((s) => s.descriptor),
          ...Array.from(retrievalTerms),
          primaryCategory ?? "",
        ]
          .filter(Boolean)
          .join(" ")
      : "";

  return {
    validSyntax: true,
    scheme,
    sanitizedSnippet: buildMaskedUrlSnippet(trimmed, parsed),
    sanitizedRetrievalText,
    signals,
    signalSummaries: signals.map((s) => ({
      code: s.code,
      severity: s.severity,
      category: s.category,
      descriptor: s.descriptor,
    })),
    primaryCategory,
    minimumRiskFloor,
    requiresKnowledgeLookup: signals.length > 0,
    urlSummary: {
      scheme,
      validSyntax: true,
      publicSuffix,
      hasEmbeddedCredentials,
      hasIpHost,
      hasPunycodeOrHomograph,
      isShortener,
      usesHttps: scheme === "https",
      detectedSignalCount: signals.length,
      note: "Static local heuristic inspection only; submitted URL was NOT visited, resolved, or fetched.",
    },
  };
}
