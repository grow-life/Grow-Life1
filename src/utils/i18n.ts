export type AppLanguage = 'English' | 'Hindi' | 'Haryanvi';

export const APP_LANGUAGE_STORAGE_KEY = 'grow_life_app_language';

export interface LanguageOptionMeta {
  id: AppLanguage;
  nativeLabel: string;
  englishLabel: string;
  shortCode: string;
  htmlLang: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOptionMeta[] = [
  {
    id: 'English',
    nativeLabel: 'English',
    englishLabel: 'English',
    shortCode: 'EN',
    htmlLang: 'en',
  },
  {
    id: 'Hindi',
    nativeLabel: 'हिंदी',
    englishLabel: 'Hindi',
    shortCode: 'हिं',
    htmlLang: 'hi',
  },
  {
    id: 'Haryanvi',
    nativeLabel: 'हरियाणवी',
    englishLabel: 'Haryanvi',
    shortCode: 'हर',
    htmlLang: 'bgc-IN',
  },
] as const;

export function isAppLanguage(value: unknown): value is AppLanguage {
  return value === 'English' || value === 'Hindi' || value === 'Haryanvi';
}

export function loadSavedLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'English';
  try {
    const saved = window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY);
    return isAppLanguage(saved) ? saved : 'English';
  } catch {
    return 'English';
  }
}

export function saveAppLanguage(language: AppLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export interface TranslationDictionary {
  meta: {
    languageLabel: string;
    switchedToast: string;
    brandTagline: string;
    guestSummaryLine: string;
  };
  actions: {
    bookCare: string;
    signIn: string;
    signOut: string;
    light: string;
    dark: string;
    policyAndTerms: string;
    doctorPortal: string;
    soundOn: string;
    priorityOnly: string;
    muted: string;
    alerts: string;
    myIdQr: string;
    switchAccount: string;
    rechargeNow: string;
    syncLiveStatus: string;
    chat: string;
    call: string;
    rebook: string;
    rebookVisit: string;
    save: string;
    saved: string;
    cancel: string;
    addRecord: string;
  };
  drawer: {
    walletBalance: string;
    safetyPin: string;
    guestPrompt: string;
    languageSectionTitle: string;
  };
  headerStatus: {
    roleStaff: string;
    roleAdmin: string;
    rolePatient: string;
    walletPrefix: string;
    passActive: string;
    passRequired: string;
    rechargeBannerTitle: string;
    rechargeBannerBody: string;
  };
  nav: {
    overview: { label: string; subtitle: string; bottomLabel: string };
    track: { label: string; subtitle: string; bottomLabel: string };
    facilities: { label: string; subtitle: string };
    video: { label: string; subtitle: string };
    reels: { label: string; subtitle: string; bottomLabel: string };
    chat: { label: string; subtitle: string; bottomLabel: string };
    support: { label: string; subtitle: string; bottomLabel: string };
    vault: { label: string; subtitle: string };
    medications: { label: string; subtitle: string; bottomLabel: string };
    verify: { label: string; subtitle: string; bottomLabel: string };
    policies: { label: string; subtitle: string };
  };
  footer: {
    copyright: string;
    doctorStaffPortal: string;
    privacyDeletion: string;
    grievanceOfficer: string;
    zeroNegligenceTerms: string;
    tagline: string;
  };
  overview: {
    heroKickerPrefix: string;
    heroKickerCarePass: string;
    heroTitleGuest: string;
    heroTitlePrefix: string;
    heroTitleSuffix: string;
    heroSubtitle: string;
    bookHomeVisit: string;
    rechargeMonthlyPass: string;
    updateLiveDp: string;
    uploadLiveDp: string;
    tapServicePrompt: string;
    upcomingVisits: string;
    completedVisits: string;
    monthlyPlatformPass: string;
    walletBalance: string;
    tapToManageVisits: string;
    viewPastSummaries: string;
    activePassDesc: string;
    subscriptionOnlyDesc: string;
    manageWalletBills: string;
    tabCarePicks: string;
    tabSpecialists: string;
    tabMyBookingsStaff: string;
    tabMyVisits: string;
    tabWalletBilling: string;
    userIdKicker: string;
    userIdTitleStaff: string;
    userIdTitlePatient: string;
    lookupPlaceholder: string;
    lookupButton: string;
    searching: string;
    allSpecialists: string;
    favoriteEmptyHint: string;
    smartDiscoveryFeed: string;
    personalizedForYou: string;
    pickedForYourCare: string;
    recommendApp: string;
    heroImageSub: string;
    heroImageTitle: string;
  };
  track: {
    arrivingNow: string;
    specialistOnTheWay: string;
    liveTrackingOn: string;
    resumeLive: string;
    trafficOn: string;
    trafficOff: string;
    sharePinTitle: string;
    sharePinHintPrefix: string;
    sharePinHintSuffix: string;
    verified: string;
    visitsCompleted: string;
  };
  facilities: {
    kicker: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    backToFacilities: string;
    standardDoorstepCharge: string;
    viewFullDetails: string;
    consultAyurvedaFirst: string;
    tabs: {
      bloodTests: string;
      nursingCare: string;
      panchakarma: string;
      physio: string;
      psychology: string;
      all: string;
    };
  };
  video: {
    kicker: string;
    title: string;
    subtitle: string;
    walletAvailable: string;
    privacyGuardLabel: string;
    privacyGuardBody: string;
    timerLabel: string;
    micOn: string;
    muted: string;
    camOn: string;
    camOff: string;
    yourPreview: string;
    cameraActive: string;
    cameraOff: string;
  };
  reels: {
    kicker: string;
    title: string;
    subtitle: string;
    healingFeed: string;
    reelsAndEdu: string;
    savedTab: string;
    shareRecoveryStory: string;
  };
  chat: {
    backToPrefix: string;
    bookedServices: string;
    tapBookedHint: string;
    noBookedServices: string;
    assignedPatients: string;
    colleaguesSpecialists: string;
    yourCareTeam: string;
    tapToViewMessage: string;
    signInTitle: string;
    signInBody: string;
    signInButton: string;
    completeProfileChat: string;
    selectBookedHint: string;
  };
  support: {
    kicker: string;
    title: string;
    subtitle: string;
    humanSupportDesk: string;
    liveOfficers: string;
    directPhoneEscalation: string;
    activeDelayAlerts: string;
    walletShield: string;
    zeroDebited: string;
    conductLanguage: string;
    pledgeVerified: string;
    actionRequired: string;
    subTabs: {
      humanDesk: string;
      fulfillmentRefunds: string;
      consents: string;
      conductLanguage: string;
    };
    coordinatorsTitle: string;
    coordinatorsSubtitle: string;
    humanDeskVerified: string;
    escalateTitle: string;
  };
  vault: {
    lockedTitle: string;
    lockedDesc: string;
    signInToView: string;
    title: string;
    subtitle: string;
    encryptedRecords: string;
    medicationTracker: string;
    wellnessGoals: string;
    adherenceAnalytics: string;
    accessHistory: string;
    hideAccessHistory: string;
    recordAccessHistory: string;
  };
  medications: {
    kickerDoctor: string;
    kickerPatient: string;
    title: string;
    subtitle: string;
    enableLockScreenAlarms: string;
    enablePushBells: string;
    pushBellsActive: string;
    closeForm: string;
    prescribeMedicine: string;
    addMedicine: string;
    activeSchedule: string;
    todaysAdherence: string;
    healthVaultSync: string;
    doctorLiveView: string;
    themeGuide: string;
  };
  portal: {
    kicker: string;
    title: string;
    subtitle: string;
    ownMonitorTitle: string;
    ownMonitorDesc: string;
    bookSelfTitle: string;
    bookSelfDesc: string;
    consentQrTitle: string;
    consentQrDesc: string;
    userIdRevisitTitle: string;
    userIdRevisitDesc: string;
    authKicker: string;
    signInPortalTitle: string;
    verifyOtpTitle: string;
    scanQrTitle: string;
  };
  policies: {
    kicker: string;
    title: string;
    subtitle: string;
    privacyTab: string;
    deletionTab: string;
    grievanceTab: string;
    charterTab: string;
    privacyHeading: string;
    deleteMyAccount: string;
    deletionHeading: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, TranslationDictionary> = {
  English: {
    meta: {
      languageLabel: 'Language',
      switchedToast: 'App language changed to English',
      brandTagline: 'Doorstep Healthcare & Care Pass',
      guestSummaryLine: 'Home Healthcare · ₹49/mo Recharge · ₹5 Each Side (Patient + Provider)',
    },
    actions: {
      bookCare: 'Book Care',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      light: 'Light',
      dark: 'Dark',
      policyAndTerms: 'Policy & Terms',
      doctorPortal: 'Doctor Portal',
      soundOn: 'Sound On',
      priorityOnly: 'Priority Only',
      muted: 'Muted',
      alerts: 'Alerts',
      myIdQr: 'My ID QR',
      switchAccount: 'Switch Account',
      rechargeNow: 'Recharge ₹49 Now',
      syncLiveStatus: 'Sync Live Status',
      chat: 'Chat',
      call: 'Call',
      rebook: 'Rebook',
      rebookVisit: 'Rebook Visit',
      save: 'Save',
      saved: 'Saved',
      cancel: 'Cancel',
      addRecord: 'Add Record',
    },
    drawer: {
      walletBalance: 'Wallet Balance',
      safetyPin: 'Safety PIN',
      guestPrompt: 'Sign in with mobile OTP or Grow-Life ID QR to access your account',
      languageSectionTitle: 'App Language / भाषा',
    },
    headerStatus: {
      roleStaff: 'Doctor / Staff',
      roleAdmin: 'Verification Admin',
      rolePatient: 'Patient',
      walletPrefix: 'Wallet',
      passActive: 'Monthly Recharge Active (₹49/mo)',
      passRequired: 'Monthly Recharge Required',
      rechargeBannerTitle: 'Monthly ₹49 Recharge Required to Continue APK Functions',
      rechargeBannerBody:
        'Booking home visits, live GPS dispatch, encrypted vault writes, and care chat are paused until your monthly ₹49 recharge is active.',
    },
    nav: {
      overview: {
        label: 'Home',
        subtitle: 'Dashboard, Specialists & Wallet',
        bottomLabel: 'Home',
      },
      track: {
        label: 'Track Coming Person',
        subtitle: 'Specialist Coming to Your Location',
        bottomLabel: 'Track Coming Person',
      },
      facilities: {
        label: 'Care Facilities',
        subtitle: 'Blood Tests, Nursing, Panchakarma & Physio',
      },
      video: {
        label: 'Video Consult',
        subtitle: 'Doctors Only · Grad & Post-Grad',
      },
      reels: {
        label: 'Reels & Healing Feed',
        subtitle: 'Edu Videos, Fitness & Healing Posts',
        bottomLabel: 'Reel',
      },
      chat: {
        label: 'Care Chat',
        subtitle: 'Live Clinician Messaging',
        bottomLabel: 'Chat',
      },
      support: {
        label: 'Support & Refunds',
        subtitle: 'Human Desk, Backup, Consents & Conduct',
        bottomLabel: 'Support',
      },
      vault: {
        label: 'Health Records',
        subtitle: 'AES-256 Vault & Doctor Adherence',
      },
      medications: {
        label: 'Medication Tracker',
        subtitle: 'Daily Dose Push Alerts & Intake Log',
        bottomLabel: 'Medication Tracker',
      },
      verify: {
        label: 'Doctor & Staff Portal',
        subtitle: 'Assigned Visits, Duty Toggle & Patient Nav',
        bottomLabel: 'Staff Portal',
      },
      policies: {
        label: 'Privacy & Legal',
        subtitle: 'Privacy Policy, Data Deletion & Charter',
      },
    },
    footer: {
      copyright: '© 2026 Grow-Life Care · Trusted Doorstep Healthcare',
      doctorStaffPortal: 'Doctor & Staff Portal',
      privacyDeletion: 'Privacy Policy & Data Deletion',
      grievanceOfficer: 'Grievance Officer',
      zeroNegligenceTerms: 'Zero-Negligence Terms',
      tagline: '0% Commission · Encrypted Records · Verified Clinicians',
    },
    overview: {
      heroKickerPrefix: 'Home Healthcare',
      heroKickerCarePass: 'Verified Specialists · ₹49/mo Care Pass',
      heroTitleGuest: 'Trusted doctors, nurses, and therapies at your doorstep.',
      heroTitlePrefix: 'Welcome back,',
      heroTitleSuffix: 'Care is one tap away.',
      heroSubtitle:
        'Book a home doctor visit with starter medicines, nursing care, physiotherapy, lab sample pickup, or Panchakarma therapy earliest at your doorstep.',
      bookHomeVisit: 'Book a Home Visit',
      rechargeMonthlyPass: 'Recharge Monthly Pass · ₹49/mo',
      updateLiveDp: 'Update Live DP',
      uploadLiveDp: 'Upload Real-Time DP',
      tapServicePrompt: 'Tap a service to book right away',
      upcomingVisits: 'Upcoming Visits',
      completedVisits: 'Completed Visits',
      monthlyPlatformPass: 'Monthly Platform Pass',
      walletBalance: 'Wallet Balance',
      tapToManageVisits: 'Tap to manage visits',
      viewPastSummaries: 'View past care summaries →',
      activePassDesc: 'Active · Bookings & Vault unlocked',
      subscriptionOnlyDesc: 'Subscription access only',
      manageWalletBills: 'Manage wallet & bills →',
      tabCarePicks: 'Care & Picks',
      tabSpecialists: 'Doctors & Specialists',
      tabMyBookingsStaff: 'My Own Bookings',
      tabMyVisits: 'My Visits',
      tabWalletBilling: 'Wallet & Billing',
      userIdKicker: 'Grow-Life User ID · Save, Revisit & 1-Tap Rebook',
      userIdTitleStaff: 'Your Favorite Care Staff & Clinician User ID Rebook',
      userIdTitlePatient: 'Your Favorite Doctors & Care Staff',
      lookupPlaceholder: 'Lookup clinician User ID (e.g. GRW-DR-2001 or GRW-NR-2007)',
      lookupButton: 'Lookup User ID',
      searching: 'Searching…',
      allSpecialists: 'All Specialists',
      favoriteEmptyHint:
        'Save your trusted doctors, nurses, or physiotherapists from Specialists or Reels to rebook in 1 tap.',
      smartDiscoveryFeed: 'Smart Discovery Feed',
      personalizedForYou: 'Personalized For You',
      pickedForYourCare: 'Picked For Your Care & Wellness',
      recommendApp: 'Recommend App',
      heroImageSub: 'Council-Verified Doorstep Clinicians',
      heroImageTitle: 'NMC Doctors · Critical Care Nurses · 2–8°C Lab Pickup',
    },
    track: {
      arrivingNow: 'Arriving now',
      specialistOnTheWay: 'Specialist on the way',
      liveTrackingOn: 'Live Tracking On',
      resumeLive: 'Resume Live',
      trafficOn: 'Traffic: On',
      trafficOff: 'Traffic: Off',
      sharePinTitle: 'Share PIN on Arrival',
      sharePinHintPrefix: 'Give this 4-digit code to',
      sharePinHintSuffix: 'when they reach your door',
      verified: 'Verified',
      visitsCompleted: 'visits completed',
    },
    facilities: {
      kicker: 'Complete Doorstep Care Catalog · Transparent Adjusted Charges',
      title: 'Care Facilities, Blood Packages, Nursing & Panchakarma Guide',
      subtitle:
        'Explore full-body blood test packages, geriatric & post-operative home nursing specialties, a complete Panchakarma wellness guide, and speech or rehab physiotherapists.',
      searchPlaceholder: 'Search Senior package, Post-Op, Shirodhara...',
      backToFacilities: 'Back to Care Facilities',
      standardDoorstepCharge: 'Standard Doorstep Charge',
      viewFullDetails: 'View Full Details & Benefits',
      consultAyurvedaFirst: 'Consult Ayurveda Doctor First',
      tabs: {
        bloodTests: 'Blood Test Packages',
        nursingCare: 'Specialized Nursing',
        panchakarma: 'Panchakarma & Wellness Guide',
        physio: 'Physiotherapists (Speech & Rehab)',
        psychology: 'Psychology Therapies',
        all: 'View All Categories',
      },
    },
    video: {
      kicker: 'Doctors-Only HD Telehealth · Graduation & Post-Graduation Medical Doctors',
      title: 'Doctor Video Call Consultation',
      subtitle:
        'Exclusively for registered medical doctors (Graduate MBBS/BAMS/BHMS/BDS ₹12–₹16/min · Post-Graduate MD/MS/MDS ₹18–₹25/min). Nurses, physiotherapists, Panchakarma therapists, and labs operate strictly via doorstep visits.',
      walletAvailable: 'Wallet Available:',
      privacyGuardLabel: 'Strict Contact-Privacy Guard:',
      privacyGuardBody:
        'Patients and doctors are not allowed to share phone numbers, WhatsApp, email addresses, UPI IDs, or personal social handles during or after a video consultation. All clinical notes remain inside Grow-Life.',
      timerLabel: 'Timer',
      micOn: 'Mic On',
      muted: 'Muted',
      camOn: 'Cam On',
      camOff: 'Cam Off',
      yourPreview: 'Your Preview',
      cameraActive: 'Patient Camera Active',
      cameraOff: 'Camera Turned Off',
    },
    reels: {
      kicker: 'Grow-Life Health Social · Medical, Fitness & Healing Only (No Entertainment Content)',
      title: 'Healing Feed, Reels & Educational Videos',
      subtitle:
        'Watch verified doctor briefings, physiotherapy fitness drills, and holistic healing posts—like, share, save favorite reels/posts, or rebook your favorite clinician. Strictly clinical & healing only; no entertainment posts or reels.',
      healingFeed: 'Healing Feed',
      reelsAndEdu: 'Reels & Edu',
      savedTab: 'Saved',
      shareRecoveryStory: 'Share Recovery Story',
    },
    chat: {
      backToPrefix: 'Back to',
      bookedServices: 'Booked Services',
      tapBookedHint: 'Tap a booked service to open its profile & chat',
      noBookedServices: 'No booked services yet. Book a visit or choose a specialist below to chat.',
      assignedPatients: 'Assigned Patients',
      colleaguesSpecialists: 'Colleagues & Specialists',
      yourCareTeam: 'Your Care Team',
      tapToViewMessage: 'Tap anyone to view complete profile & message',
      signInTitle: 'Message Your Doctor, Nurse, or Patient',
      signInBody:
        'Sign in with your phone number or QR ID to open direct WhatsApp-style care chat inside any booked service profile.',
      signInButton: 'Sign In to Chat',
      completeProfileChat: 'Complete Profile & Care Chat',
      selectBookedHint: 'Select any booked service or contact below for instant chat',
    },
    support: {
      kicker: '100% Human Support Desk · Zero Chatbots · Wallet Protection Guarantee',
      title: 'Customer Support, Service Fulfillment & Transparent Refunds',
      subtitle:
        'Your ₹5 wallet fee is held until confirmed service delivery — never debited when a provider fails to arrive. Switch to a verified backup clinician at ₹0 extra charge, get instant escrow refunds with UTR tracking, enforce strict penalties on unjustified cancellations, and manage clinical consents.',
      humanSupportDesk: 'Human Support Desk',
      liveOfficers: 'Live Officers',
      directPhoneEscalation: 'Direct phone & ticket escalation',
      activeDelayAlerts: 'Active Delay / Backup Alerts',
      walletShield: 'Wallet Non-Delivery Shield',
      zeroDebited: '₹0 Debited',
      conductLanguage: 'Conduct & Language',
      pledgeVerified: 'Pledge Verified',
      actionRequired: 'Action Required',
      subTabs: {
        humanDesk: 'Human Support Desk',
        fulfillmentRefunds: 'Fulfillment, Backup & Refunds',
        consents: 'Consent Management',
        conductLanguage: 'Conduct & Language Check',
      },
      coordinatorsTitle: 'Real Human Care Coordinators (Zero Chatbots)',
      coordinatorsSubtitle:
        'Every escalation connects directly to an accountable Grow-Life human coordinator by ticket or direct helpline phone.',
      humanDeskVerified: '100% Human Desk Verified',
      escalateTitle: 'Escalate to Human Coordinator',
    },
    vault: {
      lockedTitle: 'Your Private Medical Records',
      lockedDesc:
        'All prescriptions, lab results, and therapy notes are securely encrypted. Sign in with OTP to view or add records.',
      signInToView: 'Sign In to View Records',
      title: 'Health Vault & Medication Tracker',
      subtitle:
        'HIPAA-protected & encrypted · Daily dosage logs and medical records shared exclusively with your assigned doctor',
      encryptedRecords: 'Encrypted Records',
      medicationTracker: 'Medication Tracker',
      wellnessGoals: 'Wellness Goals',
      adherenceAnalytics: 'Adherence Analytics',
      accessHistory: 'Access History',
      hideAccessHistory: 'Hide Access History',
      recordAccessHistory: 'Record Access History',
    },
    medications: {
      kickerDoctor: 'Doctor Health Vault · Live Patient Dosage Adherence',
      kickerPatient: 'Daily Medicine Reminders · Synced With Doctor Vault',
      title: 'Medication Tracker',
      subtitle:
        'Color-coded by meal timing, paired with audio bell alerts and packaging photo verification.',
      enableLockScreenAlarms: 'Enable Lock-Screen Alarms',
      enablePushBells: 'Enable Push Bells',
      pushBellsActive: 'Push Bells Active',
      closeForm: 'Close Form',
      prescribeMedicine: 'Prescribe Medicine',
      addMedicine: 'Add Medicine',
      activeSchedule: 'Active Schedule',
      todaysAdherence: 'Today’s Adherence',
      healthVaultSync: 'Health Vault Sync',
      doctorLiveView: 'Doctor Live View',
      themeGuide: 'Theme Guide:',
    },
    portal: {
      kicker: 'Doctor & Care Staff Workspace',
      title: 'Monitor Your Own Patient Visits & Book Care Visits Easily',
      subtitle:
        'A dedicated portal built strictly for Doctors, Nurses, Physiotherapists, Lab Phlebotomists & Panchakarma Clinicians. Track your assigned patient doorsteps, accept or auto-shift visits, and book care for yourself with zero mix-up.',
      ownMonitorTitle: 'Own Patient Visit Monitor',
      ownMonitorDesc:
        'View patient distance in km, live traffic delay, 0% commission payout, 1-click Accept or Auto-Shift, and live GPS navigation.',
      bookSelfTitle: 'Book Visit for Yourself',
      bookSelfDesc:
        'Book a colleague doctor, 12h/24h nurse, or physio for your own home and track the coming clinician on a separate map.',
      consentQrTitle: 'Dual-Copy Consent & QR',
      consentQrDesc:
        'Sign bedside consent, scan QR confirmation, upload consent copy, and receive automated 0%-commission payout.',
      userIdRevisitTitle: 'Grow-Life User ID & Revisits',
      userIdRevisitDesc:
        'Look up returning patients by GRW-PT-* or rebook favorite care staff with 1 tap.',
      authKicker: 'Doctor & Staff Authentication',
      signInPortalTitle: 'Sign In to Doctor / Staff Portal',
      verifyOtpTitle: 'Verify 6-Digit OTP Code',
      scanQrTitle: 'Scan Clinician Grow-Life ID QR',
    },
    policies: {
      kicker: 'Clinical Governance · Privacy Policy, Data Deletion & Grievance Redressal',
      title: 'Privacy, Safety Charter & User Data Controls',
      subtitle:
        'DPDP Act 2023 & Google Play Health compliant disclosures, instant in-app data deletion, portable health exports, and designated Grievance Officer contact details.',
      privacyTab: 'Privacy Policy',
      deletionTab: 'Data Deletion & Export',
      grievanceTab: 'Grievance Officer',
      charterTab: 'Zero-Negligence Charter',
      privacyHeading: 'Grow-Life Privacy Policy & Health Data Safety Disclosure',
      deleteMyAccount: 'Delete My Account / Data',
      deletionHeading: 'Account & Health Data Deletion Flow',
    },
  },

  Hindi: {
    meta: {
      languageLabel: 'भाषा',
      switchedToast: 'ऐप की भाषा हिंदी में बदल दी गई है',
      brandTagline: 'डोरस्टेप हेल्थकेयर और केयर पास',
      guestSummaryLine: 'होम हेल्थकेयर · ₹49/माह रिचार्ज · ₹5 मरीज़ + ₹5 प्रदाता (₹10 कुल)',
    },
    actions: {
      bookCare: 'सेवा बुक करें',
      signIn: 'साइन इन',
      signOut: 'साइन आउट',
      light: 'लाइट',
      dark: 'डार्क',
      policyAndTerms: 'नीति व शर्तें',
      doctorPortal: 'डॉक्टर पोर्टल',
      soundOn: 'आवाज़ चालू',
      priorityOnly: 'केवल ज़रूरी',
      muted: 'म्यूट',
      alerts: 'अलर्ट',
      myIdQr: 'मेरा ID QR',
      switchAccount: 'खाता बदलें',
      rechargeNow: 'अभी ₹49 रिचार्ज करें',
      syncLiveStatus: 'लाइव स्थिति सिंक करें',
      chat: 'चैट',
      call: 'कॉल',
      rebook: 'फिर से बुक करें',
      rebookVisit: 'विज़िट फिर बुक करें',
      save: 'सहेजें',
      saved: 'सहेजा गया',
      cancel: 'रद्द करें',
      addRecord: 'रिकॉर्ड जोड़ें',
    },
    drawer: {
      walletBalance: 'वॉलेट बैलेंस',
      safetyPin: 'सुरक्षा PIN',
      guestPrompt: 'अपने खाते में प्रवेश के लिए मोबाइल OTP या Grow-Life ID QR से साइन इन करें',
      languageSectionTitle: 'ऐप भाषा चुनें / Language',
    },
    headerStatus: {
      roleStaff: 'डॉक्टर / स्टाफ',
      roleAdmin: 'सत्यापन एडमिन',
      rolePatient: 'मरीज़',
      walletPrefix: 'वॉलेट',
      passActive: 'मासिक रिचार्ज सक्रिय (₹49/माह)',
      passRequired: 'मासिक रिचार्ज आवश्यक',
      rechargeBannerTitle: 'ऐप की सभी सुविधाएँ जारी रखने के लिए ₹49 मासिक रिचार्ज ज़रूरी है',
      rechargeBannerBody:
        'होम विज़िट बुकिंग, लाइव GPS ट्रैकिंग, एन्क्रिप्टेड हेल्थ वॉल्ट और केयर चैट सक्रिय ₹49 मासिक पास के बाद शुरू होंगे।',
    },
    nav: {
      overview: {
        label: 'होम',
        subtitle: 'डैशबोर्ड, विशेषज्ञ और वॉलेट',
        bottomLabel: 'होम',
      },
      track: {
        label: 'लाइव ट्रैकिंग',
        subtitle: 'आपके घर आ रहे विशेषज्ञ की लोकेशन',
        bottomLabel: 'लाइव ट्रैक',
      },
      facilities: {
        label: 'देखभाल सुविधाएँ',
        subtitle: 'ब्लड टेस्ट, नर्सिंग, पंचकर्म व फिजियो',
      },
      video: {
        label: 'वीडियो परामर्श',
        subtitle: 'केवल डॉक्टर · ग्रेजुएट व पोस्ट-ग्रेजुएट',
      },
      reels: {
        label: 'रील्स और हीलिंग फीड',
        subtitle: 'स्वास्थ्य वीडियो, फिटनेस और अनुभव',
        bottomLabel: 'रील्स',
      },
      chat: {
        label: 'केयर चैट',
        subtitle: 'डॉक्टर व स्टाफ से लाइव संदेश',
        bottomLabel: 'चैट',
      },
      support: {
        label: 'सहायता व रिफंड',
        subtitle: 'ह्यूमन डेस्क, बैकअप, सहमति और आचरण',
        bottomLabel: 'सहायता',
      },
      vault: {
        label: 'हेल्थ रिकॉर्ड',
        subtitle: 'AES-256 वॉल्ट और डॉक्टर निगरानी',
      },
      medications: {
        label: 'दवा ट्रैकर',
        subtitle: 'दैनिक खुराक अलर्ट और लॉग',
        bottomLabel: 'दवा ट्रैकर',
      },
      verify: {
        label: 'डॉक्टर व स्टाफ पोर्टल',
        subtitle: 'मरीज़ विज़िट, ड्यूटी और GPS नेविगेशन',
        bottomLabel: 'स्टाफ पोर्टल',
      },
      policies: {
        label: 'गोपनीयता व नियम',
        subtitle: 'प्राइवेसी पॉलिसी, डेटा डिलीशन व चार्टर',
      },
    },
    footer: {
      copyright: '© 2026 Grow-Life Care · विश्वसनीय होम हेल्थकेयर',
      doctorStaffPortal: 'डॉक्टर व स्टाफ पोर्टल',
      privacyDeletion: 'गोपनीयता नीति व डेटा हटाएँ',
      grievanceOfficer: 'शिकायत अधिकारी',
      zeroNegligenceTerms: 'शून्य-लापरवाही नियम',
      tagline: '0% कमीशन · एन्क्रिप्टेड रिकॉर्ड · सत्यापित चिकित्सक',
    },
    overview: {
      heroKickerPrefix: 'होम हेल्थकेयर',
      heroKickerCarePass: 'सत्यापित विशेषज्ञ · ₹49/माह केयर पास',
      heroTitleGuest: 'भरोसेमंद डॉक्टर, नर्स और थेरेपी अब सीधे आपके घर पर।',
      heroTitlePrefix: 'वापसी पर स्वागत है,',
      heroTitleSuffix: 'स्वास्थ्य सेवा बस एक टैप दूर है।',
      heroSubtitle:
        'शुरुआती दवाओं के साथ होम डॉक्टर विज़िट, नर्सिंग केयर, फिजियोथेरेपी, घर से लैब सैंपल पिकअप या पंचकर्म थेरेपी तुरंत बुक करें।',
      bookHomeVisit: 'होम विज़िट बुक करें',
      rechargeMonthlyPass: 'मासिक पास रिचार्ज · ₹49/माह',
      updateLiveDp: 'लाइव DP बदलें',
      uploadLiveDp: 'लाइव DP अपलोड करें',
      tapServicePrompt: 'तुरंत बुक करने के लिए सेवा चुनें',
      upcomingVisits: 'आगामी विज़िट',
      completedVisits: 'पूर्ण विज़िट',
      monthlyPlatformPass: 'मासिक प्लेटफॉर्म पास',
      walletBalance: 'वॉलेट बैलेंस',
      tapToManageVisits: 'विज़िट देखने के लिए टैप करें',
      viewPastSummaries: 'पिछली विज़िट सारांश देखें →',
      activePassDesc: 'सक्रिय · बुकिंग व वॉल्ट अनलॉक',
      subscriptionOnlyDesc: 'केवल सब्सक्रिप्शन एक्सेस',
      manageWalletBills: 'वॉलेट व बिल देखें →',
      tabCarePicks: 'केयर और सुझाव',
      tabSpecialists: 'डॉक्टर व विशेषज्ञ',
      tabMyBookingsStaff: 'मेरी बुकिंग',
      tabMyVisits: 'मेरी विज़िट',
      tabWalletBilling: 'वॉलेट व बिलिंग',
      userIdKicker: 'Grow-Life यूज़र ID · सहेजें और 1-टैप में फिर बुक करें',
      userIdTitleStaff: 'आपके पसंदीदा केयर स्टाफ और यूज़र ID रीबुक',
      userIdTitlePatient: 'आपके पसंदीदा डॉक्टर व केयर स्टाफ',
      lookupPlaceholder: 'चिकित्सक यूज़र ID खोजें (जैसे GRW-DR-2001 या GRW-NR-2007)',
      lookupButton: 'ID खोजें',
      searching: 'खोज रहे हैं…',
      allSpecialists: 'सभी विशेषज्ञ',
      favoriteEmptyHint:
        '1 टैप में दोबारा बुक करने के लिए विशेषज्ञ या रील्स से अपने पसंदीदा डॉक्टर या नर्स को सेव करें।',
      smartDiscoveryFeed: 'स्मार्ट डिस्कवरी फीड',
      personalizedForYou: 'आपके लिए व्यक्तिगत',
      pickedForYourCare: 'आपकी देखभाल और स्वास्थ्य के लिए चुने गए',
      recommendApp: 'ऐप शेयर करें',
      heroImageSub: 'काउंसिल-सत्यापित डोरस्टेप चिकित्सक',
      heroImageTitle: 'NMC डॉक्टर · क्रिटिकल केयर नर्स · 2–8°C लैब पिकअप',
    },
    track: {
      arrivingNow: 'अभी पहुँच रहे हैं',
      specialistOnTheWay: 'विशेषज्ञ रास्ते में हैं',
      liveTrackingOn: 'लाइव ट्रैकिंग चालू',
      resumeLive: 'लाइव फिर शुरू करें',
      trafficOn: 'ट्रैफिक: चालू',
      trafficOff: 'ट्रैफिक: बंद',
      sharePinTitle: 'आगमन पर PIN साझा करें',
      sharePinHintPrefix: 'दरवाज़े पर पहुँचने पर यह 4-अंकीय कोड',
      sharePinHintSuffix: 'को दिखाएँ',
      verified: 'सत्यापित',
      visitsCompleted: 'विज़िट पूर्ण',
    },
    facilities: {
      kicker: 'संपूर्ण होम केयर सूची · पारदर्शी शुल्क',
      title: 'केयर सुविधाएँ, ब्लड टेस्ट पैकेज, नर्सिंग और पंचकर्म गाइड',
      subtitle:
        'पूर्ण बॉडी ब्लड टेस्ट पैकेज, बुजुर्ग व पोस्ट-ऑपरेटिव होम नर्सिंग, पंचकर्म वेलनेस गाइड और स्पीच/रिहैब फिजियोथेरेपिस्ट देखें।',
      searchPlaceholder: 'सीनियर पैकेज, पोस्ट-ऑप, शिरोधारा खोजें...',
      backToFacilities: 'केयर सुविधाओं पर वापस जाएँ',
      standardDoorstepCharge: 'मानक होम विज़िट शुल्क',
      viewFullDetails: 'पूरी जानकारी और लाभ देखें',
      consultAyurvedaFirst: 'पहले आयुर्वेद डॉक्टर से सलाह लें',
      tabs: {
        bloodTests: 'ब्लड टेस्ट पैकेज',
        nursingCare: 'विशेष नर्सिंग केयर',
        panchakarma: 'पंचकर्म व वेलनेस गाइड',
        physio: 'फिजियोथेरेपिस्ट (स्पीच व रिहैब)',
        psychology: 'मनोविज्ञान थेरेपी',
        all: 'सभी श्रेणियाँ देखें',
      },
    },
    video: {
      kicker: 'केवल डॉक्टर HD टेलीहेल्थ · ग्रेजुएट व पोस्ट-ग्रेजुएट चिकित्सक',
      title: 'डॉक्टर वीडियो कॉल परामर्श',
      subtitle:
        'केवल पंजीकृत डॉक्टरों के लिए (MBBS/BAMS/BHMS/BDS ₹12–₹16/मिनट · MD/MS/MDS ₹18–₹25/मिनट)। नर्स, फिजियो, पंचकर्म और लैब केवल होम विज़िट द्वारा सेवा देते हैं।',
      walletAvailable: 'उपलब्ध वॉलेट:',
      privacyGuardLabel: 'कठोर संपर्क-गोपनीयता सुरक्षा:',
      privacyGuardBody:
        'वीडियो परामर्श के दौरान या बाद में मरीज़ और डॉक्टर को फ़ोन नंबर, WhatsApp, ईमेल, UPI ID या निजी सोशल आईडी साझा करने की अनुमति नहीं है।',
      timerLabel: 'समय',
      micOn: 'माइक चालू',
      muted: 'म्यूट',
      camOn: 'कैमरा चालू',
      camOff: 'कैमरा बंद',
      yourPreview: 'आपका प्रीव्यू',
      cameraActive: 'मरीज़ कैमरा सक्रिय',
      cameraOff: 'कैमरा बंद है',
    },
    reels: {
      kicker: 'Grow-Life हेल्थ सोशल · केवल चिकित्सा, फिटनेस और स्वास्थ्य सामग्री',
      title: 'हीलिंग फीड, रील्स और स्वास्थ्य शिक्षा वीडियो',
      subtitle:
        'सत्यापित डॉक्टरों की सलाह, फिजियो व्यायाम और स्वास्थ्य सुधार की कहानियाँ देखें, सहेजें और अपने पसंदीदा डॉक्टर को दोबारा बुक करें।',
      healingFeed: 'हीलिंग फीड',
      reelsAndEdu: 'रील्स व शिक्षा',
      savedTab: 'सहेजे गए',
      shareRecoveryStory: 'रिकवरी अनुभव साझा करें',
    },
    chat: {
      backToPrefix: 'वापस:',
      bookedServices: 'बुक की गई सेवाएँ',
      tapBookedHint: 'प्रोफ़ाइल और चैट खोलने के लिए किसी बुकिंग पर टैप करें',
      noBookedServices: 'अभी कोई बुकिंग नहीं है। चैट करने के लिए विज़िट बुक करें या विशेषज्ञ चुनें।',
      assignedPatients: 'निर्धारित मरीज़',
      colleaguesSpecialists: 'सहकर्मी व विशेषज्ञ',
      yourCareTeam: 'आपकी केयर टीम',
      tapToViewMessage: 'पूरी प्रोफ़ाइल और संदेश देखने के लिए टैप करें',
      signInTitle: 'अपने डॉक्टर, नर्स या मरीज़ से बात करें',
      signInBody:
        'किसी भी बुक की गई सेवा में सीधे चैट खोलने के लिए मोबाइल नंबर या QR ID से साइन इन करें।',
      signInButton: 'चैट के लिए साइन इन करें',
      completeProfileChat: 'प्रोफ़ाइल और केयर चैट',
      selectBookedHint: 'तुरंत चैट के लिए नीचे से कोई सेवा या संपर्क चुनें',
    },
    support: {
      kicker: '100% रियल ह्यूमन सपोर्ट डेस्क · कोई चैटबॉट नहीं · वॉलेट सुरक्षा गारंटी',
      title: 'कस्टमर सपोर्ट, सेवा पूर्ति और पारदर्शी रिफंड',
      subtitle:
        'आपका ₹5 वॉलेट शुल्क सेवा पूरा होने तक सुरक्षित रहता है — डॉक्टर न आने पर ₹0 कटौती, ₹0 अतिरिक्त शुल्क पर बैकअप विशेषज्ञ, और UTR के साथ तुरंत रिफंड मिलता है।',
      humanSupportDesk: 'ह्यूमन सपोर्ट डेस्क',
      liveOfficers: 'लाइव अधिकारी',
      directPhoneEscalation: 'सीधा फ़ोन व टिकट समाधान',
      activeDelayAlerts: 'सक्रिय देरी / बैकअप अलर्ट',
      walletShield: 'वॉलेट नॉन-डिलीवरी सुरक्षा',
      zeroDebited: '₹0 कटौती',
      conductLanguage: 'आचरण और भाषा',
      pledgeVerified: 'प्रतिज्ञा सत्यापित',
      actionRequired: 'सत्यापन आवश्यक',
      subTabs: {
        humanDesk: 'ह्यूमन सपोर्ट डेस्क',
        fulfillmentRefunds: 'सेवा पूर्ति, बैकअप व रिफंड',
        consents: 'सहमति प्रबंधन',
        conductLanguage: 'आचरण और भाषा जांच',
      },
      coordinatorsTitle: 'वास्तविक केयर कोऑर्डिनेटर (कोई बॉट नहीं)',
      coordinatorsSubtitle:
        'हर शिकायत सीधे ज़िम्मेदार Grow-Life अधिकारी से टिकट या हेल्पलाइन नंबर के माध्यम से जुड़ती है।',
      humanDeskVerified: '100% ह्यूमन डेस्क सत्यापित',
      escalateTitle: 'ह्यूमन कोऑर्डिनेटर को भेजें',
    },
    vault: {
      lockedTitle: 'आपके निजी मेडिकल रिकॉर्ड',
      lockedDesc:
        'सभी पर्चियां, लैब रिपोर्ट और थेरेपी नोट्स सुरक्षित रूप से एन्क्रिप्टेड हैं। देखने या जोड़ने के लिए OTP से साइन इन करें।',
      signInToView: 'रिकॉर्ड देखने के लिए साइन इन करें',
      title: 'हेल्थ वॉल्ट और दवा ट्रैकर',
      subtitle:
        'HIPAA-सुरक्षित और एन्क्रिप्टेड · दैनिक दवा लॉग व मेडिकल रिकॉर्ड केवल आपके डॉक्टर के साथ साझा',
      encryptedRecords: 'एन्क्रिप्टेड रिकॉर्ड',
      medicationTracker: 'दवा ट्रैकर',
      wellnessGoals: 'वेलनेस लक्ष्य',
      adherenceAnalytics: 'नियमितता विश्लेषण',
      accessHistory: 'एक्सेस इतिहास',
      hideAccessHistory: 'एक्सेस इतिहास छिपाएँ',
      recordAccessHistory: 'रिकॉर्ड एक्सेस इतिहास',
    },
    medications: {
      kickerDoctor: 'डॉक्टर हेल्थ वॉल्ट · मरीज़ की लाइव दवा नियमितता',
      kickerPatient: 'दैनिक दवा रिमाइंडर · डॉक्टर वॉल्ट से सिंक',
      title: 'दवा ट्रैकर',
      subtitle: 'भोजन समय के अनुसार रंग-कोड, आवाज़ अलार्म और पैकेट फोटो सत्यापन के साथ।',
      enableLockScreenAlarms: 'लॉक-स्क्रीन अलार्म चालू करें',
      enablePushBells: 'पुश अलर्ट चालू करें',
      pushBellsActive: 'पुश अलर्ट सक्रिय',
      closeForm: 'फ़ॉर्म बंद करें',
      prescribeMedicine: 'दवा लिखें',
      addMedicine: 'दवा जोड़ें',
      activeSchedule: 'सक्रिय समय-सारणी',
      todaysAdherence: 'आज की खुराक नियमितता',
      healthVaultSync: 'हेल्थ वॉल्ट सिंक',
      doctorLiveView: 'डॉक्टर लाइव व्यू',
      themeGuide: 'रंग मार्गदर्शिका:',
    },
    portal: {
      kicker: 'डॉक्टर और केयर स्टाफ कार्यक्षेत्र',
      title: 'अपने मरीज़ों की विज़िट देखें और आसानी से सेवा बुक करें',
      subtitle:
        'डॉक्टर, नर्स, फिजियोथेरेपिस्ट, लैब फ्लेबोटोमिस्ट और पंचकर्म चिकित्सकों के लिए समर्पित पोर्टल। मरीज़ की लाइव दूरी देखें, विज़िट स्वीकार करें और अपने लिए सेवा अलग से बुक करें।',
      ownMonitorTitle: 'अपने मरीज़ विज़िट मॉनिटर',
      ownMonitorDesc:
        'किमी में दूरी, लाइव ट्रैफिक देरी, 0% कमीशन भुगतान, 1-क्लिक स्वीकार या ऑटो-शिफ्ट और GPS नेविगेशन देखें।',
      bookSelfTitle: 'अपने लिए विज़िट बुक करें',
      bookSelfDesc:
        'अपने घर के लिए साथी डॉक्टर, 12/24 घंटे नर्स या फिजियो बुक करें और अलग मैप पर ट्रैक करें।',
      consentQrTitle: 'दोहरी सहमति और QR',
      consentQrDesc:
        'बेडसाइड सहमति पर हस्ताक्षर करें, QR स्कैन करें और 0% कमीशन ऑटो-पेआउट प्राप्त करें।',
      userIdRevisitTitle: 'Grow-Life यूज़र ID और री-विज़िट',
      userIdRevisitDesc:
        'GRW-PT-* से पुराने मरीज़ खोजें या पसंदीदा स्टाफ को 1 टैप में फिर बुक करें।',
      authKicker: 'डॉक्टर और स्टाफ लॉगिन',
      signInPortalTitle: 'डॉक्टर / स्टाफ पोर्टल में साइन इन करें',
      verifyOtpTitle: '6-अंकीय OTP सत्यापित करें',
      scanQrTitle: 'चिकित्सक Grow-Life ID QR स्कैन करें',
    },
    policies: {
      kicker: 'क्लिनिकल गवर्नेंस · गोपनीयता नीति, डेटा डिलीशन व शिकायत निवारण',
      title: 'गोपनीयता, सुरक्षा चार्टर और यूज़र डेटा नियंत्रण',
      subtitle:
        'DPDP Act 2023 व Google Play Health के अनुरूप जानकारी, तुरंत डेटा डिलीशन, पोर्टेबल निर्यात और शिकायत अधिकारी विवरण।',
      privacyTab: 'गोपनीयता नीति',
      deletionTab: 'डेटा डिलीशन व निर्यात',
      grievanceTab: 'शिकायत अधिकारी',
      charterTab: 'शून्य-लापरवाही चार्टर',
      privacyHeading: 'Grow-Life गोपनीयता नीति और स्वास्थ्य डेटा सुरक्षा विवरण',
      deleteMyAccount: 'मेरा खाता / डेटा हटाएँ',
      deletionHeading: 'खाता और स्वास्थ्य डेटा हटाने की प्रक्रिया',
    },
  },

  Haryanvi: {
    meta: {
      languageLabel: 'बोली',
      switchedToast: 'ऐप की बोली हरियाणवी कर दी गई है',
      brandTagline: 'घरे बैठे इलाज अर केयर पास',
      guestSummaryLine: 'घरेलू इलाज · ₹49/महीना रिचार्ज · ₹5 मरीज़ + ₹5 प्रदाता (₹10 कुल)',
    },
    actions: {
      bookCare: 'सेवा बुक करो',
      signIn: 'अंदर आओ',
      signOut: 'बाहर निकलो',
      light: 'उजाला',
      dark: 'अंधेरा',
      policyAndTerms: 'नियम अर शर्तें',
      doctorPortal: 'डॉक्टर पोर्टल',
      soundOn: 'आवाज़ चालू',
      priorityOnly: 'सिर्फ ज़रूरी',
      muted: 'बंद आवाज़',
      alerts: 'खबरें',
      myIdQr: 'मेरा ID QR',
      switchAccount: 'खाता बदलो',
      rechargeNow: 'इबै ₹49 रिचार्ज करो',
      syncLiveStatus: 'ताज़ा हाल देखो',
      chat: 'बातचीत',
      call: 'फ़ोन करो',
      rebook: 'फेर बुक करो',
      rebookVisit: 'फेर ते बुलाओ',
      save: 'सांचो',
      saved: 'सांच लियो',
      cancel: 'रद्द करो',
      addRecord: 'कागज़ जोड़ो',
    },
    drawer: {
      walletBalance: 'बटुआ (वॉलेट)',
      safetyPin: 'पक्का PIN',
      guestPrompt: 'खाते में जान खातर मोबाइल OTP या Grow-Life ID QR ते लॉगिन करो',
      languageSectionTitle: 'ऐप की बोली चुनो / Language',
    },
    headerStatus: {
      roleStaff: 'डॉक्टर / स्टाफ',
      roleAdmin: 'जांच एडमिन',
      rolePatient: 'मरीज़',
      walletPrefix: 'वॉलेट',
      passActive: 'महीने का रिचार्ज चालू सै (₹49)',
      passRequired: 'महीने का रिचार्ज ज़रूरी सै',
      rechargeBannerTitle: 'ऐप चलावण खातर ₹49 महीने का रिचार्ज ज़रूरी सै',
      rechargeBannerBody:
        'घर पे डॉक्टर बुलाना, लाइव GPS देखना, सुरक्षित कागज़ रखना अर बातचीत ₹49 का पास चालू होण के बाद चालेंगे।',
    },
    nav: {
      overview: {
        label: 'मुख्य घर',
        subtitle: 'सब काम, डॉक्टर अर बटुआ',
        bottomLabel: 'मुख्य घर',
      },
      track: {
        label: 'आवण आले ने देखो',
        subtitle: 'थारे घर आ रहे डॉक्टर का रास्ता',
        bottomLabel: 'रास्ता देखो',
      },
      facilities: {
        label: 'इलाज की सुविधा',
        subtitle: 'खून की जांच, नर्स, पंचकर्म अर फिजियो',
      },
      video: {
        label: 'वीडियो पे सलाह',
        subtitle: 'सिर्फ डॉक्टर · ग्रेजुएट अर पोस्ट-ग्रेजुएट',
      },
      reels: {
        label: 'रील्स अर सेहत फीड',
        subtitle: 'सेहत की बात, कसरत अर ठीक होण की कहानी',
        bottomLabel: 'रील्स',
      },
      chat: {
        label: 'सीधी बात',
        subtitle: 'डॉक्टर अर स्टाफ ते लाइव चैट',
        bottomLabel: 'बातचीत',
      },
      support: {
        label: 'मदद अर रिफंड',
        subtitle: 'असल इंसान मदद, बैकअप अर पैसे वापसी',
        bottomLabel: 'मदद',
      },
      vault: {
        label: 'सेहत के कागज़',
        subtitle: 'ताले में बंद रिपोर्ट अर डॉक्टर निगरानी',
      },
      medications: {
        label: 'दवाई का हिसाब',
        subtitle: 'टाइम पे दवाई की घंटी अर हाज़िरी',
        bottomLabel: 'दवाई हिसाब',
      },
      verify: {
        label: 'डॉक्टर व स्टाफ पोर्टल',
        subtitle: 'मरीज़ां की विज़िट, ड्यूटी अर रास्ता',
        bottomLabel: 'स्टाफ पोर्टल',
      },
      policies: {
        label: 'कागज़ी नियम व सुरक्षा',
        subtitle: 'प्राइवेसी, डेटा हटाना अर शिकायत अफसर',
      },
    },
    footer: {
      copyright: '© 2026 Grow-Life Care · भरोसेमंद घरेलू इलाज',
      doctorStaffPortal: 'डॉक्टर व स्टाफ पोर्टल',
      privacyDeletion: 'गोपनीयता अर डेटा हटाओ',
      grievanceOfficer: 'शिकायत अफसर',
      zeroNegligenceTerms: 'पक्के सुरक्षा नियम',
      tagline: '0% दलाली · ताले में सुरक्षित कागज़ · पक्के डॉक्टर',
    },
    overview: {
      heroKickerPrefix: 'घर पे इलाज',
      heroKickerCarePass: 'जांचे-परखे डॉक्टर · ₹49/महीना केयर पास',
      heroTitleGuest: 'भरोसेमंद डॉक्टर, नर्स अर थेरेपी सीधा थारे घर के आंगण में।',
      heroTitlePrefix: 'राम-राम,',
      heroTitleSuffix: 'इलाज बस एक टैप दूर सै।',
      heroSubtitle:
        'शुरू की दवाई के साथ घर पे डॉक्टर, नर्स, फिजियोथेरेपी, खून की जांच या पंचकर्म थेरेपी झटपट बुक करो।',
      bookHomeVisit: 'घर पे विज़िट बुक करो',
      rechargeMonthlyPass: 'महीने का पास भरो · ₹49',
      updateLiveDp: 'ताज़ा फोटो बदलो',
      uploadLiveDp: 'ताज़ा फोटो लगाओ',
      tapServicePrompt: 'तुरंत बुक करण खातर सेवा चुनो',
      upcomingVisits: 'आवण आली विज़िट',
      completedVisits: 'पूरी होई विज़िट',
      monthlyPlatformPass: 'महीने का पास',
      walletBalance: 'वॉलेट में पैसे',
      tapToManageVisits: 'विज़िट देखण खातर दबाओ',
      viewPastSummaries: 'पुरानी विज़िट का ब्योरा देखो →',
      activePassDesc: 'चालू सै · बुकिंग अर वॉल्ट खुले सैं',
      subscriptionOnlyDesc: 'सिर्फ पास खातर सुविधा',
      manageWalletBills: 'वॉलेट अर बिल देखो →',
      tabCarePicks: 'खास देखभाल',
      tabSpecialists: 'डॉक्टर अर माहिर',
      tabMyBookingsStaff: 'मेरी बुकिंग',
      tabMyVisits: 'मेरी विज़िट',
      tabWalletBilling: 'वॉलेट अर बिल',
      userIdKicker: 'Grow-Life यूज़र ID · सांचो अर 1-टैप में फेर बुलाओ',
      userIdTitleStaff: 'थारे पसंदीदा स्टाफ अर यूज़र ID ते रीबुक',
      userIdTitlePatient: 'थारे भरोसे के डॉक्टर अर केयर स्टाफ',
      lookupPlaceholder: 'डॉक्टर की यूज़र ID लिखो (जैसे GRW-DR-2001 या GRW-NR-2007)',
      lookupButton: 'ID ढूंढो',
      searching: 'ढूंढण लाग रहे…',
      allSpecialists: 'सारे माहिर',
      favoriteEmptyHint:
        '1 टैप में फेर बुलाण खातर अपने भरोसे के डॉक्टर या नर्स ने स्टार दे के सांच लो।',
      smartDiscoveryFeed: 'बढ़िया सलाह फीड',
      personalizedForYou: 'थारे हिसाब ते खास',
      pickedForYourCare: 'थारी सेहत अर आराम खातर चुने गए',
      recommendApp: 'ऐप आगे भेजो',
      heroImageSub: 'सरकारी रजिस्टर्ड घरेलू डॉक्टर',
      heroImageTitle: 'NMC डॉक्टर · ICU नर्स · 2–8°C ठंडा लैब पिकअप',
    },
    track: {
      arrivingNow: 'बस पुगण आले सैं',
      specialistOnTheWay: 'डॉक्टर/स्टाफ राह में सैं',
      liveTrackingOn: 'लाइव देखना चालू सै',
      resumeLive: 'फेर लाइव चलाओ',
      trafficOn: 'जाम: दिखै सै',
      trafficOff: 'जाम: बंद',
      sharePinTitle: 'पहुंचण पे यो PIN बताओ',
      sharePinHintPrefix: 'जब वो थारे दरवाज़े पे आ जां तो यो 4-अंक का कोड',
      sharePinHintSuffix: 'ने बता दियो',
      verified: 'पक्का सत्यापित',
      visitsCompleted: 'विज़िट पूरी करी',
    },
    facilities: {
      kicker: 'घर पे सारी इलाज की सुविधा · साफ़ सुथरे रेट',
      title: 'इलाज की सुविधा, खून की जांच, नर्सिंग अर पंचकर्म गाइड',
      subtitle:
        'पूरे शरीर के ब्लड टेस्ट पैकेज, बड़े-बुजुर्गों व ऑपरेशन के बाद की नर्सिंग, पंचकर्म आराम अर फिजियोथेरेपिस्ट अड़ै देखो।',
      searchPlaceholder: 'सीनियर पैकेज, पोस्ट-ऑप, शिरोधारा खोजो...',
      backToFacilities: 'सारी सुविधाओं पे पाछै जाओ',
      standardDoorstepCharge: 'घर आवण का पक्का चार्ज',
      viewFullDetails: 'पूरी बात अर फायदे देखो',
      consultAyurvedaFirst: 'पहलां आयुर्वेद डॉक्टर ते पूछो',
      tabs: {
        bloodTests: 'खून की जांच पैकेज',
        nursingCare: 'खास नर्सिंग सेवा',
        panchakarma: 'पंचकर्म अर आराम गाइड',
        physio: 'फिजियोथेरेपिस्ट (स्पीच व रिहैब)',
        psychology: 'मन की थेरेपी',
        all: 'सारी सेवा देखो',
      },
    },
    video: {
      kicker: 'सिर्फ डॉक्टर HD वीडियो कॉल · डिग्री व मास्टर डॉक्टर',
      title: 'डॉक्टर ते वीडियो पे सीधी बात',
      subtitle:
        'सिर्फ असली रजिस्टर्ड डॉक्टर खातर (ग्रेजुएट ₹12–₹16/मिनट · पोस्ट-ग्रेजुएट ₹18–₹25/मिनट)। नर्स, फिजियो, पंचकर्म अर लैब सिर्फ घर आ के काम करेंगे।',
      walletAvailable: 'वॉलेट में बाकी:',
      privacyGuardLabel: 'नंबर-सुरक्षा का पक्का नियम:',
      privacyGuardBody:
        'वीडियो कॉल पे या पाछै मरीज़ अर डॉक्टर आपस में फ़ोन नंबर, WhatsApp, ईमेल या UPI ID नी दे सकते। सारा काम ऐप के भीतर रहेगा।',
      timerLabel: 'टेम',
      micOn: 'बोलणा चालू',
      muted: 'आवाज़ बंद',
      camOn: 'कैमरा चालू',
      camOff: 'कैमरा बंद',
      yourPreview: 'थारी फोटो',
      cameraActive: 'कैमरा चालू सै',
      cameraOff: 'कैमरा बंद सै',
    },
    reels: {
      kicker: 'Grow-Life सेहत चौपाल · सिर्फ डॉक्टरी ज्ञान, कसरत अर ठीक होण की बात',
      title: 'सेहत फीड, रील्स अर काम के वीडियो',
      subtitle:
        'असली डॉक्टरों की सलाह, कसरत के तरीके अर मरीज़ों के ठीक होण की कहानी देखो, सांचो अर फेर ते बुक करो। अड़ै कोई फालतू टाइमपास नी होवे।',
      healingFeed: 'सेहत फीड',
      reelsAndEdu: 'रील्स अर ज्ञान',
      savedTab: 'सांची होई',
      shareRecoveryStory: 'ठीक होण की बात बांटो',
    },
    chat: {
      backToPrefix: 'पाछै:',
      bookedServices: 'बुक करी सेवाएं',
      tapBookedHint: 'बातचीत खोलण खातर किसी बुकिंग पे हाथ लगाओ',
      noBookedServices: 'इबै कोई सेवा बुक नी सै। बात करण खातर विज़िट बुक करो या माहिर चुनो।',
      assignedPatients: 'लगाए गए मरीज़',
      colleaguesSpecialists: 'साथी अर माहिर',
      yourCareTeam: 'थारी केयर टीम',
      tapToViewMessage: 'पूरी जानकारी देखण अर संदेश भेजण खातर दबाओ',
      signInTitle: 'अपने डॉक्टर, नर्स या मरीज़ ते बात करो',
      signInBody:
        'किसी भी बुक सेवा में सीधी बातचीत खोलण खातर मोबाइल नंबर या QR ID ते अंदर आओ।',
      signInButton: 'बात करण खातर लॉगिन करो',
      completeProfileChat: 'पूरी जानकारी अर बातचीत',
      selectBookedHint: 'झटपट बात करण खातर नीचे ते सेवा या नाम चुनो',
    },
    support: {
      kicker: '100% असल इंसान मदद डेस्क · कोई रोबोट नी · पैसे की पक्की गारंटी',
      title: 'कस्टमर मदद, काम पूरा होण की गारंटी अर साफ़ रिफंड',
      subtitle:
        'काम पूरा होए बिना थारे ₹5 नी कटते — डॉक्टर ना आवे तो ₹0 नुकसान, बिना फालतू पैसे के दूसरा डॉक्टर मिलेगा अर UTR नंबर के साथ तुरंत पूरा रिफंड पाओ।',
      humanSupportDesk: 'इंसान मदद डेस्क',
      liveOfficers: 'लाइव अफसर',
      directPhoneEscalation: 'सीधा फ़ोन अर टिकट हल',
      activeDelayAlerts: 'ताज़ा देरी / बैकअप खबर',
      walletShield: 'पैसे बचाव कवच',
      zeroDebited: '₹0 कटे',
      conductLanguage: 'बोलचाल अर भाषा',
      pledgeVerified: 'बोलचाल पक्की सत्यापित',
      actionRequired: 'मंज़ूरी बाकी सै',
      subTabs: {
        humanDesk: 'इंसान मदद डेस्क',
        fulfillmentRefunds: 'काम, बैकअप अर रिफंड',
        consents: 'मंज़ूरी (कंसेंट)',
        conductLanguage: 'बोलचाल अर भाषा जांच',
      },
      coordinatorsTitle: 'असली मदद करण आले अफसर (कोई चैटबॉट नी)',
      coordinatorsSubtitle:
        'हर दिक्कत सीधा ज़िम्मेदार Grow-Life अफसर के पास टिकट या सीधी हेल्पलाइन कॉल पे जावैगी।',
      humanDeskVerified: '100% असल अफसर पक्के',
      escalateTitle: 'सीधा अफसर ने अर्ज़ी भेजो',
    },
    vault: {
      lockedTitle: 'थारे निजी इलाज के कागज़',
      lockedDesc:
        'सारी पर्ची, खून की रिपोर्ट अर इलाज के नोट पक्के ताले में बंद सैं। देखण या जोड़ण खातर OTP ते अंदर आओ।',
      signInToView: 'कागज़ देखण खातर लॉगिन करो',
      title: 'सेहत वॉल्ट अर दवाई का हिसाब',
      subtitle:
        'पक्के ताले में बंद · रोज़ की दवाई अर रिपोर्ट सिर्फ थारे तय डॉक्टर ने दिखेंगी',
      encryptedRecords: 'सुरक्षित कागज़',
      medicationTracker: 'दवाई हिसाब',
      wellnessGoals: 'सेहत के लक्ष्य',
      adherenceAnalytics: 'दवाई का ग्राफ',
      accessHistory: 'किसने देखा (हिस्ट्री)',
      hideAccessHistory: 'हिस्ट्री लुकाओ',
      recordAccessHistory: 'कागज़ देखण की हिस्ट्री',
    },
    medications: {
      kickerDoctor: 'डॉक्टर वॉल्ट · मरीज़ की दवाई की लाइव हाज़िरी',
      kickerPatient: 'रोज़ दवाई की घंटी · डॉक्टर से जुड़ी होई',
      title: 'दवाई का हिसाब',
      subtitle: 'रोटी ते पहलम या पाछै के रंग, घंटी की आवाज़ अर दवाई के डिब्बे की फोटो के साथ।',
      enableLockScreenAlarms: 'लॉक-स्क्रीन अलार्म चालू करो',
      enablePushBells: 'दवाई की घंटी चालू करो',
      pushBellsActive: 'घंटी चालू सै',
      closeForm: 'फ़ॉर्म बंद करो',
      prescribeMedicine: 'दवाई लिखो',
      addMedicine: 'नई दवाई जोड़ो',
      activeSchedule: 'चालू दवाईयां',
      todaysAdherence: 'आज की पक्की खुराक',
      healthVaultSync: 'वॉल्ट सिंक',
      doctorLiveView: 'डॉक्टर लाइव देखें',
      themeGuide: 'रंग पहचान:',
    },
    portal: {
      kicker: 'डॉक्टर अर केयर स्टाफ का अड्डा',
      title: 'अपने मरीज़ां की विज़िट संभालो अर खुद की विज़िट भी बुक करो',
      subtitle:
        'डॉक्टर, नर्स, फिजियो, लैब अर पंचकर्म माहिरों खातर खास पोर्टल। मरीज़ कितनी दूर सै, कब जाणा सै अर खुद के घर खातर सेवा अलग ते बुक करो।',
      ownMonitorTitle: 'अपने मरीज़ां की निगरानी',
      ownMonitorDesc:
        'किमी में दूरी, जाम की खबर, बिना कटौती 100% कमाई, 1-क्लिक हां या शिफ्ट अर सीधा GPS रास्ता देखो।',
      bookSelfTitle: 'खुद खातर विज़िट बुक करो',
      bookSelfDesc:
        'अपने घर खातर दूसरे डॉक्टर, 12/24 घंटे नर्स या फिजियो ने बुलाओ अर अलग मैप पे देखो।',
      consentQrTitle: 'दोहूं तरफ की मंज़ूरी व QR',
      consentQrDesc:
        'मरीज़ के पास बैठ के मंज़ूरी साइन करो, QR स्कैन करो अर 0% कटौती से सीधे पैसे पाओ।',
      userIdRevisitTitle: 'Grow-Life यूज़र ID अर पुराने मरीज़',
      userIdRevisitDesc:
        'GRW-PT-* लिख के पुराने मरीज़ ढूंढो या भरोसे के स्टाफ ने 1 टैप में फेर बुलाओ।',
      authKicker: 'डॉक्टर अर स्टाफ लॉगिन',
      signInPortalTitle: 'डॉक्टर / स्टाफ पोर्टल में अंदर आओ',
      verifyOtpTitle: '6-अंक का OTP लिखो',
      scanQrTitle: 'स्टाफ Grow-Life ID QR स्कैन करो',
    },
    policies: {
      kicker: 'पक्के नियम · गोपनीयता नीति, डेटा हटाना अर शिकायत सुनवाई',
      title: 'गोपनीयता, सुरक्षा चार्टर अर डेटा पे पूरा हक',
      subtitle:
        'DPDP Act 2023 व Google Play Health के हिसाब ते पूरी जानकारी, झटपट डेटा हटाना, रिपोर्ट डाउनलोड अर शिकायत अफसर का पता।',
      privacyTab: 'गोपनीयता नीति',
      deletionTab: 'डेटा हटाओ व डाउनलोड',
      grievanceTab: 'शिकायत अफसर',
      charterTab: 'शून्य-लापरवाही नियम',
      privacyHeading: 'Grow-Life गोपनीयता नीति अर सेहत डेटा सुरक्षा',
      deleteMyAccount: 'मेरा खाता / डेटा हटाओ',
      deletionHeading: 'खाता अर सेहत का डेटा हटावण का तरीका',
    },
  },
};
