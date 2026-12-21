import type { UpsertAdvisorySourceInput } from "../repositories/advisoryRepository";

export interface CuratedAdvisoryEntry {
  sourceCode: "rbi" | "pib_mha_i4c" | "dot_sanchar_saathi";
  externalRef: string;
  title: string;
  language: "en" | "hi" | "multilingual";
  scamCategory:
    | "digital-arrest"
    | "upi"
    | "banking"
    | "jobs"
    | "impersonation"
    | "courier";
  canonicalUrl: string;
  expectedFormat: "html" | "pdf";
  publishedAtIso: string | null;
  summary: string;
}

export const ALLOWED_INGESTION_HOSTS: readonly string[] = [
  "www.rbi.org.in",
  "rbi.org.in",
  "rbidocs.rbi.org.in",
  "www.pib.gov.in",
  "pib.gov.in",
  "sancharsaathi.gov.in",
  "www.sancharsaathi.gov.in",
];

export const CURATED_ADVISORY_SOURCES: readonly UpsertAdvisorySourceInput[] = [
  {
    code: "pib_mha_i4c",
    name: "Press Information Bureau / Ministry of Home Affairs (I4C)",
    shortName: "PIB / MHA (I4C)",
    authorityType: "government",
    officialUrl: "https://www.pib.gov.in",
    countryCode: "IN",
  },
  {
    code: "rbi",
    name: "Reserve Bank of India",
    shortName: "RBI",
    authorityType: "regulator",
    officialUrl: "https://www.rbi.org.in",
    countryCode: "IN",
  },
  {
    code: "dot_sanchar_saathi",
    name: "Department of Telecommunications — Sanchar Saathi",
    shortName: "DoT Sanchar Saathi",
    authorityType: "government",
    officialUrl: "https://sancharsaathi.gov.in",
    countryCode: "IN",
  },
];

/**
 * Curated manifest of verified, publicly accessible Indian cyber safety advisories
 * covering all six Satark AI scam categories with explicit source attribution.
 * Excludes bot-protected portals (403) and portals requiring prior written clearance.
 */
export const CURATED_ADVISORY_DOCUMENTS: readonly CuratedAdvisoryEntry[] = [
  {
    sourceCode: "pib_mha_i4c",
    externalRef: "PIB-2082761",
    title: "Digital Arrest Scam — MHA & I4C Official Parliamentary Advisory",
    language: "en",
    scamCategory: "digital-arrest",
    canonicalUrl: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2082761&lang=1",
    expectedFormat: "html",
    publishedAtIso: "2024-12-10T11:06:00.000Z",
    summary:
      "MHA and I4C advisory detailing impersonation of Police/CBI/Narcotics/RBI officers over video calls ('Digital Arrest'), international spoofed call blocking, and reporting via 1930 and cybercrime.gov.in.",
  },
  {
    sourceCode: "pib_mha_i4c",
    externalRef: "PIB-2068698",
    title: "National Public Advisory on Digital Arrest Scams — Ruko, Socho Aur Action Lo",
    language: "en",
    scamCategory: "digital-arrest",
    canonicalUrl: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2068698&lang=1",
    expectedFormat: "html",
    publishedAtIso: "2024-10-27T12:26:00.000Z",
    summary:
      "Government awareness release clarifying that no investigative agency conducts digital arrests or interrogations over phone or video calls, and advising immediate reporting to helpline 1930.",
  },
  {
    sourceCode: "dot_sanchar_saathi",
    externalRef: "DOT-SS-UPI-ALERT",
    title: "Beware of UPI Fraud — Sanchar Saathi Citizen Alert (Bilingual EN/HI)",
    language: "multilingual",
    scamCategory: "upi",
    canonicalUrl:
      "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/UPIFraudAlert.pdf",
    expectedFormat: "pdf",
    publishedAtIso: null,
    summary:
      "Department of Telecommunications bilingual safety alert explaining that UPI PIN is only required for sending money, never for receiving money or refunds.",
  },
  {
    sourceCode: "dot_sanchar_saathi",
    externalRef: "DOT-SS-JUMP-DEPOSIT",
    title: "Beware of Jump Deposit Fraud — Sanchar Saathi Citizen Alert (Bilingual EN/HI)",
    language: "multilingual",
    scamCategory: "upi",
    canonicalUrl:
      "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/JumpDepositFraud.pdf",
    expectedFormat: "pdf",
    publishedAtIso: null,
    summary:
      "DoT bilingual warning against fake small-credit lures tricking victims into opening their UPI app and entering their UPI PIN on a malicious debit request.",
  },
  {
    sourceCode: "rbi",
    externalRef: "RBI-BEAWARE-EN",
    title: "RBI BE(A)WARE — Booklet on Modus Operandi of Financial Frauds (English)",
    language: "en",
    scamCategory: "banking",
    canonicalUrl:
      "https://www.rbi.org.in/commonman/Upload/english/Content/PDFs/English%20BEAWARE.pdf",
    expectedFormat: "pdf",
    publishedAtIso: "2022-03-07T00:00:00.000Z",
    summary:
      "Reserve Bank of India Ombudsman handbook covering phishing links, vishing calls, OTP frauds, KYC/remote-access app traps, fake loan websites/apps, and digital banking precautions.",
  },
  {
    sourceCode: "rbi",
    externalRef: "RBI-BEAWARE-HI",
    title: "आरबीआई BE(A)WARE — वित्तीय धोखाधड़ी के तरीकों पर पुस्तिका (Hindi)",
    language: "hi",
    scamCategory: "banking",
    canonicalUrl:
      "https://www.rbi.org.in/commonman/Upload/Hindi/Content/PDFs/Hindi%20BEAWARE.pdf",
    expectedFormat: "pdf",
    publishedAtIso: "2022-03-07T00:00:00.000Z",
    summary:
      "भारतीय रिज़र्व बैंक की हिंदी पुस्तिका जिसमें फ़िशिंग लिंक, ओटीपी धोखाधड़ी, जाली लोन ऐप, केवाईसी ठगी और सुरक्षित डिजिटल बैंकिंग सावधानियों का विवरण है।",
  },
  {
    sourceCode: "rbi",
    externalRef: "RBI-PR-53372",
    title: "RBI Releases BE(A)WARE — Booklet on Modus Operandi of Financial Frauds",
    language: "en",
    scamCategory: "banking",
    canonicalUrl: "https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=53372",
    expectedFormat: "html",
    publishedAtIso: "2022-03-07T00:00:00.000Z",
    summary:
      "Official RBI Press Release (March 7, 2022) introducing the BE(A)WARE booklet on digital financial fraud modus operandi, protecting OTP/PIN/CVV, and reporting via RBI CMS.",
  },
  {
    sourceCode: "dot_sanchar_saathi",
    externalRef: "DOT-SS-FAKE-JOBS",
    title: "Beware of Fake Job Calls — Sanchar Saathi Citizen Alert",
    language: "en",
    scamCategory: "jobs",
    canonicalUrl:
      "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/FakeJobCalls.pdf",
    expectedFormat: "pdf",
    publishedAtIso: null,
    summary:
      "Department of Telecommunications guidance on fake recruitment calls/offers asking for upfront fees or bank/UPI credentials from non-official domains.",
  },
  {
    sourceCode: "dot_sanchar_saathi",
    externalRef: "DOT-SS-FAKE-CHALLAN",
    title: "Beware of Fake Traffic Challans — Government Impersonation Alert",
    language: "en",
    scamCategory: "impersonation",
    canonicalUrl:
      "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/FakeTrafficChallan.pdf",
    expectedFormat: "pdf",
    publishedAtIso: null,
    summary:
      "DoT advisory warning against SMS/WhatsApp messages impersonating transport/police authorities with urgent unpaid challan links and malicious APKs.",
  },
  {
    sourceCode: "pib_mha_i4c",
    externalRef: "PIB-2319087",
    title: "Sanchar Saathi & Chakshu — Combating Telecom Fraud and Impersonation",
    language: "en",
    scamCategory: "impersonation",
    canonicalUrl: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2319087&lang=1",
    expectedFormat: "html",
    publishedAtIso: "2026-10-05T08:57:00.000Z",
    summary:
      "Ministry of Communications update explaining how citizens report suspected fraud calls, KYC impersonation, and telecom misuse via Chakshu on Sanchar Saathi.",
  },
  {
    sourceCode: "dot_sanchar_saathi",
    externalRef: "DOT-SS-PARCEL-SCAM",
    title: "Beware of Undeliverable Parcel Scam — Sanchar Saathi Citizen Alert",
    language: "en",
    scamCategory: "courier",
    canonicalUrl:
      "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/UndeliverableParcelScam.pdf",
    expectedFormat: "pdf",
    publishedAtIso: null,
    summary:
      "DoT advisory detailing fake courier/undeliverable parcel alerts that lure victims into clicking phishing tracking links to pay customs or address-update fees.",
  },
];
