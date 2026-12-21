import type { Language } from "@/types/analysis";

export interface TranslationDictionary {
  brand: {
    name: string;
    subtitle: string;
  };
  nav: {
    home: string;
    analyze: string;
    awareness: string;
    guidesMobile: string;
    history: string;
    settings: string;
    signIn: string;
    account: string;
    langToggleLabel: string;
    langAriaLabel: string;
  };
  footer: {
    disclaimerPrefix: string;
    helplineLabel: string;
    orVisit: string;
    awarenessCentre: string;
    analysisHistory: string;
    privacySettings: string;
  };
  landing: {
    heroBadge: string;
    heroBadgeMobile: string;
    heroHeadline: string;
    heroSubcopy: string;
    heroSubcopyMobile: string;
    primaryCta: string;
    secondaryCta: string;
    trustLanguages: string;
    trustGuest: string;
    trustAudio: string;
    exampleLabel: string;
    highRiskBadge: string;
    exampleMessage: string;
    exampleMessageMobile: string;
    exampleReasonPrefix: string;
    exampleReasonDomainA: string;
    exampleReasonOr: string;
    exampleReasonDomainB: string;
    exampleReasonSuffix: string;
    exampleReasonMobilePrefix: string;
    exampleReasonMobileBody: string;
    exampleStepPrefix: string;
    exampleStepBody: string;
    scamTypesTitle: string;
    scamTypesTitleMobile: string;
    scamTypesSubtitle: string;
    howTitle: string;
    howSubtitle: string;
    howSteps: Array<{ title: string; body: string }>;
    privacyTitle: string;
    privacyBody: string;
    privacyAdvisory: string;
    privacyCta: string;
    awarenessTitle: string;
    awarenessBody: string;
    awarenessBrowseCta: string;
    awarenessDigitalArrestCta: string;
    helplineTitle: string;
    helplineSub: string;
  };
  analyze: {
    title: string;
    titleMobile: string;
    subtitle: string;
    subtitleMobile: string;
    guestBadge: string;
    tabText: string;
    tabScreenshot: string;
    tabScreenshotMobile: string;
    tabUrl: string;
    textLabel: string;
    textLabelMobile: string;
    textPlaceholder: string;
    uploadTitle: string;
    uploadHint: string;
    uploadBtn: string;
    uploadSelected: string;
    uploadClear: string;
    urlLabel: string;
    urlPlaceholder: string;
    urlHint: string;
    loadingTitle: string;
    loadingBody: string;
    wakingTitle: string;
    wakingBody: string;
    emptyTitle: string;
    emptyBody: string;
    errorTitle: string;
    errorTextTooShort: string;
    errorInvalidUrl: string;
    errorInvalidFile: string;
    resultLanguageLabel: string;
    langOptionEn: string;
    langOptionHi: string;
    analyzeBtn: string;
    cancelBtn: string;
    retryBtn: string;
    apiErrorTitle: string;
    cancelledNotice: string;
    examplesTitle: string;
    examplesSubtitle: string;
    guestTipsTitle: string;
    guestTipsBody: string;
  };
  results: {
    backDesktop: string;
    backMobile: string;
    outcomeHigh: string;
    outcomeCaution: string;
    outcomeInsufficient: string;
    outcomeNone: string;
    listenDesktop: string;
    stopReadingDesktop: string;
    listenMobile: string;
    stopReadingMobile: string;
    speechFallbackNotice: string;
    demoNoticeBadge: string;
    demoNoticeText: string;
    fallbackNoticeBadge: string;
    fallbackNoticeText: string;
    historySummaryNoticeBadge: string;
    historySummaryNoticeText: string;
    categoryPrefix: string;
    warningSignsTitle: string;
    warningSignsMobileTitle: string;
    explanationsTitle: string;
    advisoriesTitle: string;
    advisorySupportsLabel: string;
    actionsTitle: string;
    actionsMobileTitle: string;
    actionsToAvoidTitle: string;
    ocrTitle: string;
    ocrConfidenceLabel: string;
    ocrScriptsLabel: string;
    ocrLowConfidenceWarning: string;
    ocrDistinctionNote: string;
    urlTitle: string;
    urlSchemeLabel: string;
    urlSignalCountLabel: string;
    emptyResultTitle: string;
    emptyResultBody: string;
    previewSampleBtn: string;
    reportingTitle: string;
    helplineTitle: string;
    helplineSub: string;
    portalTitle: string;
    chakshuTitle: string;
    disclaimerPrefix: string;
    disclaimerBody: string;
    mobileDisclaimer: string;
    noSignsEmptyMessage: string;
  };
  awareness: {
    title: string;
    titleMobile: string;
    subtitle: string;
    subtitleMobile: string;
    searchPlaceholder: string;
    searchPlaceholderMobile: string;
    filterAll: string;
    filterPhishing: string;
    filterJobs: string;
    filterBanking: string;
    filterDigitalArrest: string;
    filterUpi: string;
    filterImpersonation: string;
    readGuide: string;
    minReadSuffix: string;
    emptySearchTitle: string;
    emptySearchBody: string;
  };
  article: {
    backToCentre: string;
    ctaTitle: string;
    ctaBody: string;
    ctaButton: string;
    officialRefLabel: string;
  };
  history: {
    title: string;
    subtitle: string;
    clearAllBtn: string;
    confirmClearText: string;
    confirmClearAction: string;
    cancelAction: string;
    optInPrefix: string;
    optInBody: string;
    saveHistoryLabel: string;
    searchPlaceholder: string;
    filterAll: string;
    filterHigh: string;
    filterCaution: string;
    filterNone: string;
    filterInsufficient: string;
    viewReport: string;
    deleteRecordAria: string;
    emptyTitle: string;
    emptyBody: string;
    emptyCta: string;
    loadDemoBtn: string;
    demoTag: string;
  };
  settings: {
    title: string;
    subtitle: string;
    langAppearanceHeading: string;
    preferredLangTitle: string;
    preferredLangDesc: string;
    langOptionEn: string;
    langOptionHi: string;
    themeModeTitle: string;
    themeModeDesc: string;
    lightBtn: string;
    darkBtn: string;
    accessibilityHeading: string;
    largerTextTitle: string;
    largerTextDesc: string;
    autoPlayTitle: string;
    autoPlayDesc: string;
    privacyHeading: string;
    saveHistoryTitle: string;
    saveHistoryDesc: string;
    historyShortcutTitle: string;
    historyShortcutDesc: string;
    historyShortcutBtn: string;
    deleteDataTitle: string;
    deleteDataDesc: string;
    deleteDataBtn: string;
    confirmDeleteMsg: string;
    confirmDeleteBtn: string;
    cancelDeleteBtn: string;
    deletedFeedback: string;
    accountHeading: string;
    signedInStatusTitle: string;
    guestStatusTitle: string;
    signedInStatusDesc: string;
    guestStatusDesc: string;
    manageAccountBtn: string;
    signInSyncBtn: string;
  };
  login: {
    title: string;
    subtitle: string;
    tabSignIn: string;
    tabRegister: string;
    googleSignInBtn: string;
    orDivider: string;
    emailPhoneLabel: string;
    emailPhonePlaceholderSignIn: string;
    passwordLabel: string;
    passwordPlaceholderSignIn: string;
    signInSubmit: string;
    forgotPasswordBtn: string;
    sendResetBtn: string;
    resetSentFeedback: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    emailPhonePlaceholderReg: string;
    createPasswordLabel: string;
    createPasswordPlaceholder: string;
    registerSubmit: string;
    guestContinue: string;
    footerSecurityNote: string;
    authUnavailableNotice: string;
    signedInTitle: string;
    verifiedBadge: string;
    unverifiedBadge: string;
    verifyBannerBody: string;
    resendVerifyBtn: string;
    refreshVerifyBtn: string;
    verifySentFeedback: string;
    signOutBtn: string;
    deleteAccountBtn: string;
    deleteAccountConfirmTitle: string;
    deleteAccountConfirmBody: string;
    confirmDeleteAccountBtn: string;
    cancelDeleteAccountBtn: string;
    reauthPasswordLabel: string;
    reauthPasswordPrompt: string;
    deletedAccountNotice: string;
    goToAnalyzeBtn: string;
    emailRequiredError: string;
    passwordTooShortError: string;
    separatePasswordNote: string;
    showPasswordAria: string;
    hidePasswordAria: string;
  };
}

export const DICTIONARIES: Record<Language, TranslationDictionary> = {
  en: {
    brand: {
      name: "Satark AI",
      subtitle: "Digital Safety Assistant",
    },
    nav: {
      home: "Home",
      analyze: "Analyze",
      awareness: "Awareness",
      guidesMobile: "Guides",
      history: "History",
      settings: "Settings",
      signIn: "Sign in",
      account: "Account",
      langToggleLabel: "EN | हिंदी",
      langAriaLabel: "Switch language between English and Hindi",
    },
    footer: {
      disclaimerPrefix:
        "Independent consumer fraud awareness tool. AI assessments are advisory and cannot guarantee safety. To report financial cyber fraud in India, call helpline",
      helplineLabel: "1930",
      orVisit: "or visit",
      awarenessCentre: "Awareness Centre",
      analysisHistory: "Analysis History",
      privacySettings: "Privacy & Settings",
    },
    landing: {
      heroBadge: "India-first digital scam awareness",
      heroBadgeMobile: "India-first digital safety",
      heroHeadline: "Think before you trust.",
      heroSubcopy:
        'Received an urgent WhatsApp message, a suspicious job offer, a bank KYC link, or a threat of "digital arrest"? Check it with Satark AI before you reply, click, or pay.',
      heroSubcopyMobile:
        "Check suspicious WhatsApp messages, SMS alerts, job offers, screenshots, and links before you reply or pay—no sign-in needed.",
      primaryCta: "Analyze a suspicious message",
      secondaryCta: "Explore scam guides",
      trustLanguages: "English & हिंदी support",
      trustGuest: "Guest check without sign-in",
      trustAudio: "Read-aloud results",
      exampleLabel: "Illustrative example",
      highRiskBadge: "High Risk",
      exampleMessage:
        '"Dear Customer, your bank account will be blocked today. Update PAN immediately at sbi-kyc-check.example"',
      exampleMessageMobile:
        '"Your bank account will be blocked today. Update PAN at sbi-kyc-check.example"',
      exampleReasonPrefix: "Lookalike domain: Official bank portals use verified",
      exampleReasonDomainA: ".sbi",
      exampleReasonOr: "or",
      exampleReasonDomainB: ".co.in",
      exampleReasonSuffix: "domains, never unverified links.",
      exampleReasonMobilePrefix: "Why it's risky:",
      exampleReasonMobileBody:
        "Lookalike domain. Never enter banking details on unverified URLs.",
      exampleStepPrefix: "Next step:",
      exampleStepBody:
        "Do not tap the link. Verify directly inside your official bank app.",
      scamTypesTitle: "Common scams Satark AI helps you spot",
      scamTypesTitleMobile: "Common scams we check",
      scamTypesSubtitle:
        "Paste text, upload a screenshot, or check a link across the fraud patterns most commonly reported across India.",
      howTitle: "How Satark AI works",
      howSubtitle:
        "Three simple steps designed for anyone to use—no technical background required.",
      howSteps: [
        {
          title: "1. Share what you received",
          body: "Paste the message text, upload a screenshot from WhatsApp or SMS, or enter a suspicious website link.",
        },
        {
          title: "2. Review clear warning signs",
          body: "Get a plain-language risk assessment explaining why a message looks suspicious, backed by official advisories.",
        },
        {
          title: "3. Take safe next steps",
          body: "Follow practical safety actions, listen to the audio summary, or call the 1930 financial cyber fraud reporting helpline.",
        },
      ],
      privacyTitle: "Privacy & safety controls",
      privacyBody:
        "Use Satark AI as a guest without creating an account. Analysis history is off by default and is only saved locally if you opt in. Remove personal phone numbers or OTPs before submitting screenshots.",
      privacyAdvisory:
        "Advisory notice: AI analysis highlights common fraud patterns and cannot guarantee that any message, call, or link is safe.",
      privacyCta: "Review privacy controls",
      awarenessTitle: "Scam Awareness Centre",
      awarenessBody:
        "Shareable, easy-to-read guides in English and हिंदी for parents, senior citizens, and students—covering UPI safety, digital arrest scams, and fake job traps.",
      awarenessBrowseCta: "Browse awareness guides",
      awarenessDigitalArrestCta: "Read Digital Arrest guide",
      helplineTitle: "Cybercrime Helpline",
      helplineSub: "Call if you lost money",
    },
    analyze: {
      title: "Scam analysis workspace",
      titleMobile: "Check a message",
      subtitle:
        "Paste a suspicious message, upload a screenshot, or check a link before responding.",
      subtitleMobile:
        "Guest check — no sign-in required. Choose Text, Image, or URL below.",
      guestBadge: "Guest access — no sign-in required",
      tabText: "Text",
      tabScreenshot: "Screenshot",
      tabScreenshotMobile: "Image",
      tabUrl: "URL",
      textLabel: "Paste WhatsApp message, SMS, email, or job offer",
      textLabelMobile: "Paste suspicious message",
      textPlaceholder:
        "Example: Dear Customer, your electricity connection will be disconnected tonight at 9:30 PM because your previous bill was not updated. Call 98XXXX1234 immediately...",
      uploadTitle: "Drag and drop a screenshot here, or choose a file",
      uploadHint:
        "Supports PNG, JPG, or WebP up to 10 MB. You can crop out personal phone numbers before uploading.",
      uploadBtn: "Select screenshot",
      uploadSelected: "Selected file:",
      uploadClear: "Remove file",
      urlLabel: "Suspicious website link or shortened URL",
      urlPlaceholder: "https://bank-kyc-update.example",
      urlHint:
        "Do not open the link on your phone—paste it here so Satark AI can inspect the domain safely.",
      loadingTitle: "Checking message patterns...",
      loadingBody:
        "Comparing urgency cues, sender claims, and known fraud advisories.",
      wakingTitle: "Waking up the analysis server...",
      wakingBody:
        "Our free-tier server sleeps when idle. This first check can take up to 45 seconds—thank you for your patience.",
      emptyTitle: "Nothing entered yet",
      emptyBody:
        "Paste a message, upload a screenshot, or pick one of the illustrative examples on the right.",
      errorTitle: "Could not read this input",
      errorTextTooShort:
        "Please enter at least 15 characters of text, a valid web link, or a clear PNG/JPG screenshot.",
      errorInvalidUrl:
        "Please enter a valid web link (for example https://example.com) without opening it.",
      errorInvalidFile:
        "Please select a valid PNG, JPG, or WebP image under 10 MB.",
      resultLanguageLabel: "Result language:",
      langOptionEn: "English (Simple)",
      langOptionHi: "हिन्दी (Hindi)",
      analyzeBtn: "Analyze message",
      cancelBtn: "Cancel check",
      retryBtn: "Try again",
      apiErrorTitle: "Analysis could not be completed",
      cancelledNotice: "Analysis request was cancelled.",
      examplesTitle: "Illustrative examples",
      examplesSubtitle:
        "Tap any fictional sample below to load it into the text box.",
      guestTipsTitle: "Guest mode & data tips",
      guestTipsBody:
        "You can check messages without signing in. Remove personal phone numbers, OTPs, or Aadhaar numbers before submitting. Analysis history is off by default unless you opt in.",
    },
    results: {
      backDesktop: "Analyze another message",
      backMobile: "New check",
      outcomeHigh: "High Risk",
      outcomeCaution: "Caution",
      outcomeInsufficient: "Insufficient Evidence",
      outcomeNone: "No Obvious Warning Signs",
      listenDesktop: "Listen to summary",
      stopReadingDesktop: "Stop reading",
      listenMobile: "Listen",
      stopReadingMobile: "Stop",
      speechFallbackNotice:
        "Voice playback uses your browser's SpeechSynthesis. Hindi voices may fall back to the default system voice if not installed on this device.",
      demoNoticeBadge: "Illustrative Preview",
      demoNoticeText:
        "Showing an illustrative sample report. Submit your own message, screenshot, or link in the workspace for a live security check.",
      fallbackNoticeBadge: "Pattern + Advisory Assessment",
      fallbackNoticeText:
        "Generated using deterministic fraud indicators and retrieved official advisories while the external reasoning model was unavailable.",
      historySummaryNoticeBadge: "Saved Local Summary",
      historySummaryNoticeText:
        "Showing a masked summary saved on this device. Original messages, screenshots, and full URLs are never stored.",
      categoryPrefix: "Category:",
      warningSignsTitle: "Detected warning signs",
      warningSignsMobileTitle: "Warning signs found",
      explanationsTitle: "Evidence-backed explanations",
      advisoriesTitle: "Supporting evidence & official advisories",
      advisorySupportsLabel: "How this supports the assessment:",
      actionsTitle: "What you should do now",
      actionsMobileTitle: "What to do now",
      actionsToAvoidTitle: "Actions to avoid",
      ocrTitle: "Screenshot text extraction (OCR)",
      ocrConfidenceLabel: "Readability confidence:",
      ocrScriptsLabel: "Detected script:",
      ocrLowConfidenceWarning:
        "Screenshot text was blurry or low-confidence, so safety cannot be inferred from partial words alone.",
      urlTitle: "Local URL inspection summary",
      urlSchemeLabel: "Scheme:",
      urlSignalCountLabel: "Heuristic indicators:",
      emptyResultTitle: "No active analysis report",
      emptyResultBody:
        "Submit a message, screenshot, or URL in the workspace to view its risk assessment here, or inspect an illustrative sample.",
      previewSampleBtn: "View sample report",
      reportingTitle: "Official reporting resources (India)",
      helplineTitle: "Financial Cyber Fraud Helpline",
      helplineSub: "Call 1930 to report financial cyber fraud",
      portalTitle: "Cybercrime Reporting Portal",
      chakshuTitle: "Sanchar Saathi Chakshu",
      disclaimerPrefix: "Important disclaimer:",
      disclaimerBody:
        "Satark AI uses automated pattern analysis to help spot common fraud indicators. It cannot guarantee whether any message, link, or caller is safe or genuine. Always verify directly with your bank or official source.",
      mobileDisclaimer:
        "AI analysis is advisory and cannot guarantee whether a message is safe. Always verify with your bank or official source.",
      noSignsEmptyMessage:
        "No common fraud indicators were matched in this input, though automated checks can never guarantee safety.",
      ocrDistinctionNote:
        "Note: Text extraction confidence only measures how clearly letters were read from your image. It cannot verify whether a payment alert, receipt, or sender is genuine.",
    },
    awareness: {
      title: "Scam awareness centre",
      titleMobile: "Scam awareness guides",
      subtitle:
        "Plain-language guides to help you and your family recognize common digital frauds before they happen.",
      subtitleMobile: "Simple guides to spot common frauds.",
      searchPlaceholder: "Search guides (e.g. UPI, KYC, job)...",
      searchPlaceholderMobile: "Search guides...",
      filterAll: "All",
      filterPhishing: "Phishing",
      filterJobs: "Fake Jobs",
      filterBanking: "Banking",
      filterDigitalArrest: "Digital Arrest",
      filterUpi: "UPI Fraud",
      filterImpersonation: "Impersonation",
      readGuide: "Read guide",
      minReadSuffix: "min read",
      emptySearchTitle: "No matching guides found",
      emptySearchBody:
        "Try clearing the search box or switching to All categories.",
    },
    article: {
      backToCentre: "Back to Awareness Centre",
      ctaTitle: "Received a threat like this?",
      ctaBody:
        "Paste the message or upload a screenshot of the fake notice to check it with Satark AI. No account required.",
      ctaButton: "Analyze a message",
      officialRefLabel: "Official reference",
    },
    history: {
      title: "Analysis history",
      subtitle:
        "Opt-in local history on your device. You can delete any record or turn saving off anytime.",
      clearAllBtn: "Clear all history",
      confirmClearText: "Remove all locally saved analysis records?",
      confirmClearAction: "Confirm clear all",
      cancelAction: "Cancel",
      optInPrefix: "Opt-in only:",
      optInBody:
        "History saving is off by default. Turn it on in Settings if you want short masked summaries saved locally on this browser.",
      saveHistoryLabel: "Save history",
      searchPlaceholder: "Search past checks...",
      filterAll: "All",
      filterHigh: "High Risk",
      filterCaution: "Caution",
      filterNone: "No Obvious Warning Signs",
      filterInsufficient: "Insufficient Evidence",
      viewReport: "View report",
      deleteRecordAria: "Delete this record",
      emptyTitle: "No analysis records",
      emptyBody:
        "Your history is empty. Messages you check are not saved unless you opt in above or in Settings.",
      emptyCta: "Analyze a message",
      loadDemoBtn: "Load illustrative samples",
      demoTag: "Illustrative sample",
    },
    settings: {
      title: "Settings & preferences",
      subtitle:
        "Customize language, reading comfort, theme, and how your analysis data is handled.",
      langAppearanceHeading: "Language & appearance",
      preferredLangTitle: "Preferred language",
      preferredLangDesc:
        "Applies to menus, risk explanations, and awareness guides.",
      langOptionEn: "English (India)",
      langOptionHi: "हिंदी (Hindi)",
      themeModeTitle: "Theme mode",
      themeModeDesc: "Switch between light mode and deep-navy dark mode.",
      lightBtn: "Light",
      darkBtn: "Dark",
      accessibilityHeading: "Accessibility",
      largerTextTitle: "Larger reading text",
      largerTextDesc:
        "Increases explanation and button label sizes for easier reading.",
      autoPlayTitle: "Auto-play voice summary on results",
      autoPlayDesc:
        "Automatically reads out the risk level and recommended actions.",
      privacyHeading: "Privacy & data controls",
      saveHistoryTitle: "Save local analysis history (opt-in)",
      saveHistoryDesc:
        "Off by default. Turn on to keep masked summaries in this browser for your own reference.",
      historyShortcutTitle: "Analysis history",
      historyShortcutDesc:
        "View or remove locally saved check summaries on this device.",
      historyShortcutBtn: "Open history",
      deleteDataTitle: "Delete all saved data",
      deleteDataDesc:
        "Permanently removes your local analysis history and preferences.",
      deleteDataBtn: "Delete my data",
      confirmDeleteMsg:
        "Clear all local history and reset preferences to defaults?",
      confirmDeleteBtn: "Yes, delete my data",
      cancelDeleteBtn: "Cancel",
      deletedFeedback:
        "All saved local history and preferences have been removed.",
      accountHeading: "Account & preference sync",
      signedInStatusTitle: "Signed in",
      guestStatusTitle: "Using Satark AI as guest",
      signedInStatusDesc:
        "Language, theme, and accessibility preferences sync to your account. Analysis history always stays local to this browser only.",
      guestStatusDesc:
        "No account is required to analyze suspicious messages. Sign in optionally to sync display preferences across devices.",
      manageAccountBtn: "Manage account",
      signInSyncBtn: "Sign in",
    },
    login: {
      title: "Optional account sign-in",
      subtitle:
        "No account is needed to analyze suspicious messages. Sign in only if you want to sync opt-in preferences across devices.",
      tabSignIn: "Sign in",
      tabRegister: "Create account",
      googleSignInBtn: "Continue with Google",
      orDivider: "or use email and password",
      emailPhoneLabel: "Email address",
      emailPhonePlaceholderSignIn: "ananya.sharma@example.in",
      passwordLabel: "Password",
      passwordPlaceholderSignIn: "Enter your password",
      signInSubmit: "Sign in to Satark AI",
      forgotPasswordBtn: "Forgot password?",
      sendResetBtn: "Send password reset email",
      resetSentFeedback:
        "If an account exists for that email, a password reset link has been sent.",
      fullNameLabel: "Full name",
      fullNamePlaceholder: "Rohan Deshmukh",
      emailPhonePlaceholderReg: "rohan.deshmukh@example.in",
      createPasswordLabel: "Create password",
      createPasswordPlaceholder: "At least 8 characters",
      registerSubmit: "Create free account",
      guestContinue: "Continue as guest (no account needed)",
      footerSecurityNote:
        "Satark AI never asks for your bank PIN, OTP, or Aadhaar password.",
      authUnavailableNotice:
        "Firebase Authentication environment keys are not configured for this build yet. You can use all guest safety checks and local settings right away.",
      signedInTitle: "Your Satark AI account",
      verifiedBadge: "Email verified",
      unverifiedBadge: "Email not verified yet",
      verifyBannerBody:
        "Verify your email address using the link sent to your inbox so your account recovery stays protected.",
      resendVerifyBtn: "Resend verification email",
      refreshVerifyBtn: "I verified, refresh",
      verifySentFeedback:
        "Verification email sent. Check your inbox and spam folder.",
      signOutBtn: "Sign out",
      deleteAccountBtn: "Delete my account",
      deleteAccountConfirmTitle: "Permanently delete your Satark AI account?",
      deleteAccountConfirmBody:
        "This permanently removes your Firebase login identity, server-saved preferences, and this device's saved history for your account. This cannot be undone.",
      confirmDeleteAccountBtn: "Yes, delete my account",
      cancelDeleteAccountBtn: "Cancel",
      reauthPasswordLabel: "Confirm your current password to continue",
      reauthPasswordPrompt:
        "For security, re-enter your password to confirm recent authentication before deleting your account.",
      deletedAccountNotice:
        "Your Firebase account, server profile, and saved local history for this account have been deleted.",
      goToAnalyzeBtn: "Open analysis workspace",
      emailRequiredError: "Please enter a valid email address.",
      passwordTooShortError: "Password must be at least 6 characters (8+ recommended).",
      separatePasswordNote:
        "Your Satark AI email and password are specific to Satark AI and separate from your Google account password.",
      showPasswordAria: "Show password",
      hidePasswordAria: "Hide password",
    },
  },
  hi: {
    brand: {
      name: "Satark AI",
      subtitle: "डिजिटल सुरक्षा सहायक",
    },
    nav: {
      home: "होम",
      analyze: "जांचें",
      awareness: "जागरूकता",
      guidesMobile: "गाइड",
      history: "इतिहास",
      settings: "सेटिंग्स",
      signIn: "साइन इन",
      account: "खाता",
      langToggleLabel: "EN | हिंदी",
      langAriaLabel: "अंग्रेज़ी और हिंदी के बीच भाषा बदलें",
    },
    footer: {
      disclaimerPrefix:
        "स्वतंत्र उपभोक्ता धोखाधड़ी जागरूकता टूल। AI आकलन केवल सलाहकारी हैं और सुरक्षा की गारंटी नहीं देते। भारत में वित्तीय साइबर धोखाधड़ी की रिपोर्ट करने के लिए आधिकारिक हेल्पलाइन पर कॉल करें",
      helplineLabel: "1930",
      orVisit: "या देखें",
      awarenessCentre: "जागरूकता केंद्र",
      analysisHistory: "विश्लेषण इतिहास",
      privacySettings: "गोपनीयता और सेटिंग्स",
    },
    landing: {
      heroBadge: "भारत-प्रथम डिजिटल धोखाधड़ी जागरूकता",
      heroBadgeMobile: "भारत-प्रथम डिजिटल सुरक्षा",
      heroHeadline: "भरोसा करने से पहले सोचें।",
      heroSubcopy:
        'कोई भी संदिग्ध WhatsApp संदेश, नौकरी का ऑफर, बैंक KYC लिंक या "डिजिटल अरेस्ट" की धमकी मिली है? जवाब देने, क्लिक करने या पैसे भेजने से पहले Satark AI से जांचें।',
      heroSubcopyMobile:
        "जवाब देने या पैसे भेजने से पहले संदिग्ध WhatsApp संदेश, SMS, नौकरी के ऑफर, स्क्रीनशॉट और लिंक जांचें—साइन-इन की जरूरत नहीं।",
      primaryCta: "संदिग्ध संदेश जांचें",
      secondaryCta: "धोखाधड़ी गाइड देखें",
      trustLanguages: "अंग्रेज़ी और हिंदी सहायता",
      trustGuest: "बिना साइन-इन अतिथि जांच",
      trustAudio: "ऑडियो सारांश सुनें",
      exampleLabel: "उदाहरण के लिए",
      highRiskBadge: "उच्च जोखिम",
      exampleMessage:
        '"प्रिय ग्राहक, आपका बैंक खाता आज बंद हो जाएगा। तुरंत PAN अपडेट करें: sbi-kyc-check.example"',
      exampleMessageMobile:
        '"आपका बैंक खाता आज बंद हो जाएगा। PAN अपडेट करें: sbi-kyc-check.example"',
      exampleReasonPrefix: "मिलता-जुलता नकली डोमेन: आधिकारिक बैंक केवल सत्यापित",
      exampleReasonDomainA: ".sbi",
      exampleReasonOr: "या",
      exampleReasonDomainB: ".co.in",
      exampleReasonSuffix:
        "डोमेन का उपयोग करते हैं, अज्ञात लिंक का नहीं।",
      exampleReasonMobilePrefix: "यह जोखिम भरा क्यों है:",
      exampleReasonMobileBody:
        "मिलता-जुलता नकली डोमेन। असत्यापित URL पर कभी बैंकिंग विवरण न डालें।",
      exampleStepPrefix: "अगला कदम:",
      exampleStepBody:
        "लिंक पर टैप न करें। सीधे अपने आधिकारिक बैंक ऐप में जांचें।",
      scamTypesTitle: "आम धोखाधड़ी जिन्हें पहचानने में Satark AI मदद करता है",
      scamTypesTitleMobile: "आम घोटाले जिनकी हम जांच करते हैं",
      scamTypesSubtitle:
        "भारत में सबसे अधिक रिपोर्ट किए जाने वाले धोखाधड़ी पैटर्न की जांच के लिए टेक्स्ट पेस्ट करें, स्क्रीनशॉट अपलोड करें या लिंक डालें।",
      howTitle: "Satark AI कैसे काम करता है",
      howSubtitle:
        "किसी के भी उपयोग के लिए तीन आसान चरण—किसी तकनीकी जानकारी की आवश्यकता नहीं।",
      howSteps: [
        {
          title: "1. जो संदेश मिला है उसे साझा करें",
          body: "WhatsApp या SMS का टेक्स्ट पेस्ट करें, स्क्रीनशॉट अपलोड करें, या संदिग्ध वेबसाइट लिंक डालें।",
        },
        {
          title: "2. स्पष्ट चेतावनी संकेत देखें",
          body: "सरल भाषा में जोखिम आकलन पाएं जो बताता है कि संदेश संदिग्ध क्यों है, आधिकारिक सलाह के साथ।",
        },
        {
          title: "3. सुरक्षित अगले कदम उठाएं",
          body: "व्यावहारिक सुरक्षा कदम अपनाएं, ऑडियो सारांश सुनें, या 1930 वित्तीय साइबर धोखाधड़ी रिपोर्टिंग हेल्पलाइन पर कॉल करें।",
        },
      ],
      privacyTitle: "गोपनीयता और सुरक्षा नियंत्रण",
      privacyBody:
        "बिना खाता बनाए अतिथि के रूप में Satark AI का उपयोग करें। विश्लेषण इतिहास डिफ़ॉल्ट रूप से बंद रहता है और केवल आपकी सहमति से डिवाइस पर सहेजा जाता है। स्क्रीनशॉट भेजने से पहले निजी फ़ोन नंबर या OTP हटा दें।",
      privacyAdvisory:
        "सलाहकार सूचना: AI विश्लेषण आम धोखाधड़ी पैटर्न दिखाता है और किसी भी संदेश, कॉल या लिंक के सुरक्षित होने की गारंटी नहीं दे सकता।",
      privacyCta: "गोपनीयता नियंत्रण देखें",
      awarenessTitle: "धोखाधड़ी जागरूकता केंद्र",
      awarenessBody:
        "माता-पिता, वरिष्ठ नागरिकों और छात्रों के लिए अंग्रेज़ी और हिंदी में आसान गाइड—UPI सुरक्षा, डिजिटल अरेस्ट और नकली नौकरी के जाल पर।",
      awarenessBrowseCta: "जागरूकता गाइड देखें",
      awarenessDigitalArrestCta: "डिजिटल अरेस्ट गाइड पढ़ें",
      helplineTitle: "साइबर क्राइम हेल्पलाइन",
      helplineSub: "पैसे चले जाने पर तुरंत कॉल करें",
    },
    analyze: {
      title: "संदेश जांच कार्यक्षेत्र",
      titleMobile: "संदेश जांचें",
      subtitle:
        "जवाब देने से पहले कोई भी संदिग्ध संदेश, स्क्रीनशॉट या लिंक यहां जांचें।",
      subtitleMobile:
        "अतिथि जांच — साइन-इन आवश्यक नहीं। नीचे टेक्स्ट, छवि या URL चुनें।",
      guestBadge: "अतिथि उपयोग — साइन-इन आवश्यक नहीं",
      tabText: "टेक्स्ट",
      tabScreenshot: "स्क्रीनशॉट",
      tabScreenshotMobile: "छवि",
      tabUrl: "URL",
      textLabel: "WhatsApp संदेश, SMS, ईमेल या नौकरी का ऑफर पेस्ट करें",
      textLabelMobile: "संदिग्ध संदेश पेस्ट करें",
      textPlaceholder:
        "उदाहरण: प्रिय उपभोक्ता, आपका बिजली कनेक्शन आज रात 9:30 बजे काट दिया जाएगा क्योंकि पिछला बिल अपडेट नहीं हुआ है। तुरंत 98XXXX1234 पर कॉल करें...",
      uploadTitle: "स्क्रीनशॉट यहां खींचें और छोड़ें, या फ़ाइल चुनें",
      uploadHint:
        "10 MB तक PNG, JPG या WebP का समर्थन। अपलोड करने से पहले निजी फ़ोन नंबर क्रॉप कर सकते हैं।",
      uploadBtn: "स्क्रीनशॉट चुनें",
      uploadSelected: "चयनित फ़ाइल:",
      uploadClear: "फ़ाइल हटाएं",
      urlLabel: "संदिग्ध वेबसाइट लिंक या छोटा URL",
      urlPlaceholder: "https://bank-kyc-update.example",
      urlHint:
        "अपने फ़ोन पर लिंक न खोलें—इसे यहां पेस्ट करें ताकि Satark AI डोमेन की सुरक्षित जांच कर सके।",
      loadingTitle: "संदेश पैटर्न की जांच हो रही है...",
      loadingBody:
        "तात्कालिकता के संकेतों, प्रेषक के दावों और ज्ञात धोखाधड़ी सलाह की तुलना की जा रही है।",
      wakingTitle: "विश्लेषण सर्वर शुरू हो रहा है...",
      wakingBody:
        "निष्क्रिय रहने पर मुफ़्त-टियर सर्वर स्लीप मोड में चला जाता है। पहली जांच में लगभग 45 सेकंड तक लग सकते हैं—धैर्य के लिए धन्यवाद।",
      emptyTitle: "अभी कुछ दर्ज नहीं किया गया",
      emptyBody:
        "कोई संदेश पेस्ट करें, स्क्रीनशॉट अपलोड करें, या दाईं ओर से एक उदाहरण चुनें।",
      errorTitle: "इस इनपुट को पढ़ा नहीं जा सका",
      errorTextTooShort:
        "कृपया कम से कम 15 अक्षरों का टेक्स्ट, एक मान्य वेब लिंक या स्पष्ट PNG/JPG स्क्रीनशॉट दर्ज करें।",
      errorInvalidUrl:
        "कृपया एक मान्य वेब लिंक (जैसे https://example.com) बिना खोले दर्ज करें।",
      errorInvalidFile:
        "कृपया 10 MB से कम की मान्य PNG, JPG या WebP छवि चुनें।",
      resultLanguageLabel: "परिणाम भाषा:",
      langOptionEn: "English (Simple)",
      langOptionHi: "हिन्दी (Hindi)",
      analyzeBtn: "संदेश जांचें",
      cancelBtn: "जांच रद्द करें",
      retryBtn: "पुनः प्रयास करें",
      apiErrorTitle: "विश्लेषण पूरा नहीं हो सका",
      cancelledNotice: "विश्लेषण अनुरोध रद्द कर दिया गया।",
      examplesTitle: "उदाहरण संदेश",
      examplesSubtitle:
        "टेक्स्ट बॉक्स में लोड करने के लिए नीचे किसी भी काल्पनिक उदाहरण पर टैप करें।",
      guestTipsTitle: "अतिथि मोड और डेटा सुझाव",
      guestTipsBody:
        "आप साइन इन किए बिना संदेश जांच सकते हैं। सबमिट करने से पहले निजी फ़ोन नंबर, OTP या आधार नंबर हटा दें। जब तक आप सहमति न दें, इतिहास डिफ़ॉल्ट रूप से बंद रहता है।",
    },
    results: {
      backDesktop: "एक और संदेश जांचें",
      backMobile: "नई जांच",
      outcomeHigh: "उच्च जोखिम",
      outcomeCaution: "सावधानी आवश्यक",
      outcomeInsufficient: "अपर्याप्त प्रमाण",
      outcomeNone: "कोई स्पष्ट चेतावनी संकेत नहीं",
      listenDesktop: "सारांश सुनें",
      stopReadingDesktop: "पढ़ना बंद करें",
      listenMobile: "सुनें",
      stopReadingMobile: "रोकें",
      speechFallbackNotice:
        "ऑडियो प्लेबैक आपके ब्राउज़र के SpeechSynthesis का उपयोग करता है। यदि इस डिवाइस पर हिंदी आवाज़ उपलब्ध नहीं है, तो डिफ़ॉल्ट सिस्टम आवाज़ उपयोग हो सकती है।",
      demoNoticeBadge: "उदाहरण पूर्वावलोकन",
      demoNoticeText:
        "यह एक उदाहरण रिपोर्ट है। लाइव सुरक्षा जांच के लिए कार्यक्षेत्र में अपना संदेश, स्क्रीनशॉट या लिंक सबमिट करें।",
      fallbackNoticeBadge: "पैटर्न और आधिकारिक सलाह आकलन",
      fallbackNoticeText:
        "बाहरी रीज़निंग मॉडल अनुपलब्ध होने के कारण यह आकलन स्थानीय धोखाधड़ी संकेतों और प्राप्त आधिकारिक सलाह के आधार पर तैयार किया गया है।",
      historySummaryNoticeBadge: "सहेजा गया स्थानीय सारांश",
      historySummaryNoticeText:
        "यह इस डिवाइस पर सहेजा गया मास्क किया गया सारांश है। मूल संदेश, स्क्रीनशॉट और पूरे URL कभी सहेजे नहीं जाते।",
      categoryPrefix: "श्रेणी:",
      warningSignsTitle: "पाए गए चेतावनी संकेत",
      warningSignsMobileTitle: "पाए गए चेतावनी संकेत",
      explanationsTitle: "प्रमाण-आधारित व्याख्या",
      advisoriesTitle: "सहायक प्रमाण और आधिकारिक सलाह",
      advisorySupportsLabel: "यह आकलन का समर्थन कैसे करता है:",
      actionsTitle: "आपको अभी क्या करना चाहिए",
      actionsMobileTitle: "अभी क्या करें",
      actionsToAvoidTitle: "इन कार्यों से बचें",
      ocrTitle: "स्क्रीनशॉट टेक्स्ट निष्कर्षण (OCR)",
      ocrConfidenceLabel: "पठनीयता विश्वास स्तर:",
      ocrScriptsLabel: "पहचानी गई लिपि:",
      ocrLowConfidenceWarning:
        "स्क्रीनशॉट का टेक्स्ट धुंधला या कम स्पष्ट था, इसलिए आंशिक शब्दों के आधार पर सुरक्षा का निष्कर्ष नहीं निकाला जा सकता।",
      urlTitle: "स्थानीय URL जांच सारांश",
      urlSchemeLabel: "स्कीम:",
      urlSignalCountLabel: "हेयुरिस्टिक संकेत:",
      emptyResultTitle: "कोई सक्रिय विश्लेषण रिपोर्ट नहीं",
      emptyResultBody:
        "जोखिम आकलन देखने के लिए कार्यक्षेत्र में कोई संदेश, स्क्रीनशॉट या लिंक सबमिट करें, या उदाहरण रिपोर्ट देखें।",
      previewSampleBtn: "उदाहरण रिपोर्ट देखें",
      reportingTitle: "आधिकारिक रिपोर्टिंग संसाधन (भारत)",
      helplineTitle: "वित्तीय साइबर धोखाधड़ी हेल्पलाइन",
      helplineSub: "वित्तीय साइबर धोखाधड़ी की रिपोर्ट करने के लिए तुरंत कॉल करें",
      portalTitle: "साइबर क्राइम रिपोर्टिंग पोर्टल",
      chakshuTitle: "संचार साथी चक्षु",
      disclaimerPrefix: "महत्वपूर्ण अस्वीकरण:",
      disclaimerBody:
        "Satark AI आम धोखाधड़ी संकेतों को पहचानने में मदद के लिए स्वचालित पैटर्न विश्लेषण का उपयोग करता है। यह गारंटी नहीं दे सकता कि कोई संदेश, लिंक या कॉलर सुरक्षित या असली है। हमेशा सीधे अपने बैंक या आधिकारिक स्रोत से सत्यापित करें।",
      mobileDisclaimer:
        "AI विश्लेषण केवल सलाहकारी है और यह गारंटी नहीं दे सकता कि कोई संदेश सुरक्षित है। हमेशा अपने बैंक या आधिकारिक स्रोत से जांच करें।",
      noSignsEmptyMessage:
        "इस इनपुट में कोई आम धोखाधड़ी संकेत नहीं मिला, हालांकि स्वचालित जांच कभी भी सुरक्षा की गारंटी नहीं दे सकती।",
      ocrDistinctionNote:
        "नोट: टेक्स्ट निष्कर्षण विश्वास स्तर केवल यह मापता है कि छवि से अक्षर कितनी स्पष्टता से पढ़े गए। यह यह सत्यापित नहीं कर सकता कि कोई भुगतान अलर्ट, रसीद या प्रेषक असली है।",
    },
    awareness: {
      title: "धोखाधड़ी जागरूकता केंद्र",
      titleMobile: "धोखाधड़ी जागरूकता गाइड",
      subtitle:
        "आपको और आपके परिवार को आम डिजिटल धोखाधड़ी को पहचानने में मदद करने के लिए सरल भाषा में गाइड।",
      subtitleMobile: "आम धोखाधड़ी को पहचानने के लिए सरल गाइड।",
      searchPlaceholder: "गाइड खोजें (जैसे UPI, KYC, नौकरी)...",
      searchPlaceholderMobile: "गाइड खोजें...",
      filterAll: "सभी",
      filterPhishing: "फ़िशिंग",
      filterJobs: "नकली नौकरी",
      filterBanking: "बैंकिंग",
      filterDigitalArrest: "डिजिटल अरेस्ट",
      filterUpi: "UPI धोखाधड़ी",
      filterImpersonation: "प्रतिरूपण",
      readGuide: "गाइड पढ़ें",
      minReadSuffix: "मिनट पठन",
      emptySearchTitle: "कोई मेल खाती गाइड नहीं मिली",
      emptySearchBody:
        "खोज बॉक्स साफ़ करें या 'सभी' श्रेणी चुनें।",
    },
    article: {
      backToCentre: "जागरूकता केंद्र पर वापस जाएं",
      ctaTitle: "क्या आपको ऐसी धमकी मिली है?",
      ctaBody:
        "Satark AI से जांचने के लिए संदेश पेस्ट करें या नकली नोटिस का स्क्रीनशॉट अपलोड करें। खाते की आवश्यकता नहीं।",
      ctaButton: "संदेश जांचें",
      officialRefLabel: "आधिकारिक संदर्भ",
    },
    history: {
      title: "विश्लेषण इतिहास",
      subtitle:
        "आपके डिवाइस पर वैकल्पिक स्थानीय इतिहास। आप किसी भी रिकॉर्ड को हटा सकते हैं या सहेजना बंद कर सकते हैं।",
      clearAllBtn: "सारा इतिहास साफ़ करें",
      confirmClearText: "क्या सभी स्थानीय रूप से सहेजे गए रिकॉर्ड हटाएं?",
      confirmClearAction: "हटाने की पुष्टि करें",
      cancelAction: "रद्द करें",
      optInPrefix: "केवल सहमति से:",
      optInBody:
        "इतिहास सहेजना डिफ़ॉल्ट रूप से बंद है। यदि आप इस ब्राउज़र पर संक्षिप्त मास्क किए गए सारांश सहेजना चाहते हैं, तो सेटिंग्स में इसे चालू करें।",
      saveHistoryLabel: "इतिहास सहेजें",
      searchPlaceholder: "पिछली जांच खोजें...",
      filterAll: "सभी",
      filterHigh: "उच्च जोखिम",
      filterCaution: "सावधानी",
      filterNone: "कोई स्पष्ट संकेत नहीं",
      filterInsufficient: "अपर्याप्त प्रमाण",
      viewReport: "रिपोर्ट देखें",
      deleteRecordAria: "यह रिकॉर्ड हटाएं",
      emptyTitle: "कोई विश्लेषण रिकॉर्ड नहीं",
      emptyBody:
        "आपका इतिहास खाली है। जब तक आप ऊपर या सेटिंग्स में सहमति नहीं देते, आपके द्वारा जांचे गए संदेश सहेजे नहीं जाते।",
      emptyCta: "संदेश जांचें",
      loadDemoBtn: "उदाहरण रिकॉर्ड लोड करें",
      demoTag: "उदाहरण नमूना",
    },
    settings: {
      title: "सेटिंग्स और प्राथमिकताएँ",
      subtitle:
        "भाषा, पढ़ने की सुविधा, थीम और आपके विश्लेषण डेटा के प्रबंधन को अपनी पसंद के अनुसार बदलें।",
      langAppearanceHeading: "भाषा और स्वरूप",
      preferredLangTitle: "पसंदीदा भाषा",
      preferredLangDesc:
        "मेनू, जोखिम व्याख्या और जागरूकता गाइड पर लागू होती है।",
      langOptionEn: "English (India)",
      langOptionHi: "हिंदी (Hindi)",
      themeModeTitle: "थीम मोड",
      themeModeDesc: "लाइट मोड और डीप-नेवी डार्क मोड के बीच स्विच करें।",
      lightBtn: "लाइट",
      darkBtn: "डार्क",
      accessibilityHeading: "पहुँच-योग्यता",
      largerTextTitle: "बड़ा पढ़ने योग्य टेक्स्ट",
      largerTextDesc:
        "आसान पठन के लिए व्याख्या और बटन लेबल का आकार बढ़ाता है।",
      autoPlayTitle: "परिणामों पर वॉइस सारांश स्वतः चलाएं",
      autoPlayDesc:
        "जोखिम स्तर और अनुशंसित कदम अपने आप पढ़कर सुनाता है।",
      privacyHeading: "गोपनीयता और डेटा नियंत्रण",
      saveHistoryTitle: "स्थानीय विश्लेषण इतिहास सहेजें (वैकल्पिक)",
      saveHistoryDesc:
        "डिफ़ॉल्ट रूप से बंद। अपने संदर्भ के लिए इस ब्राउज़र में मास्क किए गए सारांश रखने हेतु चालू करें।",
      historyShortcutTitle: "विश्लेषण इतिहास",
      historyShortcutDesc:
        "इस डिवाइस पर सहेजे गए जांच सारांश देखें या हटाएं।",
      historyShortcutBtn: "इतिहास खोलें",
      deleteDataTitle: "सारा सहेजा गया डेटा हटाएं",
      deleteDataDesc:
        "आपका स्थानीय विश्लेषण इतिहास और प्राथमिकताएँ स्थायी रूप से हटाता है।",
      deleteDataBtn: "मेरा डेटा हटाएं",
      confirmDeleteMsg:
        "क्या सभी स्थानीय इतिहास हटाएं और प्राथमिकताएँ डिफ़ॉल्ट पर रीसेट करें?",
      confirmDeleteBtn: "हाँ, मेरा डेटा हटाएं",
      cancelDeleteBtn: "रद्द करें",
      deletedFeedback:
        "सभी सहेजे गए स्थानीय इतिहास और प्राथमिकताएँ हटा दी गई हैं।",
      accountHeading: "खाता और प्राथमिकता सिंक",
      signedInStatusTitle: "साइन इन किया हुआ",
      guestStatusTitle: "अतिथि के रूप में उपयोग जारी है",
      signedInStatusDesc:
        "भाषा, थीम और पठन प्राथमिकताएँ आपके खाते में सिंक होती हैं। विश्लेषण इतिहास हमेशा केवल इस ब्राउज़र में स्थानीय रहता है।",
      guestStatusDesc:
        "संदिग्ध संदेश जांचने के लिए खाते की आवश्यकता नहीं है। डिवाइसों में सेटिंग्स सिंक करने के लिए वैकल्पिक साइन-इन चुनें।",
      manageAccountBtn: "खाता प्रबंधित करें",
      signInSyncBtn: "साइन इन करें",
    },
    login: {
      title: "वैकल्पिक खाता साइन-इन",
      subtitle:
        "संदिग्ध संदेश जांचने के लिए किसी खाते की आवश्यकता नहीं है। केवल तभी साइन इन करें जब आप डिवाइसों में प्राथमिकताएँ सिंक करना चाहें।",
      tabSignIn: "साइन इन",
      tabRegister: "खाता बनाएं",
      googleSignInBtn: "Google के साथ जारी रखें",
      orDivider: "या ईमेल और पासवर्ड का उपयोग करें",
      emailPhoneLabel: "ईमेल पता",
      emailPhonePlaceholderSignIn: "ananya.sharma@example.in",
      passwordLabel: "पासवर्ड",
      passwordPlaceholderSignIn: "अपना पासवर्ड दर्ज करें",
      signInSubmit: "Satark AI में साइन इन करें",
      forgotPasswordBtn: "पासवर्ड भूल गए?",
      sendResetBtn: "पासवर्ड रीसेट ईमेल भेजें",
      resetSentFeedback:
        "यदि इस ईमेल का खाता मौजूद है, तो पासवर्ड रीसेट लिंक भेज दिया गया है।",
      fullNameLabel: "पूरा नाम",
      fullNamePlaceholder: "रोहन देशमुख",
      emailPhonePlaceholderReg: "rohan.deshmukh@example.in",
      createPasswordLabel: "पासवर्ड बनाएं",
      createPasswordPlaceholder: "कम से कम 8 अक्षर",
      registerSubmit: "मुफ़्त खाता बनाएं",
      guestContinue: "अतिथि के रूप में जारी रखें (खाते की जरूरत नहीं)",
      footerSecurityNote:
        "Satark AI आपसे कभी भी बैंक PIN, OTP या आधार पासवर्ड नहीं मांगता।",
      authUnavailableNotice:
        "इस बिल्ड के लिए Firebase प्रमाणीकरण कुंजियाँ अभी कॉन्फ़िगर नहीं की गई हैं। आप बिना साइन इन किए तुरंत सभी अतिथि सुरक्षा जांच और स्थानीय सेटिंग्स का उपयोग कर सकते हैं।",
      signedInTitle: "आपका Satark AI खाता",
      verifiedBadge: "ईमेल सत्यापित",
      unverifiedBadge: "ईमेल अभी सत्यापित नहीं",
      verifyBannerBody:
        "अपनी खाता सुरक्षा के लिए इनबॉक्स में भेजे गए लिंक से ईमेल सत्यापित करें।",
      resendVerifyBtn: "सत्यापन ईमेल पुनः भेजें",
      refreshVerifyBtn: "सत्यापित हो गया, रीफ्रेश करें",
      verifySentFeedback:
        "सत्यापन ईमेल भेजा गया। कृपया अपना इनबॉक्स और स्पैम फ़ोल्डर जांचें।",
      signOutBtn: "साइन आउट करें",
      deleteAccountBtn: "मेरा खाता हटाएं",
      deleteAccountConfirmTitle: "क्या अपना Satark AI खाता स्थायी रूप से हटाएं?",
      deleteAccountConfirmBody:
        "यह आपकी Firebase लॉगिन पहचान, सर्वर पर सहेजी गई प्राथमिकताएँ और इस डिवाइस पर आपके खाते का सहेजा गया इतिहास स्थायी रूप से हटा देगा। इसे वापस नहीं किया जा सकता।",
      confirmDeleteAccountBtn: "हाँ, मेरा खाता हटाएं",
      cancelDeleteAccountBtn: "रद्द करें",
      reauthPasswordLabel: "जारी रखने के लिए अपना वर्तमान पासवर्ड दर्ज करें",
      reauthPasswordPrompt:
        "सुरक्षा के लिए, खाता हटाने से पहले कृपया अपना पासवर्ड दोबारा दर्ज करें।",
      deletedAccountNotice:
        "आपका Firebase खाता, सर्वर प्रोफ़ाइल और इस खाते का स्थानीय इतिहास स्थायी रूप से हटा दिया गया है।",
      goToAnalyzeBtn: "विश्लेषण कार्यक्षेत्र खोलें",
      emailRequiredError: "कृपया एक मान्य ईमेल पता दर्ज करें।",
      passwordTooShortError: "पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (8+ अनुशंसित)।",
      separatePasswordNote:
        "आपका Satark AI ईमेल और पासवर्ड केवल Satark AI के लिए है और आपके Google खाते के पासवर्ड से अलग है।",
      showPasswordAria: "पासवर्ड दिखाएं",
      hidePasswordAria: "पासवर्ड छिपाएं",
    },
  },
};
