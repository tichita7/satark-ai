import type {
  LlmRiskLevel,
  SanitizedSignalSummary,
  ScamCategory,
  WarningIconName,
} from "../ai/llmProvider";
import type { LocalizedText } from "./reportingAllowlist";

export interface DetectedWarningSignal {
  id: string;
  code: string;
  severity: "high" | "medium" | "low";
  icon: WarningIconName;
  category: ScamCategory | null;
  title: LocalizedText;
  description: LocalizedText;
  descriptor: string;
}

export interface LocalSignalDetectionResult {
  inputLanguage: "en" | "hi" | "hinglish" | "unknown";
  sanitizedSnippet: string;
  signals: DetectedWarningSignal[];
  signalSummaries: SanitizedSignalSummary[];
  primaryCategory: ScamCategory | null;
  minimumRiskFloor: LlmRiskLevel;
  requiresKnowledgeLookup: boolean;
  isPaymentNotificationClaim?: boolean;
}

interface SignalRule {
  id: string;
  code: string;
  severity: "high" | "medium" | "low";
  icon: WarningIconName;
  category: ScamCategory | null;
  patterns: readonly RegExp[];
  title: LocalizedText;
  description: LocalizedText;
  descriptor: string;
}

const SIGNAL_RULES: readonly SignalRule[] = [
  {
    id: "digital-arrest-authority",
    code: "digital_arrest_impersonation",
    severity: "high",
    icon: "badge",
    category: "digital-arrest",
    patterns: [
      /\b(digital[\s_-]?arrest|arrest warrant|cyber[\s_-]?cell|cyber[\s_-]?police|crime[\s_-]?branch|cbi|ncb|narcotics|ed officer|customs officer|money laundering)\b/i,
      /डिजिटल\s*अरेस्ट|गिरफ्तार|गिरफ्तारी|सीबीआई|नारकोटिक्स|वारंट|मनी\s*लॉन्ड्रिंग|कस्टम्स\s*(विभाग|अधिकारी|केस)/u,
      /\b(giraftar|giraftari|thana|case darj|warrant)\b/i,
    ],
    title: {
      en: "Threat of 'digital arrest' or police/agency impersonation",
      hi: "'डिजिटल अरेस्ट' या पुलिस/जांच एजेंसी बनकर धमकी",
    },
    description: {
      en: "Indian police, CBI, Customs, NCB, and RBI never conduct 'digital arrests' or demand verification payments over calls.",
      hi: "भारतीय पुलिस, CBI, कस्टम्स, NCB और RBI कभी भी कॉल पर 'डिजिटल अरेस्ट' नहीं करते और न ही सत्यापन के पैसे मांगते हैं।",
    },
    descriptor: "Threat or impersonation claiming law enforcement/customs arrest or investigation.",
  },
  {
    id: "video-call-coercion",
    code: "video_call_coercion",
    severity: "high",
    icon: "videocam_off",
    category: "digital-arrest",
    patterns: [
      /\b(skype|video[\s_-]?call|stay on (camera|video)|do not disconnect|camera on)\b/i,
      /वीडियो\s*कॉल|कैमरे\s*पर|कॉल\s*बंद\s*मत/u,
      /\b(video call pe ruko|call mat kaato)\b/i,
    ],
    title: {
      en: "Pressure to stay on private video call surveillance",
      hi: "निजी वीडियो कॉल पर बने रहने का दबाव",
    },
    description: {
      en: "Official agencies do not interrogate citizens over WhatsApp or Skype video calls.",
      hi: "आधिकारिक एजेंसियां WhatsApp या Skype वीडियो कॉल के ज़रिए पूछताछ नहीं करतीं।",
    },
    descriptor: "Demand to remain on video call under surveillance.",
  },
  {
    id: "upi-pin-receipt",
    code: "upi_pin_for_receipt",
    severity: "high",
    icon: "payments",
    category: "upi",
    patterns: [
      /\b(enter|type|share|give).{0,35}\b(upi[\s_-]?pin|mpin|pin)\b/i,
      /\b(upi[\s_-]?pin|pin daal|pin dalo|pin enter).{0,55}\b(receive|refund|claim|cashback|credit|accept|paise|paisa|milenge)\b/i,
      /\b(collect[\s_-]?request|jump[\s_-]?deposit|approve[\s_-]?payment|scan[\s_-]?qr.{0,35}(receive|refund|prize|cashback))/i,
      /(UPI[\s_-]?PIN|यूपीआई\s*पिन|MPIN|पिन).{0,30}(डाल|दर्ज|भेज|बता|शेयर)/ui,
      /(पैसे\s*(पाने|प्राप्त|रिसीव)|रिफंड|कैशबैक).{0,55}(UPI[\s_-]?PIN|यूपीआई\s*पिन|पिन\s*(डाल|दर्ज)|(?:QR|क्यूआर)\s*कोड)/ui,
      /(UPI[\s_-]?PIN|यूपीआई\s*पिन|पिन\s*डाल|(?:QR|क्यूआर)\s*कोड).{0,70}(पैसे|रिफंड|कैशबैक|प्राप्त|मिलेंगे)/ui,
    ],
    title: {
      en: "Asking for UPI PIN or QR scan to 'receive' money",
      hi: "पैसे 'पाने' के लिए UPI PIN डालने या QR स्कैन करने की मांग",
    },
    description: {
      en: "Per NPCI/DoT advisories, a UPI PIN or QR scan is ONLY needed to send money, never to receive money or refunds.",
      hi: "NPCI और दूरसंचार विभाग के अनुसार UPI PIN या QR स्कैन केवल पैसे भेजने के लिए होता है, पैसे पाने या रिफंड के लिए कभी नहीं।",
    },
    descriptor: "Soliciting UPI PIN, collect-request approval, or QR scan disguised as receiving funds.",
  },
  {
    id: "bank-kyc-suspension",
    code: "urgent_account_or_utility_suspension",
    severity: "high",
    icon: "error",
    category: "banking",
    patterns: [
      /\b(kyc|re-?kyc|pan[\s_-]?update|aadhaar[\s_-]?update).{0,45}\b(block|suspend|deactivat|freeze|expire|clos|band|update)\b/i,
      /\b(account|atm|debit card|credit card|netbanking|power|electricity|bijli).{0,40}\b(block|suspend|freeze|disconnect|deactivat|kat)\b/i,
      /केवाईसी|खाता\s*(बंद|ब्लॉक|फ्रीज)|बिजली\s*(बिल|कट|कनेक्शन)|कनेक्शन\s*काट/u,
      /\b(khata band|khata block|bijli bill|bijli kat|kyc update)\b/i,
    ],
    title: {
      en: "Threat of bank KYC block or utility disconnection",
      hi: "बैंक KYC ब्लॉक या बिजली/सेवा कनेक्शन कटने की धमकी",
    },
    description: {
      en: "RBI advisories warn against urgent SMS/messages threatening instant account or utility cutoff to force quick clicks.",
      hi: "RBI की सलाह के अनुसार तुरंत खाता या बिजली कटने की धमकी देकर लिंक पर क्लिक करवाना एक आम फ़िशिंग तरीका है।",
    },
    descriptor: "Threatening account suspension or electricity cutoff unless urgent verification is completed.",
  },
  {
    id: "otp-credential-request",
    code: "otp_or_credential_solicitation",
    severity: "high",
    icon: "error",
    category: "banking",
    patterns: [
      /\b(share|send|verify|enter|tell).{0,25}\b(otp|cvv|atm[\s_-]?pin|password)\b/i,
      /ओटीपी\s*(साझा|बता|भेज|दे)|सीवीवी/u,
      /\b(otp share|otp btao|otp batao|otp bhejo)\b/i,
    ],
    title: {
      en: "Request for OTP, CVV, or banking password",
      hi: "OTP, CVV या बैंकिंग पासवर्ड की मांग",
    },
    description: {
      en: "Banks and government offices never ask for OTPs, CVV numbers, or netbanking passwords over calls or messages.",
      hi: "बैंक और सरकारी विभाग कभी भी कॉल या संदेश पर OTP, CVV या नेटबैंकिंग पासवर्ड नहीं मांगते।",
    },
    descriptor: "Solicitation of sensitive authentication codes (OTP/CVV/password).",
  },
  {
    id: "remote-access-apk",
    code: "remote_access_or_sideloaded_apk",
    severity: "high",
    icon: "error",
    category: null,
    patterns: [
      /\b(anydesk|teamviewer|quicksupport|rustdesk|screen[\s_-]?shar(e|ing)|download app)\b/i,
      /स्क्रीन\s*शेयर/u,
      /\.apk\b/i,
    ],
    title: {
      en: "Request for screen-sharing or unknown APK installation",
      hi: "स्क्रीन-शेयरिंग ऐप या अज्ञात APK फ़ाइल इंस्टॉल करने का दबाव",
    },
    description: {
      en: "Legitimate banks, traffic police, and courier portals never ask you to install .apk files or screen-sharing tools.",
      hi: "वैध बैंक, ट्रैफिक पुलिस या कूरियर सेवाएं कभी भी .apk फ़ाइल या स्क्रीन-शेयरिंग ऐप इंस्टॉल करने को नहीं कहतीं।",
    },
    descriptor: "Solicitation of remote-access screen sharing or sideloaded APK installation.",
  },
  {
    id: "fake-job-task",
    code: "prepaid_job_task_lure",
    severity: "high",
    icon: "payments",
    category: "jobs",
    patterns: [
      /\b(part[\s_-]?time|work[\s_-]?from[\s_-]?home|wfh|like youtube|rate hotel|telegram task|prepaid task|daily income|registration fee)\b/i,
      /\b(earn|rs\.?|inr|₹)\s*\d[\d,.]*\s*(per day|daily|weekly|roz)\b/i,
      /पार्ट\s*टाइम|घर\s*बैठे|टेलीग्राम\s*टास्क|रोज़\s*कमाई|नौकरी.{0,30}(जमा|डिपॉजिट|फीस|लाइक)/u,
      /\b(ghar baithe|part time|naukri|roj kamai|task complete|deposit karo)\b/i,
    ],
    title: {
      en: "Unsolicited high-pay task offer or upfront fee demand",
      hi: "बिना मांगे मोटी कमाई वाले टास्क या अग्रिम शुल्क की मांग",
    },
    description: {
      en: "DoT/I4C alerts warn that Telegram/WhatsApp rating-task jobs promising daily income often demand prepaid deposits.",
      hi: "DoT और I4C की चेतावनी के अनुसार Telegram/WhatsApp पर वीडियो लाइक या रेटिंग के नाम पर रोज़ कमाई वाले ऑफर प्रीपेड जमा के जाल हो सकते हैं।",
    },
    descriptor: "High-pay part-time/Telegram task offer requesting registration or prepaid deposit.",
  },
  {
    id: "govt-family-impersonation",
    code: "impersonation_challan_or_emergency",
    severity: "high",
    icon: "badge",
    category: "impersonation",
    patterns: [
      /\b(traffic[\s_-]?challan|e-?challan|parivahan|unpaid[\s_-]?challan|sextortion)\b/i,
      /\b(new number|lost my phone|hospital emergency|urgent transfer|boss.{0,25}gift card|stranded.{0,25}money)\b/i,
      /ट्रैफिक\s*चालान|ई-?चालान|अर्जेंट\s*पैसे|नया\s*नंबर|सेक्सटॉर्शन/u,
      /\b(challan|naya number|emergency paise|jaldi bhejo)\b/i,
    ],
    title: {
      en: "Authority challan threat or emergency impersonation",
      hi: "सरकारी चालान या रिश्तेदार/अधिकारी बनकर आपातकालीन पैसे की मांग",
    },
    description: {
      en: "Scammers spoof traffic challan alerts or impersonate relatives/managers from new numbers demanding urgent transfers.",
      hi: "धोखेबाज़ नकली ट्रैफिक चालान या नए नंबर से रिश्तेदार/बॉस बनकर तुरंत पैसे भेजने का झांसा देते हैं।",
    },
    descriptor: "Fake e-challan, official impersonation, or urgent transfer request from unfamiliar contact.",
  },
  {
    id: "parcel-courier-lure",
    code: "parcel_customs_fee_lure",
    severity: "high",
    icon: "badge",
    category: "courier",
    patterns: [
      /\b(undelivered|undeliverable|parcel|courier|india post|fedex|dhl|bluedart).{0,45}\b(fee|customs|address|hold|suspended|illegal|drugs|update)\b/i,
      /(customs duty|customs fee|address update fee).{0,35}\b(parcel|package|delivery)\b/i,
      /पार्सल|कूरियर|डिलीवरी\s*फेल|कस्टम्स\s*शुल्क|इंडिया\s*पोस्ट/u,
      /\b(parcel ruka|customs fee|address update karo|delivery fail)\b/i,
    ],
    title: {
      en: "Fake parcel delivery or customs fee claim",
      hi: "नकली पार्सल डिलीवरी या कस्टम्स शुल्क का दावा",
    },
    description: {
      en: "DoT Sanchar Saathi alerts warn against messages claiming a parcel is stuck requiring address updates or customs fees.",
      hi: "संचार साथी की चेतावनी के अनुसार पता अपडेट या कस्टम्स शुल्क मांगने वाले अधूरे पार्सल संदेश फ़िशिंग जाल हो सकते हैं।",
    },
    descriptor: "Claim of undeliverable parcel or customs hold demanding link click or payment.",
  },
  {
    id: "urgency-deadline-pressure",
    code: "urgency_pressure",
    severity: "medium",
    icon: "schedule",
    category: null,
    patterns: [
      /\b(immediately|urgent|within \d+\s*(min|minute|minutes|hr|hrs|hour|hours)|last warning|today only|act now)\b/i,
      /तुरंत|अभी\s*(करें|भेजें)|अंतिम\s*चेतावनी|\d+\s*(घंटे|मिनट)\s*के\s*भीतर/u,
      /\b(turant|abhi karo|last chance)\b/i,
    ],
    title: {
      en: "Artificial urgency and short countdown deadline",
      hi: "कृत्रिम तात्कालिकता और कम समय की समयसीमा",
    },
    description: {
      en: "Urgency is frequently used to stop recipients from verifying with family members or official helplines.",
      hi: "जल्दबाज़ी और डर पैदा करना आम तरीका है ताकि आप परिवार या आधिकारिक हेल्पलाइन से जांच न कर पाएं।",
    },
    descriptor: "High-urgency deadline demanding immediate action.",
  },
  {
    id: "suspicious-url-present",
    code: "suspicious_url_present",
    severity: "medium",
    icon: "link",
    category: null,
    patterns: [
      /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:xyz|top|tk|ml|ga|cf|info|biz|apk|link|click)\b/i,
    ],
    title: {
      en: "Unverified external link included in message",
      hi: "संदेश में असत्यापित बाहरी लिंक शामिल है",
    },
    description: {
      en: "Satark AI does not open or guarantee unverified links; confirm services only through official bank apps or .gov.in portals.",
      hi: "सतर्क AI अनजान लिंक नहीं खोलता और उनकी सुरक्षा की गारंटी नहीं देता; हमेशा केवल आधिकारिक बैंक ऐप या .gov.in पोर्टल उपयोग करें।",
    },
    descriptor: "Contains external or lookalike URL stripped locally for safety.",
  },
];

const CATEGORY_PRIORITY: readonly ScamCategory[] = [
  "digital-arrest",
  "upi",
  "banking",
  "jobs",
  "impersonation",
  "courier",
];

const HINGLISH_MARKERS =
  /\b(aapka|aapki|turant|paisa|paise|khata|bijli|bhejo|ruko|karo|jaldi|naukri|bhai|band|hoga|milega|daalo|chal|rahe|hain|hai|nahi)\b/i;

export const CATEGORY_LABELS: Record<ScamCategory, LocalizedText> = {
  "digital-arrest": {
    en: "Digital Arrest & Authority Threats",
    hi: "डिजिटल अरेस्ट और एजेंसी धमकी",
  },
  upi: {
    en: "UPI & QR Payment Fraud",
    hi: "UPI और QR भुगतान धोखाधड़ी",
  },
  banking: {
    en: "Banking, KYC & Phishing Fraud",
    hi: "बैंकिंग, KYC और फ़िशिंग धोखाधड़ी",
  },
  jobs: {
    en: "Fake Job & Task Scams",
    hi: "नकली नौकरी और टास्क घोटाला",
  },
  impersonation: {
    en: "Official & Contact Impersonation",
    hi: "सरकारी या परिचित प्रतिरूपण",
  },
  courier: {
    en: "Parcel & Courier Fee Scams",
    hi: "पार्सल और कूरियर शुल्क घोटाला",
  },
};

export const RISK_ASSESSMENT_TAGS: Record<LlmRiskLevel, LocalizedText> = {
  high: {
    en: "Assessment: High Risk",
    hi: "आकलन: उच्च जोखिम",
  },
  caution: {
    en: "Assessment: Caution Advised",
    hi: "आकलन: सावधानी बरतें",
  },
  insufficient: {
    en: "Assessment: Insufficient Evidence",
    hi: "आकलन: अपर्याप्त साक्ष्य",
  },
  none: {
    en: "No Obvious Warning Signs",
    hi: "कोई स्पष्ट चेतावनी संकेत नहीं",
  },
};

export function detectInputLanguage(rawText: string): "en" | "hi" | "hinglish" | "unknown" {
  const trimmed = rawText.trim();
  if (!trimmed) return "unknown";
  const devanagariMatches = trimmed.match(/[\u0900-\u097F]/g)?.length ?? 0;
  const latinMatches = trimmed.match(/[a-zA-Z]/g)?.length ?? 0;

  if (devanagariMatches >= 4 && devanagariMatches >= latinMatches * 0.4) {
    return "hi";
  }
  if (latinMatches > 0 && HINGLISH_MARKERS.test(trimmed)) {
    return "hinglish";
  }
  if (latinMatches > 0) {
    return "en";
  }
  return "unknown";
}

/**
 * Masks URLs, emails, UPI VPAs, PANs, phones, and 4+ digit sequences for safe UI echo.
 */
export function buildSanitizedSnippet(rawText: string, maxLength = 96): string {
  const redacted = rawText
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[link-removed]")
    .replace(
      /\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]+)*\.(?:apk|xyz|top|tk|ml|ga|cf|info|biz|link|click|com|in|org|net)(?:\/\S*)?\b/gi,
      "[link-or-file-removed]",
    )
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g, "[handle-removed]")
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[ID-MASKED]")
    .replace(/(?:\+91[\s-]?)?\d(?:[\s-]?\d){9,11}\b/g, "[number-masked]")
    .replace(/\b\d{4,}\b/g, "XXXX");

  if (redacted.length <= maxLength) {
    return redacted;
  }
  return `${redacted.slice(0, maxLength - 3)}...`;
}

const PAYMENT_NOTIFICATION_PATTERNS: readonly RegExp[] = [
  /\b(credited|debited|received|txn|transaction\s*(id|ref)|upi\s*ref|utr|imps|neft|rtgs|avl\s*bal|available\s*balance|a\/c\s*(?:xx|\d+))\b.{0,80}(?:rs\.?|inr|₹|\d+|upi|bank|a\/c)/i,
  /(?:rs\.?|inr|₹)\s*\d[\d,.]*(?:\s*(?:credited|debited|received|paid|sent|transferred))/i,
  /(?:बैंक\s*खाता|खाते\s*में\s*(?:जमा|क्रेडिट|डेबिट)|यूपीआई\s*(?:संदर्भ|लेनदेन)|रुपये\s*(?:जमा|प्राप्त))/u,
];

export function detectPaymentNotificationContext(rawText: string): boolean {
  const normalized = rawText.normalize("NFC").trim();
  if (!normalized) {
    return false;
  }
  return PAYMENT_NOTIFICATION_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function detectLocalScamSignals(rawText: string): LocalSignalDetectionResult {
  const nfc = rawText.normalize("NFC").trim();
  const nfkc = rawText.normalize("NFKC").trim();
  const variants = nfc === nfkc ? [nfc] : [nfc, nfkc];

  const signals: DetectedWarningSignal[] = [];
  for (const rule of SIGNAL_RULES) {
    if (rule.patterns.some((pattern) => variants.some((candidate) => pattern.test(candidate)))) {
      signals.push({
        id: rule.id,
        code: rule.code,
        severity: rule.severity,
        icon: rule.icon,
        category: rule.category,
        title: rule.title,
        description: rule.description,
        descriptor: rule.descriptor,
      });
    }
  }

  const categoryCounts = new Map<ScamCategory, number>();
  for (const s of signals) {
    if (s.category) {
      const weight = s.severity === "high" ? 2 : 1;
      categoryCounts.set(s.category, (categoryCounts.get(s.category) ?? 0) + weight);
    }
  }

  let primaryCategory: ScamCategory | null = null;
  let maxScore = 0;
  for (const cat of CATEGORY_PRIORITY) {
    const score = categoryCounts.get(cat) ?? 0;
    if (score > maxScore) {
      maxScore = score;
      primaryCategory = cat;
    }
  }

  const highCount = signals.filter((s) => s.severity === "high").length;
  const mediumCount = signals.filter((s) => s.severity === "medium").length;

  let minimumRiskFloor: LlmRiskLevel;
  if (highCount >= 1 || mediumCount >= 2) {
    minimumRiskFloor = "high";
  } else if (mediumCount === 1) {
    minimumRiskFloor = "caution";
  } else if (nfc.length < 30) {
    minimumRiskFloor = "insufficient";
  } else {
    minimumRiskFloor = "none";
  }

  const requiresKnowledgeLookup = signals.length > 0;
  const isPaymentNotificationClaim = detectPaymentNotificationContext(nfc);

  return {
    inputLanguage: detectInputLanguage(nfc),
    sanitizedSnippet: buildSanitizedSnippet(nfc),
    signals,
    signalSummaries: signals.map((s) => ({
      code: s.code,
      severity: s.severity,
      category: s.category,
      descriptor: s.descriptor,
    })),
    primaryCategory,
    minimumRiskFloor,
    requiresKnowledgeLookup,
    isPaymentNotificationClaim,
  };
}
