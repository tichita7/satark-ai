import type {
  AnalysisResult,
  AwarenessArticle,
  CategoryColorVariant,
  HistoryRecord,
  LocalizedCopy,
  OutcomeKey,
} from "@/types/analysis";

export interface LandingScamCategory {
  id: string;
  variant: CategoryColorVariant;
  icon: "gavel" | "qr_code_scanner" | "account_balance" | "work_outline" | "person_alert" | "local_shipping";
  title: LocalizedCopy;
  mobileTitle: LocalizedCopy;
  description: LocalizedCopy;
}

export const LANDING_SCAM_CATEGORIES: LandingScamCategory[] = [
  {
    id: "digital-arrest",
    variant: "purple",
    icon: "gavel",
    title: {
      en: "Digital arrest & police threats",
      hi: "डिजिटल अरेस्ट और पुलिस की धमकी",
    },
    mobileTitle: { en: "Digital arrest", hi: "डिजिटल अरेस्ट" },
    description: {
      en: "Fake video calls or notices claiming to be from CBI, Customs, or TRAI demanding money to clear a parcel or case.",
      hi: "CBI, कस्टम्स या TRAI के नाम से फर्जी वीडियो कॉल या नोटिस, जिसमें पार्सल या केस निपटाने के लिए पैसे मांगे जाते हैं।",
    },
  },
  {
    id: "upi",
    variant: "teal",
    icon: "qr_code_scanner",
    title: {
      en: "UPI & QR payment traps",
      hi: "UPI और QR भुगतान जाल",
    },
    mobileTitle: { en: "UPI fraud", hi: "UPI धोखाधड़ी" },
    description: {
      en: "Collect requests disguised as refunds, marketplace buyer advances, or QR codes asking for your UPI PIN to receive money.",
      hi: "रिफंड या खरीदार के एडवांस के नाम पर कलेक्ट रिक्वेस्ट, या पैसे पाने के लिए UPI PIN मांगने वाले QR कोड।",
    },
  },
  {
    id: "banking",
    variant: "blue",
    icon: "account_balance",
    title: {
      en: "Bank KYC & phishing links",
      hi: "बैंक KYC और फ़िशिंग लिंक",
    },
    mobileTitle: { en: "Bank phishing", hi: "बैंक फ़िशिंग" },
    description: {
      en: "Urgent SMS alerts threatening account suspension, electricity disconnection, or PAN expiry unless you tap a link.",
      hi: "लिंक पर टैप न करने पर खाता बंद होने, बिजली कटने या PAN समाप्त होने की धमकी देने वाले SMS अलर्ट।",
    },
  },
  {
    id: "jobs",
    variant: "orange",
    icon: "work_outline",
    title: {
      en: "Fake job & task offers",
      hi: "नकली नौकरी और टास्क ऑफर",
    },
    mobileTitle: { en: "Fake jobs", hi: "नकली नौकरी" },
    description: {
      en: "Part-time WhatsApp or Telegram offers promising high daily pay for liking videos, followed by prepaid deposit demands.",
      hi: "वीडियो लाइक करने पर रोज़ मोटी कमाई का वादा करने वाले WhatsApp या Telegram ऑफर, फिर प्रीपेड जमा की मांग।",
    },
  },
  {
    id: "impersonation",
    variant: "pink",
    icon: "person_alert",
    title: {
      en: "Family & boss impersonation",
      hi: "परिवार या बॉस बनकर धोखाधड़ी",
    },
    mobileTitle: { en: "Impersonation", hi: "प्रतिरूपण" },
    description: {
      en: "Messages from an unknown number using a relative's or manager's photo asking for an immediate emergency transfer.",
      hi: "रिश्तेदार या मैनेजर की फोटो लगाकर अनजान नंबर से तुरंत आपातकालीन पैसे ट्रांसफर करने का संदेश।",
    },
  },
  {
    id: "courier",
    variant: "indigo",
    icon: "local_shipping",
    title: {
      en: "Parcel & courier fees",
      hi: "पार्सल और कूरियर शुल्क",
    },
    mobileTitle: { en: "Courier scams", hi: "कूरियर घोटाले" },
    description: {
      en: "Fake delivery alerts asking for a small customs or address-update payment by card to release a package.",
      hi: "पैकेज छुड़ाने के लिए कार्ड से छोटा कस्टम्स या पता अपडेट शुल्क मांगने वाले नकली डिलीवरी अलर्ट।",
    },
  },
];

export interface WorkspaceSample {
  id: string;
  fixtureKey: OutcomeKey;
  title: LocalizedCopy;
  subtitle: LocalizedCopy;
  sampleText: string;
  isHindiSample?: boolean;
}

export const WORKSPACE_SAMPLES: WorkspaceSample[] = [
  {
    id: "sample-digital-arrest",
    fixtureKey: "high",
    title: {
      en: "Digital arrest threat",
      hi: "डिजिटल अरेस्ट की धमकी",
    },
    subtitle: {
      en: "Fake Mumbai Customs & Skype call notice",
      hi: "नकली मुंबई कस्टम्स और Skype कॉल नोटिस",
    },
    sampleText:
      "URGENT: Your courier parcel #IN-88421 containing restricted items has been held by Mumbai Customs. Join our Skype verification call within 2 hours to avoid a digital arrest warrant.",
  },
  {
    id: "sample-electricity",
    fixtureKey: "high",
    title: {
      en: "बिजली बिल चेतावनी (हिंदी)",
      hi: "बिजली बिल चेतावनी (हिंदी)",
    },
    subtitle: {
      en: "नकली बिजली कनेक्शन कटने की धमकी",
      hi: "नकली बिजली कनेक्शन कटने की धमकी",
    },
    sampleText:
      "प्रिय उपभोक्ता, आपका बिजली कनेक्शन आज रात 9:30 बजे काट दिया जाएगा क्योंकि पिछला बिल अपडेट नहीं हुआ है। तुरंत भुगतान करें: bijli-bill-check.example",
    isHindiSample: true,
  },
  {
    id: "sample-job",
    fixtureKey: "high",
    title: {
      en: "Fake part-time job offer",
      hi: "नकली पार्ट-टाइम नौकरी का ऑफर",
    },
    subtitle: {
      en: "Telegram rating task promising ₹8,000/day",
      hi: "Telegram रेटिंग टास्क जिसमें ₹8,000/दिन का वादा",
    },
    sampleText:
      "Congratulations! You are selected for Part-Time Online Job. Earn Rs 3,500 to 8,000 daily by rating hotel listings on Telegram. Message HR Priya on +91-98XXXXXX10.",
  },
  {
    id: "sample-upi",
    fixtureKey: "high",
    title: {
      en: "UPI collect trap",
      hi: "UPI कलेक्ट जाल",
    },
    subtitle: {
      en: "Buyer asking for UPI PIN to receive funds",
      hi: "पैसे पाने के लिए UPI PIN मांगता खरीदार",
    },
    sampleText:
      "I am sending you Rs 12,000 for the sofa on a classifieds app. Please open your UPI app and enter your PIN on the payment request to receive the money.",
  },
];

const OFFICIAL_ADVISORIES_HIGH = [
  {
    id: "i4c-mha",
    sourceName: {
      en: "Indian Cybercrime Coordination Centre (I4C / MHA)",
      hi: "भारतीय साइबर अपराध समन्वय केंद्र (I4C / MHA)",
    },
    badgeText: {
      en: "Advisory · Updated Nov 2025",
      hi: "सलाह · अद्यतन नवम्बर 2025",
    },
    summary: {
      en: "The Ministry of Home Affairs (MHA) and I4C have issued public alerts warning citizens that police, CBI, Customs, and ED do not conduct arrests or interrogations via Skype or WhatsApp video calls.",
      hi: "गृह मंत्रालय (MHA) और I4C ने सार्वजनिक चेतावनी जारी की है कि पुलिस, CBI, कस्टम्स और ED Skype या WhatsApp वीडियो कॉल के ज़रिए गिरफ्तारी या पूछताछ नहीं करते।",
    },
    url: "https://cybercrime.gov.in",
    linkLabel: {
      en: "Verify on cybercrime.gov.in",
      hi: "cybercrime.gov.in पर सत्यापित करें",
    },
  },
  {
    id: "dot-chakshu",
    sourceName: {
      en: "Department of Telecommunications (DoT) — Chakshu",
      hi: "दूरसंचार विभाग (DoT) — चक्षु",
    },
    badgeText: {
      en: "Portal · Updated Oct 2025",
      hi: "पोर्टल · अद्यतन अक्टूबर 2025",
    },
    summary: {
      en: "Suspicious calls or SMS threatening disconnection or impersonating government officials can be reported on the Sanchar Saathi Chakshu portal.",
      hi: "कनेक्शन काटने की धमकी देने वाली या सरकारी अधिकारी बनकर आने वाली संदिग्ध कॉल या SMS की रिपोर्ट संचार साथी चक्षु पोर्टल पर की जा सकती है।",
    },
    url: "https://sancharsaathi.gov.in",
    linkLabel: {
      en: "Verify on sancharsaathi.gov.in",
      hi: "sancharsaathi.gov.in पर सत्यापित करें",
    },
  },
];

export const DEMO_ANALYSIS_RESULTS: Record<OutcomeKey, AnalysisResult> = {
  high: {
    id: "demo-high-risk",
    fixtureKey: "high",
    isDemoFixture: true,
    riskLevel: "high",
    assessmentTag: {
      en: "Assessment: High Risk",
      hi: "आकलन: उच्च जोखिम",
    },
    categoryLabel: {
      en: "Digital Arrest & Impersonation",
      hi: "डिजिटल अरेस्ट और प्रतिरूपण",
    },
    headline: {
      en: "Strong signs of an impersonation scam",
      hi: "प्रतिरूपण घोटाले के मज़बूत संकेत",
    },
    summary: {
      en: 'This message uses fear, a fake customs parcel claim, and a 2-hour deadline to pressure you into a video call. Indian police, CBI, and Customs do not conduct "digital arrests" or demand money over Skype or WhatsApp.',
      hi: 'यह संदेश डर, नकली कस्टम्स पार्सल के दावे और 2 घंटे की समयसीमा का उपयोग करके आप पर वीडियो कॉल करने का दबाव डालता है। भारतीय पुलिस, CBI और कस्टम्स Skype या WhatsApp पर "डिजिटल अरेस्ट" नहीं करते।',
    },
    warningSigns: [
      {
        id: "urgency",
        icon: "schedule",
        title: {
          en: 'Artificial urgency ("within 2 hours")',
          hi: 'कृत्रिम तात्कालिकता ("2 घंटे के भीतर")',
        },
        description: {
          en: "Scammers create panic and short deadlines so you do not check with family or the real agency.",
          hi: "धोखेबाज़ घबराहट और छोटी समयसीमा बनाते हैं ताकि आप परिवार या असली विभाग से जांच न कर सकें।",
        },
      },
      {
        id: "video-call",
        icon: "videocam_off",
        title: {
          en: 'Demand for a private video call ("Skype verification")',
          hi: 'निजी वीडियो कॉल की मांग ("Skype सत्यापन")',
        },
        description: {
          en: "Official investigations never happen over consumer video apps or ask you to stay on camera.",
          hi: "आधिकारिक जांच कभी भी उपभोक्ता वीडियो ऐप पर नहीं होती और न ही कैमरे के सामने बने रहने को कहा जाता है।",
        },
      },
      {
        id: "digital-arrest",
        icon: "badge",
        title: {
          en: 'Threat of "digital arrest warrant"',
          hi: '"डिजिटल अरेस्ट वारंट" की धमकी',
        },
        description: {
          en: 'There is no legal concept of "digital arrest" under Indian law.',
          hi: 'भारतीय कानून में "डिजिटल अरेस्ट" जैसी कोई कानूनी अवधारणा नहीं है।',
        },
      },
    ],
    advisories: OFFICIAL_ADVISORIES_HIGH,
    actions: [
      {
        id: "disconnect",
        title: {
          en: "Disconnect and block:",
          hi: "कॉल काटें और ब्लॉक करें:",
        },
        description: {
          en: "Do not join the video call, reply, or share Aadhaar/PAN details.",
          hi: "वीडियो कॉल में शामिल न हों, जवाब न दें, और आधार/PAN विवरण साझा न करें।",
        },
      },
      {
        id: "no-transfer",
        title: {
          en: "Do not transfer money:",
          hi: "पैसे ट्रांसफर न करें:",
        },
        description: {
          en: 'No government agency asks for "verification deposits" or "bail transfers".',
          hi: 'कोई भी सरकारी एजेंसी "सत्यापन जमा" या "ज़मानत ट्रांसफर" नहीं मांगती।',
        },
      },
      {
        id: "talk-trusted",
        title: {
          en: "Talk to someone you trust:",
          hi: "किसी विश्वसनीय व्यक्ति से बात करें:",
        },
        description: {
          en: "Share the message with a family member or local police station if you feel worried.",
          hi: "यदि आप चिंतित महसूस करें, तो यह संदेश परिवार के किसी सदस्य या स्थानीय पुलिस थाने से साझा करें।",
        },
      },
    ],
    sanitizedSnippet:
      '"Mumbai Customs parcel #IN-88421... join Skype call within 2 hours"',
    createdAtLabel: {
      en: "Today, 10:05 AM",
      hi: "आज, सुबह 10:05 बजे",
    },
  },
  insufficient: {
    id: "demo-insufficient",
    fixtureKey: "insufficient",
    isDemoFixture: true,
    riskLevel: "insufficient",
    assessmentTag: {
      en: "Assessment: Insufficient Evidence",
      hi: "आकलन: अपर्याप्त प्रमाण",
    },
    categoryLabel: {
      en: "Incomplete Context",
      hi: "अधूरा संदर्भ",
    },
    headline: {
      en: "Not enough context to assess this message",
      hi: "इस संदेश का आकलन करने के लिए पर्याप्त संदर्भ नहीं है",
    },
    summary: {
      en: "The text or screenshot is too short or missing the sender details or link. Share the full message or a clearer screenshot before deciding whether to trust it.",
      hi: "टेक्स्ट या स्क्रीनशॉट बहुत छोटा है या उसमें प्रेषक का विवरण या लिंक नहीं है। भरोसा करने का निर्णय लेने से पहले पूरा संदेश या स्पष्ट स्क्रीनशॉट साझा करें।",
    },
    warningSigns: [
      {
        id: "short-context",
        icon: "error",
        title: {
          en: "Missing sender identity or call-to-action link",
          hi: "प्रेषक की पहचान या लिंक अनुपलब्ध",
        },
        description: {
          en: "Short messages without context cannot be reliably matched against fraud patterns.",
          hi: "बिना संदर्भ वाले छोटे संदेशों का धोखाधड़ी पैटर्न से विश्वसनीय मिलान नहीं किया जा सकता।",
        },
      },
    ],
    advisories: OFFICIAL_ADVISORIES_HIGH.slice(0, 1),
    actions: [
      {
        id: "share-full",
        title: {
          en: "Provide the full message:",
          hi: "पूरा संदेश दें:",
        },
        description: {
          en: "Paste the complete SMS, WhatsApp text, or link (without opening it) for a clearer check.",
          hi: "स्पष्ट जांच के लिए पूरा SMS, WhatsApp संदेश या लिंक (बिना खोले) पेस्ट करें।",
        },
      },
      {
        id: "verify-source",
        title: {
          en: "Verify independently:",
          hi: "स्वतंत्र रूप से सत्यापित करें:",
        },
        description: {
          en: "Contact the sender through a previously saved official number or app.",
          hi: "पहले से सहेजे गए आधिकारिक नंबर या ऐप के ज़रिए प्रेषक से संपर्क करें।",
        },
      },
    ],
    sanitizedSnippet:
      '"Hi, please call me back when free" — Too short to assess reliably',
    createdAtLabel: {
      en: "Dec 12, 2026",
      hi: "12 दिसम्बर 2026",
    },
  },
  none: {
    id: "demo-none",
    fixtureKey: "none",
    isDemoFixture: true,
    riskLevel: "none",
    assessmentTag: {
      en: "Assessment: No Obvious Warning Signs",
      hi: "आकलन: कोई स्पष्ट चेतावनी संकेत नहीं",
    },
    categoryLabel: {
      en: "Pattern Review",
      hi: "पैटर्न समीक्षा",
    },
    headline: {
      en: "No common scam patterns detected",
      hi: "कोई आम घोटाला पैटर्न नहीं मिला",
    },
    summary: {
      en: "This message does not match common fraud scripts, but automated checks cannot guarantee safety. Never share OTPs, UPI PINs, or passwords if asked.",
      hi: "यह संदेश आम धोखाधड़ी स्क्रिप्ट से मेल नहीं खाता, लेकिन स्वचालित जांच सुरक्षा की गारंटी नहीं दे सकती। पूछे जाने पर कभी OTP, UPI PIN या पासवर्ड साझा न करें।",
    },
    warningSigns: [],
    advisories: OFFICIAL_ADVISORIES_HIGH.slice(1),
    actions: [
      {
        id: "protect-otp",
        title: {
          en: "Keep OTPs & PINs private:",
          hi: "OTP और PIN निजी रखें:",
        },
        description: {
          en: "Even if a message looks ordinary, never share an OTP, UPI PIN, or card CVV.",
          hi: "भले ही संदेश सामान्य लगे, कभी OTP, UPI PIN या कार्ड CVV साझा न करें।",
        },
      },
      {
        id: "official-app",
        title: {
          en: "Use official apps directly:",
          hi: "सीधे आधिकारिक ऐप का उपयोग करें:",
        },
        description: {
          en: "Always open your bank or government portal directly rather than trusting forwarded links.",
          hi: "फ़ॉरवर्ड किए गए लिंक पर भरोसा करने के बजाय हमेशा सीधे अपना बैंक या सरकारी पोर्टल खोलें।",
        },
      },
    ],
    sanitizedSnippet:
      "official-portal-demo.example — No common phishing indicators found",
    createdAtLabel: {
      en: "Dec 14, 2026",
      hi: "14 दिसम्बर 2026",
    },
  },
};

export const DEMO_HISTORY_RECORDS: HistoryRecord[] = [
  {
    id: "hist-demo-1",
    riskLevel: "high",
    fixtureKey: "high",
    categoryLabel: { en: "Digital Arrest", hi: "डिजिटल अरेस्ट" },
    timestampLabel: { en: "Today, 10:05 AM", hi: "आज, सुबह 10:05 बजे" },
    sanitizedSnippet:
      '"Mumbai Customs parcel #IN-88421... join Skype call within 2 hours"',
    isDemoFixture: true,
  },
  {
    id: "hist-demo-2",
    riskLevel: "caution",
    fixtureKey: "high",
    categoryLabel: { en: "Fake Job Offer", hi: "नकली नौकरी का ऑफर" },
    timestampLabel: { en: "Yesterday, 4:40 PM", hi: "कल, शाम 4:40 बजे" },
    sanitizedSnippet:
      '"Part-time hotel rating task on Telegram — earn ₹3,500 daily"',
    isDemoFixture: true,
  },
  {
    id: "hist-demo-3",
    riskLevel: "none",
    fixtureKey: "none",
    categoryLabel: { en: "URL Check", hi: "URL जांच" },
    timestampLabel: { en: "Dec 14, 2026", hi: "14 दिसम्बर 2026" },
    sanitizedSnippet:
      "official-portal-demo.example — No common phishing indicators found",
    isDemoFixture: true,
  },
  {
    id: "hist-demo-4",
    riskLevel: "insufficient",
    fixtureKey: "insufficient",
    categoryLabel: { en: "Text Check", hi: "टेक्स्ट जांच" },
    timestampLabel: { en: "Dec 12, 2026", hi: "12 दिसम्बर 2026" },
    sanitizedSnippet:
      '"Hi, please call me back when free" — Too short to assess reliably',
    isDemoFixture: true,
  },
];

export const AWARENESS_ARTICLES: AwarenessArticle[] = [
  {
    slug: "digital-arrest-scams",
    categoryId: "digital-arrest",
    badgeVariant: "purple",
    categoryLabel: { en: "Digital Arrest", hi: "डिजिटल अरेस्ट" },
    readTimeMinutes: 4,
    updatedLabel: { en: "Updated Nov 2025", hi: "अद्यतन नवम्बर 2025" },
    title: {
      en: 'How "Digital Arrest" scams work and why they are fake',
      hi: '"डिजिटल अरेस्ट" घोटाले कैसे काम करते हैं और वे नकली क्यों हैं',
    },
    excerpt: {
      en: "Learn why real police or CBI officers never interrogate citizens over WhatsApp or Skype video calls.",
      hi: "जानें कि असली पुलिस या CBI अधिकारी कभी WhatsApp या Skype वीडियो कॉल पर नागरिकों से पूछताछ क्यों नहीं करते।",
    },
    intro: {
      en: "Scammers impersonate police, CBI, Customs, or TRAI officers on phone and video calls, claiming your Aadhaar or parcel is linked to a crime. Here is how to recognize the script and protect yourself.",
      hi: "धोखेबाज फोन और वीडियो कॉल पर पुलिस, सीबीआई, कस्टम्स या ट्राई अधिकारी बनकर दावा करते हैं कि आपका आधार या पार्सल किसी अपराध से जुड़ा है। यहाँ जानें कि इस स्क्रिप्ट को कैसे पहचानें और खुद को कैसे सुरक्षित रखें।",
    },
    sections: [
      {
        heading: {
          en: "1. The fake emergency call",
          hi: "1. नकली आपातकालीन कॉल",
        },
        body: {
          en: "The call often starts with an automated voice claiming your mobile number will be disconnected in 2 hours, or that a courier parcel in your name was seized at Mumbai or Delhi airport.",
          hi: "कॉल अक्सर एक स्वचालित आवाज़ से शुरू होती है जो दावा करती है कि आपका मोबाइल नंबर 2 घंटे में बंद हो जाएगा, या मुंबई या दिल्ली हवाई अड्डे पर आपके नाम का एक कूरियर पार्सल ज़ब्त किया गया है।",
        },
      },
      {
        heading: {
          en: '2. The video-call "police station"',
          hi: '2. वीडियो कॉल "पुलिस स्टेशन"',
        },
        body: {
          en: 'They ask you to switch to WhatsApp or Skype video, where someone in a uniform sits in front of a fake emblem. They tell you that you are under "digital arrest" and cannot leave the camera or tell your family.',
          hi: 'वे आपसे WhatsApp या Skype वीडियो पर आने को कहते हैं, जहाँ वर्दी में कोई व्यक्ति नकली प्रतीक चिह्न के सामने बैठा होता है। वे कहते हैं कि आप "डिजिटल अरेस्ट" में हैं और कैमरा नहीं छोड़ सकते या परिवार को नहीं बता सकते।',
        },
      },
      {
        heading: {
          en: '3. The demand for "verification" money',
          hi: '3. "सत्यापन" के नाम पर पैसे की मांग',
        },
        body: {
          en: 'Finally, they claim you must transfer funds to a "government-monitored account" to prove your innocence, promising to refund it after verification. No real agency ever does this.',
          hi: 'अंत में, वे दावा करते हैं कि अपनी बेगुनाही साबित करने के लिए आपको "सरकार द्वारा निगरानी किए जाने वाले खाते" में पैसे भेजने होंगे और जांच के बाद वापस कर दिए जाएंगे। कोई भी असली एजेंसी ऐसा कभी नहीं करती।',
        },
      },
    ],
    goldenRuleTitle: { en: "The golden rule", hi: "सुनहरा नियम" },
    goldenRuleBody: {
      en: 'There is no "digital arrest" in Indian law. Hang up immediately, block the number, and call 1930 or talk to a family member.',
      hi: 'भारतीय कानून में कोई "डिजिटल अरेस्ट" नहीं है। तुरंत कॉल काटें, नंबर ब्लॉक करें, और 1930 पर कॉल करें या परिवार के किसी सदस्य से बात करें।',
    },
    officialRefTitle: {
      en: "I4C / National Cybercrime Portal",
      hi: "I4C / राष्ट्रीय साइबर क्राइम पोर्टल",
    },
    officialRefSubtitle: {
      en: "Public advisory on digital arrest impersonation · Nov 2025",
      hi: "डिजिटल अरेस्ट प्रतिरूपण पर सार्वजनिक सलाह · नवम्बर 2025",
    },
    officialRefUrl: "https://cybercrime.gov.in",
  },
  {
    slug: "upi-pin-receive-money",
    categoryId: "upi",
    badgeVariant: "teal",
    categoryLabel: { en: "UPI Fraud", hi: "UPI धोखाधड़ी" },
    readTimeMinutes: 3,
    updatedLabel: { en: "Updated Nov 2025", hi: "अद्यतन नवम्बर 2025" },
    title: {
      en: "You never enter a UPI PIN to receive money",
      hi: "पैसे पाने के लिए आपको कभी UPI PIN दर्ज नहीं करना पड़ता",
    },
    excerpt: {
      en: "Spot collect requests and fake QR codes used on second-hand marketplaces and refund calls.",
      hi: "सेकंड-हैंड मार्केटप्लेस और रिफंड कॉल में उपयोग होने वाले कलेक्ट रिक्वेस्ट और नकली QR कोड पहचानें।",
    },
    intro: {
      en: "Many UPI frauds trick buyers, sellers, or elderly parents into entering their UPI PIN under the impression that it is required to accept an incoming payment or refund.",
      hi: "कई UPI धोखाधड़ी खरीदारों, विक्रेताओं या बुजुर्ग माता-पिता को यह कहकर UPI PIN दर्ज करवाती हैं कि पैसे या रिफंड प्राप्त करने के लिए इसकी आवश्यकता है।",
    },
    sections: [
      {
        heading: {
          en: "1. Collect requests disguised as payments",
          hi: "1. भुगतान के रूप में छिपे कलेक्ट रिक्वेस्ट",
        },
        body: {
          en: 'A scammer sends a "Pay" or "Collect" request in your UPI app. The screen says you are sending money, even if the scammer claims you are receiving it.',
          hi: 'धोखेबाज आपके UPI ऐप में "Pay" या "Collect" अनुरोध भेजता है। स्क्रीन स्पष्ट दिखाती है कि पैसे आपके खाते से जा रहे हैं, चाहे कॉलर कुछ भी दावा करे।',
        },
      },
      {
        heading: {
          en: "2. QR codes sent on WhatsApp",
          hi: "2. WhatsApp पर भेजे गए QR कोड",
        },
        body: {
          en: "Scanning a QR code and entering your PIN always sends money out of your bank account. Never scan a QR code to receive a refund, prize, or marketplace advance.",
          hi: "QR कोड स्कैन करके PIN डालने से हमेशा आपके खाते से पैसे कटते हैं। रिफंड, इनाम या एडवांस पाने के लिए कभी QR कोड स्कैन न करें।",
        },
      },
    ],
    goldenRuleTitle: { en: "The golden rule", hi: "सुनहरा नियम" },
    goldenRuleBody: {
      en: "Your UPI PIN is only needed when money leaves your account. Receiving money requires zero PIN entry.",
      hi: "आपका UPI PIN केवल तभी आवश्यक होता है जब आपके खाते से पैसे जाते हैं। पैसे प्राप्त करने के लिए कभी PIN नहीं लगता।",
    },
    officialRefTitle: {
      en: "I4C / National Cybercrime Portal",
      hi: "I4C / राष्ट्रीय साइबर क्राइम पोर्टल",
    },
    officialRefSubtitle: {
      en: "Citizen UPI safety guidance · cybercrime.gov.in",
      hi: "नागरिक UPI सुरक्षा मार्गदर्शन · cybercrime.gov.in",
    },
    officialRefUrl: "https://cybercrime.gov.in",
  },
  {
    slug: "lookalike-payment-links",
    categoryId: "phishing",
    badgeVariant: "blue",
    categoryLabel: { en: "Phishing", hi: "फ़िशिंग" },
    readTimeMinutes: 3,
    updatedLabel: { en: "Updated Nov 2025", hi: "अद्यतन नवम्बर 2025" },
    title: {
      en: "Spotting lookalike bank & bill payment links",
      hi: "मिलते-जुलते नकली बैंक और बिल भुगतान लिंक पहचानना",
    },
    excerpt: {
      en: "A quick checklist to tell an official website domain apart from a disguised phishing URL.",
      hi: "असली आधिकारिक वेबसाइट डोमेन और नकली फ़िशिंग URL में अंतर पहचानने की त्वरित जांच सूची।",
    },
    intro: {
      en: "Phishing links often include familiar bank or electricity board names inside an unrelated domain address to steal card numbers, netbanking logins, or OTPs.",
      hi: "फ़िशिंग लिंक अक्सर कार्ड नंबर, नेटबैंकिंग लॉगिन या OTP चुराने के लिए किसी अज्ञात डोमेन पते के अंदर जाने-माने बैंक या बिजली बोर्ड का नाम जोड़ देते हैं।",
    },
    sections: [
      {
        heading: {
          en: "1. Check the actual domain before the first slash",
          hi: "1. पहले स्लैश से पहले का असली डोमेन जांचें",
        },
        body: {
          en: "Look closely at the domain right before the first single slash. Extra hyphens, misspelled words, or unfamiliar endings are strong warning signs.",
          hi: "पहले सिंगल स्लैश से ठीक पहले के डोमेन को ध्यान से देखें। अतिरिक्त हाइफ़न, गलत वर्तनी या अपरिचित एक्सटेंशन बड़े चेतावनी संकेत हैं।",
        },
      },
      {
        heading: {
          en: "2. Never follow urgent bill-cut SMS links",
          hi: "2. बिजली या बिल कटने वाले SMS लिंक पर न जाएं",
        },
        body: {
          en: "Always open your official bank app, utility provider app, or type the known website manually instead of tapping SMS links.",
          hi: "SMS में आए लिंक पर टैप करने के बजाय हमेशा अपना आधिकारिक बैंक ऐप या सेवा प्रदाता ऐप सीधे खोलें।",
        },
      },
    ],
    goldenRuleTitle: { en: "The golden rule", hi: "सुनहरा नियम" },
    goldenRuleBody: {
      en: "When in doubt about an SMS link, do not click it—verify directly inside your official bank or utility app.",
      hi: "किसी SMS लिंक पर संदेह हो तो उसे न खोलें—सीधे अपने आधिकारिक बैंक या बिजली ऐप में स्थिति जांचें।",
    },
    officialRefTitle: {
      en: "DoT Sanchar Saathi Chakshu",
      hi: "DoT संचार साथी चक्षु",
    },
    officialRefSubtitle: {
      en: "Report suspicious phishing SMS & links · Updated Oct 2025",
      hi: "संदिग्ध फ़िशिंग SMS और लिंक की रिपोर्ट करें · अद्यतन अक्टूबर 2025",
    },
    officialRefUrl: "https://sancharsaathi.gov.in",
  },
  {
    slug: "part-time-task-scams",
    categoryId: "jobs",
    badgeVariant: "orange",
    categoryLabel: { en: "Fake Job Offers", hi: "नकली नौकरी के ऑफर" },
    readTimeMinutes: 5,
    updatedLabel: { en: "Updated Nov 2025", hi: "अद्यतन नवम्बर 2025" },
    title: {
      en: "Part-time Telegram & WhatsApp task scams",
      hi: "पार्ट-टाइम Telegram और WhatsApp टास्क घोटाले",
    },
    excerpt: {
      en: "Why scammers pay small amounts at first before asking for large 'prepaid task' deposits.",
      hi: "क्यों धोखेबाज बड़े 'प्रीपेड टास्क' जमा मांगने से पहले शुरुआत में छोटी रकम देते हैं।",
    },
    intro: {
      en: "Task scams lure students, homemakers, and job seekers with promises of ₹3,000–₹8,000 daily for simple clicks, likes, or hotel reviews before trapping them in escalating prepaid deposits.",
      hi: "टास्क घोटाले छात्रों, गृहिणियों और नौकरी खोजने वालों को साधारण लाइक या होटल रिव्यू के लिए ₹3,000–₹8,000 प्रतिदिन कमाने का लालच देते हैं और फिर प्रीपेड जमा के जाल में फंसाते हैं।",
    },
    sections: [
      {
        heading: {
          en: "1. Small initial payouts to build false trust",
          hi: "1. झूठा भरोसा बनाने के लिए शुरुआती छोटा भुगतान",
        },
        body: {
          en: "After a few simple tasks, scammers may transfer ₹150–₹500 so the offer feels genuine. Once you trust them, they move you to a 'VIP prepaid task' group.",
          hi: "कुछ आसान टास्क के बाद वे ₹150–₹500 भेज सकते हैं ताकि ऑफर असली लगे। भरोसा बनते ही वे आपको 'VIP प्रीपेड टास्क' ग्रुप में ले जाते हैं।",
        },
      },
      {
        heading: {
          en: "2. Locked earnings & escalating deposit demands",
          hi: "2. फंसी हुई कमाई और बढ़ती जमा की मांग",
        },
        body: {
          en: "You are told to deposit larger sums to unlock earlier money or finish a task chain. Legitimate employers never charge employees to receive salary.",
          hi: "वे कहते हैं कि पहले का पैसा निकालने या टास्क चेन पूरी करने के लिए और पैसा जमा करना होगा। कोई भी वैध नियोक्ता वेतन देने के लिए आपसे पैसे नहीं लेता।",
        },
      },
    ],
    goldenRuleTitle: { en: "The golden rule", hi: "सुनहरा नियम" },
    goldenRuleBody: {
      en: "Never pay registration fees, security deposits, or 'prepaid task' money for a job offer.",
      hi: "किसी भी नौकरी के ऑफर के लिए पंजीकरण शुल्क, सुरक्षा जमा या 'प्रीपेड टास्क' के नाम पर पैसे न दें।",
    },
    officialRefTitle: {
      en: "I4C / National Cybercrime Portal",
      hi: "I4C / राष्ट्रीय साइबर क्राइम पोर्टल",
    },
    officialRefSubtitle: {
      en: "Report online job fraud · Call 1930 or cybercrime.gov.in",
      hi: "ऑनलाइन नौकरी धोखाधड़ी की रिपोर्ट करें · 1930 या cybercrime.gov.in",
    },
    officialRefUrl: "https://cybercrime.gov.in",
  },
  {
    slug: "kyc-screen-sharing-apps",
    categoryId: "banking",
    badgeVariant: "blue",
    categoryLabel: { en: "Banking Fraud", hi: "बैंकिंग धोखाधड़ी" },
    readTimeMinutes: 4,
    updatedLabel: { en: "Updated Nov 2025", hi: "अद्यतन नवम्बर 2025" },
    title: {
      en: "KYC expiry alerts & screen-sharing apps",
      hi: "KYC समाप्ति अलर्ट और स्क्रीन-शेयरिंग ऐप",
    },
    excerpt: {
      en: "Never install remote-control apps or share OTPs with callers claiming to be bank support.",
      hi: "बैंक सहायता होने का दावा करने वाले कॉलरों के कहने पर कभी रिमोट-कंट्रोल ऐप इंस्टॉल न करें या OTP साझा न करें।",
    },
    intro: {
      en: "Fraudsters call claiming your bank KYC, credit card reward points, or FASTag is about to expire, then instruct you to install remote screen-sharing apps or forward an SMS.",
      hi: "धोखेबाज कॉल करके दावा करते हैं कि आपका बैंक KYC, क्रेडिट कार्ड पॉइंट या FASTag समाप्त होने वाला है, और फिर स्क्रीन-शेयरिंग ऐप इंस्टॉल करने या SMS फॉरवर्ड करने को कहते हैं।",
    },
    sections: [
      {
        heading: {
          en: "1. Screen-sharing lets callers see your OTPs",
          hi: "1. स्क्रीन-शेयरिंग से कॉलर आपके OTP देख लेते हैं",
        },
        body: {
          en: "Remote support apps allow a caller to view your screen, read incoming bank OTP notifications, and even operate banking apps on your phone.",
          hi: "रिमोट सपोर्ट ऐप कॉलर को आपकी स्क्रीन देखने, आने वाले बैंक OTP पढ़ने और आपके फ़ोन पर बैंकिंग ऐप चलाने की अनुमति दे देते हैं।",
        },
      },
      {
        heading: {
          en: "2. Real banks never ask for OTP or PIN on calls",
          hi: "2. असली बैंक कॉल पर कभी OTP या PIN नहीं मांगते",
        },
        body: {
          en: "KYC updates happen only through official bank branches or verified official banking apps—never via third-party APK files or remote-control tools.",
          hi: "KYC अपडेट केवल आधिकारिक बैंक शाखाओं या सत्यापित बैंक ऐप के माध्यम से होता है—किसी थर्ड-पार्टी APK फ़ाइल या रिमोट टूल से नहीं।",
        },
      },
    ],
    goldenRuleTitle: { en: "The golden rule", hi: "सुनहरा नियम" },
    goldenRuleBody: {
      en: "Never install screen-sharing apps or APK files sent over WhatsApp or SMS for KYC or customer care.",
      hi: "KYC या कस्टमर केयर के नाम पर WhatsApp या SMS से भेजे गए स्क्रीन-शेयरिंग ऐप या APK फ़ाइल कभी इंस्टॉल न करें।",
    },
    officialRefTitle: {
      en: "I4C / National Cybercrime Portal",
      hi: "I4C / राष्ट्रीय साइबर क्राइम पोर्टल",
    },
    officialRefSubtitle: {
      en: "Banking & remote-access fraud guidance · cybercrime.gov.in",
      hi: "बैंकिंग और रिमोट-एक्सेस धोखाधड़ी मार्गदर्शन · cybercrime.gov.in",
    },
    officialRefUrl: "https://cybercrime.gov.in",
  },
  {
    slug: "relative-boss-impersonation",
    categoryId: "impersonation",
    badgeVariant: "pink",
    categoryLabel: { en: "Impersonation", hi: "प्रतिरूपण" },
    readTimeMinutes: 3,
    updatedLabel: { en: "Updated Nov 2025", hi: "अद्यतन नवम्बर 2025" },
    title: {
      en: "When a relative or boss texts from a new number",
      hi: "जब कोई रिश्तेदार या बॉस नए नंबर से संदेश भेजे",
    },
    excerpt: {
      en: "Always call the person's original saved number before sending urgent money.",
      hi: "तुरंत पैसे भेजने से पहले हमेशा उस व्यक्ति के पहले से सहेजे गए असली नंबर पर कॉल करें।",
    },
    intro: {
      en: "Scammers download profile photos from social media or messaging apps and message family members or employees from a new number claiming an urgent medical bill, stuck payment, or gift-card need.",
      hi: "धोखेबाज सोशल मीडिया से प्रोफ़ाइल फोटो लेकर नए नंबर से परिवार के सदस्यों या कर्मचारियों को संदेश भेजते हैं और मेडिकल बिल, अटका भुगतान या अर्जेंट मदद का बहाना बनाते हैं।",
    },
    sections: [
      {
        heading: {
          en: "1. Urgency + excuse why they cannot take a voice call",
          hi: "1. जल्दबाज़ी + कॉल न उठा पाने का बहाना",
        },
        body: {
          en: 'They often say "I am in a meeting" or "my phone speaker is broken" to stop you from calling them directly to verify.',
          hi: 'वे अक्सर कहते हैं "मैं मीटिंग में हूँ" या "मेरे फ़ोन का स्पीकर खराब है" ताकि आप सीधे कॉल करके पुष्टि न कर सकें।',
        },
      },
      {
        heading: {
          en: "2. Always verify on the older saved number",
          hi: "2. हमेशा पुराने सहेजे गए नंबर पर पुष्टि करें",
        },
        body: {
          en: "Dial the contact's original number saved in your phonebook—or ask another family member—before sending any UPI transfer.",
          hi: "कोई भी UPI ट्रांसफर करने से पहले अपनी फ़ोनबुक में सहेजे गए उनके पुराने नंबर पर कॉल करें या परिवार के किसी अन्य सदस्य से पूछें।",
        },
      },
    ],
    goldenRuleTitle: { en: "The golden rule", hi: "सुनहरा नियम" },
    goldenRuleBody: {
      en: "Never transfer money based on a profile photo alone. Verify by calling the person's previously saved number.",
      hi: "केवल प्रोफ़ाइल फोटो देखकर कभी पैसे न भेजें। व्यक्ति के पहले से सहेजे गए नंबर पर कॉल करके ही पुष्टि करें।",
    },
    officialRefTitle: {
      en: "DoT Sanchar Saathi Chakshu",
      hi: "DoT संचार साथी चक्षु",
    },
    officialRefSubtitle: {
      en: "Report impersonation numbers · sancharsaathi.gov.in",
      hi: "प्रतिरूपण नंबरों की रिपोर्ट करें · sancharsaathi.gov.in",
    },
    officialRefUrl: "https://sancharsaathi.gov.in",
  },
];

export function getArticleBySlug(slug: string): AwarenessArticle | undefined {
  return AWARENESS_ARTICLES.find((article) => article.slug === slug);
}
