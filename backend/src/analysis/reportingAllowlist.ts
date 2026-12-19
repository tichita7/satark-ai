import type { ScamCategory } from "../ai/llmProvider";

export interface LocalizedText {
  en: string;
  hi: string;
}

export interface VerifiedReportingResource {
  id: string;
  name: LocalizedText;
  actionLabel: LocalizedText;
  description: LocalizedText;
  url: string;
  helplineNumber?: string;
}

const HELPLINE_1930: VerifiedReportingResource = {
  id: "india-1930",
  name: {
    en: "National Cyber Crime Helpline (1930)",
    hi: "राष्ट्रीय साइबर अपराध हेल्पलाइन (1930)",
  },
  actionLabel: {
    en: "Call 1930 immediately",
    hi: "तुरंत 1930 पर कॉल करें",
  },
  description: {
    en: "24x7 toll-free helpline to report financial cyber fraud and help freeze fraudulent transfers.",
    hi: "वित्तीय साइबर धोखाधड़ी की रिपोर्ट करने और संदिग्ध लेनदेन रोकने के लिए 24x7 टोल-फ्री हेल्पलाइन।",
  },
  url: "https://cybercrime.gov.in",
  helplineNumber: "1930",
};

const NCRP_PORTAL: VerifiedReportingResource = {
  id: "ncrp-portal",
  name: {
    en: "National Cyber Crime Reporting Portal",
    hi: "राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल",
  },
  actionLabel: {
    en: "Report on cybercrime.gov.in",
    hi: "cybercrime.gov.in पर रिपोर्ट करें",
  },
  description: {
    en: "Official Ministry of Home Affairs / I4C portal to file complaints for digital arrest, phishing, job, and financial scams.",
    hi: "डिजिटल अरेस्ट, फ़िशिंग, नौकरी और वित्तीय धोखाधड़ी की शिकायत दर्ज करने के लिए गृह मंत्रालय / I4C का आधिकारिक पोर्टल।",
  },
  url: "https://cybercrime.gov.in",
};

const CHAKSHU_PORTAL: VerifiedReportingResource = {
  id: "dot-chakshu",
  name: {
    en: "Sanchar Saathi — Chakshu (DoT)",
    hi: "संचार साथी — चक्षु (दूरसंचार विभाग)",
  },
  actionLabel: {
    en: "Report scam call/SMS on Sanchar Saathi",
    hi: "संचार साथी पर संदिग्ध कॉल/SMS रिपोर्ट करें",
  },
  description: {
    en: "Report suspected fraud calls, WhatsApp threats, or fake KYC/parcel SMS before losing money.",
    hi: "पैसे खोने से पहले संदिग्ध फ्रॉड कॉल, WhatsApp धमकी या नकली KYC/पार्सल SMS की रिपोर्ट करें।",
  },
  url: "https://sancharsaathi.gov.in",
};

const RBI_CMS: VerifiedReportingResource = {
  id: "rbi-cms",
  name: {
    en: "RBI Complaint Management System (CMS)",
    hi: "RBI शिकायत प्रबंधन प्रणाली (CMS)",
  },
  actionLabel: {
    en: "Escalate banking disputes on cms.rbi.org.in",
    hi: "cms.rbi.org.in पर बैंकिंग शिकायत दर्ज करें",
  },
  description: {
    en: "Official Reserve Bank of India Ombudsman portal for unresolved unauthorized banking or UPI complaints.",
    hi: "बैंक या UPI की अनधिकृत लेनदेन शिकायतों के समाधान के लिए भारतीय रिज़र्व बैंक का आधिकारिक पोर्टल।",
  },
  url: "https://cms.rbi.org.in",
};

export const VERIFIED_REPORTING_ALLOWLIST_URLS = new Set<string>([
  "https://cybercrime.gov.in",
  "https://sancharsaathi.gov.in",
  "https://cms.rbi.org.in",
]);

export function selectVerifiedReportingResources(
  scamCategory: ScamCategory | null,
  riskLevel: "high" | "caution" | "none" | "insufficient",
): VerifiedReportingResource[] {
  if (riskLevel === "none" || riskLevel === "insufficient") {
    return [CHAKSHU_PORTAL, NCRP_PORTAL];
  }

  const list: VerifiedReportingResource[] = [HELPLINE_1930, NCRP_PORTAL, CHAKSHU_PORTAL];
  if (scamCategory === "banking" || scamCategory === "upi") {
    list.push(RBI_CMS);
  }
  return list;
}
