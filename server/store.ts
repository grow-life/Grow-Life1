import fs from 'node:fs';
import path from 'node:path';
import type {
  AppNotification,
  BiometricCredentialRecord,
  CareFacilityAddon,
  ChatMessage,
  ClinicianDiscipline,
  ClinicianDutySlot,
  CommunityFollowEdge,
  ConsentPreferences,
  DataDeletionRequest,
  DetailedFacilityItem,
  DoctorQnaItem,
  EncryptedMedicalRecordMeta,
  FamilyCareSponsorship,
  FacilityAddonOverride,
  FamilyMemberProfile,
  FcmDeviceTokenRecord,
  HipaaAuditEntry,
  MedicationIntakeLog,
  MedicationPlan,
  NursingCareDuration,
  NursingCarePlanOption,
  PortalConfigState,
  PushSubscriptionRecord,
  QualificationLevel,
  ReferralInviteRecord,
  ReviewReelItem,
  ServiceCategoryId,
  ServiceOffering,
  ServiceOverridePatch,
  SocialFeedPost,
  SponsorshipPackageOption,
  SponsorshipPackageType,
  StaffMember,
  SupportTicket,
  TherapyPackageDays,
  TherapyPackageSession,
  TherapyPackageTracker,
  TrafficCondition,
  TreatmentConsentRecord,
  UserProfile,
  VideoConsultSession,
  VideoMediaAssetRecord,
  VisitRecord,
  VisitRouteMetrics,
  VisitSettlement,
  VisitStatus,
  WalletTransaction,
  WellnessGoal,
} from '../src/types/grow-life.ts';
import { decryptPHI, encryptPHI, sha256Hex } from './crypto.ts';

export const LEGAL_POLICIES_VERSION = '2026.1-NMC-NCISM-DPDP';

export const SUPPORTED_LANGUAGES = [
  'English',
  'Hindi',
  'Haryanvi',
  'Kannada',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Marathi',
  'Bengali',
] as const;

export const HUMAN_SUPPORT_DESK_AGENTS = [
  {
    name: 'Anjali Verma',
    role: 'Senior Patient Care Coordinator (Human Desk)',
    languages: ['English', 'Hindi', 'Kannada'],
    phone: '+91-80-4568-9201',
    shift: 'On Desk Now · Avg reply < 2 min',
  },
  {
    name: 'Karan Malhotra',
    role: 'Dispatch Delay & Backup Assignment Lead',
    languages: ['English', 'Hindi', 'Marathi'],
    phone: '+91-80-4568-9202',
    shift: 'On Desk Now · Live GPS Override',
  },
  {
    name: 'Ritu Sharma',
    role: 'Refund Audit & Clinical Conduct Officer',
    languages: ['English', 'Hindi', 'Tamil', 'Telugu'],
    phone: '+91-80-4568-9203',
    shift: 'On Desk Now · Instant Escrow Release',
  },
] as const;

export const STAFF_LANGUAGE_MAP: Record<string, string[]> = {
  'staff-doc-1': ['English', 'Hindi', 'Malayalam', 'Kannada'],
  'staff-doc-2': ['English', 'Hindi', 'Bengali', 'Kannada'],
  'staff-ayur-1': ['English', 'Hindi', 'Tamil', 'Kannada'],
  'staff-ayur-2': ['English', 'Hindi', 'Marathi', 'Kannada'],
  'staff-homeo-1': ['English', 'Hindi', 'Marathi'],
  'staff-dental-1': ['English', 'Hindi', 'Kannada'],
  'staff-dental-2': ['English', 'Hindi', 'Tamil', 'Kannada'],
  'staff-nurse-1': ['English', 'Hindi', 'Malayalam', 'Tamil'],
  'staff-physio-1': ['English', 'Hindi', 'Kannada', 'Telugu'],
  'staff-pk-1': ['English', 'Hindi', 'Marathi', 'Kannada'],
  'staff-lab-1': ['English', 'Hindi', 'Marathi', 'Kannada'],
  'staff-psych-1': ['English', 'Hindi', 'Tamil', 'Kannada'],
  'staff-psych-2': ['English', 'Hindi', 'Marathi', 'Kannada'],
  'staff-pedia-1': ['English', 'Hindi', 'Kannada', 'Telugu'],
  'staff-gyne-1': ['English', 'Hindi', 'Tamil', 'Kannada'],
  'staff-amb-1': ['English', 'Hindi', 'Kannada', 'Tamil'],
  'staff-amb-2': ['English', 'Hindi', 'Kannada', 'Telugu'],
  'staff-pending-1': ['English', 'Hindi'],
};

export function createDefaultConsents(timestamp = new Date().toISOString()): ConsentPreferences {
  return {
    clinicalTreatmentConsent: true,
    telehealthConsent: true,
    healthVaultEncryptionConsent: true,
    gpsTrackingConsent: true,
    smsDelayAlertsConsent: true,
    updatedAt: timestamp,
  };
}

const CONDUCT_BLOCK_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(fuck|shit|bastard|bitch|asshole|slut|whore|motherfucker|idiot|stupid|moron|kill\s+you|threat|slap|beat\s+you|harass)\b/i,
    reason: 'Abusive, threatening, or disrespectful language violates Grow-Life Clinical Conduct & Anti-Harassment Policy.',
  },
  {
    pattern: /\b(pay\s+cash\s+outside|bypass\s+app|no\s+bill|fake\s+certificate|prescribe\s+without\s+seeing|bribe)\b/i,
    reason: 'Off-platform payment coercion or unethical clinical request is strictly prohibited.',
  },
];

export function screenConductLanguage(text: string): {
  ok: boolean;
  flaggedTerm?: string;
  reason?: string;
} {
  const clean = text.trim();
  if (!clean) return { ok: true };
  for (const rule of CONDUCT_BLOCK_PATTERNS) {
    const match = clean.match(rule.pattern);
    if (match) {
      return {
        ok: false,
        flaggedTerm: match[0],
        reason: rule.reason,
      };
    }
  }
  return { ok: true };
}

const ENTERTAINMENT_BLOCK_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\b(meme|memes|standup|stand-up|comedy|prank|pranks|roast|funny\s+skit|lip-?sync|dance\s+challenge)\b/i,
    label: 'comedy, memes, pranks, or dance challenges',
  },
  {
    pattern: /\b(bollywood|hollywood|tollywood|kollywood|movie\s+review|box\s+office|film\s+trailer|cinema\s+gossip|celebrity\s+gossip|bigg\s+boss|web\s+series|netflix|ott\s+release|spoiler)\b/i,
    label: 'movies, cinema, celebrity gossip, or OTT entertainment',
  },
  {
    pattern: /\b(music\s+video|dj\s+remix|party\s+vlog|nightclub|clubbing|viral\s+trend)\b/i,
    label: 'music videos, party vlogs, or entertainment trends',
  },
  {
    pattern: /\b(gaming\s+stream|esports|pubg|bgmi|valorant|free\s+fire|fantasy\s+cricket|ipl\s+betting|dream11|casino)\b/i,
    label: 'gaming streams or betting/fantasy entertainment',
  },
  {
    pattern: /\b(horoscope|astrology|tarot\s+reading|fashion\s+haul|unboxing\s+haul)\b/i,
    label: 'astrology, horoscopes, or non-clinical shopping hauls',
  },
];

export function screenMedicalHealthOnlyContent(text: string): {
  ok: boolean;
  flaggedTerm?: string;
  reason?: string;
} {
  const clean = text.trim();
  if (!clean) return { ok: true };
  for (const rule of ENTERTAINMENT_BLOCK_PATTERNS) {
    const match = clean.match(rule.pattern);
    if (match) {
      return {
        ok: false,
        flaggedTerm: match[0],
        reason: `Grow-Life Community allows only medical education, fitness, nutrition & healing recovery content — entertainment posts (${rule.label}) are not permitted.`,
      };
    }
  }
  return { ok: true };
}

const SEEDED_STAFF_GROW_LIFE_IDS: Record<string, string> = {
  'staff-doc-1': 'GRW-DR-2001',
  'staff-doc-2': 'GRW-DR-2002',
  'staff-ayur-1': 'GRW-DR-2003',
  'staff-ayur-2': 'GRW-DR-2004',
  'staff-homeo-1': 'GRW-DR-2005',
  'staff-dental-1': 'GRW-DN-2006',
  'staff-dental-2': 'GRW-DN-2016',
  'staff-nurse-1': 'GRW-NR-2007',
  'staff-physio-1': 'GRW-PH-2008',
  'staff-pk-1': 'GRW-PK-2009',
  'staff-lab-1': 'GRW-LB-2010',
  'staff-psych-1': 'GRW-PS-2012',
  'staff-psych-2': 'GRW-PS-2013',
  'staff-pedia-1': 'GRW-DR-2014',
  'staff-gyne-1': 'GRW-DR-2015',
  'staff-amb-1': 'GRW-AM-2017',
  'staff-amb-2': 'GRW-AM-2018',
  'staff-amb-pending-1': 'GRW-AM-2019',
  'staff-pending-1': 'GRW-ST-2011',
};

export function assignGrowLifeUserIdForStaff(
  staffId: string,
  discipline: ClinicianDiscipline | undefined,
  existingStaff: Array<{ id: string; growLifeUserId?: string }>,
): string {
  if (SEEDED_STAFF_GROW_LIFE_IDS[staffId]) {
    return SEEDED_STAFF_GROW_LIFE_IDS[staffId];
  }
  const existingMatch = existingStaff.find((s) => s.id === staffId && s.growLifeUserId);
  if (existingMatch?.growLifeUserId) return existingMatch.growLifeUserId;

  const prefix =
    discipline === 'nursing'
      ? 'GRW-NR'
      : discipline === 'physiotherapy'
        ? 'GRW-PH'
        : discipline === 'panchakarma'
          ? 'GRW-PK'
          : discipline === 'lab-diagnostics'
            ? 'GRW-LB'
            : discipline === 'psychology'
              ? 'GRW-PS'
              : discipline === 'dental'
                ? 'GRW-DN'
                : discipline === 'ambulance'
                  ? 'GRW-AM'
                  : 'GRW-DR';

  const used = new Set(existingStaff.map((s) => s.growLifeUserId).filter(Boolean));
  let seq = 2020 + existingStaff.length;
  while (used.has(`${prefix}-${seq}`)) {
    seq += 1;
  }
  return `${prefix}-${seq}`;
}

export function assignGrowLifeUserIdForUser(
  user: { id: string; role: UserProfile['role']; staffId?: string; specialty?: ServiceCategoryId; growLifeUserId?: string },
  existingUsers: UserProfile[],
  existingStaff: StaffMember[] = [],
): string {
  if (user.growLifeUserId) return user.growLifeUserId;
  if (user.id === 'user-patient-1') return 'GRW-PT-1001';
  if (user.id === 'user-admin-1') return 'GRW-AD-9001';

  if (user.role === 'staff' && user.staffId) {
    if (SEEDED_STAFF_GROW_LIFE_IDS[user.staffId]) {
      return SEEDED_STAFF_GROW_LIFE_IDS[user.staffId];
    }
    const staffObj = existingStaff.find((s) => s.id === user.staffId);
    if (staffObj?.growLifeUserId) return staffObj.growLifeUserId;
    return assignGrowLifeUserIdForStaff(user.staffId, staffObj?.discipline, existingStaff);
  }

  const used = new Set(existingUsers.map((u) => u.growLifeUserId).filter(Boolean));
  if (user.role === 'admin') {
    let seq = 9002 + existingUsers.length;
    while (used.has(`GRW-AD-${seq}`)) seq += 1;
    return `GRW-AD-${seq}`;
  }
  if (user.role === 'staff') {
    let seq = 2050 + existingUsers.length;
    while (used.has(`GRW-DR-${seq}`)) seq += 1;
    return `GRW-DR-${seq}`;
  }
  let seq = 1002 + existingUsers.length;
  while (used.has(`GRW-PT-${seq}`)) seq += 1;
  return `GRW-PT-${seq}`;
}

export function createDefaultDutySlots(isPending = false): ClinicianDutySlot[] {
  return [
    {
      id: 'slot-morning',
      label: 'Morning Care',
      startHm: '08:00',
      endHm: '12:00',
      enabled: !isPending,
    },
    {
      id: 'slot-afternoon',
      label: 'Afternoon Visits',
      startHm: '13:00',
      endHm: '17:00',
      enabled: !isPending,
    },
    {
      id: 'slot-evening',
      label: 'Evening Rounds',
      startHm: '18:00',
      endHm: '21:00',
      enabled: !isPending,
    },
  ];
}

export function containsContactDetails(text: string): {
  blocked: boolean;
  reason?: string;
  category?: 'phone' | 'email' | 'upi' | 'social';
} {
  const clean = text.trim();
  if (!clean) return { blocked: false };

  // Detect email addresses
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(clean)) {
    return {
      blocked: true,
      category: 'email',
      reason: 'Sharing personal email addresses is strictly blocked during Grow-Life video consultations.',
    };
  }

  // Detect UPI IDs (e.g. name@okicici, 9876543210@ybl)
  if (/\b[a-z0-9._-]{2,}@(okaxis|okicici|okhdfcbank|oksbi|ybl|ibl|axl|paytm|upi|apl|icici|hdfcbank|sbi)\b/i.test(clean)) {
    return {
      blocked: true,
      category: 'upi',
      reason: 'Sharing personal UPI IDs or direct payment handles is prohibited on video calls.',
    };
  }

  // Detect phone numbers (including spaced/dashed/dotted digits >= 8 digits)
  const digitRuns = clean.match(/(?:\+?\d[\d\s().-]{6,}\d)/g);
  if (digitRuns) {
    for (const run of digitRuns) {
      const digitsOnly = run.replace(/\D/g, '');
      if (digitsOnly.length >= 8) {
        return {
          blocked: true,
          category: 'phone',
          reason: 'Sharing phone or mobile numbers is strictly prohibited between patient and doctor on video calls.',
        };
      }
    }
  }

  // Detect social messaging / contact exchange attempts
  if (
    /\b(whatsapp|what's\s*app|wa\.me|telegram|t\.me|instagram|insta\s*id|snapchat|signal\s*app|facebook|call\s+me\s+on|my\s+(?:phone|mobile|cell|contact|whatsapp)\s*(?:no|number|num|is)|reach\s+me\s+at|dm\s+me)\b/i.test(
      clean,
    )
  ) {
    return {
      blocked: true,
      category: 'social',
      reason: 'Sharing WhatsApp, social handles, or external contact requests is prohibited on Grow-Life video calls.',
    };
  }

  return { blocked: false };
}

export function computeHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadAdjusted = R * c * 1.28;
  return Math.max(0.4, Number(roadAdjusted.toFixed(2)));
}

export function computeRouteMetricsForVisit(
  visit: Pick<VisitRecord, 'patientCoords' | 'amountPaidInr' | 'settlement' | 'fulfillmentStatus' | 'delayMinutes'>,
  staff?: StaffMember,
): VisitRouteMetrics {
  const staffLat = staff?.currentLocation?.lat ?? 12.9716;
  const staffLng = staff?.currentLocation?.lng ?? 77.6302;
  const pLat = visit.patientCoords?.lat ?? 12.9784;
  const pLng = visit.patientCoords?.lng ?? 77.6408;

  const distanceKm = computeHaversineKm(staffLat, staffLng, pLat, pLng);
  const speed = staff?.currentLocation?.speedKmh && staff.currentLocation.speedKmh > 0
    ? staff.currentLocation.speedKmh
    : 22;

  let trafficCondition: TrafficCondition = 'Light';
  let trafficDelayMinutes = 0;

  if (visit.fulfillmentStatus === 'delayed' || (visit.delayMinutes ?? 0) >= 15 || speed <= 17) {
    trafficCondition = 'Heavy';
    trafficDelayMinutes = Math.max(9, Math.min(24, visit.delayMinutes || Math.round(distanceKm * 3.5)));
  } else if (speed <= 23 || distanceKm >= 3.0) {
    trafficCondition = 'Moderate';
    trafficDelayMinutes = Math.max(4, Math.min(11, Math.round(distanceKm * 1.8)));
  } else {
    trafficCondition = 'Light';
    trafficDelayMinutes = distanceKm > 1.5 ? 2 : 0;
  }

  const baseTravelMins = Math.max(4, Math.round((distanceKm / Math.max(12, speed)) * 60));
  const etaMinutes = baseTravelMins + trafficDelayMinutes;
  const fareInr = Number((visit.amountPaidInr || 0).toFixed(2));
  const staffNetPayoutInr = Number(
    (visit.settlement?.staffNetPayoutInr ?? fareInr).toFixed(2),
  );

  const advisory =
    trafficCondition === 'Heavy'
      ? `Heavy junction congestion (+${trafficDelayMinutes} min delay) · Plan arterial bypass or early departure`
      : trafficCondition === 'Moderate'
        ? `Moderate corridor traffic (+${trafficDelayMinutes} min buffer) · Steady route via main road`
        : `Light traffic · Clear doorstep corridor (${etaMinutes} min ETA)`;

  return {
    distanceKm,
    etaMinutes,
    trafficCondition,
    trafficDelayMinutes,
    fareInr,
    staffNetPayoutInr,
    advisory,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultTreatmentConsent(visit: {
  id: string;
  patientName: string;
  staffName: string;
  serviceName: string;
}): TreatmentConsentRecord {
  const shortCode = visit.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-6);
  return {
    consentId: `CONS-${shortCode}`,
    title: `Zero-Negligence Digital E-Consent — ${visit.serviceName}`,
    summary: `Mutual digital authorization between Patient (${visit.patientName}) and Care Provider (${visit.staffName}) for ${visit.serviceName}, full allergy/history disclosure, sterile Zero-Negligence SOP adherence, and dual-side digital E-Consent prior to payout release (no photo upload required).`,
    patientCopyTitle: 'Copy 1 · Patient Digital E-Consent',
    staffCopyTitle: 'Copy 2 · Doctor / Staff Digital E-Consent',
    signedByPatientAt: null,
    signedByStaffAt: null,
    zeroNegligenceAttestedByPatientAt: null,
    zeroNegligenceAttestedByStaffAt: null,
    noPhotoRequired: true,
    patientCopyPhotoUrl: null,
    staffCopyPhotoUrl: null,
    patientPhotoUploadedAt: null,
    staffPhotoUploadedAt: null,
    confirmedForPayoutAt: null,
    payoutReleasedToStaffInr: 0,
  };
}

export const DOCTOR_DISCIPLINES: ClinicianDiscipline[] = [
  'allopathic',
  'pediatrician',
  'gynecology',
  'ayurveda',
  'homeopathy',
  'dental',
  'psychology',
];

export function isMedicalDoctorDiscipline(discipline?: ClinicianDiscipline): boolean {
  return Boolean(discipline && DOCTOR_DISCIPLINES.includes(discipline));
}

export const DETAILED_FACILITIES_CATALOG: DetailedFacilityItem[] = [
  // 1. Types of Blood Tests & Preventive Blood Test Packages (Doorstep NABL 2-8 C Cold-Chain)
  {
    id: 'blood-full-body-preventive',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Master Full-Body Preventive Blood Package',
    subtitle: '68 Essential Markers · Heart, Liver, Kidney, Thyroid, Sugar & Iron',
    description: 'Comprehensive annual blood checkup package bundling CBC, HbA1c, Fasting Glucose, Lipid Profile, LFT, KFT, Thyroid (T3/T4/TSH), and Iron studies.',
    priceInr: 1299,
    durationMinutes: 25,
    packageTag: 'Comprehensive Package',
    parameterCount: 68,
    sampleOrPrep: '10–12 hr overnight fasting (plain water allowed) · 3 barcoded vacutainers',
    turnaroundOrCourse: 'Encrypted NABL report in 12–16 hours',
    highlights: ['68 biomarkers in 1 draw', 'Doctor-annotated risk summary', '2–8 °C NABL cold-chain'],
    biomarkersOrScope: [
      'CBC + ESR (28 markers)',
      'HbA1c & Fasting Blood Glucose',
      'Complete Lipid Profile (TC, LDL, HDL, TG)',
      'Liver Function (SGOT, SGPT, Bilirubin, Albumin)',
      'Kidney Function (Creatinine, Urea, Uric Acid, eGFR)',
      'Thyroid Screen (T3, T4, TSH) + Serum Iron',
    ],
    wellnessBenefits: [
      'Provides screening biomarkers for sugar, liver, kidney, and thyroid trends for your doctor to review',
      'Helps track lipid and metabolic ratios over time alongside clinician guidance',
      'Stored securely in your encrypted Health Vault for easy doctor follow-up',
    ],
    doshaOrFocus: 'Preventive Organ & Metabolic Baseline',
    idealFor: 'Adults 25–60 yrs scheduling an annual health checkup with their physician.',
  },
  {
    id: 'blood-senior-wellness',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Senior Citizen Comprehensive Wellness Blood Package',
    subtitle: '84 Markers · Bone, Heart, Kidney, Electrolytes, Vitamins & Sugar',
    description: 'Tailored geriatric doorstep package adding Vitamin D3, Vitamin B12, Calcium, Electrolytes (Na+/K+), and hs-CRP markers to organ panels for physician review.',
    priceInr: 1699,
    durationMinutes: 25,
    packageTag: 'Senior Wellness Package',
    parameterCount: 84,
    sampleOrPrep: '10–12 hr fasting · Gentle winged butterfly draw for fragile veins',
    turnaroundOrCourse: 'Priority senior report in 12 hours + physician review option',
    highlights: ['84 geriatric biomarkers', 'Fragile-vein specialist phlebotomy', 'Vitamins D3, B12 & Calcium'],
    biomarkersOrScope: [
      'Full CBC, ESR & Peripheral Smear',
      'HbA1c, Fasting Glucose & Electrolytes (Na+, K+, Cl-)',
      'Vitamin D3 (25-OH), Vitamin B12 & Serum Calcium',
      'Cardiac Lipid Panel + hs-CRP Inflammation',
      'Complete LFT, KFT & eGFR Renal Clearance',
      'Ultrasensitive TSH + Free T4',
    ],
    wellnessBenefits: [
      'Measures vitamin, electrolyte, and organ markers to assist your doctor in evaluating fatigue or nutrition',
      'Provides renal and liver lab values for ongoing physician medication follow-up',
      'Minimizes clinic travel burden with home sample collection',
    ],
    doshaOrFocus: 'Geriatric Organ, Bone & Nerve Vitality',
    idealFor: 'Adults 60+ yrs, seniors on long-term medications, or post-hospital discharge follow-up.',
  },
  {
    id: 'blood-cbc-esr',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Complete Blood Count (CBC) & ESR',
    subtitle: '28 Parameters · Infection, Anemia & Platelet Screen',
    description: 'Evaluates hemoglobin, RBC indices, WBC differential infection markers, platelets, and ESR inflammation at your doorstep.',
    priceInr: 249,
    durationMinutes: 15,
    packageTag: 'Core Hematology Panel',
    parameterCount: 28,
    sampleOrPrep: 'No fasting required · Single EDTA barcoded vial',
    turnaroundOrCourse: 'Same-day encrypted report in 6 hours',
    highlights: ['Single-use butterfly needle', '2–8 °C NABL cold-chain', 'Report in 6 hours'],
    biomarkersOrScope: ['Hemoglobin & Hematocrit', 'RBC Count, MCV, MCH, MCHC', 'Total & Differential WBC', 'Platelet Count & MPV', 'ESR (Westergren)'],
    wellnessBenefits: ['Screens for anemia, viral vs bacterial infection trends, and platelet recovery'],
    doshaOrFocus: 'Hematology & Acute Immunity',
    idealFor: 'Persistent fatigue, acute fever triage, or pre-procedure clinical clearance.',
  },
  {
    id: 'blood-diabetes-hba1c',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Diabetes & Insulin Control Package (HbA1c + Glucose)',
    subtitle: '3-Month Sugar Average · Fasting & Post-Meal Venous Draw',
    description: 'Accurate HPLC glycated hemoglobin and venous plasma glucose testing before breakfast.',
    priceInr: 349,
    durationMinutes: 15,
    packageTag: 'Metabolic Package',
    parameterCount: 6,
    sampleOrPrep: '8–10 hr fasting preferred · Barcoded EDTA + Fluoride vials',
    turnaroundOrCourse: 'Report in 8 hours with trend comparison',
    highlights: ['3-month glucose average', 'Barcoded EDTA + Fluoride vials', 'Vault trend history'],
    biomarkersOrScope: ['HbA1c (NGSP HPLC)', 'Estimated Average Glucose (eAG)', 'Fasting Plasma Glucose', 'Post-Prandial Option', 'Urine Microalbumin Add-On Ready'],
    wellnessBenefits: ['Measures true 90-day glycemic stability beyond single finger-prick fluctuations'],
    doshaOrFocus: 'Glycemic & Metabolic Control',
    idealFor: 'Prediabetes screening, quarterly diabetic follow-up, or PCOS metabolic evaluation.',
  },
  {
    id: 'blood-thyroid-tft',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Complete Thyroid Profile (T3, T4, TSH)',
    subtitle: 'Endocrine & Metabolism Screen',
    description: 'CLIA-calibrated serum T3, T4, and ultrasensitive TSH testing from home.',
    priceInr: 449,
    durationMinutes: 15,
    packageTag: 'Endocrine Panel',
    parameterCount: 3,
    sampleOrPrep: 'Morning sample preferred (take thyroid tablet after draw if advised)',
    turnaroundOrCourse: 'Report in 8–10 hours',
    highlights: ['Fasting optional', 'CLIA precision assay', 'Physician interpretation note'],
    biomarkersOrScope: ['Total Triiodothyronine (T3)', 'Total Thyroxine (T4)', 'Ultrasensitive TSH (3rd Gen)'],
    wellnessBenefits: ['Pinpoints unexplained weight shift, hair fall, mood fatigue, or pulse irregularities'],
    doshaOrFocus: 'Thyroid Hormone Balance',
    idealFor: 'Hypothyroid/hyperthyroid monitoring, prenatal checks, or chronic fatigue.',
  },
  {
    id: 'blood-lipid-heart',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Comprehensive Lipid & Cholesterol Package',
    subtitle: '8 Cardiac Lipid Markers · LDL, HDL, Triglycerides & Ratios',
    description: 'Cardiovascular lipid panel ideal for hypertension, diabetes, and preventive heart health.',
    priceInr: 499,
    durationMinutes: 15,
    packageTag: 'Cardiac Risk Package',
    parameterCount: 8,
    sampleOrPrep: '10–12 hr overnight fasting required (avoid heavy fried dinner)',
    turnaroundOrCourse: 'Report in 10 hours',
    highlights: ['10–12 hr fasting preferred', 'TC/HDL cardiac ratio', 'NABL barcoded pickup'],
    biomarkersOrScope: ['Total Cholesterol', 'Triglycerides', 'HDL Cholesterol', 'Direct LDL & VLDL', 'Non-HDL Cholesterol', 'TC/HDL & LDL/HDL Atherogenic Ratios'],
    wellnessBenefits: ['Measures cholesterol and lipid ratios for your doctor to assess cardiovascular health and diet progress'],
    doshaOrFocus: 'Cardiovascular Lipid Panel',
    idealFor: 'Individuals monitoring lipids, blood pressure, or preventive health with their doctor.',
  },
  {
    id: 'blood-lft-kft',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Liver & Kidney Function Package (LFT + KFT)',
    subtitle: '24 Markers · SGOT, SGPT, Bilirubin, Creatinine, Urea & Electrolytes',
    description: 'Combined hepatic and renal organ panel to support routine physician evaluation.',
    priceInr: 699,
    durationMinutes: 20,
    packageTag: 'Organ Function Package',
    parameterCount: 24,
    sampleOrPrep: '8 hr fasting recommended · Single SST serum vial',
    turnaroundOrCourse: 'Report in 10–12 hours',
    highlights: ['24+ biochemical markers', 'Electrolytes Na+/K+ included', 'Encrypted PDF + Vault'],
    biomarkersOrScope: ['Total/Direct/Indirect Bilirubin', 'SGOT (AST), SGPT (ALT), ALP, GGT', 'Total Protein, Albumin & A/G Ratio', 'Serum Creatinine, BUN & eGFR', 'Uric Acid, Calcium & Electrolytes (Na+, K+, Cl-)'],
    wellnessBenefits: ['Tracks liver enzyme and kidney clearance values for physician-guided care and medication monitoring'],
    doshaOrFocus: 'Hepatic & Renal Lab Profile',
    idealFor: 'Long-term medication users, post-recovery follow-up, or routine checkups.',
  },
  {
    id: 'blood-vitamins-d-b12',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Vitamin D3 (25-OH) & Vitamin B12 Package',
    subtitle: 'Bone & Micronutrient Screening Check',
    description: 'Checks serum Vitamin D3 and B12 levels from home for physician interpretation.',
    priceInr: 799,
    durationMinutes: 15,
    packageTag: 'Nutrition & Vitamin Panel',
    parameterCount: 4,
    sampleOrPrep: 'No fasting required · Amber light-shielded cold transit vial',
    turnaroundOrCourse: 'Report in 12 hours',
    highlights: ['Light-shielded cold transit', 'High-sensitivity immunoassay', 'Report in 12 hours'],
    biomarkersOrScope: ['25-Hydroxy Vitamin D Total (D2 + D3)', 'Serum Vitamin B12 (Cyanocobalamin)', 'Calcium & Folate Reference Check'],
    wellnessBenefits: ['Measures Vitamin D3 and B12 status so your doctor can guide appropriate nutritional support'],
    doshaOrFocus: 'Micronutrient Screening',
    idealFor: 'Vegetarian diets, indoor workers, seniors, or anyone checking vitamin levels with a doctor.',
  },
  {
    id: 'blood-fever-infection',
    category: 'blood-tests',
    serviceId: 'lab-test',
    name: 'Acute Fever Panel (Dengue NS1, Malaria, Typhoid, CRP)',
    subtitle: 'Fever Screening Package · 34 Markers',
    description: 'Home blood draw covering common seasonal fever markers, platelet counts, and CRP values for prompt doctor review.',
    priceInr: 899,
    durationMinutes: 20,
    packageTag: 'Rapid Fever Package',
    parameterCount: 34,
    sampleOrPrep: 'No fasting required · Priority home sample slot',
    turnaroundOrCourse: 'Priority 6-hr turnaround for doctor review',
    highlights: ['CBC + Dengue NS1/IgM', 'Widal + Malaria antigen', 'Priority 6-hr turnaround'],
    biomarkersOrScope: ['CBC with Platelet Count', 'Dengue NS1 Antigen & IgM/IgG', 'Malaria Pf/Pv Antigen', 'Typhoid IgM / Widal', 'Quantitative CRP'],
    wellnessBenefits: ['Provides rapid fever screening markers so a qualified physician can decide next clinical steps'],
    doshaOrFocus: 'Fever Screening Support',
    idealFor: 'Fever lasting >24–48 hours when advised by a physician (seek hospital care for severe warning signs).',
  },

  // 2. Specialized Types of Nursing Care at Home
  {
    id: 'nurse-elderly-palliative',
    category: 'nursing-care',
    serviceId: 'nursing-care',
    name: 'Geriatric & Palliative Home Nursing',
    subtitle: 'Specialized Elderly Care · Bedsore, Vitals & Mobility Nursing',
    description: 'Dedicated geriatric nurse managing chronic BP/sugar/SpO2 charting, pressure-ulcer (bedsore) care, fall-safe hygiene, and palliative comfort.',
    priceInr: 599,
    durationMinutes: 90,
    packageTag: 'Geriatric Nursing',
    sampleOrPrep: 'Nurse brings BP cuff, glucometer, SpO2 probe & barrier dressing pack',
    turnaroundOrCourse: '90-min comprehensive geriatric visit or recurring daily schedule',
    highlights: ['Geriatric & bedsore prevention', 'Medication organizer audit', 'Family summary report'],
    biomarkersOrScope: [
      'Full vitals trend (BP, HR, SpO2, Temperature, Capillary Glucose)',
      'Braden Scale pressure-ulcer staging & turning schedule',
      'Pillbox & prescription reconciliation to prevent double-dosing',
      'Oral/skin hydration & assisted gentle bed hygiene',
    ],
    wellnessBenefits: [
      'Supports safe home vitals tracking, skin protection, and daily medicine organization alongside your doctor',
      'Gives family caregivers structured daily care guidance at home',
    ],
    doshaOrFocus: 'Geriatric Comfort, Dignity & Stability',
    idealFor: 'Elderly parents living at home, bed-bound seniors, or palliative comfort support.',
  },
  {
    id: 'nurse-wound-dressing',
    category: 'nursing-care',
    serviceId: 'nursing-care',
    name: 'Post-Operative Surgical & Sterile Wound Nursing',
    subtitle: 'Post-Op Recovery · Aseptic Dressing, Drains & Suture Assessment',
    description: 'Licensed post-op nurse performs sterile saline irrigation, dressing replacement, surgical drain charting, and incision appearance checks.',
    priceInr: 349,
    durationMinutes: 40,
    packageTag: 'Post-Operative Nursing',
    sampleOrPrep: 'Sealed sterile dressing tray, surgical gloves & yellow/red bio-waste bag',
    turnaroundOrCourse: '40-min aseptic procedure · Alternate-day or daily protocol',
    highlights: ['Post-op incision & suture care', 'Biomedical waste disposal', 'Vitals logged in Vault'],
    biomarkersOrScope: [
      'Aseptic wound bed inspection (erythema, exudate, dehiscence check)',
      'Sterile normal saline cleansing & surgeon-specified dressing seal',
      'Hemovac/Romovac drain output measurement or staple-line check',
      'Post-op temperature & comfort charting for surgeon review',
    ],
    wellnessBenefits: [
      'Supports clean surgical incision dressing care comfortably at home',
      'Tracks healing observations and notifies your surgeon if follow-up is needed',
    ],
    doshaOrFocus: 'Post-Surgical Incision Care',
    idealFor: 'Patients discharged after knee/hip replacement, C-section, abdominal, or orthopedic surgery.',
  },
  {
    id: 'nurse-tracheostomy-icu',
    category: 'nursing-care',
    serviceId: 'nursing-care',
    name: 'ICU Step-Down & Critical Care Nursing (Tracheostomy / O2)',
    subtitle: 'Home Nursing Support · B.Sc Critical Care Certified (Doctor-Ordered)',
    description: 'Structured home nursing shift covering sterile tracheostomy suctioning, BiPAP/oxygen checks, vitals charting, and physician escalation.',
    priceInr: 899,
    durationMinutes: 120,
    packageTag: 'Critical Care Nursing',
    sampleOrPrep: 'Requires hospital discharge summary & physician order; sterile suction catheters',
    turnaroundOrCourse: '2-hr step-down clinical block with physician guidance',
    highlights: ['Critical care trained nurse', 'Aspiration & airway hygiene', 'Doctor-guided plan'],
    biomarkersOrScope: [
      'Closed/open sterile tracheostomy suctioning & inner-cannula hygiene',
      'Oxygen concentrator / BiPAP mask fit & SpO2 response logging',
      'Neuro-vitals monitoring per discharge summary',
      'Immediate doctor/hospital escalation guidance if SpO2 < 92%',
    ],
    wellnessBenefits: [
      'Supports post-discharge home airway hygiene and vitals charting under physician orders',
      'Helps families follow hospital discharge care instructions safely',
    ],
    doshaOrFocus: 'Post-Discharge Airway & Vitals Support',
    idealFor: 'Post-hospital step-down care with physician orders (acute distress requires hospital emergency care).',
  },
  {
    id: 'nurse-iv-infusion',
    category: 'nursing-care',
    serviceId: 'nursing-care',
    name: 'IV Therapy, Cannulation & Hydration Infusion Nursing',
    subtitle: 'Doctor-Ordered Intravenous Antibiotics, Electrolytes & Iron',
    description: 'Vein-finder IV line placement and rate-calibrated infusion strictly against a verified doctor prescription.',
    priceInr: 399,
    durationMinutes: 60,
    packageTag: 'IV Infusion Nursing',
    sampleOrPrep: 'Valid signed doctor Rx required · Vein-finder & safety kit',
    turnaroundOrCourse: '60-min monitored drip session',
    highlights: ['Vein-finder & sterile cannula', 'Full drip-rate monitoring', 'Rx required'],
    biomarkersOrScope: [
      'Aseptic peripheral IV cannulation with transparent securement',
      'Timed IV antibiotic, saline hydration, or vitamin infusion monitoring',
      'Cannula phlebitis scoring & site rotation every 72 hours',
    ],
    wellnessBenefits: [
      'Administers doctor-prescribed IV infusions comfortably at home',
      'Charts vitals and infusion completion for your prescribing doctor',
    ],
    doshaOrFocus: 'Precision Intravenous Care',
    idealFor: 'Prescribed IV antibiotics, hydration support, or physician-ordered drips.',
  },
  {
    id: 'nurse-catheter-ryles',
    category: 'nursing-care',
    serviceId: 'nursing-care',
    name: 'Urethral Catheter (Foley) & Ryles Feeding Tube Nursing',
    subtitle: 'Sterile Tube Insertion, Flushing & Replacement at Home',
    description: 'Gentle aseptic urinary catheterization, bladder wash, or nasogastric Ryles tube replacement under physician orders.',
    priceInr: 549,
    durationMinutes: 45,
    packageTag: 'Uro & Enteral Nursing',
    sampleOrPrep: 'Sterile silicone Foley / Ryles kit + pH aspirate check',
    turnaroundOrCourse: '45-min procedure · Scheduled sterile replacement',
    highlights: ['Sterile silicone Foley options', 'Caregiver hygiene briefing', 'Follow-up sign screening'],
    biomarkersOrScope: [
      'Sterile Foley insertion/removal with closed drainage bag setup',
      'Ryles tube placement confirmation via auscultation & pH check',
      'Family coaching on tube hygiene and when to contact a doctor',
    ],
    wellnessBenefits: [
      'Supports timely sterile tube replacement and hygiene at home',
      'Provides caregiver coaching for safe enteral feeding routines',
    ],
    doshaOrFocus: 'Sterile Tube & Enteral Safety',
    idealFor: 'Bedridden seniors, post-urology discharge, or stroke patients on tube feeds.',
  },
  {
    id: 'nurse-injection-neb',
    category: 'nursing-care',
    serviceId: 'nursing-care',
    name: 'Injection (IM / SC), Insulin & Nebulization Nursing',
    subtitle: 'Quick Home Medication Administration & Respiratory Support',
    description: 'Safe intramuscular/subcutaneous injections, insulin pen titration teaching, and portable ultrasonic nebulization.',
    priceInr: 249,
    durationMinutes: 25,
    packageTag: 'Acute Dose Nursing',
    sampleOrPrep: 'Valid prescription · Single-use auto-disable syringes & sharps box',
    turnaroundOrCourse: '25-min visit + 15-min post-dose observation',
    highlights: ['Single-use auto-disable syringe', 'Post-dose 15-min vitals watch', 'Rx verified'],
    biomarkersOrScope: [
      '5-Rights prescription verification prior to administration',
      'Deltoid/gluteal IM or abdominal SC site rotation',
      'Pre- and post-nebulization SpO2 and peak-flow breath assessment',
    ],
    wellnessBenefits: [
      'Eliminates missed injections and ensures safe post-dose allergic monitoring at home',
    ],
    doshaOrFocus: 'Safe Medication Delivery',
    idealFor: 'Prescribed IM/SC injections, anticoagulants (LMWH), B12 shots, or acute asthma nebulization.',
  },

  // 3A. Panchakarma Therapies for Daily Wellness (With Comprehensive Wellness Benefits Guide)
  {
    id: 'pk-wellness-abhyanga',
    category: 'panchakarma-wellness',
    serviceId: 'panchakarma',
    name: 'Abhyanga & Bashpa Swedana (Full-Body Wellness)',
    subtitle: 'Warm Herbal Oil Synchronization + Portable Herbal Steam',
    description: 'Classical synchronized full-body warm medicated taila oleation (Purvakarma) followed by gentle herbal steam to open srotas channels and melt stiffness.',
    priceInr: 799,
    durationMinutes: 60,
    doctorRecommended: false,
    packageTag: 'Daily Wellness · Vata Relief',
    sampleOrPrep: 'Therapist brings warm Dhanwantharam/Bala taila, disposable sheets & portable steam tent',
    turnaroundOrCourse: '60-min session · Weekly or 3-day rejuvenative reset',
    highlights: ['Dosha-balanced warm taila', 'Portable herbal steam tent', 'Deep muscle fatigue relief'],
    biomarkersOrScope: [
      'Purvakarma: Constitutional check & skin-temperature oil calibration (39–41 °C)',
      'Pradhankarma: 45-min rhythmic 7-posture synchronized herbal oil Abhyanga',
      'Paschatkarma: 12-min Bashpa Swedana head-out steam + warm water rest guidance',
    ],
    wellnessBenefits: [
      'Traditional warm oil massage practiced to ease everyday muscular stiffness',
      'Encourages body relaxation and warm skin nourishment',
      'Supports comfortable rest at the end of a tiring week',
    ],
    doshaOrFocus: 'Vata Comfort · Relaxation & Body Ease',
    idealFor: 'Desk professionals, travelers, and seniors seeking traditional relaxation massage.',
  },
  {
    id: 'pk-wellness-shirodhara',
    category: 'panchakarma-wellness',
    serviceId: 'panchakarma',
    name: 'Shirodhara Calm & Evening Wind-Down Therapy',
    subtitle: 'Continuous Warm Forehead Stream (Taila / Takra Dhara)',
    description: 'Rhythmic uninterrupted stream of warm Brahmi/Ksheerabala oil or medicated buttermilk across the forehead as a traditional Ayurvedic relaxation practice.',
    priceInr: 999,
    durationMinutes: 50,
    doctorRecommended: false,
    packageTag: 'Daily Wellness · Evening Calm',
    sampleOrPrep: 'Portable copper dhara vessel, eye-protecting cotton pads & herbal warm medium',
    turnaroundOrCourse: '50-min session · Traditional 3, 5, or 7 session wellness routine',
    highlights: ['Portable copper dhara vessel', 'Evening relaxation support', 'Unhurried wind-down routine'],
    biomarkersOrScope: [
      'Purvakarma: Gentle neck-shoulder relaxation massage & sterile eye shield placement',
      'Pradhankarma: 35-min continuous pendulum forehead dhara stream',
      'Paschatkarma: Crown marma sealing (Talam) & 15-min quiet rest',
    ],
    wellnessBenefits: [
      'Traditionally practiced in Ayurveda to encourage mental calm and evening relaxation',
      'Warm forehead oil stream designed to support restful wind-down routines',
      'Helps ease scalp tightness and everyday screen fatigue (supportive wellness only; consult a doctor for medical sleep disorders)',
    ],
    doshaOrFocus: 'Prana Vata & Sadhaka Pitta · Calm & Rest Routine',
    idealFor: 'Everyday burnout, screen fatigue, and relaxation seekers (avoid during acute cold/sinusitis).',
  },
  {
    id: 'pk-wellness-udvartana',
    category: 'panchakarma-wellness',
    serviceId: 'panchakarma',
    name: 'Udvartana Herbal Exfoliation & Wellness Massage',
    subtitle: 'Upward Triphala & Kolakulathadi Powder Exfoliation',
    description: 'Traditional invigorating upward herbal powder massage practiced in Ayurveda for gentle exfoliation and refreshed vitality.',
    priceInr: 849,
    durationMinutes: 55,
    doctorRecommended: false,
    packageTag: 'Daily Wellness · Herbal Exfoliation',
    sampleOrPrep: 'Micronized Triphala, Musta & Kolakulathadi herbal choorna + drop-sheet setup',
    turnaroundOrCourse: '55-min session · Ideal as 5-session wellness course',
    highlights: ['Traditional Kapha balance', 'Natural skin exfoliation', 'Refreshing body care'],
    biomarkersOrScope: [
      'Purvakarma: Dry thermal assessment & warm herbal paste/powder blending',
      'Pradhankarma: Upward friction strokes using warm herbal powder',
      'Paschatkarma: Warm herbal sponge & light herbal tea guidance',
    ],
    wellnessBenefits: [
      'Exfoliates dry skin layers and leaves the body feeling light and refreshed',
      'Supports everyday vitality alongside balanced nutrition and movement',
    ],
    doshaOrFocus: 'Kapha Balance · Skin Exfoliation & Refreshment',
    idealFor: 'Sedentary fatigue, dull skin, and traditional Ayurvedic body care.',
  },
  {
    id: 'pk-wellness-padabhyanga',
    category: 'panchakarma-wellness',
    serviceId: 'panchakarma',
    name: 'Padabhyanga & Foot Marma Relaxation',
    subtitle: 'Targeted Kansa & Warm Herbal Ghee Foot Therapy',
    description: 'Gentle stimulation of foot and calf marma points using warm ghee/taila and a Kansa bronze wand for tired legs and peaceful rest.',
    priceInr: 599,
    durationMinutes: 40,
    doctorRecommended: false,
    packageTag: 'Daily Wellness · Rest & Foot Care',
    sampleOrPrep: 'Warm Shatadhauta Ghrita / Bala taila + sterilized Kansa bronze wand',
    turnaroundOrCourse: '40-min evening session · Zero downtime',
    highlights: ['Marma point massage', 'Foot & calf relaxation', 'Zero downtime'],
    biomarkersOrScope: [
      'Purvakarma: Warm herbal salt foot soak & calf cleansing',
      'Pradhankarma: Foot marma pressure & Kansa wand soothing strokes',
      'Paschatkarma: Warm cotton towel wrap to retain warmth',
    ],
    wellnessBenefits: [
      'Eases tired feet and calf tightness after long standing or walking',
      'Gentle relaxation routine (light soothing touch only for diabetic feet)',
    ],
    doshaOrFocus: 'Feet Comfort & Evening Relaxation',
    idealFor: 'Long-standing fatigue and gentle evening relaxation.',
  },

  // 3B. Special Panchakarma Therapies Recommended by Ayurveda Doctor
  {
    id: 'pk-special-kati-janu-basti',
    category: 'panchakarma-special',
    serviceId: 'panchakarma',
    name: 'Kati / Janu / Greeva Basti (Doctor-Recommended)',
    subtitle: 'Localized Warm Herbal Oil Retention Pool · BAMS Rx',
    description: 'Black-gram dough ring retains warm Dhanwantharam or Mahanarayana oil over the lower back (Kati), knee (Janu), or neck (Greeva) under BAMS guidance.',
    priceInr: 899,
    durationMinutes: 50,
    doctorRecommended: true,
    recommendedDiscipline: 'ayurveda',
    packageTag: 'Special Rx · Joint & Spine Comfort',
    sampleOrPrep: 'BAMS prescription sets oil choice · Fresh Urad dough ring & thermometer-checked oil',
    turnaroundOrCourse: '50-min session · Supervised 7-day BAMS course',
    highlights: ['Ayurveda Doctor Rx protocol', 'Warm localized oil care', 'Thermal oil calibration'],
    biomarkersOrScope: [
      'Purvakarma: BAMS pain mapping & dough bridge molding',
      'Pradhankarma: 30-min continuous warm oil pooling maintained at 40–42 °C',
      'Paschatkarma: Gentle localized Abhyanga + herbal leaf fomentation',
    ],
    wellnessBenefits: [
      'Traditional localized warm oil retention practiced under BAMS guidance for back, neck, or knee comfort',
      'Supports everyday joint flexibility alongside your doctor’s care plan',
    ],
    doshaOrFocus: 'Sandhigata Vata · Lumbar, Cervical & Knee Support',
    idealFor: 'Back, neck, or knee stiffness evaluated by a registered BAMS physician.',
  },
  {
    id: 'pk-special-nasya',
    category: 'panchakarma-special',
    serviceId: 'panchakarma',
    name: 'Clinical Nasya Karma (Doctor-Recommended)',
    subtitle: 'Nasal Herbal Drops & Facial Steam · BAMS Rx',
    description: 'BAMS-dosed nasal instillation of Anu Taila or Shadbindu Taila preceded by facial Abhyanga and gentle sinus steam.',
    priceInr: 649,
    durationMinutes: 40,
    doctorRecommended: true,
    recommendedDiscipline: 'ayurveda',
    packageTag: 'Special Rx · Sinus Comfort',
    sampleOrPrep: 'BAMS sets drop strength (Pratimarsha/Marsha) · Warm facial herbal oil',
    turnaroundOrCourse: '40-min session · Morning sessions as prescribed',
    highlights: ['Dosage set by BAMS/MD doctor', 'Gentle facial steam', 'BAMS-screened protocol'],
    biomarkersOrScope: [
      'Purvakarma: Mukha Abhyanga (facial & sinus massage) + mild Nadi Swedana steam',
      'Pradhankarma: BAMS-prescribed lukewarm taila nasal drops in head-tilt posture',
      'Paschatkarma: Warm saline gargle clearance (Kavala)',
    ],
    wellnessBenefits: [
      'Traditional nasal oil care practiced under BAMS evaluation to soothe sinus comfort and head ease',
      'Always screened by a registered Ayurveda physician prior to administration',
    ],
    doshaOrFocus: 'Sinus & Facial Comfort (BAMS Supervised)',
    idealFor: 'Seasonal sinus discomfort when screened and prescribed by a BAMS physician.',
  },
  {
    id: 'pk-special-matra-basti',
    category: 'panchakarma-special',
    serviceId: 'panchakarma',
    name: 'Matra / Anuvasana Basti (Doctor-Recommended)',
    subtitle: 'Therapeutic Medicated Enema · BAMS Supervised',
    description: 'Low-volume Vata-pacifying medicated oil basti (60–75 ml) performed strictly under BAMS physician evaluation and supervision.',
    priceInr: 1099,
    durationMinutes: 45,
    doctorRecommended: true,
    recommendedDiscipline: 'ayurveda',
    packageTag: 'Special Rx · BAMS Supervised',
    sampleOrPrep: 'Mandatory BAMS video/home consult first · Sterile single-use basti catheter',
    turnaroundOrCourse: '45-min clinical session · Timing set by BAMS physician',
    highlights: ['Mandatory BAMS assessment first', 'Sterile single-use kit', 'Post-basti diet plan'],
    biomarkersOrScope: [
      'Purvakarma: Lower abdominal & sacral Abhyanga + gentle local steam',
      'Pradhankarma: Sterile warm medicated oil Matra Basti administration',
      'Paschatkarma: Left-lateral rest + BAMS Samsarjana warm diet chart',
    ],
    wellnessBenefits: [
      'Traditional BAMS-supervised oil therapy practiced for digestive comfort and Vata balance',
      'Paired with personalized warm meal guidance from your Ayurveda physician',
    ],
    doshaOrFocus: 'Apana Vata · BAMS-Supervised Digestive Comfort',
    idealFor: 'Patients advised Matra Basti following an in-person or video BAMS assessment.',
  },
  {
    id: 'pk-special-elakizhi-navara',
    category: 'panchakarma-special',
    serviceId: 'panchakarma',
    name: 'Elakizhi & Navarakizhi Bolus (Doctor-Recommended)',
    subtitle: 'Warm Herbal Leaf & Medicated Rice Poultice · BAMS Rx',
    description: 'Warm medicinal leaf bundles (Patra Pinda Sweda) or Bala-milk Shashtika rice boluses applied rhythmically under BAMS guidance.',
    priceInr: 1149,
    durationMinutes: 60,
    doctorRecommended: true,
    recommendedDiscipline: 'ayurveda',
    packageTag: 'Special Rx · Herbal Bolus Care',
    sampleOrPrep: 'Fresh Eranda/Nirgundi leaves or Shashtika Shali rice prepared pre-visit',
    turnaroundOrCourse: '60-min session · 7 to 14 day BAMS-guided wellness plan',
    highlights: ['Freshly prepared herbal pottali', 'Gentle warm bolus comfort', 'Doctor-monitored course'],
    biomarkersOrScope: [
      'Purvakarma: Custom herbal bolus preparation & whole-body oil priming',
      'Pradhankarma: Synchronized warm pottali rhythmic tapping & gliding (Swedana)',
      'Paschatkarma: Herbal paste wipe-down + gentle rest without cold draft',
    ],
    wellnessBenefits: [
      'Traditional warm herbal bolus therapy practiced under BAMS supervision to ease joint stiffness and support comfort',
      'Supports relaxed muscle suppleness alongside physician-directed rehabilitation',
    ],
    doshaOrFocus: 'Joint & Muscular Comfort (BAMS Rx)',
    idealFor: 'Shoulder or joint stiffness assessed by a BAMS physician.',
  },

  // 4. Types of Physiotherapists Required (Speech, Neuro, Ortho, Sports, Cardio, Pediatric, Geriatric)
  {
    id: 'physio-speech-swallow',
    category: 'physiotherapy-types',
    serviceId: 'physiotherapy',
    name: 'Speech & Swallowing Therapist (SLP Rehab)',
    subtitle: 'Post-Stroke Aphasia, Voice & Dysphagia Therapy',
    description: 'Home speech-language and oromotor rehabilitation for speech clarity, vocal strain, and safe swallowing practice.',
    priceInr: 549,
    durationMinutes: 50,
    packageTag: 'Speech & Swallow Rehab',
    sampleOrPrep: 'Calm seated environment + caregiver present for home drill coaching',
    turnaroundOrCourse: '50-min session · Structured weekly speech practice track',
    highlights: ['Aphasia & articulation drills', 'Swallowing safety training', 'Caregiver home exercise chart'],
    biomarkersOrScope: ['Dysarthria & aphasia word-retrieval therapy', 'Effortful swallow coaching', 'Oral-facial tongue & lip resistance drills'],
    wellnessBenefits: ['Supports spoken communication confidence and safer mealtime swallowing habits alongside medical follow-up'],
    doshaOrFocus: 'Speech Fluency & Swallowing Practice',
    idealFor: 'Post-stroke speech practice, Parkinson’s voice drills, or physician-referred swallow coaching.',
  },
  {
    id: 'physio-neuro-rehab',
    category: 'physiotherapy-types',
    serviceId: 'physiotherapy',
    name: 'Neurological Physiotherapist',
    subtitle: 'Stroke Recovery, Parkinson’s & Balance Training',
    description: 'Guided gait training, balance exercises, facial rehab drills, and spasticity stretching at home.',
    priceInr: 599,
    durationMinutes: 55,
    packageTag: 'Neuro Rehabilitation',
    sampleOrPrep: 'Gait belt, mirror-therapy kit & balance mat carried by MPT Neuro physio',
    turnaroundOrCourse: '55-min functional neuro-rehab session',
    highlights: ['Hemiplegia & gait training', 'Parkinson’s cueing drills', 'Functional transfer safety'],
    biomarkersOrScope: ['PNF neuro-muscular facilitation', 'Sit-to-stand & walker gait practice', 'Gentle stretching & facial PNF'],
    wellnessBenefits: ['Supports safer walking confidence and daily mobility practice after neurological recovery'],
    doshaOrFocus: 'Balance & Functional Mobility',
    idealFor: 'Post-stroke mobility practice, Parkinson’s gait cueing, or Bell’s palsy exercises.',
  },
  {
    id: 'physio-ortho-joint',
    category: 'physiotherapy-types',
    serviceId: 'physiotherapy',
    name: 'Orthopedic & Post-Surgery Physiotherapist',
    subtitle: 'Knee/Hip Replacement, ACL & Frozen Shoulder',
    description: 'Progressive range-of-motion mobilization, patellar gliding, and portable TENS/ultrasound comfort care after surgery or fracture.',
    priceInr: 499,
    durationMinutes: 50,
    packageTag: 'Post-Op & Orthopedic',
    sampleOrPrep: 'Portable TENS/IFT, therapeutic ultrasound & goniometer ROM tracking',
    turnaroundOrCourse: '50-min progressive joint mobilization session',
    highlights: ['TKR / THR mobilization', 'Portable TENS & ultrasound', 'Guided ROM progression'],
    biomarkersOrScope: ['Knee flexion degree measurement (goniometer)', 'Patellar & capsular mobilization', 'Quadriceps activation & staircase training'],
    wellnessBenefits: ['Supports steady post-surgery joint bending and strength recovery in coordination with your orthopedist'],
    doshaOrFocus: 'Joint Range-of-Motion & Strength',
    idealFor: 'Post-TKR/THR surgery, ACL recovery, frozen shoulder, and post-cast stiffness.',
  },
  {
    id: 'physio-sports-spine',
    category: 'physiotherapy-types',
    serviceId: 'physiotherapy',
    name: 'Sports Injury & Spine Physiotherapist',
    subtitle: 'Sciatica, Posture, Rotator Cuff & Taping',
    description: 'Guided spinal exercises, myofascial release, and kinesio-taping for active musculoskeletal recovery.',
    priceInr: 549,
    durationMinutes: 50,
    packageTag: 'Spine & Sports Rehab',
    sampleOrPrep: 'Kinesio-tape & myofascial release tools included',
    turnaroundOrCourse: '50-min manual therapy + ergonomic load plan',
    highlights: ['Lumbar & cervical mobility', 'Kinesio-taping included', 'Ergonomic posture plan'],
    biomarkersOrScope: ['Directional preference assessment', 'Myofascial trigger release', 'Core stabilization drills'],
    wellnessBenefits: ['Helps ease mechanical back or neck discomfort and supports safer return-to-activity habits'],
    doshaOrFocus: 'Spinal Mobility & Muscular Support',
    idealFor: 'Mechanical back/neck strain, tech-neck, tennis elbow, or sprain recovery.',
  },
  {
    id: 'physio-cardio-chest',
    category: 'physiotherapy-types',
    serviceId: 'physiotherapy',
    name: 'Cardio-Pulmonary & Chest Physiotherapist',
    subtitle: 'Airway Clearance & Graded Lung Endurance',
    description: 'Postural drainage, incentive spirometry coaching, and graded endurance pacing with SpO2 tracking under physician clearance.',
    priceInr: 529,
    durationMinutes: 45,
    packageTag: 'Cardio-Respiratory Rehab',
    sampleOrPrep: 'Pulse oximeter & chest percussion protocol',
    turnaroundOrCourse: '45-min airway clearance & breath pacing session',
    highlights: ['Chest percussion & drainage', 'Breathing muscle training', 'Continuous SpO2 watch'],
    biomarkersOrScope: ['Active Cycle of Breathing Techniques (ACBT)', 'Postural mucus drainage', 'Diaphragmatic & pursed-lip endurance pacing'],
    wellnessBenefits: ['Supports airway mucus clearance and gentle breathing endurance alongside your doctor’s care plan'],
    doshaOrFocus: 'Airway Clearance & Breath Pacing',
    idealFor: 'Physician-referred COPD/bronchiectasis chest physiotherapy or post-recovery breath pacing.',
  },
  {
    id: 'physio-pediatric',
    category: 'physiotherapy-types',
    serviceId: 'physiotherapy',
    name: 'Pediatric & Developmental Physiotherapist',
    subtitle: 'Motor Milestones, Torticollis & Cerebral Palsy',
    description: 'Play-based pediatric neuro-developmental therapy (NDT) supporting sitting, crawling, posture, and gait.',
    priceInr: 549,
    durationMinutes: 50,
    packageTag: 'Pediatric Rehab',
    sampleOrPrep: 'Child-safe therapy mats & sensory play props',
    turnaroundOrCourse: '50-min play-led therapy + parent home guide',
    highlights: ['Child-friendly NDT drills', 'Parent home-handling guide', 'Milestone tracking'],
    biomarkersOrScope: ['Gross motor milestone assessment', 'Torticollis & posture exercises', 'Sensory-motor balance play'],
    wellnessBenefits: ['Supports motor development practice and coaches parents on safe daily positioning'],
    doshaOrFocus: 'Childhood Motor Milestones',
    idealFor: 'Pediatric motor milestone support, torticollis, or physician-referred developmental care.',
  },
  {
    id: 'physio-geriatric-pelvic',
    category: 'physiotherapy-types',
    serviceId: 'physiotherapy',
    name: 'Geriatric Balance & Pelvic Floor Physio',
    subtitle: 'Senior Mobility, Balance & Core Rehab',
    description: 'Dedicated elderly strength/walker training, clinician-screened balance drills, and gentle post-partum pelvic floor conditioning.',
    priceInr: 479,
    durationMinutes: 45,
    packageTag: 'Geriatric & Pelvic Rehab',
    sampleOrPrep: 'Home fall-hazard walkthrough + mobility/core assessment',
    turnaroundOrCourse: '45-min gentle home mobility session',
    highlights: ['Home safety walkthrough', 'Balance & gait drills', 'Gentle core & pelvic strength'],
    biomarkersOrScope: ['Timed Up & Go (TUG) mobility check', 'Supervised vestibular balance drills', 'Diaphragmatic pelvic floor coordination'],
    wellnessBenefits: ['Supports safer senior home balance, confident walking, and gentle core strength over time'],
    doshaOrFocus: 'Senior Balance & Core Support',
    idealFor: 'Seniors working on steadiness, or women in post-partum core conditioning.',
  },
  // 5. Psychology Therapies (RCI Clinical & Counseling Psychology — Home & Video)
  {
    id: 'psych-cbt-anxiety',
    category: 'psychology-therapies',
    serviceId: 'psychology-therapy',
    name: 'CBT for Anxiety, Stress & Panic Relief',
    subtitle: 'Cognitive Behavioral Therapy · RCI Licensed Psychologist',
    description: 'Structured 50-minute evidence-based CBT session addressing health anxiety, panic loops, work burnout, and somatic tension.',
    priceInr: 699,
    durationMinutes: 50,
    recommendedDiscipline: 'psychology',
    packageTag: 'CBT Counseling',
    sampleOrPrep: 'Confidential session at home or encrypted 1:1 video room',
    turnaroundOrCourse: '50-min CBT session + personalized thought & grounding journal',
    highlights: ['Evidence-based CBT drills', 'Panic & stress regulation', 'Confidential care notes'],
    biomarkersOrScope: [
      'Thought-loop & worry trigger mapping',
      'Vagal breathing & progressive muscle grounding',
      'Weekly actionable mood & sleep hygiene exercises',
    ],
    wellnessBenefits: [
      'Supports calmer daily nervous-system regulation and practical coping strategies for stress and anxiety',
    ],
    doshaOrFocus: 'Emotional Resilience & Nervous Calm',
    idealFor: 'Working adults, students, and patients experiencing stress, panic episodes, or overwhelm.',
  },
  {
    id: 'psych-sleep-insomnia',
    category: 'psychology-therapies',
    serviceId: 'psychology-therapy',
    name: 'Sleep & Insomnia Recovery Therapy (CBT-I)',
    subtitle: 'Circadian Reset & Restorative Sleep Protocol',
    description: 'Non-habit-forming Cognitive Behavioral Therapy for Insomnia (CBT-I) resetting circadian rhythm, sleep onset, and nighttime worry.',
    priceInr: 649,
    durationMinutes: 50,
    recommendedDiscipline: 'psychology',
    packageTag: 'Sleep Therapy',
    sampleOrPrep: '7-day sleep diary template shared before follow-up',
    turnaroundOrCourse: '50-min CBT-I consult + stimulus-control wind-down routine',
    highlights: ['Drug-free CBT-I method', 'Circadian rhythm tuning', 'Evening wind-down plan'],
    biomarkersOrScope: [
      'Sleep latency & waking-pattern evaluation',
      'Stimulus control & bedtime cognitive reframing',
      'Caffeine, screen, and evening light hygiene schedule',
    ],
    wellnessBenefits: [
      'Helps rebuild consistent sleep continuity and calmer bedtime routines alongside medical advice',
    ],
    doshaOrFocus: 'Restorative Sleep Architecture',
    idealFor: 'Insomnia, fragmented nighttime sleep, shift-work fatigue, or recovery-related restlessness.',
  },
  {
    id: 'psych-illness-recovery',
    category: 'psychology-therapies',
    serviceId: 'psychology-therapy',
    name: 'Post-Illness & Chronic Pain Emotional Recovery',
    subtitle: 'Medical Trauma, Post-Op Confidence & Acceptance Therapy',
    description: 'Compassionate behavioral psychology supporting patients recovering from prolonged illness, surgery, cardiac events, or chronic pain.',
    priceInr: 749,
    durationMinutes: 55,
    recommendedDiscipline: 'psychology',
    packageTag: 'Medical Recovery Support',
    sampleOrPrep: 'Coordinates safely alongside your physician or physiotherapist',
    turnaroundOrCourse: '55-min ACT / CBT recovery session + confidence pacing roadmap',
    highlights: ['Post-hospital mood support', 'Chronic pain pacing mindset', 'Doctor-coordinated'],
    biomarkersOrScope: [
      'Acceptance & Commitment Therapy (ACT) for recovery pacing',
      'Overcoming fear of movement or symptom relapse',
      'Building realistic weekly milestones after illness',
    ],
    wellnessBenefits: [
      'Supports emotional steadiness, adherence to rehab, and renewed confidence during physical recovery',
    ],
    doshaOrFocus: 'Mind-Body Healing Confidence',
    idealFor: 'Post-surgery patients, chronic illness recovery, post-viral fatigue, or long rehab journeys.',
  },
  {
    id: 'psych-family-caregiver',
    category: 'psychology-therapies',
    serviceId: 'psychology-therapy',
    name: 'Family & Caregiver Burnout Counseling',
    subtitle: 'Elderly Caregiver Support & Adolescent Wellbeing',
    description: 'Guided family systems and caregiver resilience counseling for relatives managing chronic elder care or emotional transitions.',
    priceInr: 799,
    durationMinutes: 60,
    recommendedDiscipline: 'psychology',
    packageTag: 'Family & Caregiver',
    sampleOrPrep: 'Individual or joint 2-member home / video counseling',
    turnaroundOrCourse: '60-min family communication & burnout recovery plan',
    highlights: ['Caregiver stress relief', 'Compassionate boundaries', 'Family coping toolkit'],
    biomarkersOrScope: [
      'Caregiver fatigue & compassion-exhaustion screening',
      'Practical shared-care scheduling & communication drills',
      'Teen & young-adult emotional grounding techniques',
    ],
    wellnessBenefits: [
      'Helps family caregivers sustain calm energy and healthier emotional balance at home',
    ],
    doshaOrFocus: 'Caregiver Resilience & Harmony',
    idealFor: 'Family caregivers, senior care households, and parents seeking supportive guidance.',
  },
];

export function getDoctorQualificationCharges(
  discipline: ClinicianDiscipline,
  qualificationLevel?: QualificationLevel,
): { homeVisitFeeInr?: number; videoRatePerMinInr?: number; tierLabel: string } {
  if (!isMedicalDoctorDiscipline(discipline)) {
    return { tierLabel: 'Allied Care Specialist' };
  }
  const isPostGrad = qualificationLevel === 'postgraduate';
  switch (discipline) {
    case 'allopathic':
      return isPostGrad
        ? { homeVisitFeeInr: 799, videoRatePerMinInr: 25, tierLabel: 'Post-Graduate (MD / MS / DNB)' }
        : { homeVisitFeeInr: 499, videoRatePerMinInr: 16, tierLabel: 'Graduate (MBBS)' };
    case 'pediatrician':
      return isPostGrad
        ? { homeVisitFeeInr: 799, videoRatePerMinInr: 25, tierLabel: 'Post-Graduate (MD Pediatrics / DCH)' }
        : { homeVisitFeeInr: 549, videoRatePerMinInr: 18, tierLabel: 'Graduate (MBBS · Child Care)' };
    case 'gynecology':
      return isPostGrad
        ? { homeVisitFeeInr: 849, videoRatePerMinInr: 26, tierLabel: 'Post-Graduate (MD / MS OB-GYN)' }
        : { homeVisitFeeInr: 599, videoRatePerMinInr: 19, tierLabel: 'Graduate (MBBS, DGO · Women\'s Health)' };
    case 'ayurveda':
      return isPostGrad
        ? { homeVisitFeeInr: 699, videoRatePerMinInr: 20, tierLabel: 'Post-Graduate (MD Ayurveda)' }
        : { homeVisitFeeInr: 449, videoRatePerMinInr: 14, tierLabel: 'Graduate (BAMS)' };
    case 'homeopathy':
      return isPostGrad
        ? { homeVisitFeeInr: 599, videoRatePerMinInr: 18, tierLabel: 'Post-Graduate (MD Homeopathy)' }
        : { homeVisitFeeInr: 399, videoRatePerMinInr: 12, tierLabel: 'Graduate (BHMS)' };
    case 'dental':
      return isPostGrad
        ? { homeVisitFeeInr: 649, videoRatePerMinInr: 20, tierLabel: 'Post-Graduate (MDS)' }
        : { homeVisitFeeInr: 449, videoRatePerMinInr: 15, tierLabel: 'Graduate (BDS)' };
    case 'psychology':
      return isPostGrad
        ? { homeVisitFeeInr: 799, videoRatePerMinInr: 20, tierLabel: 'Clinical Psychologist (M.Phil RCI)' }
        : { homeVisitFeeInr: 599, videoRatePerMinInr: 15, tierLabel: 'Counseling Psychologist (M.Sc)' };
    default:
      return isPostGrad
        ? { homeVisitFeeInr: 699, videoRatePerMinInr: 22, tierLabel: 'Post-Graduate Doctor' }
        : { homeVisitFeeInr: 499, videoRatePerMinInr: 16, tierLabel: 'Graduate Doctor' };
  }
}

export function resolveProcedurePricing(
  procedureId: string | undefined,
  _isSubscriber: boolean,
): { procedure: DetailedFacilityItem | null; basePriceInr: number | null } {
  if (!procedureId) return { procedure: null, basePriceInr: null };
  const proc = DETAILED_FACILITIES_CATALOG.find((item) => item.id === procedureId) || null;
  if (!proc) return { procedure: null, basePriceInr: null };
  // ₹49 Care Pass is strictly a monthly platform access subscription—never a service discount.
  return { procedure: proc, basePriceInr: proc.priceInr };
}

export const NURSING_CARE_PLANS: NursingCarePlanOption[] = [
  {
    id: 'one-time',
    label: 'One-Time Nursing Visit',
    shortLabel: 'One-Time Visit',
    durationHoursLabel: 'Single Visit (Up to 60 min)',
    durationHours: 1,
    priceInr: 399,
    summary: 'Single home visit for IV drip, injection, sterile dressing, catheter care, or vitals review.',
  },
  {
    id: 'full-care-12h',
    label: 'Full Care · 12 Hrs Shift',
    shortLabel: 'Full Care (12 Hrs)',
    durationHoursLabel: '12 Hours (Day / Night Shift)',
    durationHours: 12,
    priceInr: 1499,
    summary: 'Continuous 12-hour bedside nursing with medication schedule, vitals charting, and assisted hygiene.',
  },
  {
    id: 'full-care-24h',
    label: 'Full Care · 24 Hrs Continuous',
    shortLabel: 'Full Care (24 Hrs)',
    durationHoursLabel: '24 Hours (Round-the-Clock)',
    durationHours: 24,
    priceInr: 2699,
    summary: 'Complete 24-hour bedside nursing coverage across coordinated 12h clinical shifts.',
  },
];

export function resolveNursingCareCharge(
  planInput: NursingCareDuration | string | undefined,
  procedurePriceInr?: number | null,
): { plan: NursingCarePlanOption; priceInr: number } {
  const normalizedId: NursingCareDuration =
    planInput === 'full-care-12h' || planInput === 'full-care-24h' ? planInput : 'one-time';
  const plan =
    NURSING_CARE_PLANS.find((p) => p.id === normalizedId) || NURSING_CARE_PLANS[0];
  const priceInr =
    normalizedId === 'one-time' && typeof procedurePriceInr === 'number'
      ? procedurePriceInr
      : plan.priceInr;
  return { plan, priceInr };
}

export const THERAPY_PACKAGE_ELIGIBLE_SERVICES: ServiceCategoryId[] = [
  'physiotherapy',
  'nursing-care',
  'panchakarma',
];

export function resolveTherapyPackageBundle(
  serviceId: ServiceCategoryId,
  rawPackageDays: unknown,
): { packageDays: TherapyPackageDays; bundleDiscountPct: number; packageLabel: string } {
  const num = Number(rawPackageDays);
  if (!THERAPY_PACKAGE_ELIGIBLE_SERVICES.includes(serviceId) || (num !== 5 && num !== 10)) {
    return { packageDays: 1, bundleDiscountPct: 0, packageLabel: 'Single Session' };
  }
  if (num === 10) {
    return {
      packageDays: 10,
      bundleDiscountPct: 12,
      packageLabel: '10-Day Recovery Bundle (12% Saved)',
    };
  }
  return {
    packageDays: 5,
    bundleDiscountPct: 8,
    packageLabel: '5-Day Rehab Bundle (8% Saved)',
  };
}

export function createTherapyPackageTracker(params: {
  packageDays: 5 | 10;
  bundleDiscountPct: number;
  packageLabel: string;
  perSessionPriceInr: number;
  bundleSavingsInr: number;
  startAtIso: string;
  slotLabel?: string;
  completedCount?: number;
  completedByName?: string;
  sampleNotes?: string[];
}): TherapyPackageTracker {
  const startMs = new Date(params.startAtIso).getTime();
  const baseMs = Number.isNaN(startMs) ? Date.now() : startMs;
  const completedCount = Math.max(0, Math.min(params.packageDays, params.completedCount || 0));
  const nowIso = new Date().toISOString();
  const sessions: TherapyPackageSession[] = [];

  for (let i = 1; i <= params.packageDays; i += 1) {
    const dayDate = new Date(baseMs + (i - 1) * 24 * 60 * 60 * 1000);
    const dateStr = dayDate.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });
    const isDone = i <= completedCount;
    const doneAt = isDone
      ? new Date(baseMs + (i - 1) * 24 * 60 * 60 * 1000 + 45 * 60 * 1000).toISOString()
      : null;
    sessions.push({
      sessionNumber: i,
      dayLabel: `Day ${i}`,
      scheduledDateLabel: params.slotLabel ? `${dateStr} · ${params.slotLabel}` : dateStr,
      status: isDone ? 'completed' : 'pending',
      completedAt: doneAt,
      completedByName: isDone ? params.completedByName : undefined,
      patientAcknowledgedAt: isDone && i === 1 ? doneAt : null,
      clinicianNotes: isDone ? params.sampleNotes?.[i - 1] : undefined,
    });
  }

  return {
    packageDays: params.packageDays,
    packageLabel: params.packageLabel,
    totalSessions: params.packageDays,
    completedSessions: completedCount,
    bundleDiscountPct: params.bundleDiscountPct,
    perSessionPriceInr: Number(params.perSessionPriceInr.toFixed(2)),
    bundleSavingsInr: Number(params.bundleSavingsInr.toFixed(2)),
    sessions,
    updatedAt: nowIso,
  };
}

export const CARE_FACILITIES_CATALOG: CareFacilityAddon[] = [
  {
    id: 'express-dispatch',
    label: 'Express Priority Dispatch (<20 min)',
    description: 'Priority nearest-hub clinician dispatch with live GPS corridor routing.',
    priceInr: 79,
  },
  {
    id: 'portable-diagnostics',
    label: 'Portable ECG, Nebulizer & SpO2 Kit',
    description: 'Clinician carries calibrated 12-lead ECG, nebulizer, and digital vitals kit.',
    priceInr: 99,
  },
  {
    id: 'starter-med-pack',
    label: '48-Hr Starter Rx & Sterile Dressing Pack',
    description: 'Immediate starter oral/topical medication or sterile wound-care consumables.',
    priceInr: 69,
    includedServiceIds: ['doctor-visit', 'nursing-care'],
  },
  {
    id: 'cold-chain-addon',
    label: 'On-Spot Fasting Lab Sample Collection',
    description: 'Barcoded venous draw in 2–8 °C cold-chain carrier during any home visit.',
    priceInr: 129,
    includedServiceIds: ['lab-test'],
  },
  {
    id: 'followup-video',
    label: 'Post-Visit 3-Min HD Video Review',
    description: 'Scheduled next-day video follow-up with the same clinician on recovery progress.',
    priceInr: 49,
  },
];

export function computeFacilitiesFee(
  serviceId: ServiceCategoryId,
  facilityIds: string[] = [],
): { validIds: string[]; feeInr: number } {
  const uniqueIds = Array.from(new Set(facilityIds));
  const validIds: string[] = [];
  let feeInr = 0;
  for (const id of uniqueIds) {
    const addon = CARE_FACILITIES_CATALOG.find((f) => f.id === id);
    if (!addon) continue;
    validIds.push(addon.id);
    if (!addon.includedServiceIds?.includes(serviceId)) {
      feeInr += addon.priceInr;
    }
  }
  return { validIds, feeInr: Number(feeInr.toFixed(2)) };
}

export const LEGAL_POLICIES = {
  version: LEGAL_POLICIES_VERSION,
  effectiveDate: '2026-11-01',
  governingFrameworks: [
    'NMC Telemedicine Practice Guidelines & State Medical Council Rules',
    'NCISM / CCIM Registered Ayurveda & Panchakarma Clinical Standards',
    'Digital Personal Data Protection (DPDP) Act & AES-256 PHI Encryption',
    'Biomedical Waste Management Rules & NABL Cold-Chain Protocols',
  ],
  roles: {
    patient: {
      title: 'Patient Terms, Informed Consent & Zero-Negligence Charter',
      summary:
        'Protects patients and clinicians through truthful medical disclosure, emergency boundaries, and authorized digital payments.',
      clauses: [
        'Emergency Exclusion (Call 108 / 112 Immediately): Grow-Life doorstep visits and video calls are strictly for non-ICU, non-life-threatening care. Chest pain, stroke symptoms, severe trauma, active hemorrhage, or loss of consciousness require immediate hospital emergency admission.',
        'Duty of Full Clinical Disclosure: Patients must truthfully declare current allergies, pregnancy, implants, blood thinners, chronic illnesses, and ongoing prescriptions before any procedure, phlebotomy, or Panchakarma therapy.',
        '4-Digit Wallet Safety Lock & Transparent Billing: Patients govern wallet debits via their personal 4-digit Safety Lock Code. Base service fees, selected facility charges, and the flat ₹5 platform fee from each side (₹5 from the patient wallet + ₹5 from the provider/ambulance wallet = ₹10 total per completed service) are disclosed upfront before checkout.',
        'Respectful Home Environment & Zero Harassment: Patients agree to provide a clean, well-lit, safe environment for visiting clinicians. Any verbal, physical, or sexual misconduct triggers immediate visit termination and legal reporting.',
      ],
    },
    doctor: {
      title: 'Doctor Terms & Strict Anti-Negligence Protocol (Allopathic & Ayurveda)',
      summary:
        'Enforces qualification-bounded practice, zero cross-pathy prescribing, and mandatory clinical documentation to eliminate malpractice liability.',
      clauses: [
        'Strict Qualification & System Separation (No Cross-Pathy): Allopathic doctors (MBBS / MD / DNB under NMC) may prescribe only within modern allopathic scope. Ayurveda doctors (BAMS / MD Ayurveda under NCISM) may prescribe only within AYUSH/Ayurvedic scope. Cross-system prescribing is strictly prohibited and constitutes grounds for immediate de-listing.',
        'Mandatory Live Real-Time Profile Photo & Active License: Doctors must maintain an authentic real-time profile DP matching their Government ID and active NMC / State Ayurveda registration, plus current professional indemnity declaration.',
        'Red-Flag Triage & Mandatory Escalation: If vitals reveal SpO2 < 92%, systolic BP > 180/110, unstable arrhythmia, or sepsis red flags, the doctor must halt home management, record an AES-256 referral note, and direct urgent hospital transfer.',
        'Schedule X / Narcotics Ban & Mandatory Sealing: Narcotic/Schedule X drugs cannot be prescribed via video call. Digital prescriptions and vitals must be AES-256 sealed in the Health Vault within 2 hours of visit completion.',
      ],
    },
    staff: {
      title: 'Care Staff Terms (Nurses, Physiotherapists, Panchakarma & Lab Phlebotomy)',
      summary:
        'Defines strict procedural SOPs, sterilization rules, prescription adherence, and Police Clearance compliance for allied care personnel.',
      clauses: [
        'No Independent Drug Prescribing: Nurses, Physiotherapists, Panchakarma Therapists, and Lab Phlebotomists must strictly execute the supervising physician’s verified care plan and never issue independent schedule-H prescriptions.',
        'Sterile Single-Use & Biomedical Waste Compliance: Phlebotomists and nurses must open sealed single-use lancets/cannulas in front of the patient and transport sharps/bio-waste in puncture-proof yellow/red biomedical containers.',
        'Cold-Chain & Equipment Calibration: Lab specimens must remain within 2–8 °C barcoded carriers; electrotherapy (TENS/ultrasound) and Panchakarma steam/taila temperatures must be verified on skin prior to application.',
        'Police Clearance & Live GPS Accountability: All field staff must hold verified Police Clearance Certificates (PCC), authentic real-time DP photos, and active GPS telemetry while on dispatch.',
      ],
    },
  },
  privacyPolicy: {
    legalEntity: 'Grow-Life Health Services Pvt Ltd',
    lastUpdated: '2026-12-06',
    privacyEmail: 'privacy@growlifecare.in',
    websiteUrl: 'https://growlifecare.in/privacy',
    deletionWebUrl: 'https://growlifecare.in/#/delete-account',
    noThirdPartyAdSharing:
      'Grow-Life NEVER sells personal or health information and NEVER shares clinical records, prescriptions, vitals, or medication logs with third-party advertisers or data brokers.',
    sections: [
      {
        heading: '1. Data We Collect & Clinical Purpose',
        body: 'We collect account identifiers (mobile number for OTP login, name, Grow-Life User ID, profile DP), health records & medication tracker logs you upload or your clinician creates, doorstep visit address & live foreground GPS during active dispatch, and payment order/wallet ledger metadata solely to deliver and safeguard home healthcare.',
      },
      {
        heading: '2. Encryption, Biometric / Safety Lock & Audit Controls',
        body: 'All Health Vault records (prescriptions, vitals, lab findings) are encrypted at rest using AES-256-GCM. Dual-copy treatment consent passes and payment orders use HMAC-SHA256 verification. Wallet debits are guarded by your 4-digit Safety Lock Code, and every decryption attempt is logged in your Access History.',
      },
      {
        heading: '3. Device Permissions (Location, Camera, Notifications)',
        body: 'Location is used only while an active home visit is scheduled/en route to match verified clinicians and show live ETA. Camera/photos are optional for real-time clinician identity DP, signed consent proof, and medicine strip photos. Notifications power medication reminders, chat alerts, and arrival updates.',
      },
      {
        heading: '4. Retention, Data Portability & User Rights (DPDP Act 2023)',
        body: 'You may export a portable JSON copy of your profile, visits, records metadata, and medication logs at any time, delete your clinical Health Vault & Medication data while keeping your wallet, or request permanent full account & data deletion in-app or via the web deletion request form.',
      },
    ],
  },
  dataDeletionPolicy: {
    inAppEndpoint: '/api/account/delete',
    webRequestEndpoint: '/api/privacy/deletion-request',
    immediateWipeTargets: [
      'AES-256-GCM Health Vault records & decryption metadata',
      'Medication schedules, reminder slots & intake history logs',
      'Family & senior care member profiles & packaging photos',
      'Registered push notification subscriptions & unread alerts',
      'Account profile PII (name, mobile number, home address, profile photo)',
    ],
    retainedStatutoryNote:
      'Completed GST/escrow payment ledger IDs and anonymized HIPAA audit timestamps required by Indian healthcare & tax law are retained with personal identifiers permanently stripped.',
    maxProcessingSlaHours: 72,
  },
  grievanceOfficer: {
    name: 'Meenakshi Sundaram',
    designation: 'Grievance & Data Protection Officer (DPO)',
    email: 'grievance@growlifecare.in',
    privacyEmail: 'privacy@growlifecare.in',
    phone: '+91-80-4568-9900',
    officeHours: 'Mon–Sat, 09:00–19:00 IST',
    address:
      'Grow-Life Health Services Pvt Ltd, 3rd Floor, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038, India',
    acknowledgementSlaHours: 24,
    resolutionSlaDays: 15,
  },
};

export function computeVisitSettlement(
  grossVisitInr: number,
  visitStatus: VisitStatus,
  settledAt: string | null = null,
): VisitSettlement {
  if (visitStatus === 'cancelled') {
    return {
      grossVisitInr,
      gatewayFeeInr: 0,
      platformCommissionInr: 0,
      patientWalletFeeInr: 0,
      staffWalletFeeInr: 0,
      platformNetProfitInr: 0,
      staffNetPayoutInr: 0,
      settlementStatus: 'refunded',
      settledAt: null,
    };
  }
  const gatewayFeeInr = Number((grossVisitInr * 0.02).toFixed(2));
  // 0% commission policy: clinicians receive 100% of visit fee before the flat ₹5 wallet fee
  const platformCommissionInr = 0;
  const patientWalletFeeInr = 5;
  const staffWalletFeeInr = 5;
  const platformNetProfitInr = Number(
    (patientWalletFeeInr + staffWalletFeeInr - gatewayFeeInr).toFixed(2),
  );
  const staffNetPayoutInr = Number(grossVisitInr.toFixed(2));
  const settlementStatus = visitStatus === 'completed' ? 'settled' : 'escrow_held';

  return {
    grossVisitInr,
    gatewayFeeInr,
    platformCommissionInr,
    patientWalletFeeInr,
    staffWalletFeeInr,
    platformNetProfitInr,
    staffNetPayoutInr,
    settlementStatus,
    settledAt:
      settlementStatus === 'settled' ? settledAt || new Date().toISOString() : null,
  };
}

export interface StoredMedicalRecord extends EncryptedMedicalRecordMeta {
  ciphertext: string;
}

export interface PaymentOrderRecord {
  orderId: string;
  userId: string;
  kind: 'subscription' | 'booking' | 'wallet_topup';
  amountInr: number;
  amountPaise: number;
  signature: string;
  status: 'created' | 'paid';
  provider?: 'razorpay' | 'cashfree' | 'sandbox';
  providerOrderId?: string;
  paymentSessionId?: string;
  paymentId?: string;
  paymentMethod?: string;
  consumedByVisitId?: string;
  metadata: Record<string, string>;
  createdAt: string;
}

export interface DailySettlementMeta {
  autoBatchEnabled: boolean;
  lastRunAt: string | null;
  disbursedVisitIds: string[];
  disbursedTotalTodayInr: number;
  lastBatchDate: string;
}

export interface GrowLifeDatabase {
  users: UserProfile[];
  staff: StaffMember[];
  visits: VisitRecord[];
  records: StoredMedicalRecord[];
  auditLogs: HipaaAuditEntry[];
  messages: ChatMessage[];
  notifications: AppNotification[];
  paymentOrders: PaymentOrderRecord[];
  walletTransactions: WalletTransaction[];
  dailySettlementMeta: DailySettlementMeta;
  reviewReels: ReviewReelItem[];
  socialPosts: SocialFeedPost[];
  communityFollows: CommunityFollowEdge[];
  videoConsults: VideoConsultSession[];
  supportTickets: SupportTicket[];
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  wellnessGoals: WellnessGoal[];
  pushSubscriptions: PushSubscriptionRecord[];
  fcmTokens: FcmDeviceTokenRecord[];
  biometricCredentials: BiometricCredentialRecord[];
  deletionRequests: DataDeletionRequest[];
  familySponsorships: FamilyCareSponsorship[];
  videoAssets: VideoMediaAssetRecord[];
  referralRewards: ReferralInviteRecord[];
  doctorQna: DoctorQnaItem[];
  serviceOverrides?: Record<string, ServiceOverridePatch>;
  facilityOverrides?: Record<string, FacilityAddonOverride>;
  portalConfig?: PortalConfigState;
  autoBackupPolicy?: {
    enabled: boolean;
    maxRadiusKm: number;
    maxAmbulanceRadiusKm: number;
    autoTriggerDelayMinutes: number;
    requireSlotMatch: boolean;
    fallbackOutsideSlot: boolean;
    autoIncludeAmbulances: boolean;
    strictQualificationLevel?: boolean;
    minWalletInr: number;
    updatedAt: string;
    updatedBy: string;
  };
  automationPolicy?: {
    enabled: boolean;
    bookingManagement: {
      enabled: boolean;
      pendingAcceptAlertMinutes: number;
      delayFlagMinutes: number;
      triggerStrictAutoBackup: boolean;
    };
    notifications: {
      enabled: boolean;
      cooldownMinutes: number;
      notifyLowWalletUsers: boolean;
      notifyLowWalletProviders: boolean;
      minWalletInr: number;
    };
    membershipVerification: {
      enabled: boolean;
      autoExpirePastDue: boolean;
      notifyExpiringSoonDays: number;
      flagInactiveWithActiveBookings: boolean;
    };
    reminders: {
      enabled: boolean;
      visitLeadHours: number;
      includeMedicationReminders: boolean;
      cooldownMinutes: number;
    };
    complaintEscalation: {
      enabled: boolean;
      escalateAfterMinutes: number;
      autoEscalateCallbacks: boolean;
      escalationLeadName: string;
    };
    updatedAt: string;
    updatedBy: string;
  };
  automationRuns?: Array<{
    id: string;
    ranAt: string;
    actorId: string;
    actorName: string;
    dryRun: boolean;
    modulesRequested: Array<
      | 'bookingManagement'
      | 'notifications'
      | 'membershipVerification'
      | 'reminders'
      | 'complaintEscalation'
    >;
    totalActionsTaken: number;
    results: Array<{
      moduleId:
        | 'bookingManagement'
        | 'notifications'
        | 'membershipVerification'
        | 'reminders'
        | 'complaintEscalation';
      executed: boolean;
      actionsTaken: number;
      skippedCount: number;
      notes: string[];
    }>;
  }>;
  revenueIntegrityPolicy?: {
    perSideFeeInr: number;
    stuckEscrowHours: number;
    refundSpikeRatePct: number;
    refundSpikeMinCount: number;
    payoutMismatchToleranceInr: number;
    lowWalletThresholdInr: number;
    carePassMonthlyFeeInr: number;
    autoNotifyLowWallet: boolean;
    updatedAt: string;
    updatedBy: string;
  };
  revenueIntegrityLastRun?: {
    ranAt: string;
    actorId: string;
    actorName: string;
    window: '7d' | '30d' | '90d' | 'all';
    integrityScore: number;
    issuesFound: number;
    totalLeakageInr: number;
  };
  fraudRiskPolicy?: FraudRiskPolicyStore;
  fraudRiskLastScan?: {
    ranAt: string;
    actorId: string;
    actorName: string;
    window: '7d' | '30d' | '90d' | 'all';
    platformRiskScore: number;
    openAlertsCount: number;
    highRiskEntitiesCount: number;
  };
  fraudRiskDispositions?: Array<{
    alertId: string;
    status: 'open' | 'reviewed' | 'escalated' | 'dismissed';
    note?: string;
    updatedAt: string;
    updatedBy: string;
  }>;
}

export const DEFAULT_REVENUE_INTEGRITY_POLICY = {
  perSideFeeInr: 5,
  stuckEscrowHours: 12,
  refundSpikeRatePct: 18,
  refundSpikeMinCount: 2,
  payoutMismatchToleranceInr: 1,
  lowWalletThresholdInr: 5,
  carePassMonthlyFeeInr: 49,
  autoNotifyLowWallet: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: 'System Default',
};

export function getActiveRevenueIntegrityPolicy() {
  const saved = db.revenueIntegrityPolicy;
  if (!saved) {
    return { ...DEFAULT_REVENUE_INTEGRITY_POLICY };
  }
  const num = (v: unknown, fallback: number, min: number, max: number) => {
    const parsed = Number(v);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, Math.round(parsed * 100) / 100));
  };
  return {
    perSideFeeInr: num(saved.perSideFeeInr, DEFAULT_REVENUE_INTEGRITY_POLICY.perSideFeeInr, 1, 50),
    stuckEscrowHours: Math.round(
      num(saved.stuckEscrowHours, DEFAULT_REVENUE_INTEGRITY_POLICY.stuckEscrowHours, 1, 168),
    ),
    refundSpikeRatePct: num(
      saved.refundSpikeRatePct,
      DEFAULT_REVENUE_INTEGRITY_POLICY.refundSpikeRatePct,
      2,
      80,
    ),
    refundSpikeMinCount: Math.round(
      num(saved.refundSpikeMinCount, DEFAULT_REVENUE_INTEGRITY_POLICY.refundSpikeMinCount, 1, 50),
    ),
    payoutMismatchToleranceInr: num(
      saved.payoutMismatchToleranceInr,
      DEFAULT_REVENUE_INTEGRITY_POLICY.payoutMismatchToleranceInr,
      0,
      25,
    ),
    lowWalletThresholdInr: num(
      saved.lowWalletThresholdInr,
      DEFAULT_REVENUE_INTEGRITY_POLICY.lowWalletThresholdInr,
      5,
      500,
    ),
    carePassMonthlyFeeInr: num(
      saved.carePassMonthlyFeeInr,
      DEFAULT_REVENUE_INTEGRITY_POLICY.carePassMonthlyFeeInr,
      0,
      999,
    ),
    autoNotifyLowWallet:
      typeof saved.autoNotifyLowWallet === 'boolean'
        ? saved.autoNotifyLowWallet
        : DEFAULT_REVENUE_INTEGRITY_POLICY.autoNotifyLowWallet,
    updatedAt:
      typeof saved.updatedAt === 'string' && saved.updatedAt
        ? saved.updatedAt
        : DEFAULT_REVENUE_INTEGRITY_POLICY.updatedAt,
    updatedBy:
      typeof saved.updatedBy === 'string' && saved.updatedBy
        ? saved.updatedBy
        : DEFAULT_REVENUE_INTEGRITY_POLICY.updatedBy,
  };
}

export interface FraudRiskPolicyStore {
  walletTopup24hMaxCount: number;
  walletTopup24hMaxInr: number;
  cancellationAbuseRatePct: number;
  cancellationMinVisits: number;
  referralBurstCount: number;
  referralBurstHours: number;
  gpsMaxSpeedKmh: number;
  conductStrikeAlertCount: number;
  accessDeniedAlertCount: number;
  highRiskScoreCutoff: number;
  updatedAt: string;
  updatedBy: string;
}

export const DEFAULT_FRAUD_RISK_POLICY: FraudRiskPolicyStore = {
  walletTopup24hMaxCount: 4,
  walletTopup24hMaxInr: 10000,
  cancellationAbuseRatePct: 40,
  cancellationMinVisits: 2,
  referralBurstCount: 3,
  referralBurstHours: 24,
  gpsMaxSpeedKmh: 140,
  conductStrikeAlertCount: 1,
  accessDeniedAlertCount: 2,
  highRiskScoreCutoff: 60,
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: 'System Default',
};

export function getActiveFraudRiskPolicy(): FraudRiskPolicyStore {
  const saved = db.fraudRiskPolicy;
  if (!saved) return { ...DEFAULT_FRAUD_RISK_POLICY };
  const num = (v: unknown, fallback: number, min: number, max: number) => {
    const parsed = Number(v);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, Math.round(parsed)));
  };
  return {
    walletTopup24hMaxCount: num(saved.walletTopup24hMaxCount, DEFAULT_FRAUD_RISK_POLICY.walletTopup24hMaxCount, 2, 30),
    walletTopup24hMaxInr: num(saved.walletTopup24hMaxInr, DEFAULT_FRAUD_RISK_POLICY.walletTopup24hMaxInr, 500, 100000),
    cancellationAbuseRatePct: num(saved.cancellationAbuseRatePct, DEFAULT_FRAUD_RISK_POLICY.cancellationAbuseRatePct, 10, 95),
    cancellationMinVisits: num(saved.cancellationMinVisits, DEFAULT_FRAUD_RISK_POLICY.cancellationMinVisits, 1, 20),
    referralBurstCount: num(saved.referralBurstCount, DEFAULT_FRAUD_RISK_POLICY.referralBurstCount, 2, 25),
    referralBurstHours: num(saved.referralBurstHours, DEFAULT_FRAUD_RISK_POLICY.referralBurstHours, 1, 168),
    gpsMaxSpeedKmh: num(saved.gpsMaxSpeedKmh, DEFAULT_FRAUD_RISK_POLICY.gpsMaxSpeedKmh, 60, 300),
    conductStrikeAlertCount: num(saved.conductStrikeAlertCount, DEFAULT_FRAUD_RISK_POLICY.conductStrikeAlertCount, 1, 10),
    accessDeniedAlertCount: num(saved.accessDeniedAlertCount, DEFAULT_FRAUD_RISK_POLICY.accessDeniedAlertCount, 1, 20),
    highRiskScoreCutoff: num(saved.highRiskScoreCutoff, DEFAULT_FRAUD_RISK_POLICY.highRiskScoreCutoff, 25, 95),
    updatedAt: typeof saved.updatedAt === 'string' && saved.updatedAt ? saved.updatedAt : DEFAULT_FRAUD_RISK_POLICY.updatedAt,
    updatedBy: typeof saved.updatedBy === 'string' && saved.updatedBy ? saved.updatedBy : DEFAULT_FRAUD_RISK_POLICY.updatedBy,
  };
}

export const DEFAULT_AUTOMATION_POLICY = {
  enabled: true,
  bookingManagement: {
    enabled: true,
    pendingAcceptAlertMinutes: 10,
    delayFlagMinutes: 15,
    triggerStrictAutoBackup: false,
  },
  notifications: {
    enabled: true,
    cooldownMinutes: 180,
    notifyLowWalletUsers: true,
    notifyLowWalletProviders: true,
    minWalletInr: 5,
  },
  membershipVerification: {
    enabled: true,
    autoExpirePastDue: true,
    notifyExpiringSoonDays: 3,
    flagInactiveWithActiveBookings: true,
  },
  reminders: {
    enabled: true,
    visitLeadHours: 24,
    includeMedicationReminders: true,
    cooldownMinutes: 180,
  },
  complaintEscalation: {
    enabled: true,
    escalateAfterMinutes: 30,
    autoEscalateCallbacks: true,
    escalationLeadName: 'Meenakshi Sundaram (Escalation Lead)',
  },
  updatedAt: '2026-12-01T00:00:00.000Z',
  updatedBy: 'System Default',
};

export function getActiveAutomationPolicy() {
  const saved = db.automationPolicy;
  if (!saved) {
    return {
      ...DEFAULT_AUTOMATION_POLICY,
      bookingManagement: { ...DEFAULT_AUTOMATION_POLICY.bookingManagement },
      notifications: { ...DEFAULT_AUTOMATION_POLICY.notifications },
      membershipVerification: { ...DEFAULT_AUTOMATION_POLICY.membershipVerification },
      reminders: { ...DEFAULT_AUTOMATION_POLICY.reminders },
      complaintEscalation: { ...DEFAULT_AUTOMATION_POLICY.complaintEscalation },
    };
  }
  const num = (val: unknown, fallback: number, min: number, max: number) => {
    const parsed = Number(val);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(min, Math.min(max, Math.round(parsed)));
  };
  const bool = (val: unknown, fallback: boolean) => (typeof val === 'boolean' ? val : fallback);

  return {
    enabled: bool(saved.enabled, DEFAULT_AUTOMATION_POLICY.enabled),
    bookingManagement: {
      enabled: bool(saved.bookingManagement?.enabled, DEFAULT_AUTOMATION_POLICY.bookingManagement.enabled),
      pendingAcceptAlertMinutes: num(
        saved.bookingManagement?.pendingAcceptAlertMinutes,
        DEFAULT_AUTOMATION_POLICY.bookingManagement.pendingAcceptAlertMinutes,
        2,
        180,
      ),
      delayFlagMinutes: num(
        saved.bookingManagement?.delayFlagMinutes,
        DEFAULT_AUTOMATION_POLICY.bookingManagement.delayFlagMinutes,
        5,
        120,
      ),
      triggerStrictAutoBackup: bool(
        saved.bookingManagement?.triggerStrictAutoBackup,
        DEFAULT_AUTOMATION_POLICY.bookingManagement.triggerStrictAutoBackup,
      ),
    },
    notifications: {
      enabled: bool(saved.notifications?.enabled, DEFAULT_AUTOMATION_POLICY.notifications.enabled),
      cooldownMinutes: num(
        saved.notifications?.cooldownMinutes,
        DEFAULT_AUTOMATION_POLICY.notifications.cooldownMinutes,
        15,
        1440,
      ),
      notifyLowWalletUsers: bool(
        saved.notifications?.notifyLowWalletUsers,
        DEFAULT_AUTOMATION_POLICY.notifications.notifyLowWalletUsers,
      ),
      notifyLowWalletProviders: bool(
        saved.notifications?.notifyLowWalletProviders,
        DEFAULT_AUTOMATION_POLICY.notifications.notifyLowWalletProviders,
      ),
      minWalletInr: num(
        saved.notifications?.minWalletInr,
        DEFAULT_AUTOMATION_POLICY.notifications.minWalletInr,
        5,
        500,
      ),
    },
    membershipVerification: {
      enabled: bool(
        saved.membershipVerification?.enabled,
        DEFAULT_AUTOMATION_POLICY.membershipVerification.enabled,
      ),
      autoExpirePastDue: bool(
        saved.membershipVerification?.autoExpirePastDue,
        DEFAULT_AUTOMATION_POLICY.membershipVerification.autoExpirePastDue,
      ),
      notifyExpiringSoonDays: num(
        saved.membershipVerification?.notifyExpiringSoonDays,
        DEFAULT_AUTOMATION_POLICY.membershipVerification.notifyExpiringSoonDays,
        1,
        14,
      ),
      flagInactiveWithActiveBookings: bool(
        saved.membershipVerification?.flagInactiveWithActiveBookings,
        DEFAULT_AUTOMATION_POLICY.membershipVerification.flagInactiveWithActiveBookings,
      ),
    },
    reminders: {
      enabled: bool(saved.reminders?.enabled, DEFAULT_AUTOMATION_POLICY.reminders.enabled),
      visitLeadHours: num(
        saved.reminders?.visitLeadHours,
        DEFAULT_AUTOMATION_POLICY.reminders.visitLeadHours,
        1,
        72,
      ),
      includeMedicationReminders: bool(
        saved.reminders?.includeMedicationReminders,
        DEFAULT_AUTOMATION_POLICY.reminders.includeMedicationReminders,
      ),
      cooldownMinutes: num(
        saved.reminders?.cooldownMinutes,
        DEFAULT_AUTOMATION_POLICY.reminders.cooldownMinutes,
        15,
        1440,
      ),
    },
    complaintEscalation: {
      enabled: bool(
        saved.complaintEscalation?.enabled,
        DEFAULT_AUTOMATION_POLICY.complaintEscalation.enabled,
      ),
      escalateAfterMinutes: num(
        saved.complaintEscalation?.escalateAfterMinutes,
        DEFAULT_AUTOMATION_POLICY.complaintEscalation.escalateAfterMinutes,
        5,
        720,
      ),
      autoEscalateCallbacks: bool(
        saved.complaintEscalation?.autoEscalateCallbacks,
        DEFAULT_AUTOMATION_POLICY.complaintEscalation.autoEscalateCallbacks,
      ),
      escalationLeadName:
        typeof saved.complaintEscalation?.escalationLeadName === 'string' &&
        saved.complaintEscalation.escalationLeadName.trim()
          ? saved.complaintEscalation.escalationLeadName.trim().slice(0, 80)
          : DEFAULT_AUTOMATION_POLICY.complaintEscalation.escalationLeadName,
    },
    updatedAt:
      typeof saved.updatedAt === 'string' && saved.updatedAt
        ? saved.updatedAt
        : DEFAULT_AUTOMATION_POLICY.updatedAt,
    updatedBy:
      typeof saved.updatedBy === 'string' && saved.updatedBy
        ? saved.updatedBy
        : DEFAULT_AUTOMATION_POLICY.updatedBy,
  };
}

export const DEFAULT_AUTO_BACKUP_POLICY = {
  enabled: true,
  maxRadiusKm: 12,
  maxAmbulanceRadiusKm: 20,
  autoTriggerDelayMinutes: 15,
  requireSlotMatch: true,
  fallbackOutsideSlot: true,
  autoIncludeAmbulances: true,
  strictQualificationLevel: false,
  minWalletInr: 5,
  updatedAt: '2026-12-01T00:00:00.000Z',
  updatedBy: 'System Default',
};

export function getActiveAutoBackupPolicy() {
  const saved = db.autoBackupPolicy;
  if (!saved) {
    return { ...DEFAULT_AUTO_BACKUP_POLICY };
  }
  return {
    enabled: typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULT_AUTO_BACKUP_POLICY.enabled,
    maxRadiusKm: Number.isFinite(Number(saved.maxRadiusKm))
      ? Math.max(2, Math.min(50, Number(saved.maxRadiusKm)))
      : DEFAULT_AUTO_BACKUP_POLICY.maxRadiusKm,
    maxAmbulanceRadiusKm: Number.isFinite(Number(saved.maxAmbulanceRadiusKm))
      ? Math.max(2, Math.min(60, Number(saved.maxAmbulanceRadiusKm)))
      : DEFAULT_AUTO_BACKUP_POLICY.maxAmbulanceRadiusKm,
    autoTriggerDelayMinutes: Number.isFinite(Number(saved.autoTriggerDelayMinutes))
      ? Math.max(5, Math.min(60, Math.round(Number(saved.autoTriggerDelayMinutes))))
      : DEFAULT_AUTO_BACKUP_POLICY.autoTriggerDelayMinutes,
    requireSlotMatch:
      typeof saved.requireSlotMatch === 'boolean'
        ? saved.requireSlotMatch
        : DEFAULT_AUTO_BACKUP_POLICY.requireSlotMatch,
    fallbackOutsideSlot:
      typeof saved.fallbackOutsideSlot === 'boolean'
        ? saved.fallbackOutsideSlot
        : DEFAULT_AUTO_BACKUP_POLICY.fallbackOutsideSlot,
    autoIncludeAmbulances:
      typeof saved.autoIncludeAmbulances === 'boolean'
        ? saved.autoIncludeAmbulances
        : DEFAULT_AUTO_BACKUP_POLICY.autoIncludeAmbulances,
    strictQualificationLevel:
      typeof saved.strictQualificationLevel === 'boolean'
        ? saved.strictQualificationLevel
        : DEFAULT_AUTO_BACKUP_POLICY.strictQualificationLevel,
    minWalletInr: Number.isFinite(Number(saved.minWalletInr))
      ? Math.max(5, Math.min(500, Number(saved.minWalletInr)))
      : DEFAULT_AUTO_BACKUP_POLICY.minWalletInr,
    updatedAt: typeof saved.updatedAt === 'string' && saved.updatedAt ? saved.updatedAt : DEFAULT_AUTO_BACKUP_POLICY.updatedAt,
    updatedBy: typeof saved.updatedBy === 'string' && saved.updatedBy ? saved.updatedBy : DEFAULT_AUTO_BACKUP_POLICY.updatedBy,
  };
}

export const DEFAULT_PORTAL_CONFIG: PortalConfigState = {
  announcement: {
    enabled: false,
    targetPortals: 'all',
    badge: 'Live Update',
    title: '24x7 Doorstep Care & Rapid Ambulance Active',
    message: 'Verified doctors, nurses, and GPS-tracked ambulances are on duty across your city.',
    ctaLabel: 'Book Care',
    ctaTab: 'overview',
    tone: 'emerald',
  },
  features: {
    homeBooking: true,
    liveTracking: true,
    facilities: true,
    videoConsult: true,
    reelsCommunity: true,
    healthVault: true,
    medications: true,
    doctorStaffPortal: true,
    ambulanceDispatch: true,
    growthReferrals: true,
    askDoctorQna: true,
    careFromAfar: true,
  },
  supportDeskEnabled: true,
  referralBonusInr: 100,
  ambulanceEtaLabel: '12–18 min',
  emergencyHelpline: '108 / +91 1800-120-4769',
};

export function getActivePortalConfig(): PortalConfigState {
  const stored = db?.portalConfig;
  if (!stored) {
    return {
      ...DEFAULT_PORTAL_CONFIG,
      announcement: { ...DEFAULT_PORTAL_CONFIG.announcement },
      features: { ...DEFAULT_PORTAL_CONFIG.features },
    };
  }
  return {
    announcement: {
      ...DEFAULT_PORTAL_CONFIG.announcement,
      ...(stored.announcement || {}),
    },
    features: {
      ...DEFAULT_PORTAL_CONFIG.features,
      ...(stored.features || {}),
    },
    supportDeskEnabled:
      typeof stored.supportDeskEnabled === 'boolean'
        ? stored.supportDeskEnabled
        : DEFAULT_PORTAL_CONFIG.supportDeskEnabled,
    referralBonusInr:
      typeof stored.referralBonusInr === 'number' && Number.isFinite(stored.referralBonusInr)
        ? stored.referralBonusInr
        : DEFAULT_PORTAL_CONFIG.referralBonusInr,
    ambulanceEtaLabel:
      typeof stored.ambulanceEtaLabel === 'string' && stored.ambulanceEtaLabel.trim()
        ? stored.ambulanceEtaLabel.trim()
        : DEFAULT_PORTAL_CONFIG.ambulanceEtaLabel,
    emergencyHelpline:
      typeof stored.emergencyHelpline === 'string' && stored.emergencyHelpline.trim()
        ? stored.emergencyHelpline.trim()
        : DEFAULT_PORTAL_CONFIG.emergencyHelpline,
    updatedAt: stored.updatedAt,
    updatedBy: stored.updatedBy,
  };
}

export const SPONSORSHIP_PACKAGES: SponsorshipPackageOption[] = [
  {
    id: 'monthly_care_pass',
    title: 'Monthly Parent Care Pass',
    shortTitle: 'Monthly Care Pass',
    cadenceLabel: '30-Day Platform Pass',
    amountInr: 49,
    sessionsTotal: 1,
    durationDays: 30,
    summary:
      'Covers full Grow-Life platform access for your parent: 24×7 booking readiness, doctor video calls, live arrival GPS, Health Vault, and pill alerts.',
  },
  {
    id: 'weekly_nursing_checkup',
    title: 'Weekly Nursing Checkup Pack',
    shortTitle: 'Weekly Nursing (3×)',
    cadenceLabel: '3 Doorstep Visits / 7 Days',
    amountInr: 1149,
    sessionsTotal: 3,
    durationDays: 7,
    serviceId: 'nursing-care',
    summary:
      '3 scheduled doorstep nursing checkups this week for BP, blood sugar, SpO2 monitoring, IV/injections, and caregiver notes.',
  },
  {
    id: 'weekly_physio_checkup',
    title: 'Weekly Physio Checkup Pack',
    shortTitle: 'Weekly Physio (3×)',
    cadenceLabel: '3 Doorstep Visits / 7 Days',
    amountInr: 1499,
    sessionsTotal: 3,
    durationDays: 7,
    serviceId: 'physiotherapy',
    summary:
      '3 scheduled doorstep physiotherapy & joint mobility sessions this week with guided knee/back recovery and gait stability exercises.',
  },
];

export const SPONSORSHIP_DEFAULT_STAFF_BY_PACKAGE: Record<SponsorshipPackageType, string> = {
  monthly_care_pass: 'staff-doc-1',
  weekly_nursing_checkup: 'staff-nurse-1',
  weekly_physio_checkup: 'staff-physio-1',
};

function createSeededFamilySponsorships(): FamilyCareSponsorship[] {
  const now = Date.now();
  return [
    {
      id: 'spon-kamala-101',
      sponsorUserId: 'user-patient-1',
      sponsorName: 'Aarav Sharma',
      sponsorCity: 'Mumbai',
      parentName: 'Kamala Sharma',
      parentCity: 'Bengaluru',
      familyMemberId: 'fam-parent-1',
      packageType: 'weekly_physio_checkup',
      packageTitle: 'Weekly Physio Checkup Pack',
      serviceId: 'physiotherapy',
      amountInr: 1499,
      paymentId: 'pay_spon_seed_101',
      paymentMethod: 'UPI (Care From Afar)',
      status: 'active',
      region: 'south',
      blessingTitle: 'Dawn Lamp Blessing & Inner Stillness',
      blessingNote:
        'Amma, sending morning blessings from Mumbai—may Dr. Siddharth’s gentle knee exercises bring steady comfort to every step.',
      shareToken: 'share-kamala-physio-101',
      assignedStaffId: 'staff-physio-1',
      assignedStaffName: 'Dr. Siddharth Rao, MPT',
      assignedStaffRole: 'Orthopedic Physiotherapist',
      linkedVisitId: 'visit-pkg-1005',
      sessionsTotal: 3,
      sessionsCompleted: 1,
      createdAt: new Date(now - 1000 * 60 * 60 * 36).toISOString(),
      expiresAt: new Date(now + 1000 * 60 * 60 * 24 * 6).toISOString(),
    },
  ];
}

export const SERVICES_CATALOG: ServiceOffering[] = [
  {
    id: 'doctor-visit',
    name: 'Doctor Visit & Medication',
    shortName: 'Doctor & Meds',
    tagline: 'Doctor bedside exam, vitals assessment, digital Rx, and starter medication pack (fees scale by MBBS/BAMS/BHMS/MD qualification).',
    durationMinutes: 45,
    standardPriceInr: 499,
    memberPriceInr: 499,
    imageUrl: '/src/assets/images/fresh_care_doctor_visit_1797251001131.jpg',
    includes: ['Clinical vitals & auscultation', 'Digital encrypted prescription', '48-hour starter medication kit'],
  },
  {
    id: 'dental-health',
    name: 'Dental Health & Oral Care',
    shortName: 'Dental Health',
    tagline: 'DCI-registered BDS & MDS dentists at your doorstep for toothache relief, cavity screening, gum care, post-extraction dressing & portable cleanups.',
    durationMinutes: 45,
    standardPriceInr: 449,
    memberPriceInr: 449,
    imageUrl: '/src/assets/images/fresh_care_dental_health_1797331426656.jpg',
    includes: ['Toothache, swelling & gum triage', 'Oral hygiene & cavity screening', 'Post-extraction dressing & Rx'],
  },
  {
    id: 'nursing-care',
    name: 'Nursing Care',
    shortName: 'Nursing',
    tagline: 'ICU-trained home nursing tailored by duration: One-Time Visit (₹399), Full Care 12 Hrs (₹1,499), or 24 Hrs Continuous Care (₹2,699).',
    durationMinutes: 60,
    standardPriceInr: 399,
    memberPriceInr: 399,
    imageUrl: '/src/assets/images/fresh_care_nursing_1797251001869.jpg',
    includes: ['One-time IV, dressing & injections (₹399)', 'Full Care 12-Hr Shift (₹1,499)', 'Full Care 24-Hr Care (₹2,699)'],
    nursingPlanOptions: NURSING_CARE_PLANS,
  },
  {
    id: 'physiotherapy',
    name: 'Physiotherapy',
    shortName: 'Physio',
    tagline: 'Licensed orthopedic & neuro physiotherapists bringing portable TENS, ultrasound, and guided rehab.',
    durationMinutes: 50,
    standardPriceInr: 549,
    memberPriceInr: 549,
    imageUrl: '/src/assets/images/fresh_care_physiotherapy_1797251001925.jpg',
    includes: ['Range-of-motion evaluation', 'Manual mobilization & therapy', 'Custom home exercise regimen'],
  },
  {
    id: 'lab-test',
    name: 'Lab Test (Home Collection)',
    shortName: 'Lab Test',
    tagline: 'Barcoded sterile phlebotomy with temperature-controlled cold-chain transport and NABL reporting.',
    durationMinutes: 25,
    standardPriceInr: 349,
    memberPriceInr: 349,
    imageUrl: '/src/assets/images/fresh_care_lab_diagnostics_1797251001103.jpg',
    includes: ['CBC, HbA1c, Thyroid & Lipid panels', '2–8 °C cold-chain transport', 'Encrypted report within 12 hrs'],
  },
  {
    id: 'panchakarma',
    name: 'Panchakarma Therapies',
    shortName: 'Panchakarma',
    tagline: 'BAMS-guided Ayurvedic Abhyanga, Shirodhara, Kati Basti, and herbal Swedana at home.',
    durationMinutes: 75,
    standardPriceInr: 899,
    memberPriceInr: 899,
    imageUrl: '/src/assets/images/fresh_care_panchakarma_1797251001722.jpg',
    includes: ['Prakriti dosha consultation', 'Warm medicated taila therapy', 'Portable steam & detox protocol'],
  },
  {
    id: 'psychology-therapy',
    name: 'Mental Health & Psychology',
    shortName: 'Mental Health',
    tagline: 'Easy-to-understand 1:1 mental health counseling for anxiety, stress, overthinking, low mood, sleep insomnia (CBT-I) & family support — at home or private video.',
    durationMinutes: 50,
    standardPriceInr: 699,
    memberPriceInr: 699,
    imageUrl: '/src/assets/images/fresh_care_psychology_1797251002539.jpg',
    includes: ['Stress, anxiety & sadness counseling', 'Drug-free sleep & panic recovery', 'Private home visit or HD video session'],
  },
  {
    id: 'ambulance-service',
    name: '24×7 Ambulance & Patient Transport',
    shortName: 'Ambulance',
    tagline: 'GPS-tracked BLS, Oxygen & ICU-ready ambulance dispatch for emergencies, hospital transfers & senior mobility — 0% commission directly to ambulance owners.',
    durationMinutes: 30,
    standardPriceInr: 999,
    memberPriceInr: 999,
    imageUrl: '/src/assets/images/fresh_care_ambulance_service_1797331427926.jpg',
    includes: ['Trained EMT & oxygen cylinder onboard', 'Rapid doorstep pickup & hospital drop', 'Live route tracking & 0% partner cut'],
  },
];

export function applyServiceOverridesToCatalog(
  overrides?: GrowLifeDatabase['serviceOverrides'],
): void {
  if (!overrides || typeof overrides !== 'object') return;
  for (const svc of SERVICES_CATALOG) {
    const patch = overrides[svc.id];
    if (!patch) continue;
    if (typeof patch.name === 'string' && patch.name.trim()) {
      svc.name = patch.name.trim();
    }
    if (typeof patch.shortName === 'string' && patch.shortName.trim()) {
      svc.shortName = patch.shortName.trim();
    }
    if (typeof patch.standardPriceInr === 'number' && Number.isFinite(patch.standardPriceInr)) {
      svc.standardPriceInr = patch.standardPriceInr;
    }
    if (typeof patch.memberPriceInr === 'number' && Number.isFinite(patch.memberPriceInr)) {
      svc.memberPriceInr = patch.memberPriceInr;
    }
    if (typeof patch.durationMinutes === 'number' && Number.isFinite(patch.durationMinutes)) {
      svc.durationMinutes = patch.durationMinutes;
    }
    if (typeof patch.tagline === 'string' && patch.tagline.trim()) {
      svc.tagline = patch.tagline.trim();
    }
    if (Array.isArray(patch.includes) && patch.includes.length > 0) {
      svc.includes = patch.includes
        .map((line) => String(line || '').trim())
        .filter(Boolean)
        .slice(0, 8);
    }
    if (typeof patch.available === 'boolean') {
      svc.available = patch.available;
    }
  }
}

export function applyFacilityOverridesToCatalog(
  overrides?: GrowLifeDatabase['facilityOverrides'],
): void {
  if (!overrides || typeof overrides !== 'object') return;
  for (const fac of CARE_FACILITIES_CATALOG) {
    const patch = overrides[fac.id];
    if (!patch) continue;
    if (typeof patch.label === 'string' && patch.label.trim()) {
      fac.label = patch.label.trim();
    }
    if (typeof patch.description === 'string' && patch.description.trim()) {
      fac.description = patch.description.trim();
    }
    if (typeof patch.priceInr === 'number' && Number.isFinite(patch.priceInr)) {
      fac.priceInr = patch.priceInr;
    }
    if (typeof patch.available === 'boolean') {
      fac.available = patch.available;
    }
  }
}

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = process.env.GROW_LIFE_STORE_PATH
  ? path.resolve(process.env.GROW_LIFE_STORE_PATH)
  : path.resolve(DEFAULT_DATA_DIR, 'grow-life-store.json');
const DATA_DIR = path.dirname(STORE_PATH);

export function getVideoStorageRootDir(): string {
  return path.resolve(DATA_DIR, 'media', 'videos');
}

function createSeededRecords(): StoredMedicalRecord[] {
  const seedPayloads = [
    {
      id: 'rec-101',
      patientId: 'user-patient-1',
      recordType: 'Prescription' as const,
      title: 'Acute Bronchitis & Recovery Protocol',
      clinicianName: 'Dr. Meera Nair, MD',
      createdAt: '2026-11-20T10:30:00.000Z',
      payload: {
        summary: 'Doorstep respiratory assessment completed. Mild bronchial wheeze resolved with nebulization and oral hydration.',
        diagnosisOrFindings: 'Uncomplicated acute viral bronchitis; SpO2 98% on room air, afebrile after 48h.',
        medicationsOrProtocol: [
          'Azithromycin 500mg OD × 3 days (dispensed)',
          'Budesonide + Levosalbutamol nebulization BD × 5 days',
          'Warm saline gargles & steam inhalation twice daily',
        ],
        vitals: 'BP 118/76 mmHg · Pulse 78 bpm · SpO2 98% · Temp 98.4 °F',
      },
    },
    {
      id: 'rec-102',
      patientId: 'user-patient-1',
      recordType: 'Lab Report' as const,
      title: 'Comprehensive Metabolic & HbA1c Panel',
      clinicianName: 'Rohan Deshmukh (NABL Phlebotomist)',
      createdAt: '2026-11-12T07:45:00.000Z',
      payload: {
        summary: 'Fasting venous sample collected at 07:30 IST. All metabolic markers within optimal clinical range.',
        diagnosisOrFindings: 'HbA1c: 5.4% · Fasting Glucose: 91 mg/dL · Vitamin D: 34 ng/mL · TSH: 2.1 mIU/L.',
        medicationsOrProtocol: [
          'Continue Vitamin D3 1000 IU daily maintenance',
          'Repeat fasting lipid profile in 6 months',
        ],
        vitals: 'Cold-chain transit verified at 4.1 °C',
      },
    },
    {
      id: 'rec-103',
      patientId: 'user-patient-1',
      recordType: 'Panchakarma Plan' as const,
      title: 'Vata-Pacifying Kati Basti & Abhyanga Series',
      clinicianName: 'Vaidya Ananya Iyer, BAMS',
      createdAt: '2026-11-05T16:15:00.000Z',
      payload: {
        summary: 'Lower lumbar stiffness evaluated with pulse diagnosis (Nadi Pariksha). Prescribed 5-session warm Dhanwantharam Taila protocol.',
        diagnosisOrFindings: 'Vata aggravation in lumbar paraspinal fascia; no radiculopathy.',
        medicationsOrProtocol: [
          'Dhanwantharam Taila warm Kati Basti (35 mins)',
          'Dashamoola Kwatha 15ml post-evening meal',
          'Ergonomic lumbar cushion during desk work',
        ],
        vitals: 'Pain score reduced from 6/10 to 2/10 after session 2',
      },
    },
    {
      id: 'rec-104',
      patientId: 'user-patient-1',
      familyMemberId: 'fam-parent-1',
      familyMemberName: 'Kamala Sharma',
      familyRelationship: 'parent' as const,
      recordType: 'Prescription' as const,
      title: 'Senior Hypertension & Joint Mobility Follow-Up',
      clinicianName: 'Dr. Meera Nair, MD',
      createdAt: '2026-11-22T09:15:00.000Z',
      payload: {
        summary: 'Monthly senior doorstep checkup for Mrs. Kamala Sharma (68y). Home BP stabilized; gentle knee ROM exercises advised.',
        diagnosisOrFindings: 'Controlled essential hypertension; mild bilateral knee osteoarthritis.',
        medicationsOrProtocol: [
          'Amlodipine 5mg once daily after breakfast',
          'Calcium + Vitamin D3 500mg daily after lunch',
          'Warm oil knee compress before sleep',
        ],
        vitals: 'BP 126/78 mmHg · Pulse 74 bpm · Fasting Glucose 96 mg/dL',
      },
    },
  ];

  return seedPayloads.map((item) => {
    const encrypted = encryptPHI(JSON.stringify(item.payload));
    return {
      id: item.id,
      patientId: item.patientId,
      familyMemberId: 'familyMemberId' in item ? item.familyMemberId : undefined,
      familyMemberName: 'familyMemberName' in item ? item.familyMemberName : undefined,
      familyRelationship: 'familyRelationship' in item ? item.familyRelationship : undefined,
      recordType: item.recordType,
      title: item.title,
      clinicianName: item.clinicianName,
      createdAt: item.createdAt,
      algorithm: encrypted.algorithm,
      ivHex: encrypted.ivHex,
      authTagHex: encrypted.authTagHex,
      keyFingerprint: encrypted.keyFingerprint,
      ciphertextPreview: `${encrypted.ciphertext.slice(0, 28)}…`,
      ciphertext: encrypted.ciphertext,
    };
  });
}

function createInitialDb(): GrowLifeDatabase {
  const now = new Date().toISOString();
  const futureVisit1 = new Date(Date.now() + 1000 * 60 * 42).toISOString();
  const futureVisit2 = new Date(Date.now() + 1000 * 60 * 60 * 26).toISOString();

  return {
    users: [
      {
        id: 'user-patient-1',
        growLifeUserId: 'GRW-PT-1001',
        phone: '+919876543210',
        name: 'Aarav Sharma',
        role: 'patient',
        address: '402 Indiranagar 100 Feet Rd, Bengaluru',
        coords: { lat: 12.9784, lng: 77.6408 },
        favoriteStaffIds: ['staff-doc-1', 'staff-physio-1'],
        favoritePatientIds: [],
        familyMembers: [
          {
            id: 'fam-parent-1',
            name: 'Kamala Sharma',
            relationship: 'parent',
            ageYears: 68,
            bloodGroup: 'O+',
            chronicNotes: 'Hypertension & mild knee osteoarthritis',
            createdAt: '2026-11-10T09:00:00.000Z',
          },
          {
            id: 'fam-child-1',
            name: 'Rohan Sharma',
            relationship: 'child',
            ageYears: 8,
            bloodGroup: 'B+',
            chronicNotes: 'Seasonal allergic rhinitis',
            createdAt: '2026-11-12T10:30:00.000Z',
          },
        ],
        policyConsent: {
          version: LEGAL_POLICIES_VERSION,
          acceptedAt: '2026-11-20T09:00:00.000Z',
          role: 'patient',
          zeroNegligenceAck: true,
        },
        walletBalanceInr: 350,
        walletSafetyPin: '4829',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 24).toISOString(),
          lastOrderId: 'ord_seed_49_001',
          lastPaymentId: 'pay_seed_49_001',
        },
      },
      {
        id: 'user-patient-2',
        growLifeUserId: 'GRW-PT-1002',
        phone: '+919876543211',
        name: 'Meera Deshmukh',
        role: 'patient',
        address: '58 HAL 3rd Stage, Indiranagar, Bengaluru',
        coords: { lat: 12.9718, lng: 77.6512 },
        favoriteStaffIds: ['staff-amb-1'],
        favoritePatientIds: [],
        familyMembers: [],
        policyConsent: {
          version: LEGAL_POLICIES_VERSION,
          acceptedAt: '2026-11-22T10:00:00.000Z',
          role: 'patient',
          zeroNegligenceAck: true,
        },
        walletBalanceInr: 420,
        walletSafetyPin: '5190',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 24).toISOString(),
          lastOrderId: 'ord_seed_49_008',
          lastPaymentId: 'pay_seed_49_008',
        },
      },
      {
        id: 'user-staff-1',
        growLifeUserId: 'GRW-DR-2001',
        phone: '+919820111223',
        name: 'Dr. Meera Nair, MD',
        role: 'staff',
        staffId: 'staff-doc-1',
        specialty: 'doctor-visit',
        registrationNumber: 'KMC-84920',
        address: 'Koramangala Clinical Hub, Bengaluru',
        coords: { lat: 12.9352, lng: 77.6245 },
        favoriteStaffIds: ['staff-nurse-1', 'staff-ayur-1'],
        favoritePatientIds: ['user-patient-1'],
        walletBalanceInr: 200,
        walletSafetyPin: '7315',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 20).toISOString(),
          lastOrderId: 'ord_seed_49_002',
          lastPaymentId: 'pay_seed_49_002',
        },
      },
      {
        id: 'user-staff-pedia-1',
        growLifeUserId: 'GRW-DR-2014',
        phone: '+919820111234',
        name: 'Dr. Rohini Deshmukh, MD (Pediatrics)',
        role: 'staff',
        staffId: 'staff-pedia-1',
        specialty: 'doctor-visit',
        registrationNumber: 'KMC-77412',
        address: 'Indiranagar Pediatric Care Clinic, Bengaluru',
        coords: { lat: 12.9742, lng: 77.6419 },
        favoriteStaffIds: [],
        favoritePatientIds: [],
        walletBalanceInr: 200,
        walletSafetyPin: '5182',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 20).toISOString(),
          lastOrderId: 'ord_seed_49_004',
          lastPaymentId: 'pay_seed_49_004',
        },
      },
      {
        id: 'user-staff-gyne-1',
        growLifeUserId: 'GRW-DR-2015',
        phone: '+919820111235',
        name: 'Dr. Kavita Subramanian, MS (OB-GYN)',
        role: 'staff',
        staffId: 'staff-gyne-1',
        specialty: 'doctor-visit',
        registrationNumber: 'KMC-68305',
        address: 'HSR Women & Maternal Wellness Desk, Bengaluru',
        coords: { lat: 12.9121, lng: 77.6446 },
        favoriteStaffIds: [],
        favoritePatientIds: [],
        walletBalanceInr: 200,
        walletSafetyPin: '6249',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 20).toISOString(),
          lastOrderId: 'ord_seed_49_005',
          lastPaymentId: 'pay_seed_49_005',
        },
      },
      {
        id: 'user-ambulance-1',
        growLifeUserId: 'GRW-AM-2017',
        phone: '+919845111108',
        name: 'Vikram Rathore · Rapid ALS Ambulance',
        role: 'staff',
        staffId: 'staff-amb-1',
        specialty: 'ambulance-service',
        registrationNumber: 'KA03-AMB-4410',
        address: 'CMH Road Emergency Bay, Indiranagar, Bengaluru',
        coords: { lat: 12.9789, lng: 77.6321 },
        favoriteStaffIds: ['staff-doc-1'],
        favoritePatientIds: [],
        walletBalanceInr: 250,
        walletSafetyPin: '4410',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 24).toISOString(),
          lastOrderId: 'ord_seed_49_006',
          lastPaymentId: 'pay_seed_49_006',
        },
      },
      {
        id: 'user-ambulance-pending-1',
        growLifeUserId: 'GRW-AM-2019',
        phone: '+919845111109',
        name: 'Rajesh Shetty · Lifeguard Ambulance',
        role: 'staff',
        staffId: 'staff-amb-pending-1',
        specialty: 'ambulance-service',
        registrationNumber: 'KA05-AMB-9920',
        address: 'Jayanagar 4th Block Dispatch Yard, Bengaluru',
        coords: { lat: 12.9299, lng: 77.5838 },
        favoriteStaffIds: [],
        favoritePatientIds: [],
        walletBalanceInr: 100,
        walletSafetyPin: '9920',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 24).toISOString(),
          lastOrderId: 'ord_seed_49_007',
          lastPaymentId: 'pay_seed_49_007',
        },
      },
      {
        id: 'user-admin-1',
        growLifeUserId: 'GRW-AD-9001',
        phone: '+919900000001',
        name: 'Dr. Vikram Kulkarni (Verification Officer)',
        role: 'admin',
        address: 'Grow-Life Clinical Governance Desk, Bengaluru',
        coords: { lat: 12.9716, lng: 77.5946 },
        favoriteStaffIds: [],
        favoritePatientIds: [],
        walletBalanceInr: 500,
        walletSafetyPin: '9042',
        walletLocked: false,
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: 49,
          status: 'active',
          renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 28).toISOString(),
          lastOrderId: 'ord_seed_49_003',
          lastPaymentId: 'pay_seed_49_003',
        },
      },
    ],
    staff: [
      {
        id: 'staff-doc-1',
        name: 'Dr. Meera Nair, MD',
        roleTitle: 'Senior Allopathic Physician',
        discipline: 'allopathic',
        qualificationLevel: 'postgraduate',
        isDoctor: true,
        qualificationDegree: 'MBBS, MD (Internal Medicine)',
        qualificationBadge: 'MD Internal Medicine (Post-Grad) · 11 yrs',
        specializations: [
          'Acute Fever & Viral Infections',
          'Respiratory & Nebulization',
          'Diabetes & Hypertension Care',
        ],
        presentAvailabilityLabel: 'On Duty Now · 9 min away',
        avatarUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
        homeVisitFeeInr: 799,
        videoRatePerMinInr: 25,
        serviceIds: ['doctor-visit'],
        registrationNumber: 'KMC-84920',
        experienceYears: 11,
        rating: 4.9,
        ratingCount: 148,
        completedVisits: 412,
        verificationStatus: 'verified',
        verifiedAt: '2026-09-10T09:00:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9688,
          lng: 77.6321,
          headingDeg: 35,
          speedKmh: 24,
          etaMinutes: 9,
          statusLabel: 'En route on 12th Main Rd',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-101',
            type: 'Medical Registration (NMC)',
            fileName: 'kmc_registration_84920.pdf',
            fileSizeKb: 420,
            checksumSha256: sha256Hex('kmc_registration_84920.pdf'),
            uploadedAt: '2026-09-08T11:20:00.000Z',
            status: 'verified',
            reviewerNotes: 'Verified with Karnataka Medical Council registry.',
          },
          {
            id: 'doc-102',
            type: 'Government Photo ID (Aadhaar)',
            fileName: 'aadhaar_ekyc_masked.pdf',
            fileSizeKb: 215,
            checksumSha256: sha256Hex('aadhaar_ekyc_masked.pdf'),
            uploadedAt: '2026-09-08T11:22:00.000Z',
            status: 'verified',
          },
          {
            id: 'doc-103',
            type: 'Police Clearance Certificate',
            fileName: 'pcc_bengaluru_2026.pdf',
            fileSizeKb: 310,
            checksumSha256: sha256Hex('pcc_bengaluru_2026.pdf'),
            uploadedAt: '2026-09-08T11:25:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-doc-2',
        name: 'Dr. Vikramaditya Sen, MBBS',
        roleTitle: 'Allopathic General Physician',
        discipline: 'allopathic',
        qualificationLevel: 'graduate',
        isDoctor: true,
        qualificationDegree: 'MBBS (Graduation · NMC Registered)',
        qualificationBadge: 'MBBS General Physician (Graduate) · 8 yrs',
        specializations: [
          'Pediatric & Senior Home Care',
          'Gastroenterology & Hydration IV',
          'Post-Surgical Clinical Review',
        ],
        presentAvailabilityLabel: 'Available Now · 12 min away',
        avatarUrl: '/src/assets/images/grow_life_hero_care_1795882004620.jpg',
        homeVisitFeeInr: 499,
        videoRatePerMinInr: 16,
        serviceIds: ['doctor-visit'],
        registrationNumber: 'KMC-91244',
        experienceYears: 8,
        rating: 4.82,
        ratingCount: 97,
        completedVisits: 289,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-02T09:00:00.000Z',
        walletBalanceInr: 240,
        currentLocation: {
          lat: 12.9718,
          lng: 77.6285,
          headingDeg: 62,
          speedKmh: 22,
          etaMinutes: 12,
          statusLabel: 'Active near Halasuru Hub',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-104',
            type: 'Medical Registration (NMC)',
            fileName: 'kmc_registration_91244.pdf',
            fileSizeKb: 390,
            checksumSha256: sha256Hex('kmc_registration_91244.pdf'),
            uploadedAt: '2026-10-01T10:10:00.000Z',
            status: 'verified',
            reviewerNotes: 'Active NMC MBBS graduation registration verified.',
          },
        ],
      },
      {
        id: 'staff-pedia-1',
        name: 'Dr. Rohini Deshmukh, MD',
        roleTitle: 'Senior Pediatrician (Child Specialist)',
        discipline: 'pediatrician',
        qualificationLevel: 'postgraduate',
        isDoctor: true,
        qualificationDegree: 'MBBS, MD (Pediatrics) · IAP Fellow',
        qualificationBadge: 'MD Pediatrics (Post-Grad) · 10 yrs',
        specializations: [
          'Infant & Child Fever, Cough & Growth Check',
          'Pediatric Immunization & Nutrition Counsel',
          'Neonatal Follow-Up & Allergy Care',
        ],
        presentAvailabilityLabel: 'On Duty Now · 11 min away',
        avatarUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
        homeVisitFeeInr: 799,
        videoRatePerMinInr: 25,
        serviceIds: ['doctor-visit'],
        registrationNumber: 'KMC-77412',
        experienceYears: 10,
        rating: 4.94,
        ratingCount: 118,
        completedVisits: 315,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-04T09:00:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9742,
          lng: 77.6419,
          headingDeg: 48,
          speedKmh: 20,
          etaMinutes: 11,
          statusLabel: 'On pediatric home round in Indiranagar',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-105',
            type: 'Medical Registration (NMC)',
            fileName: 'kmc_md_pediatrics_77412.pdf',
            fileSizeKb: 410,
            checksumSha256: sha256Hex('kmc_md_pediatrics_77412.pdf'),
            uploadedAt: '2026-10-03T10:00:00.000Z',
            status: 'verified',
            reviewerNotes: 'Verified MD Pediatrics & IAP fellowship credentials.',
          },
        ],
      },
      {
        id: 'staff-gyne-1',
        name: 'Dr. Kavita Subramanian, MS',
        roleTitle: 'Senior Gynecologist & Obstetrician',
        discipline: 'gynecology',
        qualificationLevel: 'postgraduate',
        isDoctor: true,
        qualificationDegree: 'MBBS, MS (Obstetrics & Gynecology)',
        qualificationBadge: 'MS OB-GYN (Post-Grad) · 13 yrs',
        specializations: [
          'Prenatal & Postnatal Home Assessment',
          'PCOS, Menstrual & Hormonal Care',
          'Maternal Vitals & Lactation Support',
        ],
        presentAvailabilityLabel: 'On Duty Now · 13 min away',
        avatarUrl: '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
        homeVisitFeeInr: 849,
        videoRatePerMinInr: 26,
        serviceIds: ['doctor-visit'],
        registrationNumber: 'KMC-68305',
        experienceYears: 13,
        rating: 4.96,
        ratingCount: 134,
        completedVisits: 362,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-05T09:00:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9521,
          lng: 77.6382,
          headingDeg: 25,
          speedKmh: 21,
          etaMinutes: 13,
          statusLabel: 'En route from Koramangala Women Wellness Desk',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-106',
            type: 'Medical Registration (NMC)',
            fileName: 'kmc_ms_obgyn_68305.pdf',
            fileSizeKb: 430,
            checksumSha256: sha256Hex('kmc_ms_obgyn_68305.pdf'),
            uploadedAt: '2026-10-04T10:00:00.000Z',
            status: 'verified',
            reviewerNotes: 'Verified MS Obstetrics & Gynecology specialist registration.',
          },
        ],
      },
      {
        id: 'staff-ayur-1',
        name: 'Vaidya Ananya Iyer, MD (Ayurveda)',
        roleTitle: 'Senior Ayurveda Physician',
        discipline: 'ayurveda',
        qualificationLevel: 'postgraduate',
        isDoctor: true,
        qualificationDegree: 'BAMS, MD (Kayachikitsa)',
        qualificationBadge: 'MD Ayurveda (Post-Grad) · 12 yrs',
        specializations: [
          'Nadi Pariksha & Panchakarma Prescription',
          'Chronic Joint & Lumbar Vata Care',
          'Metabolic & Gut Rasayana',
        ],
        presentAvailabilityLabel: 'On Duty Now · 15 min away',
        avatarUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
        homeVisitFeeInr: 699,
        videoRatePerMinInr: 20,
        serviceIds: ['panchakarma'],
        registrationNumber: 'KAUPB-11408',
        experienceYears: 12,
        rating: 5.0,
        ratingCount: 86,
        completedVisits: 240,
        verificationStatus: 'verified',
        verifiedAt: '2026-09-25T16:00:00.000Z',
        walletBalanceInr: 260,
        currentLocation: {
          lat: 12.9891,
          lng: 77.6302,
          headingDeg: 145,
          speedKmh: 16,
          etaMinutes: 15,
          statusLabel: 'Preparing herbal kit in Ulsoor',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-501',
            type: 'Ayurveda BAMS Registration',
            fileName: 'kaupb_bams_11408.pdf',
            fileSizeKb: 460,
            checksumSha256: sha256Hex('kaupb_bams_11408.pdf'),
            uploadedAt: '2026-09-24T10:30:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-ayur-2',
        name: 'Dr. Raghavendra Joshi, BAMS',
        roleTitle: 'Ayurveda Physician',
        discipline: 'ayurveda',
        qualificationLevel: 'graduate',
        isDoctor: true,
        qualificationDegree: 'BAMS (Ayurvedacharya · Graduation)',
        qualificationBadge: 'BAMS Ayurveda (Graduate) · 9 yrs',
        specializations: [
          'Migraine, Stress & Sleep Balance',
          'Special Panchakarma Rx Supervision',
          'Digestive Agni & Acidity Protocol',
        ],
        presentAvailabilityLabel: 'Available Now · 19 min away',
        avatarUrl: '/src/assets/images/service_panchakarma_1795882004954.jpg',
        homeVisitFeeInr: 449,
        videoRatePerMinInr: 14,
        serviceIds: ['panchakarma'],
        registrationNumber: 'KAUPB-14922',
        experienceYears: 9,
        rating: 4.85,
        ratingCount: 74,
        completedVisits: 195,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-08T11:30:00.000Z',
        walletBalanceInr: 220,
        currentLocation: {
          lat: 12.9651,
          lng: 77.6415,
          headingDeg: 110,
          speedKmh: 18,
          etaMinutes: 19,
          statusLabel: 'Available near Jeevanbheema Nagar',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-502',
            type: 'Ayurveda BAMS Registration',
            fileName: 'kaupb_bams_14922.pdf',
            fileSizeKb: 410,
            checksumSha256: sha256Hex('kaupb_bams_14922.pdf'),
            uploadedAt: '2026-10-07T09:30:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-homeo-1',
        name: 'Dr. Aarushi Kulkarni, MD (Hom.)',
        roleTitle: 'Senior Homeopathy Physician',
        discipline: 'homeopathy',
        qualificationLevel: 'postgraduate',
        isDoctor: true,
        qualificationDegree: 'BHMS, MD (Homeopathic Materia Medica)',
        qualificationBadge: 'MD Homeopathy (Post-Grad) · 10 yrs',
        specializations: [
          'Allergic Rhinitis, Asthma & Skin Care',
          'Pediatric Constitutional Remedies',
          'Hormonal & Migraine Management',
        ],
        presentAvailabilityLabel: 'On Duty Now · Video & Home',
        avatarUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
        homeVisitFeeInr: 599,
        videoRatePerMinInr: 18,
        serviceIds: ['doctor-visit'],
        registrationNumber: 'KBHMC-6214',
        experienceYears: 10,
        rating: 4.87,
        ratingCount: 64,
        completedVisits: 172,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-14T09:00:00.000Z',
        walletBalanceInr: 210,
        currentLocation: {
          lat: 12.9762,
          lng: 77.6371,
          headingDeg: 80,
          speedKmh: 15,
          etaMinutes: 14,
          statusLabel: 'Consulting near Indiranagar 100ft Rd',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-510',
            type: 'Medical Registration (NMC)',
            fileName: 'kbhmc_md_hom_6214.pdf',
            fileSizeKb: 375,
            checksumSha256: sha256Hex('kbhmc_md_hom_6214.pdf'),
            uploadedAt: '2026-10-13T10:00:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-dental-1',
        name: 'Dr. Karanveer Singh, BDS',
        roleTitle: 'Dental Health & Oral Medicine Doctor',
        discipline: 'dental',
        qualificationLevel: 'graduate',
        isDoctor: true,
        qualificationDegree: 'BDS (Dental Council Registered · Graduation)',
        qualificationBadge: 'BDS Dental Surgeon (Graduate) · 7 yrs',
        specializations: [
          'Acute Toothache & Abscess Triage',
          'Post-Extraction Pain & Dressing Care',
          'Oral Ulcer & Gum Infection Consult',
        ],
        presentAvailabilityLabel: 'Available Now · Video & Home Triage',
        avatarUrl: '/src/assets/images/fresh_care_dental_health_1797331426656.jpg',
        homeVisitFeeInr: 449,
        videoRatePerMinInr: 15,
        serviceIds: ['dental-health', 'doctor-visit'],
        registrationNumber: 'KSDC-24819',
        experienceYears: 7,
        rating: 4.78,
        ratingCount: 52,
        completedVisits: 138,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-16T09:00:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9695,
          lng: 77.6442,
          headingDeg: 170,
          speedKmh: 19,
          etaMinutes: 16,
          statusLabel: 'Near HAL 2nd Stage',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-511',
            type: 'Dental Council Registration (DCI)',
            fileName: 'ksdc_bds_24819.pdf',
            fileSizeKb: 350,
            checksumSha256: sha256Hex('ksdc_bds_24819.pdf'),
            uploadedAt: '2026-10-15T10:00:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-dental-2',
        name: 'Dr. Neha Deshpande, MDS',
        roleTitle: 'Senior Dental Surgeon & Prosthodontics Specialist',
        discipline: 'dental',
        qualificationLevel: 'postgraduate',
        isDoctor: true,
        qualificationDegree: 'MDS Endodontics & Senior Oral Rehab (DCI)',
        qualificationBadge: 'MDS Dental Specialist (Post-Grad) · 10 yrs',
        specializations: [
          'Senior Denture & Implant Checkups',
          'Root Canal & Severe Toothache Emergency',
          'Portable Scaling & Gum Care at Home',
        ],
        presentAvailabilityLabel: 'On Duty Now · 14 min away',
        avatarUrl: '/src/assets/images/fresh_care_dental_health_1797331426656.jpg',
        homeVisitFeeInr: 649,
        videoRatePerMinInr: 20,
        serviceIds: ['dental-health', 'doctor-visit'],
        registrationNumber: 'KSDC-18340',
        experienceYears: 10,
        rating: 4.91,
        ratingCount: 89,
        completedVisits: 241,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-16T11:30:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9768,
          lng: 77.6382,
          headingDeg: 45,
          speedKmh: 21,
          etaMinutes: 14,
          statusLabel: 'Carrying portable dental triage kit near 12th Main',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-512',
            type: 'Dental Council Registration (DCI)',
            fileName: 'ksdc_mds_18340.pdf',
            fileSizeKb: 412,
            checksumSha256: sha256Hex('ksdc_mds_18340.pdf'),
            uploadedAt: '2026-10-16T10:00:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-nurse-1',
        name: 'Kavya Menon, B.Sc Nursing',
        roleTitle: 'Trusted Home-Care Nurse',
        discipline: 'nursing',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'B.Sc (Hons) Critical Care Nursing',
        qualificationBadge: 'B.Sc Critical Care Nursing · 8 yrs',
        specializations: [
          'Sterile IV Infusion & Cannulation',
          'Post-Surgical Wound Dressing',
          'Senior Vitals & Palliative Care',
        ],
        presentAvailabilityLabel: 'On Duty Now · 14 min away',
        avatarUrl: '/src/assets/images/nurse_care_portrait_1795966766916.jpg',
        serviceIds: ['nursing-care'],
        registrationNumber: 'KNC-31204',
        experienceYears: 8,
        rating: 4.8,
        ratingCount: 112,
        completedVisits: 328,
        verificationStatus: 'verified',
        verifiedAt: '2026-09-14T10:15:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9841,
          lng: 77.6485,
          headingDeg: 210,
          speedKmh: 18,
          etaMinutes: 14,
          statusLabel: 'Active near CMH Road',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-201',
            type: 'Nursing Council License',
            fileName: 'knc_license_31204.pdf',
            fileSizeKb: 380,
            checksumSha256: sha256Hex('knc_license_31204.pdf'),
            uploadedAt: '2026-09-12T08:00:00.000Z',
            status: 'verified',
          },
          {
            id: 'doc-202',
            type: 'Police Clearance Certificate',
            fileName: 'pcc_kavya_2026.pdf',
            fileSizeKb: 290,
            checksumSha256: sha256Hex('pcc_kavya_2026.pdf'),
            uploadedAt: '2026-09-12T08:05:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-physio-1',
        name: 'Dr. Siddharth Rao, MPT',
        roleTitle: 'Orthopedic, Neuro & Speech Rehab Physiotherapist',
        discipline: 'physiotherapy',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'MPT (Orthopedics, Neuro & Speech Rehab)',
        qualificationBadge: 'MPT Ortho, Neuro & Speech · 9 yrs',
        specializations: [
          'Speech & Swallowing (SLP) Rehab',
          'Stroke Neuro & Knee Replacement',
          'Portable TENS, IFT & Ultrasound',
        ],
        presentAvailabilityLabel: 'On Duty Now · 18 min away',
        avatarUrl: '/src/assets/images/physio_specialist_portrait_1795966767893.jpg',
        serviceIds: ['physiotherapy'],
        registrationNumber: 'IAP-55192',
        experienceYears: 9,
        rating: 4.7,
        ratingCount: 94,
        completedVisits: 274,
        verificationStatus: 'verified',
        verifiedAt: '2026-09-18T14:30:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9612,
          lng: 77.6389,
          headingDeg: 0,
          speedKmh: 0,
          etaMinutes: 18,
          statusLabel: 'Stationed at Domlur Hub',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-301',
            type: 'Physiotherapy Degree (BPT/MPT)',
            fileName: 'mpt_ortho_degree_55192.pdf',
            fileSizeKb: 512,
            checksumSha256: sha256Hex('mpt_ortho_degree_55192.pdf'),
            uploadedAt: '2026-09-17T09:10:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-pk-1',
        name: 'Nandini Kulkarni',
        roleTitle: 'Certified Panchakarma Therapist',
        discipline: 'panchakarma',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'Diploma in Panchakarma & Abhyanga (BAMS-Supervised)',
        qualificationBadge: 'Panchakarma Therapist · 7 yrs',
        specializations: [
          'Warm Abhyanga & Herbal Swedana',
          'Shirodhara Stress Therapy',
          'Kati, Janu & Nasya Therapies',
        ],
        presentAvailabilityLabel: 'Available Now · 17 min away',
        avatarUrl: '/src/assets/images/service_panchakarma_1795882004954.jpg',
        serviceIds: ['panchakarma'],
        registrationNumber: 'PKT-30412',
        experienceYears: 7,
        rating: 4.88,
        ratingCount: 68,
        completedVisits: 184,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-12T10:00:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9804,
          lng: 77.6245,
          headingDeg: 95,
          speedKmh: 19,
          etaMinutes: 17,
          statusLabel: 'Carrying portable steam & taila kit',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-503',
            type: 'Ayurveda BAMS Registration',
            fileName: 'panchakarma_therapist_cert_30412.pdf',
            fileSizeKb: 360,
            checksumSha256: sha256Hex('panchakarma_therapist_cert_30412.pdf'),
            uploadedAt: '2026-10-11T09:00:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-lab-1',
        name: 'Rohan Deshmukh',
        roleTitle: 'Doorstep NABL Lab Phlebotomist',
        discipline: 'lab-diagnostics',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'DMLT · NABL Cold-Chain Certified',
        qualificationBadge: 'DMLT · NABL Cold-Chain · 6 yrs',
        specializations: [
          'Fasting CBC, HbA1c, Thyroid & Lipid',
          '2–8 °C Cold-Chain Specimen Transit',
          'Painless Butterfly Needle Draw',
        ],
        presentAvailabilityLabel: 'Cold-Chain Van Ready · 11 min away',
        avatarUrl: '/src/assets/images/service_lab_diagnostics_1795882005488.jpg',
        serviceIds: ['lab-test'],
        registrationNumber: 'NABL-PH-9021',
        experienceYears: 6,
        rating: 4.6,
        ratingCount: 203,
        completedVisits: 615,
        verificationStatus: 'verified',
        verifiedAt: '2026-09-21T09:00:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9742,
          lng: 77.6512,
          headingDeg: 290,
          speedKmh: 28,
          etaMinutes: 11,
          statusLabel: 'Cold-chain van on HAL 2nd Stage',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-401',
            type: 'NABL Phlebotomy Certificate',
            fileName: 'nabl_coldchain_9021.pdf',
            fileSizeKb: 340,
            checksumSha256: sha256Hex('nabl_coldchain_9021.pdf'),
            uploadedAt: '2026-09-20T12:00:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-psych-1',
        name: 'Dr. Kavita Iyer, M.Phil (RCI)',
        roleTitle: 'Clinical Psychologist & CBT Specialist',
        discipline: 'psychology',
        qualificationLevel: 'postgraduate',
        isDoctor: true,
        qualificationDegree: 'M.Phil Clinical Psychology (RCI Licensed)',
        qualificationBadge: 'M.Phil Clinical Psych (RCI) · 10 yrs',
        specializations: [
          'CBT for Anxiety, Panic & Stress',
          'CBT-I Sleep & Insomnia Recovery',
          'Post-Illness Emotional Recovery',
        ],
        presentAvailabilityLabel: 'On Duty Now · Home & Video',
        avatarUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
        homeVisitFeeInr: 799,
        videoRatePerMinInr: 20,
        serviceIds: ['psychology-therapy'],
        registrationNumber: 'RCI-A68421',
        experienceYears: 10,
        rating: 4.94,
        ratingCount: 112,
        completedVisits: 318,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-02T11:00:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9718,
          lng: 77.6419,
          headingDeg: 110,
          speedKmh: 18,
          etaMinutes: 14,
          statusLabel: 'Near Indiranagar 100 Feet Rd',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-601',
            type: 'Psychology Council License (RCI)',
            fileName: 'rci_clinical_psych_a68421.pdf',
            fileSizeKb: 385,
            checksumSha256: sha256Hex('rci_clinical_psych_a68421.pdf'),
            uploadedAt: '2026-10-01T10:15:00.000Z',
            status: 'verified',
            reviewerNotes: 'Verified with Rehabilitation Council of India CRR.',
          },
        ],
      },
      {
        id: 'staff-psych-2',
        name: 'Raghavendra Kulkarni, M.Sc',
        roleTitle: 'Counseling & Mind-Body Recovery Psychologist',
        discipline: 'psychology',
        qualificationLevel: 'graduate',
        isDoctor: true,
        qualificationDegree: 'M.Sc Counseling Psychology · Trauma & Caregiver Support',
        qualificationBadge: 'M.Sc Counseling Psych · 7 yrs',
        specializations: [
          'Caregiver & Family Burnout Therapy',
          'Chronic Illness Emotional Pacing',
          'Mindfulness & Breath Grounding',
        ],
        presentAvailabilityLabel: 'Available Now · 16 min away',
        avatarUrl: '/src/assets/images/physio_specialist_portrait_1795966767893.jpg',
        homeVisitFeeInr: 599,
        videoRatePerMinInr: 15,
        serviceIds: ['psychology-therapy'],
        registrationNumber: 'RCI-B49103',
        experienceYears: 7,
        rating: 4.86,
        ratingCount: 74,
        completedVisits: 196,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-08T09:30:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9545,
          lng: 77.6284,
          headingDeg: 215,
          speedKmh: 21,
          etaMinutes: 16,
          statusLabel: 'Stationed at Koramangala 4th Block',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-602',
            type: 'Psychology Council License (RCI)',
            fileName: 'counseling_psych_b49103.pdf',
            fileSizeKb: 310,
            checksumSha256: sha256Hex('counseling_psych_b49103.pdf'),
            uploadedAt: '2026-10-07T08:40:00.000Z',
            status: 'verified',
          },
        ],
      },
      {
        id: 'staff-amb-1',
        name: 'Vikram Rathore · Rapid ALS Ambulance',
        roleTitle: '24×7 Ambulance Operator & Certified EMT',
        discipline: 'ambulance',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'BLS / ALS Emergency Medical Technician · RTO Permit KA-03-AMB-108',
        qualificationBadge: 'ALS ICU Ambulance + EMT · 8 yrs',
        specializations: [
          'Cardiac & Stroke Emergency Transfer',
          'Onboard Oxygen & Multipara Monitor',
          'Senior Stretcher & Hospital Discharge Transport',
        ],
        presentAvailabilityLabel: 'On Standby Now · 8 min away',
        avatarUrl: '/src/assets/images/fresh_care_ambulance_service_1797331427926.jpg',
        homeVisitFeeInr: 999,
        serviceIds: ['ambulance-service'],
        registrationNumber: 'KA03-AMB-4410',
        experienceYears: 8,
        rating: 4.92,
        ratingCount: 146,
        completedVisits: 412,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-10T08:00:00.000Z',
        walletBalanceInr: 250,
        currentLocation: {
          lat: 12.9789,
          lng: 77.6321,
          headingDeg: 65,
          speedKmh: 34,
          etaMinutes: 8,
          statusLabel: 'Oxygen & ICU Ambulance stationed near CMH Junction',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-701',
            type: 'Ambulance Registration & Permit',
            fileName: 'ka03_als_ambulance_permit_4410.pdf',
            fileSizeKb: 420,
            checksumSha256: sha256Hex('ka03_als_ambulance_permit_4410.pdf'),
            uploadedAt: '2026-10-09T11:00:00.000Z',
            status: 'verified',
            documentNumber: 'KA03-AMB-PERMIT-4410',
            vehicleNumber: 'KA-03-G-4410',
            expiryDate: '2028-10-09',
            verifiedByName: 'Dr. Vikram Kulkarni (Verification Officer)',
            verifiedAt: '2026-10-10T08:00:00.000Z',
            reviewerNotes: 'RTO ALS ambulance commercial permit verified.',
          },
          {
            id: 'doc-701b',
            type: 'Vehicle Insurance & Fitness Certificate',
            fileName: 'ka03_insurance_fitness_4410.pdf',
            fileSizeKb: 315,
            checksumSha256: sha256Hex('ka03_insurance_fitness_4410.pdf'),
            uploadedAt: '2026-10-09T11:02:00.000Z',
            status: 'verified',
            documentNumber: 'INS-KA03-889210',
            vehicleNumber: 'KA-03-G-4410',
            expiryDate: '2027-09-30',
            verifiedByName: 'Dr. Vikram Kulkarni (Verification Officer)',
            verifiedAt: '2026-10-10T08:00:00.000Z',
            reviewerNotes: 'Comprehensive motor insurance & Form 38 fitness valid.',
          },
          {
            id: 'doc-701c',
            type: 'Driver Commercial License & EMT Cert',
            fileName: 'driver_dl_emt_vikram_4410.pdf',
            fileSizeKb: 280,
            checksumSha256: sha256Hex('driver_dl_emt_vikram_4410.pdf'),
            uploadedAt: '2026-10-09T11:03:00.000Z',
            status: 'verified',
            documentNumber: 'KA03-20160044102',
            vehicleNumber: 'KA-03-G-4410',
            expiryDate: '2029-05-18',
            verifiedByName: 'Dr. Vikram Kulkarni (Verification Officer)',
            verifiedAt: '2026-10-10T08:00:00.000Z',
            reviewerNotes: 'Transport badge DL & BLS/ALS EMT certificate verified.',
          },
          {
            id: 'doc-701d',
            type: 'Medical Oxygen & Equipment Checklist',
            fileName: 'o2_aed_stretcher_audit_4410.pdf',
            fileSizeKb: 245,
            checksumSha256: sha256Hex('o2_aed_stretcher_audit_4410.pdf'),
            uploadedAt: '2026-10-09T11:04:00.000Z',
            status: 'verified',
            documentNumber: 'EQ-ALS-2026-441',
            vehicleNumber: 'KA-03-G-4410',
            expiryDate: '2027-04-30',
            verifiedByName: 'Dr. Vikram Kulkarni (Verification Officer)',
            verifiedAt: '2026-10-10T08:00:00.000Z',
            reviewerNotes: 'Dual B-type O2 cylinders, AED & suction pump audited.',
          },
          {
            id: 'doc-702',
            type: 'Police Clearance Certificate',
            fileName: 'pcc_vikram_ambulance.pdf',
            fileSizeKb: 265,
            checksumSha256: sha256Hex('pcc_vikram_ambulance.pdf'),
            uploadedAt: '2026-10-09T11:05:00.000Z',
            status: 'verified',
            documentNumber: 'BLR-PCC-441098',
            verifiedByName: 'Dr. Vikram Kulkarni (Verification Officer)',
            verifiedAt: '2026-10-10T08:00:00.000Z',
            reviewerNotes: 'Police clearance verified.',
          },
        ],
      },
      {
        id: 'staff-amb-2',
        name: 'Suresh Gowda · CareLine BLS Ambulance',
        roleTitle: 'Patient Transport & Oxygen Ambulance Partner',
        discipline: 'ambulance',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'Emergency Trauma First-Responder · Commercial Ambulance Owner',
        qualificationBadge: 'BLS Oxygen Ambulance · 6 yrs',
        specializations: [
          'Hospital Follow-up & Dialysis Transfer',
          'Wheelchair, Stretcher & Oxygen Support',
          'Non-Emergency Inter-Hospital Shift',
        ],
        presentAvailabilityLabel: 'On Duty Now · 11 min away',
        avatarUrl: '/src/assets/images/fresh_care_ambulance_service_1797331427926.jpg',
        homeVisitFeeInr: 899,
        serviceIds: ['ambulance-service'],
        registrationNumber: 'KA01-AMB-7821',
        experienceYears: 6,
        rating: 4.85,
        ratingCount: 92,
        completedVisits: 289,
        verificationStatus: 'verified',
        verifiedAt: '2026-10-14T10:30:00.000Z',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9668,
          lng: 77.6494,
          headingDeg: 310,
          speedKmh: 30,
          etaMinutes: 11,
          statusLabel: 'BLS Oxygen Van ready near Domlur Ring Rd',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-703',
            type: 'Ambulance Registration & Permit',
            fileName: 'ka01_bls_ambulance_permit_7821.pdf',
            fileSizeKb: 380,
            checksumSha256: sha256Hex('ka01_bls_ambulance_permit_7821.pdf'),
            uploadedAt: '2026-10-13T15:00:00.000Z',
            status: 'verified',
            documentNumber: 'KA01-AMB-PERMIT-7821',
            vehicleNumber: 'KA-01-G-7821',
            expiryDate: '2028-06-30',
            verifiedByName: 'Dr. Vikram Kulkarni (Verification Officer)',
            verifiedAt: '2026-10-14T10:30:00.000Z',
          },
          {
            id: 'doc-704',
            type: 'Vehicle Insurance & Fitness Certificate',
            fileName: 'ka01_insurance_fitness_7821.pdf',
            fileSizeKb: 290,
            checksumSha256: sha256Hex('ka01_insurance_fitness_7821.pdf'),
            uploadedAt: '2026-10-13T15:04:00.000Z',
            status: 'verified',
            documentNumber: 'INS-KA01-782190',
            vehicleNumber: 'KA-01-G-7821',
            expiryDate: '2027-08-15',
            verifiedByName: 'Dr. Vikram Kulkarni (Verification Officer)',
            verifiedAt: '2026-10-14T10:30:00.000Z',
          },
        ],
      },
      {
        id: 'staff-amb-pending-1',
        name: 'Rajesh Shetty · Lifeguard Ambulance',
        roleTitle: 'Ambulance Owner & BLS Operator (Applicant)',
        discipline: 'ambulance',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'BLS Oxygen Stretcher Van · RTO Commercial Permit Applicant',
        qualificationBadge: 'BLS Oxygen Van · Applicant',
        specializations: [
          'Hospital Transfer & Oxygen Support',
          'Senior Citizen Stretcher Assist',
        ],
        presentAvailabilityLabel: 'Awaiting Vehicle & EMT Document Review',
        avatarUrl: '/src/assets/images/fresh_care_ambulance_service_1797331427926.jpg',
        serviceIds: ['ambulance-service'],
        registrationNumber: 'KA05-AMB-9920',
        experienceYears: 4,
        rating: 4.7,
        ratingCount: 12,
        completedVisits: 0,
        verificationStatus: 'pending',
        verifiedAt: null,
        walletBalanceInr: 100,
        currentLocation: {
          lat: 12.9299,
          lng: 77.5838,
          headingDeg: 180,
          speedKmh: 0,
          etaMinutes: 16,
          statusLabel: 'Awaiting ambulance RC & insurance clearance',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-705',
            type: 'Ambulance Registration & Permit',
            fileName: 'ka05_rto_ambulance_rc_9920.pdf',
            fileSizeKb: 410,
            checksumSha256: sha256Hex('ka05_rto_ambulance_rc_9920.pdf'),
            uploadedAt: '2026-12-01T09:15:00.000Z',
            status: 'pending',
            documentNumber: 'KA05-AMB-PERMIT-9920',
            vehicleNumber: 'KA-05-AG-9920',
            expiryDate: '2028-11-30',
          },
          {
            id: 'doc-706',
            type: 'Vehicle Insurance & Fitness Certificate',
            fileName: 'ka05_motor_insurance_9920.pdf',
            fileSizeKb: 318,
            checksumSha256: sha256Hex('ka05_motor_insurance_9920.pdf'),
            uploadedAt: '2026-12-01T09:18:00.000Z',
            status: 'pending',
            documentNumber: 'INS-KA05-992011',
            vehicleNumber: 'KA-05-AG-9920',
            expiryDate: '2027-11-15',
          },
        ],
      },
      {
        id: 'staff-pending-1',
        name: 'Dr. Arjun Verma, BPT',
        roleTitle: 'Sports & Spine Physiotherapist (Applicant)',
        discipline: 'physiotherapy',
        qualificationLevel: 'allied',
        isDoctor: false,
        qualificationDegree: 'BPT (Sports Rehabilitation)',
        qualificationBadge: 'BPT Sports Rehab · 5 yrs',
        specializations: [
          'Sports Injury Taping & Rehab',
          'Lumbar Posture Ergonomics',
        ],
        presentAvailabilityLabel: 'Pending License Clearance',
        avatarUrl: '/src/assets/images/service_physiotherapy_1795882004843.jpg',
        serviceIds: ['physiotherapy'],
        registrationNumber: 'IAP-77831',
        experienceYears: 5,
        rating: 4.5,
        ratingCount: 18,
        completedVisits: 0,
        verificationStatus: 'pending',
        verifiedAt: null,
        currentLocation: {
          lat: 12.9592,
          lng: 77.6481,
          headingDeg: 0,
          speedKmh: 0,
          etaMinutes: 20,
          statusLabel: 'Awaiting document clearance',
          updatedAt: now,
        },
        documents: [
          {
            id: 'doc-601',
            type: 'Physiotherapy Degree (BPT/MPT)',
            fileName: 'bpt_degree_arjun_77831.pdf',
            fileSizeKb: 645,
            checksumSha256: sha256Hex('bpt_degree_arjun_77831.pdf'),
            uploadedAt: '2026-11-27T14:20:00.000Z',
            status: 'pending',
          },
          {
            id: 'doc-602',
            type: 'Government Photo ID (Aadhaar)',
            fileName: 'aadhaar_arjun_masked.pdf',
            fileSizeKb: 198,
            checksumSha256: sha256Hex('aadhaar_arjun_masked.pdf'),
            uploadedAt: '2026-11-27T14:22:00.000Z',
            status: 'pending',
          },
          {
            id: 'doc-603',
            type: 'Police Clearance Certificate',
            fileName: 'pcc_arjun_bengaluru.pdf',
            fileSizeKb: 312,
            checksumSha256: sha256Hex('pcc_arjun_bengaluru.pdf'),
            uploadedAt: '2026-11-27T14:25:00.000Z',
            status: 'pending',
          },
        ],
      },
    ],
    visits: [
      {
        id: 'visit-1001',
        patientId: 'user-patient-1',
        patientName: 'Aarav Sharma',
        serviceId: 'doctor-visit',
        serviceName: 'Doctor Visit & Medication',
        staffId: 'staff-doc-1',
        staffName: 'Dr. Meera Nair, MD',
        staffRole: 'Senior General Physician',
        scheduledAt: futureVisit1,
        address: '402 Indiranagar 100 Feet Rd, Bengaluru',
        patientCoords: { lat: 12.9784, lng: 77.6408 },
        status: 'en_route',
        dispatchDecision: 'accepted',
        acceptedAt: now,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: 'visit-1001',
          patientName: 'Aarav Sharma',
          staffName: 'Dr. Meera Nair, MD',
          serviceName: 'Doctor Visit & Medication',
        }),
        amountPaidInr: 799,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_1001',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: 'Persistent sore throat and mild evening fever for 2 days.',
        reminderSent: true,
        createdAt: '2026-11-28T06:30:00.000Z',
      },
      {
        id: 'visit-1003',
        patientId: 'user-patient-1',
        patientName: 'Aarav Sharma',
        serviceId: 'doctor-visit',
        serviceName: 'Doctor Visit & Medication (Evening Follow-up)',
        staffId: 'staff-doc-1',
        staffName: 'Dr. Meera Nair, MD',
        staffRole: 'Senior General Physician',
        scheduledAt: new Date(Date.now() + 1000 * 60 * 115).toISOString(),
        address: '718 12th Main Rd, HAL 2nd Stage, Indiranagar, Bengaluru',
        patientCoords: { lat: 12.9711, lng: 77.6458 },
        status: 'scheduled',
        dispatchDecision: 'pending',
        acceptedAt: null,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: 'visit-1003',
          patientName: 'Aarav Sharma',
          staffName: 'Dr. Meera Nair, MD',
          serviceName: 'Doctor Visit & Medication (Evening Follow-up)',
        }),
        amountPaidInr: 799,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_1003',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: 'Post-fever vitals check, chest auscultation & SpO2 review.',
        reminderSent: false,
        createdAt: now,
      },
      {
        id: 'visit-1002',
        patientId: 'user-patient-1',
        patientName: 'Aarav Sharma',
        serviceId: 'lab-test',
        serviceName: 'Lab Test (Home Collection)',
        staffId: 'staff-lab-1',
        staffName: 'Rohan Deshmukh',
        staffRole: 'Certified NABL Phlebotomist',
        scheduledAt: futureVisit2,
        address: '402 Indiranagar 100 Feet Rd, Bengaluru',
        patientCoords: { lat: 12.9784, lng: 77.6408 },
        status: 'scheduled',
        dispatchDecision: 'pending',
        acceptedAt: null,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: 'visit-1002',
          patientName: 'Aarav Sharma',
          staffName: 'Rohan Deshmukh',
          serviceName: 'Lab Test (Home Collection)',
        }),
        amountPaidInr: 349,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_1002',
        paymentMethod: 'Card ·••4219',
        symptomsNote: 'Follow-up Vitamin D3 & CBC fasting check.',
        reminderSent: false,
        createdAt: '2026-11-28T07:10:00.000Z',
      },
      {
        id: 'visit-pkg-1005',
        patientId: 'user-patient-1',
        patientGrowLifeUserId: 'GRW-PT-1001',
        patientName: 'Aarav Sharma',
        serviceId: 'physiotherapy',
        serviceName: 'Physiotherapy · 5-Day Rehab Pack',
        staffId: 'staff-physio-1',
        staffGrowLifeUserId: 'GRW-PH-2008',
        staffName: 'Dr. Siddharth Rao, MPT',
        staffRole: 'Orthopedic Physiotherapist',
        scheduledAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        selectedSlotId: 'slot-morning',
        selectedSlotLabel: 'Morning Care (08:00–12:00)',
        address: '402 Indiranagar 100 Feet Rd, Bengaluru',
        patientCoords: { lat: 12.9784, lng: 77.6408 },
        status: 'in_progress',
        dispatchDecision: 'accepted',
        acceptedAt: now,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: 'visit-pkg-1005',
          patientName: 'Aarav Sharma',
          staffName: 'Dr. Siddharth Rao, MPT',
          serviceName: 'Physiotherapy · 5-Day Rehab Pack',
        }),
        therapyPackage: createTherapyPackageTracker({
          packageDays: 5,
          bundleDiscountPct: 8,
          packageLabel: '5-Day Rehab Bundle (8% Saved)',
          perSessionPriceInr: 549,
          bundleSavingsInr: 219.6,
          startAtIso: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
          slotLabel: 'Morning Care (08:00–12:00)',
          completedCount: 2,
          completedByName: 'Dr. Siddharth Rao, MPT',
          sampleNotes: [
            'Baseline knee flexion 85°, gentle isometric quads & ice compression done.',
            'Flexion improved to 100°, patellar glide & assisted heel slides completed.',
          ],
        }),
        amountPaidInr: 2525.4,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_pkg_1005',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: '5-day post-ACL knee mobility & gait recovery sessions at home.',
        clinicalSummary: 'Post-ACL knee flexion progressing well (85° → 100°). Zero joint effusion.',
        medicationsDispensed: ['Cryo cold-pack wrap', 'Isometric resistance band (Medium)'],
        consultationSummary: {
          diagnosis: 'Post-ACL Reconstruction Rehab · Phase 2 Mobility',
          clinicalFindings: 'Knee flexion improved from 85° to 100° over sessions 1–2; mild patellar tendon tightness without joint effusion.',
          vitalsSnapshot: 'BP 118/76 · Pulse 74 bpm · Swelling -1.2 cm',
          prescriptions: [
            {
              medication: 'Cryo Cold Compression Wrap',
              dosage: '15 min localized',
              frequency: 'Twice daily after exercises',
              duration: '5 days',
              notes: 'Keep barrier cloth over knee skin',
            },
            {
              medication: 'Assisted Heel Slides + Quad Sets',
              dosage: '3 sets × 12 reps',
              frequency: 'Morning & Evening',
              duration: 'Ongoing (Weeks 3–4)',
              notes: 'Stop immediately if sharp medial knee pain > 4/10',
            },
          ],
          followUpInstructions: 'Continue assisted heel slides and straight-leg raises twice daily. Avoid pivoting or deep squats until Session 5 clearance.',
          followUpDueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          warningSigns: 'Seek prompt review if sudden calf swelling, fever > 100.4°F, or knee locking occurs.',
          recordedByName: 'Dr. Siddharth Rao, MPT',
          recordedByRole: 'Orthopedic Physiotherapist',
          recordedAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
        },
        reminderSent: true,
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'visit-1004',
        patientId: 'user-staff-1',
        patientName: 'Dr. Meera Nair, MD',
        serviceId: 'nursing-care',
        serviceName: 'Nursing Care (Booked for Self)',
        staffId: 'staff-nurse-1',
        staffName: 'Kavya Menon, B.Sc Nursing',
        staffRole: 'Trusted Home-Care Nurse',
        scheduledAt: new Date(Date.now() + 1000 * 60 * 35).toISOString(),
        address: 'Koramangala Clinical Hub, Bengaluru',
        patientCoords: { lat: 12.9352, lng: 77.6245 },
        status: 'en_route',
        dispatchDecision: 'accepted',
        acceptedAt: now,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: 'visit-1004',
          patientName: 'Dr. Meera Nair, MD',
          staffName: 'Kavya Menon, B.Sc Nursing',
          serviceName: 'Nursing Care (Booked for Self)',
        }),
        amountPaidInr: 399,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_1004',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: 'IV hydration & vitals check booked by doctor for personal recovery.',
        reminderSent: true,
        createdAt: now,
      },
      {
        id: 'visit-amb-1006',
        patientId: 'user-patient-2',
        patientGrowLifeUserId: 'GRW-PT-1002',
        patientName: 'Meera Deshmukh',
        serviceId: 'ambulance-service',
        serviceName: 'Ambulance & Emergency Shift (ALS ICU)',
        staffId: 'staff-amb-1',
        staffGrowLifeUserId: 'GRW-AM-2017',
        staffName: 'Vikram Rathore · Rapid ALS Ambulance',
        staffRole: '24×7 Ambulance Operator & Certified EMT',
        scheduledAt: new Date(Date.now() + 1000 * 60 * 14).toISOString(),
        address: '58 HAL 3rd Stage, Indiranagar, Bengaluru',
        patientCoords: { lat: 12.9718, lng: 77.6512 },
        status: 'en_route',
        dispatchDecision: 'accepted',
        acceptedAt: now,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: 'visit-amb-1006',
          patientName: 'Meera Deshmukh',
          staffName: 'Vikram Rathore · Rapid ALS Ambulance',
          serviceName: 'Ambulance & Emergency Shift (ALS ICU)',
        }),
        amountPaidInr: 999,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_amb_1006',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: 'Sudden chest discomfort & breathlessness; ALS cardiac monitor + oxygen transfer requested.',
        reminderSent: true,
        createdAt: now,
      },
      {
        id: 'visit-amb-1007',
        patientId: 'user-patient-2',
        patientGrowLifeUserId: 'GRW-PT-1002',
        patientName: 'Meera Deshmukh',
        serviceId: 'ambulance-service',
        serviceName: 'Ambulance & Emergency Shift (BLS Oxygen)',
        staffId: 'staff-amb-2',
        staffGrowLifeUserId: 'GRW-AM-2018',
        staffName: 'Suresh Gowda · CareLine BLS Ambulance',
        staffRole: 'Patient Transport & Oxygen Ambulance Partner',
        scheduledAt: new Date(Date.now() + 1000 * 60 * 28).toISOString(),
        address: '142 8th Main, Domlur Layout, Bengaluru',
        patientCoords: { lat: 12.9614, lng: 77.6388 },
        status: 'scheduled',
        dispatchDecision: 'pending',
        acceptedAt: null,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: 'visit-amb-1007',
          patientName: 'Meera Deshmukh',
          staffName: 'Suresh Gowda · CareLine BLS Ambulance',
          serviceName: 'Ambulance & Emergency Shift (BLS Oxygen)',
        }),
        amountPaidInr: 899,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_amb_1007',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: 'Post-dialysis oxygen stretcher transfer from home to hospital.',
        reminderSent: false,
        createdAt: now,
      },
      {
        id: 'visit-0998',
        patientId: 'user-patient-1',
        patientName: 'Aarav Sharma',
        serviceId: 'physiotherapy',
        serviceName: 'Physiotherapy',
        staffId: 'staff-physio-1',
        staffName: 'Dr. Siddharth Rao, MPT',
        staffRole: 'Orthopedic Physiotherapist',
        scheduledAt: '2026-11-22T11:00:00.000Z',
        address: '402 Indiranagar 100 Feet Rd, Bengaluru',
        patientCoords: { lat: 12.9784, lng: 77.6408 },
        status: 'completed',
        amountPaidInr: 549,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_0998',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: 'Right rotator cuff stiffness after gym strain.',
        clinicalSummary: '45-min myofascial release + scapular stabilization drills. Range improved +20°.',
        medicationsDispensed: ['Topical Diclofenac gel 30g', 'Resistance band (Medium)'],
        consultationSummary: {
          diagnosis: 'Right Supraspinatus Tendinopathy (Mild Overuse Strain)',
          clinicalFindings: 'Tender anterior subacromial arc at 90° abduction; scapular stabilization improved range by +20° post myofascial release.',
          vitalsSnapshot: 'BP 120/78 · SpO2 99% · Pain VAS 6/10 → 3/10',
          prescriptions: [
            {
              medication: 'Diclofenac Diethylamine 1.16% Topical Gel',
              dosage: 'Pea-sized thin film',
              frequency: 'Apply topically Twice Daily (BD)',
              duration: '7 days',
              notes: 'Gentle application over right deltoid; wash hands after use',
            },
            {
              medication: 'Vitamin D3 + Calcium Citrate Tablet',
              dosage: '1000 IU / 500 mg',
              frequency: 'Once daily after lunch',
              duration: '14 days',
              notes: 'Take with a full glass of water',
            },
          ],
          followUpInstructions: 'Perform pendulum swings and external rotation band drills (10 reps × 2 sets daily). Avoid overhead barbell presses for 10 days; book follow-up review if overhead reach remains stiff.',
          followUpDueAt: '2026-12-02T11:00:00.000Z',
          warningSigns: 'Contact doctor promptly if nocturnal rest pain worsens or numbness radiates down fingers.',
          recordedByName: 'Dr. Siddharth Rao, MPT',
          recordedByRole: 'Orthopedic Physiotherapist',
          recordedAt: '2026-11-22T12:00:00.000Z',
        },
        reminderSent: true,
        createdAt: '2026-11-21T16:00:00.000Z',
      },
      {
        id: 'visit-0994',
        patientId: 'user-patient-1',
        patientName: 'Aarav Sharma',
        serviceId: 'panchakarma',
        serviceName: 'Panchakarma Therapies',
        staffId: 'staff-ayur-1',
        staffName: 'Vaidya Ananya Iyer, BAMS',
        staffRole: 'Panchakarma & Ayurveda Specialist',
        scheduledAt: '2026-11-15T09:30:00.000Z',
        address: '402 Indiranagar 100 Feet Rd, Bengaluru',
        patientCoords: { lat: 12.9784, lng: 77.6408 },
        status: 'completed',
        amountPaidInr: 899,
        memberDiscountApplied: false,
        paymentId: 'pay_visit_0994',
        paymentMethod: 'UPI (Grow-Life Pay)',
        symptomsNote: 'Lower back stiffness & sleep fatigue.',
        clinicalSummary: 'Completed Kati Basti with warm Dhanwantharam Taila and mild Bashpa Swedana.',
        medicationsDispensed: ['Dhanwantharam Taila 100ml', 'Dashamoola Kwatha 200ml'],
        consultationSummary: {
          diagnosis: 'Kati Graha (Lumbar Paraspinal Stiffness · Vata Predominant)',
          clinicalFindings: 'Nadi Pariksha showed Vata-Kapha aggravation; paraspinal muscle spasm eased noticeably after 35-min warm Kati Basti.',
          vitalsSnapshot: 'BP 116/76 · Pulse 72 bpm · Temp 98.2°F',
          prescriptions: [
            {
              medication: 'Dhanwantharam Taila (Topical Oil)',
              dosage: '10 ml warm external',
              frequency: 'Nightly gentle lumbar abhyanga',
              duration: '10 nights',
              notes: 'Warm bottle in hot water bath before gentle downward strokes',
            },
            {
              medication: 'Dashamoola Kwatha Churnam Decoction',
              dosage: '30 ml diluted in warm water',
              frequency: 'Twice daily before breakfast & dinner',
              duration: '7 days',
              notes: 'Avoid cold refrigerated drinks for 1 hour after intake',
            },
          ],
          followUpInstructions: 'Maintain lumbar warmth, take 10-minute gentle evening walks, and practice Bhujangasana / pelvic tilts every morning. Re-assess lumbosacral flexibility in 10 days.',
          followUpDueAt: '2026-11-25T09:30:00.000Z',
          warningSigns: 'Seek medical evaluation if tingling/numbness radiates below the knee or bladder urgency develops.',
          recordedByName: 'Vaidya Ananya Iyer, BAMS',
          recordedByRole: 'Panchakarma & Ayurveda Specialist',
          recordedAt: '2026-11-15T10:45:00.000Z',
        },
        reminderSent: true,
        createdAt: '2026-11-14T18:00:00.000Z',
      },
    ],
    records: createSeededRecords(),
    auditLogs: [
      {
        id: 'aud-001',
        timestamp: '2026-11-20T10:31:00.000Z',
        actorId: 'staff-doc-1',
        actorName: 'Dr. Meera Nair, MD',
        actorRole: 'staff',
        action: 'RECORD_ENCRYPT_CREATE',
        targetId: 'rec-101',
        outcome: 'allowed',
        detail: 'AES-256-GCM encrypted prescription sealed and indexed.',
      },
      {
        id: 'aud-002',
        timestamp: '2026-11-22T12:05:00.000Z',
        actorId: 'user-patient-1',
        actorName: 'Aarav Sharma',
        actorRole: 'patient',
        action: 'RECORD_DECRYPT_READ',
        targetId: 'rec-102',
        outcome: 'allowed',
        detail: 'Patient authenticated via OTP session decrypted lab report.',
      },
    ],
    messages: [
      {
        id: 'msg-1',
        roomId: 'user-patient-1_staff-doc-1',
        senderId: 'staff-doc-1',
        senderName: 'Dr. Meera Nair, MD',
        senderRole: 'staff',
        text: 'Hello Aarav, I am on 12th Main Road and will reach your home in about 9 minutes with the starter medication kit.',
        createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
      },
      {
        id: 'msg-2',
        roomId: 'user-patient-1_staff-doc-1',
        senderId: 'user-patient-1',
        senderName: 'Aarav Sharma',
        senderRole: 'patient',
        text: 'Thank you Dr. Meera! Security gate code is 402B. Please let me know if you need water or a thermometer ready.',
        createdAt: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
      },
      {
        id: 'msg-3',
        roomId: 'user-patient-1_staff-doc-1',
        senderId: 'staff-doc-1',
        senderName: 'Dr. Meera Nair, MD',
        senderRole: 'staff',
        text: 'I carry a calibrated digital thermometer, pulse oximeter, and sterile diagnostic kit. See you shortly.',
        createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
      },
    ],
    notifications: [
      {
        id: 'notif-1',
        userId: 'user-patient-1',
        title: 'Dr. Meera Nair is 9 mins away',
        body: 'Your Doctor Visit & Medication session is en route to 402 Indiranagar.',
        category: 'tracking',
        createdAt: new Date(Date.now() - 1000 * 60 * 6).toISOString(),
        read: false,
        visitId: 'visit-1001',
      },
      {
        id: 'notif-2',
        userId: 'user-patient-1',
        title: 'Appointment Reminder: Lab Test Tomorrow',
        body: 'Fasting sample collection with Rohan Deshmukh (NABL Verified) is scheduled.',
        category: 'reminder',
        createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
        read: false,
        visitId: 'visit-1002',
      },
    ],
    paymentOrders: [],
    walletTransactions: [
      {
        id: 'wtx-seed-1',
        userId: 'user-patient-1',
        actorName: 'Aarav Sharma',
        actorRole: 'patient',
        type: 'debit',
        amountInr: 5,
        category: 'service_debit_patient',
        description: '₹5 Patient service fee — Doctor Visit & Medication (visit-1001)',
        visitId: 'visit-1001',
        createdAt: '2026-11-28T06:30:00.000Z',
      },
      {
        id: 'wtx-seed-2',
        userId: 'user-staff-1',
        staffId: 'staff-doc-1',
        actorName: 'Dr. Meera Nair, MD',
        actorRole: 'staff',
        type: 'debit',
        amountInr: 5,
        category: 'service_debit_staff',
        description: '₹5 Service staff dispatch fee — Doctor Visit & Medication (visit-1001)',
        visitId: 'visit-1001',
        createdAt: '2026-11-28T06:30:00.000Z',
      },
      {
        id: 'wtx-seed-3',
        userId: 'user-patient-1',
        actorName: 'Aarav Sharma',
        actorRole: 'patient',
        type: 'debit',
        amountInr: 49,
        category: 'monthly_recharge',
        description: 'Monthly APK Recharge — Grow-Life Care Pass (30 days)',
        createdAt: '2026-11-22T09:00:00.000Z',
      },
      {
        id: 'wtx-seed-4',
        userId: 'user-staff-1',
        staffId: 'staff-doc-1',
        actorName: 'Dr. Meera Nair, MD',
        actorRole: 'staff',
        type: 'debit',
        amountInr: 49,
        category: 'monthly_recharge',
        description: 'Monthly APK Recharge — Clinician Portal (30 days)',
        createdAt: '2026-11-18T09:00:00.000Z',
      },
    ],
    dailySettlementMeta: {
      autoBatchEnabled: true,
      lastRunAt: null,
      disbursedVisitIds: [],
      disbursedTotalTodayInr: 0,
      lastBatchDate: new Date().toISOString().slice(0, 10),
    },
    reviewReels: createSeededReels(),
    socialPosts: createSeededSocialPosts(),
    communityFollows: createSeededCommunityFollows(),
    videoConsults: [
      {
        id: 'vc-seed-1',
        patientId: 'user-patient-1',
        patientName: 'Aarav Sharma',
        staffId: 'staff-doc-1',
        staffName: 'Dr. Meera Nair, MD',
        qualificationBadge: 'MD Internal Medicine · 11 yrs',
        ratePerMinInr: 25,
        status: 'completed',
        startedAt: '2026-11-24T14:10:00.000Z',
        endedAt: '2026-11-24T14:16:00.000Z',
        durationMinutes: 6,
        totalChargeInr: 150,
        rating: 5,
        reviewComment: 'Clear fever dosage adjustment over HD video.',
      },
    ],
    supportTickets: [
      {
        id: 'SUP-1042',
        userId: 'user-patient-1',
        userName: 'Aarav Sharma',
        userRole: 'patient',
        visitId: 'visit-1001',
        category: 'general_care',
        subject: 'Confirm morning medicine kit contents before doctor arrival',
        status: 'assigned_to_human',
        assignedHumanAgentName: 'Anjali Verma',
        assignedHumanAgentRole: 'Senior Patient Care Coordinator (Human Desk)',
        directHelplinePhone: '+91-80-4568-9201',
        callbackRequested: false,
        messages: [
          {
            id: 'sup-msg-1',
            senderId: 'user-patient-1',
            senderName: 'Aarav Sharma',
            senderRole: 'patient',
            text: 'Hi, can a human coordinator confirm if Dr. Meera is carrying paracetamol and pulse oximeter?',
            createdAt: '2026-11-28T07:00:00.000Z',
          },
          {
            id: 'sup-msg-2',
            senderId: 'human-anjali',
            senderName: 'Anjali Verma (Human Support)',
            senderRole: 'support_coordinator',
            text: 'Hello Aarav — Anjali here from the Bengaluru Human Care Desk (no bots). I verified directly with Dr. Meera Nair: she is carrying the 48-hr starter Rx kit, digital SpO2 probe, and nebulizer. Call +91-80-4568-9201 anytime.',
            createdAt: '2026-11-28T07:02:00.000Z',
          },
        ],
        createdAt: '2026-11-28T07:00:00.000Z',
        updatedAt: '2026-11-28T07:02:00.000Z',
      },
    ],
    medications: createSeededMedications(),
    medicationLogs: createSeededMedicationLogs(),
    wellnessGoals: createSeededWellnessGoals(),
    pushSubscriptions: [],
    fcmTokens: [],
    biometricCredentials: [],
    deletionRequests: [],
    familySponsorships: createSeededFamilySponsorships(),
    serviceOverrides: {},
    videoAssets: [],
    referralRewards: [],
    doctorQna: createSeededDoctorQna(),
  };
}

function createSeededDoctorQna(): DoctorQnaItem[] {
  return [
    {
      id: 'qna-101',
      authorUserId: 'user-patient-1',
      authorDisplayName: 'Sunita V.',
      category: 'general_fever',
      title: 'Fever for 3 days in monsoon — when should I order a dengue test at home?',
      question:
        'My husband has 101°F fever with body ache since Tuesday in Gurgaon Sector 56. Should we wait another day or book a home blood panel now?',
      cityTag: 'Gurgaon NCR',
      helpfulUserIds: ['user-patient-2'],
      answers: [
        {
          id: 'qna-ans-101',
          staffId: 'staff-doc-1',
          authorUserId: 'user-staff-1',
          authorName: 'Dr. Meera Nair, MD',
          authorTitle: 'Senior Allopathic Physician',
          isVerifiedClinician: true,
          body: 'On Day 3 of persistent fever with body ache, a home CBC + Dengue NS1 test is sensible. Stay well hydrated with ORS, use paracetamol as advised, and avoid aspirin or ibuprofen until platelets are checked. Seek urgent emergency care if you notice persistent vomiting, bleeding gums, severe abdominal pain, or dizziness.',
          recommendedServiceId: 'lab-test',
          createdAt: '2026-11-26T09:15:00.000Z',
        },
      ],
      createdAt: '2026-11-26T07:40:00.000Z',
      updatedAt: '2026-11-26T09:15:00.000Z',
    },
    {
      id: 'qna-102',
      authorUserId: 'user-patient-2',
      authorDisplayName: 'Rajesh K.',
      category: 'senior_care',
      title: 'Best time to check blood pressure for a 72-year-old parent?',
      question:
        'My father takes BP tablets every morning. His readings swing between 128/78 and 152/90 depending on when we check. How should we log it accurately for the doctor?',
      cityTag: 'South Delhi',
      helpfulUserIds: ['user-patient-1'],
      answers: [
        {
          id: 'qna-ans-102',
          staffId: 'staff-doc-2',
          authorUserId: 'user-staff-2',
          authorName: 'Dr. Vikramaditya Sen, MBBS',
          authorTitle: 'Allopathic General Physician',
          isVerifiedClinician: true,
          body: 'Check twice daily: once in the morning before medicines/tea and once in the evening before dinner. Sit quietly for 5 minutes with feet flat and the cuff at heart level. Take two readings 1 minute apart and enter them into the Health Vault or your pre-visit vitals card so the visiting clinician sees a true trend.',
          recommendedServiceId: 'doctor-visit',
          createdAt: '2026-11-27T06:20:00.000Z',
        },
      ],
      createdAt: '2026-11-27T04:50:00.000Z',
      updatedAt: '2026-11-27T06:20:00.000Z',
    },
    {
      id: 'qna-103',
      authorUserId: 'user-patient-1',
      authorDisplayName: 'Neha M.',
      category: 'child_care',
      title: 'How to manage a toddler fever at night safely?',
      question:
        'Our 3-year-old woke up warm at 100.8°F and is slightly fussy but drinking water. Do we rush to a hospital at midnight?',
      cityTag: 'DLF Phase 4',
      helpfulUserIds: [],
      answers: [
        {
          id: 'qna-ans-103',
          staffId: 'staff-pedia-1',
          authorUserId: 'user-staff-3',
          authorName: 'Dr. Rohini Deshmukh, MD',
          authorTitle: 'Senior Pediatrician (Child Specialist)',
          isVerifiedClinician: true,
          body: 'If your child is alert, drinking fluids, and passing urine normally, a 100.8°F fever can usually be monitored overnight with light clothing, oral fluids, and weight-based paracetamol if prescribed. Go to emergency right away for breathing difficulty, stiff neck, rash, inconsolable crying, or fever in an infant under 3 months.',
          recommendedServiceId: 'doctor-visit',
          createdAt: '2026-11-28T05:10:00.000Z',
        },
      ],
      createdAt: '2026-11-28T03:05:00.000Z',
      updatedAt: '2026-11-28T05:10:00.000Z',
    },
    {
      id: 'qna-104',
      authorUserId: 'user-patient-2',
      authorDisplayName: 'Amit S.',
      category: 'physio_recovery',
      title: 'When should home physiotherapy start after knee replacement surgery?',
      question:
        'My mother is returning home 4 days after total knee replacement. Is gentle home physiotherapy safe in the first week?',
      cityTag: 'Noida / Delhi NCR',
      helpfulUserIds: ['user-patient-1'],
      answers: [
        {
          id: 'qna-ans-104',
          staffId: 'staff-physio-1',
          authorUserId: 'user-staff-4',
          authorName: 'Dr. Siddharth Rao, MPT',
          authorTitle: 'Orthopedic, Neuro & Speech Rehab Physiotherapist',
          isVerifiedClinician: true,
          body: 'Yes—early guided mobility is key to preventing stiffness and clots, provided your orthopedic surgeon has cleared home rehab. A physiotherapist starts with ankle pumps, gentle bending, walker training, and cold-pack guidance right at home so your mother avoids painful car commutes.',
          recommendedServiceId: 'physiotherapy',
          createdAt: '2026-11-29T08:45:00.000Z',
        },
      ],
      createdAt: '2026-11-29T06:30:00.000Z',
      updatedAt: '2026-11-29T08:45:00.000Z',
    },
    {
      id: 'qna-105',
      authorUserId: 'user-patient-1',
      authorDisplayName: 'Kiran B.',
      category: 'emergency_triage',
      title: 'Mild chest tightness after acidity vs heart emergency — how to decide?',
      question:
        'Sometimes elders feel chest heaviness after dinner. When should we book a home doctor visit versus calling an ambulance immediately?',
      cityTag: 'Gurugram',
      helpfulUserIds: ['user-patient-2'],
      answers: [
        {
          id: 'qna-ans-105',
          staffId: 'staff-amb-1',
          authorUserId: 'user-staff-5',
          authorName: 'Vikram Rathore · Rapid ALS Ambulance',
          authorTitle: '24×7 Ambulance Operator & Certified EMT',
          isVerifiedClinician: true,
          body: 'Never wait out new chest pressure, sweating, nausea, shortness of breath, or pain radiating to the arm, jaw, or back—call 108 or book an ALS ambulance immediately so ECG and oxygen support begin en route. Use home doctor visits only for stable, non-urgent follow-ups.',
          recommendedServiceId: 'ambulance-service',
          createdAt: '2026-11-30T10:00:00.000Z',
        },
      ],
      createdAt: '2026-11-30T08:20:00.000Z',
      updatedAt: '2026-11-30T10:00:00.000Z',
    },
  ];
}

function createSeededWellnessGoals(): WellnessGoal[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'wgoal-101',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      title: 'Walk 5k steps daily',
      category: 'movement',
      unitLabel: 'days',
      targetValue: 7,
      currentValue: 5,
      weekLabel: 'This Week (Mon–Sun)',
      status: 'on_track',
      progressLogs: [
        {
          id: 'wlog-101',
          delta: 1,
          newValue: 5,
          statusAfter: 'on_track',
          note: 'Completed 5,420 morning park steps.',
          loggedAt: nowIso,
          loggedByName: 'Aarav Sharma',
        },
      ],
      createdAt: '2026-11-30T07:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'wgoal-102',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      title: 'Drink 2.5L water daily',
      category: 'hydration',
      unitLabel: 'days',
      targetValue: 7,
      currentValue: 7,
      weekLabel: 'This Week (Mon–Sun)',
      status: 'completed',
      progressLogs: [
        {
          id: 'wlog-102',
          delta: 1,
          newValue: 7,
          statusAfter: 'completed',
          note: 'Hit 7/7 weekly hydration target.',
          loggedAt: nowIso,
          loggedByName: 'Aarav Sharma',
        },
      ],
      createdAt: '2026-11-30T07:05:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'wgoal-103',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      familyMemberId: 'fam-parent-1',
      familyMemberName: 'Kamala Sharma',
      familyRelationship: 'parent',
      title: 'Evening joint mobility walk (15 min)',
      category: 'movement',
      unitLabel: 'sessions',
      targetValue: 7,
      currentValue: 3,
      weekLabel: 'This Week (Mon–Sun)',
      status: 'at_risk',
      progressLogs: [
        {
          id: 'wlog-103',
          delta: 1,
          newValue: 3,
          statusAfter: 'at_risk',
          note: 'Completed afternoon balcony walk with physio support.',
          loggedAt: nowIso,
          loggedByName: 'Aarav Sharma',
        },
      ],
      createdAt: '2026-11-30T08:00:00.000Z',
      updatedAt: nowIso,
    },
  ];
}

function createSeededMedications(): MedicationPlan[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'med-101',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      medicineName: 'Azithromycin 500mg',
      dosage: '1 tablet (500mg)',
      frequency: 'once_daily',
      mealTiming: 'after_food',
      reminderTimes: ['09:00'],
      pushEnabled: true,
      prescribedBy: 'Dr. Meera Nair, MD',
      instructions: 'Complete 3-day respiratory recovery course with warm water.',
      active: true,
      createdAt: '2026-11-27T08:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'med-102',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      medicineName: 'Montelukast + Levocetirizine',
      dosage: '1 tablet (10mg / 5mg)',
      frequency: 'once_daily',
      mealTiming: 'after_food',
      reminderTimes: ['21:00'],
      pushEnabled: true,
      prescribedBy: 'Dr. Meera Nair, MD',
      instructions: 'Take at bedtime for nighttime airway relief.',
      active: true,
      createdAt: '2026-11-27T08:30:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'med-103',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      medicineName: 'Ashwagandha + Guduchi Rasayana',
      dosage: '2 tsp in warm water',
      frequency: 'twice_daily',
      mealTiming: 'before_food',
      reminderTimes: ['07:30', '19:30'],
      pushEnabled: true,
      prescribedBy: 'Vaidya Ananya Iyer, BAMS',
      instructions: 'Ayurvedic immunity & post-recovery tonic.',
      active: true,
      createdAt: '2026-11-26T07:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'med-104',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      familyMemberId: 'fam-parent-1',
      familyMemberName: 'Kamala Sharma',
      familyRelationship: 'parent',
      medicineName: 'Amlodipine 5mg',
      dosage: '1 tablet (5mg)',
      frequency: 'once_daily',
      mealTiming: 'after_food',
      reminderTimes: ['08:30'],
      pushEnabled: true,
      prescribedBy: 'Dr. Meera Nair, MD',
      instructions: 'Daily BP maintenance dose for Mother after breakfast.',
      active: true,
      createdAt: '2026-11-22T09:30:00.000Z',
      updatedAt: nowIso,
    },
  ];
}

function createSeededMedicationLogs(): MedicationIntakeLog[] {
  const todayStr = new Date().toISOString().slice(0, 10);
  const logs: MedicationIntakeLog[] = [
    {
      id: 'mlog-201',
      medicationId: 'med-101',
      patientId: 'user-patient-1',
      medicineName: 'Azithromycin 500mg',
      dosage: '1 tablet (500mg)',
      scheduledTime: '09:00',
      status: 'taken',
      takenAt: `${todayStr}T09:08:00.000Z`,
      note: 'Taken after breakfast with warm water.',
      loggedByName: 'Aarav Sharma',
    },
    {
      id: 'mlog-202',
      medicationId: 'med-103',
      patientId: 'user-patient-1',
      medicineName: 'Ashwagandha + Guduchi Rasayana',
      dosage: '2 tsp in warm water',
      scheduledTime: '07:30',
      status: 'taken',
      takenAt: `${todayStr}T07:36:00.000Z`,
      note: 'Morning pre-breakfast dose completed.',
      loggedByName: 'Aarav Sharma',
    },
    {
      id: 'mlog-203',
      medicationId: 'med-104',
      patientId: 'user-patient-1',
      familyMemberId: 'fam-parent-1',
      familyMemberName: 'Kamala Sharma',
      familyRelationship: 'parent',
      medicineName: 'Amlodipine 5mg',
      dosage: '1 tablet (5mg)',
      scheduledTime: '08:30',
      status: 'taken',
      takenAt: `${todayStr}T08:34:00.000Z`,
      note: 'BP reading 124/78 before dose.',
      loggedByName: 'Aarav Sharma',
    },
  ];
  return [...logs, ...buildHistoricalMedicationLogs()];
}

function buildHistoricalMedicationLogs(): MedicationIntakeLog[] {
  const nowMs = Date.now();
  const schedulePattern: Array<{
    daysAgo: number;
    entries: Array<{
      suffix: string;
      medicationId: string;
      medicineName: string;
      dosage: string;
      scheduledTime: string;
      hourOffset: string;
      status: 'taken' | 'skipped';
      note?: string;
    }>;
  }> = [
    {
      daysAgo: 1,
      entries: [
        { suffix: 'd1-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:34:00', status: 'taken', note: 'Morning tonic taken before breakfast.' },
        { suffix: 'd1-b', medicationId: 'med-101', medicineName: 'Azithromycin 500mg', dosage: '1 tablet (500mg)', scheduledTime: '09:00', hourOffset: '09:12:00', status: 'taken' },
        { suffix: 'd1-c', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:40:00', status: 'taken' },
        { suffix: 'd1-d', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:04:00', status: 'taken', note: 'No drowsiness reported.' },
      ],
    },
    {
      daysAgo: 2,
      entries: [
        { suffix: 'd2-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:42:00', status: 'taken' },
        { suffix: 'd2-b', medicationId: 'med-101', medicineName: 'Azithromycin 500mg', dosage: '1 tablet (500mg)', scheduledTime: '09:00', hourOffset: '09:05:00', status: 'taken' },
        { suffix: 'd2-c', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:45:00', status: 'skipped', note: 'Missed evening slot during late commute.' },
        { suffix: 'd2-d', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:11:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 3,
      entries: [
        { suffix: 'd3-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:31:00', status: 'taken' },
        { suffix: 'd3-b', medicationId: 'med-101', medicineName: 'Azithromycin 500mg', dosage: '1 tablet (500mg)', scheduledTime: '09:00', hourOffset: '09:14:00', status: 'taken' },
        { suffix: 'd3-c', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:33:00', status: 'taken' },
        { suffix: 'd3-d', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:02:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 4,
      entries: [
        { suffix: 'd4-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:38:00', status: 'taken' },
        { suffix: 'd4-b', medicationId: 'med-101', medicineName: 'Azithromycin 500mg', dosage: '1 tablet (500mg)', scheduledTime: '09:00', hourOffset: '09:20:00', status: 'skipped', note: 'Delayed breakfast; skipped morning antibiotic.' },
        { suffix: 'd4-c', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:35:00', status: 'taken' },
        { suffix: 'd4-d', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:15:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 5,
      entries: [
        { suffix: 'd5-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:35:00', status: 'taken' },
        { suffix: 'd5-b', medicationId: 'med-101', medicineName: 'Azithromycin 500mg', dosage: '1 tablet (500mg)', scheduledTime: '09:00', hourOffset: '09:03:00', status: 'taken' },
        { suffix: 'd5-c', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:29:00', status: 'taken' },
        { suffix: 'd5-d', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:07:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 6,
      entries: [
        { suffix: 'd6-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:45:00', status: 'taken' },
        { suffix: 'd6-b', medicationId: 'med-101', medicineName: 'Azithromycin 500mg', dosage: '1 tablet (500mg)', scheduledTime: '09:00', hourOffset: '09:10:00', status: 'taken' },
        { suffix: 'd6-c', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:40:00', status: 'taken' },
        { suffix: 'd6-d', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:25:00', status: 'skipped', note: 'Fell asleep early before bedtime reminder.' },
      ],
    },
    {
      daysAgo: 7,
      entries: [
        { suffix: 'd7-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:32:00', status: 'taken' },
        { suffix: 'd7-b', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:36:00', status: 'taken' },
        { suffix: 'd7-c', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:05:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 8,
      entries: [
        { suffix: 'd8-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:40:00', status: 'skipped', note: 'Fasting morning lab blood collection.' },
        { suffix: 'd8-b', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:32:00', status: 'taken' },
        { suffix: 'd8-c', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:01:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 9,
      entries: [
        { suffix: 'd9-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:31:00', status: 'taken' },
        { suffix: 'd9-b', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:34:00', status: 'taken' },
        { suffix: 'd9-c', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:09:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 10,
      entries: [
        { suffix: 'd10-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:36:00', status: 'taken' },
        { suffix: 'd10-b', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:50:00', status: 'skipped', note: 'Away from home without tonic.' },
        { suffix: 'd10-c', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:05:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 11,
      entries: [
        { suffix: 'd11-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:33:00', status: 'taken' },
        { suffix: 'd11-b', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '19:30', hourOffset: '19:35:00', status: 'taken' },
        { suffix: 'd11-c', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:04:00', status: 'taken' },
      ],
    },
    {
      daysAgo: 12,
      entries: [
        { suffix: 'd12-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:39:00', status: 'taken' },
        { suffix: 'd12-b', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:18:00', status: 'skipped', note: 'Mild nausea; skipped bedtime antihistamine.' },
      ],
    },
    {
      daysAgo: 13,
      entries: [
        { suffix: 'd13-a', medicationId: 'med-103', medicineName: 'Ashwagandha + Guduchi Rasayana', dosage: '2 tsp in warm water', scheduledTime: '07:30', hourOffset: '07:30:00', status: 'taken' },
        { suffix: 'd13-b', medicationId: 'med-102', medicineName: 'Montelukast + Levocetirizine', dosage: '1 tablet (10mg / 5mg)', scheduledTime: '21:00', hourOffset: '21:06:00', status: 'taken' },
      ],
    },
  ];

  const generated: MedicationIntakeLog[] = [];
  for (const day of schedulePattern) {
    const dateStr = new Date(nowMs - day.daysAgo * 86400_000).toISOString().slice(0, 10);
    for (const entry of day.entries) {
      generated.push({
        id: `mlog-hist-${entry.suffix}`,
        medicationId: entry.medicationId,
        patientId: 'user-patient-1',
        medicineName: entry.medicineName,
        dosage: entry.dosage,
        scheduledTime: entry.scheduledTime,
        status: entry.status,
        takenAt: `${dateStr}T${entry.hourOffset}.000Z`,
        note: entry.note,
        loggedByName: 'Aarav Sharma',
      });
    }
  }
  return generated;
}

function createSeededReels(): ReviewReelItem[] {
  return [
    {
      id: 'reel-edu-201',
      patientId: 'user-staff-1',
      patientName: 'Dr. Meera Nair, MD',
      authorId: 'user-staff-1',
      authorName: 'Dr. Meera Nair, MD',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician · Educational Video',
      serviceName: 'Medical Education',
      contentType: 'educational_video',
      topicTag: 'Medical Education',
      mediaType: 'image',
      rating: 5,
      title: 'How to read SpO2 & home blood pressure accurately in 60 seconds',
      caption:
        'Always rest quietly for 5 minutes before checking BP, keep the cuff at heart level, and warm cold fingertips before clamping the pulse oximeter.',
      clinicalKeyTakeaway: 'Resting cuff at heart level avoids false high readings by 8–12 mmHg.',
      durationSec: 52,
      coverImageUrl: '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
      likesCount: 118,
      likedByUserIds: [],
      bookmarkedByUserIds: ['user-patient-1'],
      createdAt: '2026-11-29T09:00:00.000Z',
    },
    {
      id: 'reel-fit-202',
      patientId: 'staff-physio-1',
      patientName: 'Dr. Siddharth Rao, MPT',
      authorId: 'staff-physio-1',
      authorName: 'Dr. Siddharth Rao, MPT',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/physio_specialist_portrait_1795966767893.jpg',
      staffId: 'staff-physio-1',
      staffName: 'Dr. Siddharth Rao, MPT',
      staffRole: 'Orthopedic Physiotherapist · Fitness Reel',
      serviceName: 'Fitness & Mobility',
      contentType: 'fitness_reel',
      topicTag: 'Fitness & Mobility',
      mediaType: 'image',
      rating: 5,
      title: '3 seated shoulder & posture mobility drills for desk recovery',
      caption:
        'Spend 4 minutes every afternoon opening tight pectoral fascia and stabilizing your scapulae—gentle pain-free range beats forceful stretching.',
      clinicalKeyTakeaway: 'Perform 10 slow overhead wall-slides without shrugging upper traps.',
      durationSec: 44,
      coverImageUrl: '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
      likesCount: 94,
      likedByUserIds: [],
      bookmarkedByUserIds: ['user-patient-1'],
      createdAt: '2026-11-28T16:30:00.000Z',
    },
    {
      id: 'reel-heal-203',
      patientId: 'staff-ayur-1',
      patientName: 'Vaidya Ananya Iyer, BAMS',
      authorId: 'staff-ayur-1',
      authorName: 'Vaidya Ananya Iyer, BAMS',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
      staffId: 'staff-ayur-1',
      staffName: 'Vaidya Ananya Iyer, BAMS',
      staffRole: 'Ayurveda & Mind-Body Healing · Educational Video',
      serviceName: 'Healing & Recovery',
      contentType: 'educational_video',
      topicTag: 'Ayurveda & Mind',
      mediaType: 'image',
      rating: 5,
      title: 'Morning 4-7-8 diaphragmatic breathing to calm post-viral fatigue',
      caption:
        'Slow nasal exhalations activate parasympathetic vagal tone, lower resting heart rate, and support deeper restorative sleep during recovery.',
      clinicalKeyTakeaway: '5 minutes of gentle Pranayama lowers perceived stress without strain.',
      durationSec: 48,
      coverImageUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
      likesCount: 83,
      likedByUserIds: [],
      createdAt: '2026-11-28T07:15:00.000Z',
    },
    {
      id: 'reel-edu-204',
      patientId: 'staff-nurse-1',
      patientName: 'Kavya Menon, B.Sc Nursing',
      authorId: 'staff-nurse-1',
      authorName: 'Kavya Menon, B.Sc Nursing',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/nurse_care_portrait_1795966766916.jpg',
      staffId: 'staff-nurse-1',
      staffName: 'Kavya Menon, B.Sc Nursing',
      staffRole: 'Critical Home-Care Nurse · Recovery Guide',
      serviceName: 'Healing & Recovery',
      contentType: 'educational_video',
      topicTag: 'Healing & Recovery',
      mediaType: 'image',
      rating: 5,
      title: 'Safe post-surgery first walk at home: balance, hydration & pacing',
      caption:
        'Never rush upright—sit at the bedside for 60 seconds, hydrate first, wear non-slip footwear, and let your caregiver steady from the stronger side.',
      clinicalKeyTakeaway: 'Orthostatic check (60-sec edge sit) prevents post-op dizziness.',
      durationSec: 41,
      coverImageUrl: '/src/assets/images/postop_recovery_walk_1796134548842.jpg',
      likesCount: 76,
      likedByUserIds: [],
      createdAt: '2026-11-27T11:10:00.000Z',
    },
    {
      id: 'reel-101',
      visitId: 'visit-0998',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      authorId: 'user-patient-1',
      authorName: 'Aarav Sharma',
      authorRole: 'patient',
      staffId: 'staff-physio-1',
      staffName: 'Dr. Siddharth Rao, MPT',
      staffRole: 'Orthopedic Physiotherapist',
      serviceName: 'Physiotherapy',
      contentType: 'patient_review',
      topicTag: 'Patient Story',
      rating: 5,
      title: 'Rotator cuff mobility restored in 45 mins',
      caption:
        'Dr. Siddharth brought portable TENS and guided scapular drills right to our living room. Pain dropped immediately and 4-digit wallet safety lock worked smoothly.',
      durationSec: 28,
      coverImageUrl: '/src/assets/images/service_physiotherapy_1795882004843.jpg',
      likesCount: 42,
      likedByUserIds: [],
      createdAt: '2026-11-23T09:15:00.000Z',
    },
    {
      id: 'reel-102',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      authorId: 'user-patient-1',
      authorName: 'Aarav Sharma',
      authorRole: 'patient',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      serviceName: 'Doctor Visit & Medication',
      contentType: 'patient_review',
      topicTag: 'Patient Story',
      rating: 5,
      title: '18-minute arrival with full starter medication pack',
      caption:
        'Tracked Dr. Meera live on the map like a ride app. She arrived with nebulizer + Rx and followed up on a 4-minute ₹25/min MD video call the next morning.',
      durationSec: 34,
      coverImageUrl: '/src/assets/images/grow_life_hero_care_1795882004620.jpg',
      likesCount: 68,
      likedByUserIds: [],
      createdAt: '2026-11-26T11:40:00.000Z',
    },
    {
      id: 'reel-103',
      visitId: 'visit-0994',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      authorId: 'user-patient-1',
      authorName: 'Aarav Sharma',
      authorRole: 'patient',
      staffId: 'staff-ayur-1',
      staffName: 'Vaidya Ananya Iyer, BAMS',
      staffRole: 'Panchakarma & Ayurveda Specialist',
      serviceName: 'Panchakarma Therapies',
      contentType: 'patient_review',
      topicTag: 'Ayurveda & Mind',
      rating: 5,
      title: 'Warm Kati Basti therapy for lower-back recovery',
      caption:
        'Zero clinic travel, hygienic portable steam setup, and warm herbal Taila protocol. Worth every rupee on the ₹49/mo Care Pass.',
      durationSec: 31,
      coverImageUrl: '/src/assets/images/service_panchakarma_1795882004954.jpg',
      likesCount: 39,
      likedByUserIds: [],
      createdAt: '2026-11-16T18:20:00.000Z',
    },
    {
      id: 'reel-104',
      patientId: 'user-patient-1',
      patientName: 'Karthik Reddy',
      authorId: 'user-patient-1',
      authorName: 'Karthik Reddy',
      authorRole: 'patient',
      staffId: 'staff-lab-1',
      staffName: 'Rohan Deshmukh',
      staffRole: 'Certified NABL Phlebotomist',
      serviceName: 'Lab Test (Home Collection)',
      contentType: 'patient_review',
      topicTag: 'Patient Story',
      rating: 4,
      title: '7:15 AM fasting blood draw & cold-chain scan',
      caption:
        'Painless collection with barcode scan and encrypted AES-256 report inside the Health Vault before 4 PM.',
      durationSec: 22,
      coverImageUrl: '/src/assets/images/service_lab_diagnostics_1795882005488.jpg',
      likesCount: 27,
      sharesCount: 9,
      likedByUserIds: [],
      createdAt: '2026-11-21T10:05:00.000Z',
    },
    {
      id: 'reel-story-205',
      patientId: 'user-patient-1',
      patientName: 'Ananya Deshpande',
      authorId: 'user-patient-1',
      authorName: 'Ananya Deshpande',
      authorRole: 'patient',
      staffId: 'staff-psych-1',
      staffName: 'Dr. Kavita Iyer, M.Phil (RCI)',
      staffRole: 'Clinical Psychologist & CBT Specialist',
      serviceName: 'Psychology Therapies',
      contentType: 'patient_review',
      topicTag: 'Patient Story',
      recoveryOutcome: 'Sleep & post-viral anxiety restored in 3 CBT-I sessions',
      rating: 5,
      title: 'How CBT-I psychology sessions helped me recover after weeks of sleeplessness',
      caption:
        'After recovering physically from pneumonia, I still woke up anxious at 3 AM. Three calm CBT-I sessions with Dr. Kavita reset my sleep schedule without dependency.',
      durationSec: 36,
      coverImageUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
      likesCount: 54,
      sharesCount: 19,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      createdAt: '2026-11-30T08:15:00.000Z',
    },
    {
      id: 'reel-peds-206',
      patientId: 'staff-pedia-1',
      patientName: 'Dr. Rohini Deshmukh, MD',
      authorId: 'staff-pedia-1',
      authorName: 'Dr. Rohini Deshmukh, MD',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
      staffId: 'staff-pedia-1',
      staffName: 'Dr. Rohini Deshmukh, MD',
      staffRole: 'Senior Pediatrician · Child Care Guide',
      serviceName: 'Pediatric Home Care',
      contentType: 'educational_video',
      topicTag: 'Medical Education',
      mediaType: 'image',
      rating: 5,
      title: 'Child fever checklist: 4 hydration & temperature signs every parent should track',
      caption:
        'Count wet diapers or urine output every 6 hours, offer small ORS sips every 10 minutes, and keep cotton clothing light instead of heavy blankets during fever spikes.',
      clinicalKeyTakeaway: 'Alert your pediatrician if fever persists beyond 72 hours or child looks lethargic.',
      durationSec: 46,
      coverImageUrl: '/src/assets/images/banner_doorstep_doctor_1797330278007.jpg',
      likesCount: 108,
      sharesCount: 31,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      createdAt: '2026-11-30T14:20:00.000Z',
    },
    {
      id: 'reel-dental-207',
      patientId: 'staff-dental-1',
      patientName: 'Dr. Karanveer Singh, BDS',
      authorId: 'staff-dental-1',
      authorName: 'Dr. Karanveer Singh, BDS',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/fresh_care_dental_health_1797331426656.jpg',
      staffId: 'staff-dental-1',
      staffName: 'Dr. Karanveer Singh, BDS',
      staffRole: 'Dental Surgeon · Oral Pain Triage',
      serviceName: 'Dental Health & Oral Care',
      contentType: 'educational_video',
      topicTag: 'Medical Education',
      mediaType: 'image',
      rating: 5,
      title: 'Sudden night toothache? Safe 3-step first aid before your dentist arrives',
      caption:
        'Rinse gently with warm saline water, use a cold compress on the outer cheek for 10 minutes, and never press aspirin directly onto swollen gums.',
      clinicalKeyTakeaway: 'Warm salt-water rinse + outer cold compress lowers acute gum swelling safely.',
      durationSec: 39,
      coverImageUrl: '/src/assets/images/banner_dental_care_1797331427168.jpg',
      likesCount: 72,
      sharesCount: 16,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      createdAt: '2026-12-01T09:10:00.000Z',
    },
    {
      id: 'reel-nutri-208',
      patientId: 'staff-ayur-2',
      patientName: 'Dr. Raghavendra Joshi, BAMS',
      authorId: 'staff-ayur-2',
      authorName: 'Dr. Raghavendra Joshi, BAMS',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/service_panchakarma_1795882004954.jpg',
      staffId: 'staff-ayur-2',
      staffName: 'Dr. Raghavendra Joshi, BAMS',
      staffRole: 'Ayurveda & Metabolic Recovery',
      serviceName: 'Nutrition & Wellness',
      contentType: 'educational_video',
      topicTag: 'Nutrition & Wellness',
      mediaType: 'image',
      rating: 5,
      title: '3 warm recovery meals that rebuild strength after viral fever & antibiotics',
      caption:
        'Pair soft moong khichdi with roasted jeera, steamed pumpkin soup, and pomegranate seeds to restore gut microbiome gently without acidity.',
      clinicalKeyTakeaway: 'Warm spiced protein bowls digest twice as easily during post-fever fatigue.',
      durationSec: 45,
      coverImageUrl: '/src/assets/images/medical_nutrition_healing_1796134548384.jpg',
      likesCount: 91,
      sharesCount: 28,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      createdAt: '2026-12-01T17:45:00.000Z',
    },
    {
      id: 'reel-amb-209',
      patientId: 'staff-amb-1',
      patientName: 'Vikram Rathore · Rapid ALS Ambulance',
      authorId: 'staff-amb-1',
      authorName: 'Vikram Rathore · Rapid ALS Ambulance',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/fresh_care_ambulance_service_1797331427926.jpg',
      staffId: 'staff-amb-1',
      staffName: 'Vikram Rathore · Rapid ALS Ambulance',
      staffRole: 'Certified ALS EMT · Golden Hour Triage',
      serviceName: 'Emergency Ambulance Care',
      contentType: 'educational_video',
      topicTag: 'Healing & Recovery',
      mediaType: 'image',
      rating: 5,
      title: 'Inside an ALS ICU Ambulance: 3 emergency checks that save golden-hour minutes',
      caption:
        'Keep your Emergency Medical ID QR updated with blood group and allergies, unlock main gate access, and note exact onset time of chest pain or breathlessness.',
      clinicalKeyTakeaway: 'Saved Medical ID QR gives EMT crews allergies & blood group on arrival.',
      durationSec: 50,
      coverImageUrl: '/src/assets/images/banner_ambulance_dispatch_1797331426987.jpg',
      likesCount: 115,
      sharesCount: 44,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      createdAt: '2026-12-02T07:30:00.000Z',
    },
    {
      id: 'reel-gyne-210',
      patientId: 'staff-gyne-1',
      patientName: 'Dr. Kavita Subramanian, MS',
      authorId: 'staff-gyne-1',
      authorName: 'Dr. Kavita Subramanian, MS',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
      staffId: 'staff-gyne-1',
      staffName: 'Dr. Kavita Subramanian, MS',
      staffRole: 'Senior OB-GYN · Maternal Wellness',
      serviceName: 'Maternal & Hormonal Care',
      contentType: 'fitness_reel',
      topicTag: 'Fitness & Mobility',
      mediaType: 'image',
      rating: 5,
      title: 'Gentle pelvic-floor & ankle circulation flow for postnatal & desk wellness',
      caption:
        'Combine slow ankle circles with seated pelvic tilts for 5 minutes twice daily to ease lower-back pressure and improve leg circulation safely at home.',
      clinicalKeyTakeaway: 'Exhale gently during pelvic engagement—never hold your breath.',
      durationSec: 38,
      coverImageUrl: '/src/assets/images/bond_elders_family_warmth_1796844883097.jpg',
      likesCount: 88,
      sharesCount: 24,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      createdAt: '2026-12-02T11:20:00.000Z',
    },
    {
      id: 'reel-mind-211',
      patientId: 'staff-psych-1',
      patientName: 'Dr. Kavita Iyer, M.Phil (RCI)',
      authorId: 'staff-psych-1',
      authorName: 'Dr. Kavita Iyer, M.Phil (RCI)',
      authorRole: 'staff',
      authorAvatarUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
      staffId: 'staff-psych-1',
      staffName: 'Dr. Kavita Iyer, M.Phil (RCI)',
      staffRole: 'Clinical Psychologist · CBT-I Guide',
      serviceName: 'Psychology Therapies',
      contentType: 'educational_video',
      topicTag: 'Ayurveda & Mind',
      mediaType: 'image',
      rating: 5,
      title: '5-4-3-2-1 sensory grounding technique for evening racing thoughts',
      caption:
        'Name 5 calm things you see, 4 textures you feel, and 3 gentle sounds before lights-out—helps shift your brain from alert mode back into restful sleep.',
      clinicalKeyTakeaway: 'Pair grounding with dim warm lights 45 minutes before bed.',
      durationSec: 40,
      coverImageUrl: '/src/assets/images/fresh_care_psychology_1797251002539.jpg',
      likesCount: 103,
      sharesCount: 37,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      createdAt: '2026-12-02T20:15:00.000Z',
    },
  ];
}

function createSeededCommunityFollows(): CommunityFollowEdge[] {
  return [
    {
      followerKey: 'user-patient-1',
      targetKey: 'user-staff-1',
      createdAt: '2026-11-28T09:00:00.000Z',
    },
    {
      followerKey: 'user-patient-1',
      targetKey: 'staff-physio-1',
      createdAt: '2026-11-28T09:05:00.000Z',
    },
    {
      followerKey: 'user-patient-1',
      targetKey: 'staff-ayur-1',
      createdAt: '2026-11-28T09:10:00.000Z',
    },
    {
      followerKey: 'user-patient-1',
      targetKey: 'user-staff-pedia-1',
      createdAt: '2026-11-28T09:15:00.000Z',
    },
    {
      followerKey: 'user-staff-1',
      targetKey: 'user-patient-1',
      createdAt: '2026-11-28T10:00:00.000Z',
    },
    {
      followerKey: 'user-staff-1',
      targetKey: 'staff-nurse-1',
      createdAt: '2026-11-28T10:05:00.000Z',
    },
    {
      followerKey: 'user-staff-1',
      targetKey: 'staff-ayur-1',
      createdAt: '2026-11-28T10:10:00.000Z',
    },
    {
      followerKey: 'user-staff-pedia-1',
      targetKey: 'user-staff-1',
      createdAt: '2026-11-29T08:30:00.000Z',
    },
    {
      followerKey: 'user-staff-pedia-1',
      targetKey: 'user-staff-gyne-1',
      createdAt: '2026-11-29T08:35:00.000Z',
    },
  ];
}

function createSeededSocialPosts(): SocialFeedPost[] {
  return [
    {
      id: 'post-301',
      authorId: 'user-staff-1',
      authorName: 'Dr. Meera Nair, MD',
      authorRole: 'staff',
      authorTitle: 'Senior General Physician · MD Internal Medicine',
      authorAvatarUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
      staffId: 'staff-doc-1',
      verifiedClinician: true,
      postType: 'educational_video',
      topic: 'Medical Education',
      locationLabel: 'Koramangala Clinical Hub · Bengaluru',
      title: 'Home Vitals Checklist: Why cuff position changes your BP reading',
      caption:
        'Seeing many patients track morning blood pressure right after climbing stairs or holding their arm low. Sit upright with back support, feet flat on the floor, and take two readings 2 minutes apart for an accurate log we can review on your video consult.',
      clinicalTip: 'Log morning & evening BP in your Health Vault for 5 days before adjusting medication.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
      durationSec: 52,
      tags: ['HomeVitals', 'HeartHealth', 'DoctorTip'],
      likesCount: 146,
      likedByUserIds: [],
      bookmarkedByUserIds: ['user-patient-1'],
      comments: [
        {
          id: 'cmt-1',
          authorId: 'user-patient-1',
          authorName: 'Aarav Sharma',
          authorRole: 'patient',
          text: 'Resting 5 mins before checking dropped my morning reading by 10 points—super helpful guide!',
          createdAt: '2026-11-29T10:15:00.000Z',
        },
        {
          id: 'cmt-2',
          authorId: 'staff-nurse-1',
          authorName: 'Kavya Menon, B.Sc Nursing',
          authorRole: 'staff',
          text: 'We always repeat a second check during home nursing visits too—great clarity Doctor!',
          createdAt: '2026-11-29T11:02:00.000Z',
        },
      ],
      createdAt: '2026-11-29T09:10:00.000Z',
    },
    {
      id: 'post-302',
      authorId: 'staff-physio-1',
      authorName: 'Dr. Siddharth Rao, MPT',
      authorRole: 'staff',
      authorTitle: 'Orthopedic & Neuro Physiotherapist',
      authorAvatarUrl: '/src/assets/images/physio_specialist_portrait_1795966767893.jpg',
      staffId: 'staff-physio-1',
      verifiedClinician: true,
      postType: 'fitness_healing_reel',
      topic: 'Fitness & Mobility',
      locationLabel: 'Indiranagar Rehab Studio',
      title: '5-Minute Shoulder & Upper-Back Mobility Routine Between Work Calls',
      caption:
        'Stiff neck or rounded shoulders after long laptop hours? Pair seated thoracic extensions with slow overhead arm raises—keep ribs stacked and breathe steadily through each rep.',
      clinicalTip: 'Stop at mild stretch tension; sharp pinching pain means reduce range and consult.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
      durationSec: 44,
      tags: ['PhysioFitness', 'PostureReset', 'PainFreeMovement'],
      likesCount: 129,
      likedByUserIds: ['user-patient-1'],
      bookmarkedByUserIds: [],
      comments: [
        {
          id: 'cmt-3',
          authorId: 'user-patient-1',
          authorName: 'Aarav Sharma',
          authorRole: 'patient',
          text: 'Doing these seated drills every 2 hours helped my right shoulder tightness.',
          createdAt: '2026-11-28T18:10:00.000Z',
        },
      ],
      createdAt: '2026-11-28T16:45:00.000Z',
    },
    {
      id: 'post-303',
      authorId: 'staff-ayur-1',
      authorName: 'Vaidya Ananya Iyer, BAMS',
      authorRole: 'staff',
      authorTitle: 'Ayurveda & Mind-Body Healing Specialist',
      authorAvatarUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
      staffId: 'staff-ayur-1',
      verifiedClinician: true,
      postType: 'photo_post',
      topic: 'Nutrition & Wellness',
      locationLabel: 'Jayanagar Holistic Clinic',
      title: 'Warm Anti-Inflammatory Recovery Bowl for Gut & Joint Healing',
      caption:
        'During illness recovery, light digestible warmth heals faster than cold raw salads. Mung dal simmered with turmeric & cumin, steamed greens, sprouted quinoa, pomegranate, and fresh ginger-cinnamon infusion soothe inflammation gently.',
      clinicalTip: 'Sip warm ginger-tulsi water 20 minutes after meals to aid absorption without heaviness.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/medical_nutrition_healing_1796134548384.jpg',
      tags: ['HealingNutrition', 'AyurvedaDiet', 'GutRecovery'],
      likesCount: 162,
      likedByUserIds: [],
      bookmarkedByUserIds: ['user-patient-1'],
      comments: [],
      createdAt: '2026-11-28T08:30:00.000Z',
    },
    {
      id: 'post-304',
      authorId: 'staff-ayur-1',
      authorName: 'Vaidya Ananya Iyer, BAMS',
      authorRole: 'staff',
      authorTitle: 'Ayurveda & Pranayama Wellness Guide',
      authorAvatarUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
      staffId: 'staff-ayur-1',
      verifiedClinician: true,
      postType: 'fitness_healing_reel',
      topic: 'Ayurveda & Mind',
      locationLabel: 'Morning Sunlight Series',
      title: '10-Minute Morning Sunlight Breathwork for Autonomic Nervous System Balance',
      caption:
        'Before checking phone alerts, sit near natural morning light for 6 rounds of unhurried diaphragmatic breathing. Supports lower cortisol, steadier blood pressure, and calmer daily focus.',
      clinicalTip: 'Keep shoulders relaxed and extend exhale 2 seconds longer than inhale.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
      durationSec: 48,
      tags: ['Breathwork', 'MindBodyHealing', 'MorningRoutine'],
      likesCount: 112,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
      createdAt: '2026-11-27T07:05:00.000Z',
    },
    {
      id: 'post-305',
      authorId: 'staff-nurse-1',
      authorName: 'Kavya Menon, B.Sc Nursing',
      authorRole: 'staff',
      authorTitle: 'Critical Home-Care & Post-Op Nurse',
      authorAvatarUrl: '/src/assets/images/nurse_care_portrait_1795966766916.jpg',
      staffId: 'staff-nurse-1',
      verifiedClinician: true,
      postType: 'educational_video',
      topic: 'Healing & Recovery',
      locationLabel: 'Home Recovery Care · Bengaluru',
      title: 'Post-Surgery Mobility Checklist for Families Caring at Home',
      caption:
        'Clear hallways, bright morning light, proper walker height aligned to wrist crease, and steady encouragement turn anxious first steps into confident daily milestones. Available in 12-hr & 24-hr full nursing shifts.',
      clinicalTip: 'Always verify wound dressing dryness before and after gentle hallway ambulation.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/postop_recovery_walk_1796134548842.jpg',
      durationSec: 41,
      tags: ['PostOpCare', 'HomeNursing', 'SeniorMobility'],
      likesCount: 98,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
      createdAt: '2026-11-26T15:20:00.000Z',
    },
    {
      id: 'post-306',
      authorId: 'staff-lab-1',
      authorName: 'Rohan Deshmukh',
      authorRole: 'staff',
      authorTitle: 'Certified NABL Phlebotomist · Metabolic Health',
      staffId: 'staff-lab-1',
      verifiedClinician: true,
      postType: 'photo_post',
      topic: 'Medical Education',
      locationLabel: 'NABL Cold-Chain Diagnostics',
      title: 'Water vs Tea Before Fasting Blood Tests: What Actually Breaks a Fast?',
      caption:
        'Plain water is strongly encouraged before morning fasting glucose and lipid panels—hydration keeps veins plump for a single painless draw. Avoid milk tea, black coffee, and fruit juice for 10–12 hours prior.',
      clinicalTip: 'Drink 250ml plain water 30 minutes before your 7 AM doorstep collection.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/service_lab_diagnostics_1795882005488.jpg',
      tags: ['BloodTestPrep', 'PreventiveHealth', 'MetabolicCare'],
      likesCount: 87,
      sharesCount: 22,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
      createdAt: '2026-11-25T06:45:00.000Z',
    },
    {
      id: 'post-307',
      authorId: 'user-patient-1',
      authorName: 'Aarav Sharma',
      authorRole: 'patient',
      authorTitle: 'Grow-Life Patient Recovery Story',
      staffId: 'staff-doc-1',
      verifiedClinician: false,
      postType: 'photo_post',
      topic: 'Patient Story',
      locationLabel: 'Indiranagar · Bengaluru',
      recoveryOutcome: 'Recovered from Viral Bronchitis & High Fever in 8 Days',
      title: 'From 102°F fever and breathlessness to full morning walks in 8 days',
      caption:
        'Booked Dr. Meera Nair at home when my chest congestion spiked. Immediate pulse-ox & nebulization check, clear medicine reminders in the Health Vault, and warm ginger fluids helped me bounce back safely without an ER rush.',
      clinicalTip: 'Track SpO2 twice daily and complete the full prescribed course even after fever settles.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/postop_recovery_walk_1796134548842.jpg',
      tags: ['PatientRecovery', 'ViralRecovery', 'HomeCareSuccess'],
      likesCount: 134,
      sharesCount: 38,
      likedByUserIds: [],
      bookmarkedByUserIds: ['user-patient-1'],
      comments: [
        {
          id: 'cmt-4',
          authorId: 'user-staff-1',
          authorName: 'Dr. Meera Nair, MD',
          authorRole: 'staff',
          text: 'So glad to see your steady 99% SpO2 on morning walks now, Aarav! Keep pacing hydration well.',
          createdAt: '2026-11-30T11:20:00.000Z',
        },
      ],
      createdAt: '2026-11-30T10:05:00.000Z',
    },
    {
      id: 'post-308',
      authorId: 'user-patient-2',
      authorName: 'Meenakshi Sundaram',
      authorRole: 'patient',
      authorTitle: 'Grow-Life Patient Recovery Story',
      staffId: 'staff-psych-1',
      verifiedClinician: false,
      postType: 'photo_post',
      topic: 'Patient Story',
      locationLabel: 'Jayanagar · Bengaluru',
      recoveryOutcome: 'Post-Surgery Anxiety & Sleep Recovered in 14 Days',
      title: 'Combining physiotherapy and CBT psychology therapy got me walking pain-free again',
      caption:
        'After my meniscus repair I was terrified to put weight on my knee and barely slept. Dr. Siddharth guided safe steps while Dr. Kavita Iyer coached CBT relaxation—two weeks later I climbed stairs calmly.',
      clinicalTip: 'Pairing physical rehab with gentle breath grounding eases post-surgery fear of movement.',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
      tags: ['RecoveryJourney', 'PsychologyCBT', 'KneeRehab'],
      likesCount: 118,
      sharesCount: 29,
      likedByUserIds: [],
      bookmarkedByUserIds: [],
      comments: [],
      createdAt: '2026-11-29T16:40:00.000Z',
    },
  ];
}

function seed30DayHistoryIntoDb(parsed: GrowLifeDatabase): boolean {
  const existingHistIds = new Set((parsed.visits || []).map((v) => v.id));
  const targetSeeds: Array<{
    id: string;
    daysAgo: number;
    serviceId: VisitRecord['serviceId'];
    serviceName: string;
    staffId: string;
    staffName: string;
    staffRole: string;
    amountPaidInr: number;
    rating: 1 | 2 | 3 | 4 | 5;
  }> = [
    { id: 'visit-hist-01', daysAgo: 28, serviceId: 'doctor-visit', serviceName: 'Doctor Visit & Medication', staffId: 'staff-doc-1', staffName: 'Dr. Meera Nair, MD', staffRole: 'Senior General Physician', amountPaidInr: 249, rating: 5 },
    { id: 'visit-hist-02', daysAgo: 26, serviceId: 'lab-test', serviceName: 'Lab Test (Home Collection)', staffId: 'staff-lab-1', staffName: 'Rohan Deshmukh', staffRole: 'Certified NABL Phlebotomist', amountPaidInr: 149, rating: 5 },
    { id: 'visit-hist-03', daysAgo: 24, serviceId: 'nursing-care', serviceName: 'Nursing Care', staffId: 'staff-nurse-1', staffName: 'Kavya Menon, B.Sc Nursing', staffRole: 'Critical Home-Care Nurse', amountPaidInr: 199, rating: 5 },
    { id: 'visit-hist-04', daysAgo: 22, serviceId: 'physiotherapy', serviceName: 'Physiotherapy', staffId: 'staff-physio-1', staffName: 'Dr. Siddharth Rao, MPT', staffRole: 'Orthopedic Physiotherapist', amountPaidInr: 299, rating: 4 },
    { id: 'visit-hist-05', daysAgo: 20, serviceId: 'doctor-visit', serviceName: 'Doctor Visit & Medication', staffId: 'staff-doc-1', staffName: 'Dr. Meera Nair, MD', staffRole: 'Senior General Physician', amountPaidInr: 499, rating: 5 },
    { id: 'visit-hist-06', daysAgo: 18, serviceId: 'panchakarma', serviceName: 'Panchakarma Therapies', staffId: 'staff-ayur-1', staffName: 'Vaidya Ananya Iyer, BAMS', staffRole: 'Panchakarma & Ayurveda Specialist', amountPaidInr: 499, rating: 5 },
    { id: 'visit-hist-07', daysAgo: 16, serviceId: 'lab-test', serviceName: 'Lab Test (Home Collection)', staffId: 'staff-lab-1', staffName: 'Rohan Deshmukh', staffRole: 'Certified NABL Phlebotomist', amountPaidInr: 149, rating: 4 },
    { id: 'visit-hist-08', daysAgo: 14, serviceId: 'doctor-visit', serviceName: 'Doctor Visit & Medication', staffId: 'staff-doc-1', staffName: 'Dr. Meera Nair, MD', staffRole: 'Senior General Physician', amountPaidInr: 249, rating: 5 },
    { id: 'visit-hist-09', daysAgo: 11, serviceId: 'nursing-care', serviceName: 'Nursing Care', staffId: 'staff-nurse-1', staffName: 'Kavya Menon, B.Sc Nursing', staffRole: 'Critical Home-Care Nurse', amountPaidInr: 399, rating: 5 },
    { id: 'visit-hist-10', daysAgo: 9, serviceId: 'physiotherapy', serviceName: 'Physiotherapy', staffId: 'staff-physio-1', staffName: 'Dr. Siddharth Rao, MPT', staffRole: 'Orthopedic Physiotherapist', amountPaidInr: 299, rating: 5 },
    { id: 'visit-hist-11', daysAgo: 7, serviceId: 'doctor-visit', serviceName: 'Doctor Visit & Medication', staffId: 'staff-doc-1', staffName: 'Dr. Meera Nair, MD', staffRole: 'Senior General Physician', amountPaidInr: 249, rating: 5 },
    { id: 'visit-hist-12', daysAgo: 5, serviceId: 'lab-test', serviceName: 'Lab Test (Home Collection)', staffId: 'staff-lab-1', staffName: 'Rohan Deshmukh', staffRole: 'Certified NABL Phlebotomist', amountPaidInr: 149, rating: 5 },
    { id: 'visit-hist-13', daysAgo: 3, serviceId: 'panchakarma', serviceName: 'Panchakarma Therapies', staffId: 'staff-ayur-1', staffName: 'Vaidya Ananya Iyer, BAMS', staffRole: 'Panchakarma & Ayurveda Specialist', amountPaidInr: 499, rating: 5 },
    { id: 'visit-hist-14', daysAgo: 1, serviceId: 'doctor-visit', serviceName: 'Doctor Visit & Medication', staffId: 'staff-doc-1', staffName: 'Dr. Meera Nair, MD', staffRole: 'Senior General Physician', amountPaidInr: 249, rating: 5 },
  ];

  let added = false;
  const txIds = new Set((parsed.walletTransactions || []).map((t) => t.id));
  const nowMs = Date.now();

  for (const item of targetSeeds) {
    if (existingHistIds.has(item.id)) continue;
    const iso = new Date(nowMs - item.daysAgo * 24 * 60 * 60 * 1000).toISOString();
    parsed.visits.push({
      id: item.id,
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: item.serviceId,
      serviceName: item.serviceName,
      staffId: item.staffId,
      staffName: item.staffName,
      staffRole: item.staffRole,
      scheduledAt: iso,
      address: '402 Indiranagar 100 Feet Rd, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      status: 'completed',
      amountPaidInr: item.amountPaidInr,
      patientDebitInr: 5,
      staffDebitInr: 5,
      settlement: computeVisitSettlement(item.amountPaidInr, 'completed', iso),
      memberDiscountApplied: false,
      paymentId: `pay_${item.id}`,
      paymentMethod: 'UPI (Grow-Life Pay)',
      symptomsNote: 'Routine doorstep consultation & care follow-up.',
      clinicalSummary: 'Completed doorstep care protocol with zero-commission settlement.',
      feedback: {
        rating: item.rating,
        submittedAt: iso,
      },
      reminderSent: true,
      createdAt: iso,
    });
    // Mark historical seeded visits as already disbursed in daily settlement meta
    if (!parsed.dailySettlementMeta.disbursedVisitIds.includes(item.id)) {
      parsed.dailySettlementMeta.disbursedVisitIds.push(item.id);
    }
    const pTxId = `wtx-${item.id}-p`;
    const sTxId = `wtx-${item.id}-s`;
    if (!txIds.has(pTxId)) {
      parsed.walletTransactions.push({
        id: pTxId,
        userId: 'user-patient-1',
        actorName: 'Aarav Sharma',
        actorRole: 'patient',
        type: 'debit',
        amountInr: 5,
        category: 'service_debit_patient',
        description: `₹5 Patient service fee — ${item.serviceName} (${item.id})`,
        visitId: item.id,
        createdAt: iso,
      });
    }
    if (!txIds.has(sTxId)) {
      parsed.walletTransactions.push({
        id: sTxId,
        staffId: item.staffId,
        actorName: item.staffName,
        actorRole: 'staff',
        type: 'debit',
        amountInr: 5,
        category: 'service_debit_staff',
        description: `₹5 Service staff dispatch fee — ${item.serviceName} (${item.id})`,
        visitId: item.id,
        createdAt: iso,
      });
    }
    added = true;
  }

  if (!Array.isArray(parsed.medicationLogs)) {
    parsed.medicationLogs = createSeededMedicationLogs();
    added = true;
  } else {
    const existingMedLogIds = new Set(parsed.medicationLogs.map((l) => l.id));
    for (const hLog of buildHistoricalMedicationLogs()) {
      if (!existingMedLogIds.has(hLog.id)) {
        parsed.medicationLogs.push(hLog);
        added = true;
      }
    }
  }

  return added;
}

function loadDatabase(): GrowLifeDatabase {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialDb();
    seed30DayHistoryIntoDb(initial);
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as GrowLifeDatabase;
    let mutated = false;

    if (!Array.isArray(parsed.walletTransactions)) {
      parsed.walletTransactions = createInitialDb().walletTransactions;
      mutated = true;
    }
    if (!parsed.dailySettlementMeta) {
      parsed.dailySettlementMeta = {
        autoBatchEnabled: true,
        lastRunAt: null,
        disbursedVisitIds: [],
        disbursedTotalTodayInr: 0,
        lastBatchDate: new Date().toISOString().slice(0, 10),
      };
      mutated = true;
    }
    const seededReels = createSeededReels();
    if (!Array.isArray(parsed.reviewReels) || parsed.reviewReels.length === 0) {
      parsed.reviewReels = seededReels;
      mutated = true;
    } else {
      const existingReelIds = new Set(parsed.reviewReels.map((r) => r.id));
      for (const sReel of seededReels) {
        if (!existingReelIds.has(sReel.id)) {
          parsed.reviewReels.push(sReel);
          mutated = true;
        }
      }
      for (const r of parsed.reviewReels) {
        if (!Array.isArray(r.likedByUserIds)) {
          r.likedByUserIds = [];
          mutated = true;
        }
        if (!Array.isArray(r.bookmarkedByUserIds)) {
          const seededMatch = seededReels.find((sr) => sr.id === r.id);
          r.bookmarkedByUserIds = seededMatch?.bookmarkedByUserIds ? [...seededMatch.bookmarkedByUserIds] : [];
          mutated = true;
        }
        if (typeof r.sharesCount !== 'number') {
          const seededMatch = seededReels.find((sr) => sr.id === r.id);
          r.sharesCount = seededMatch?.sharesCount ?? 0;
          mutated = true;
        }
      }
    }
    const seededPosts = createSeededSocialPosts();
    if (!Array.isArray(parsed.socialPosts) || parsed.socialPosts.length === 0) {
      parsed.socialPosts = seededPosts;
      mutated = true;
    } else {
      const existingPostIds = new Set(parsed.socialPosts.map((p) => p.id));
      for (const sPost of seededPosts) {
        if (!existingPostIds.has(sPost.id)) {
          parsed.socialPosts.unshift(sPost);
          mutated = true;
        }
      }
      for (const p of parsed.socialPosts) {
        const seededMatch = seededPosts.find((sp) => sp.id === p.id);
        if (typeof p.sharesCount !== 'number') {
          p.sharesCount = seededMatch?.sharesCount ?? 0;
          mutated = true;
        }
        if (!p.recoveryOutcome && seededMatch?.recoveryOutcome) {
          p.recoveryOutcome = seededMatch.recoveryOutcome;
          mutated = true;
        }
      }
    }
    if (!Array.isArray(parsed.communityFollows)) {
      parsed.communityFollows = createSeededCommunityFollows();
      mutated = true;
    }
    if (!Array.isArray(parsed.videoConsults)) {
      parsed.videoConsults = createInitialDb().videoConsults;
      mutated = true;
    }
    if (!Array.isArray(parsed.supportTickets)) {
      parsed.supportTickets = createInitialDb().supportTickets;
      mutated = true;
    }
    if (!Array.isArray(parsed.medications)) {
      parsed.medications = createSeededMedications();
      mutated = true;
    }
    if (!Array.isArray(parsed.medicationLogs)) {
      parsed.medicationLogs = createSeededMedicationLogs();
      mutated = true;
    }
    if (!Array.isArray(parsed.wellnessGoals)) {
      parsed.wellnessGoals = createSeededWellnessGoals();
      mutated = true;
    }

    if (Array.isArray(parsed.users)) {
      const seededUsers = createInitialDb().users;
      const existingUserIds = new Set(parsed.users.map((u) => u.id));
      for (const su of seededUsers) {
        if (!existingUserIds.has(su.id) && !parsed.users.some((u) => u.phone === su.phone)) {
          parsed.users.push(su);
          mutated = true;
        }
      }
      for (const u of parsed.users) {
        if (typeof u.walletBalanceInr !== 'number') {
          u.walletBalanceInr = u.role === 'admin' ? 500 : u.role === 'staff' ? 200 : 350;
          mutated = true;
        }
        if (!u.walletSafetyPin) {
          u.walletSafetyPin =
            u.id === 'user-patient-1'
              ? '4829'
              : u.role === 'staff'
                ? '7315'
                : '9042';
          mutated = true;
        }
        if (typeof u.walletLocked !== 'boolean') {
          u.walletLocked = false;
          mutated = true;
        }
        if (!u.consentPreferences) {
          u.consentPreferences = createDefaultConsents();
          mutated = true;
        }
        if (!u.preferredLanguage) {
          u.preferredLanguage = 'English';
          mutated = true;
        }
        if (typeof u.conductStrikes !== 'number') {
          u.conductStrikes = 0;
          mutated = true;
        }
        if (!u.growLifeUserId) {
          u.growLifeUserId = assignGrowLifeUserIdForUser(u, parsed.users, parsed.staff || []);
          mutated = true;
        }
        if (!Array.isArray(u.favoriteStaffIds)) {
          u.favoriteStaffIds =
            u.id === 'user-patient-1'
              ? ['staff-doc-1', 'staff-physio-1']
              : u.id === 'user-staff-1'
                ? ['staff-nurse-1', 'staff-ayur-1']
                : [];
          mutated = true;
        }
        if (!Array.isArray(u.favoritePatientIds)) {
          u.favoritePatientIds = u.id === 'user-staff-1' ? ['user-patient-1'] : [];
          mutated = true;
        }
      }
    }

    const seededDefaults = createInitialDb().staff;
    const seededById = new Map(seededDefaults.map((item) => [item.id, item]));

    if (Array.isArray(parsed.staff)) {
      const existingStaffIds = new Set(parsed.staff.map((s) => s.id));
      for (const seeded of seededDefaults) {
        if (!existingStaffIds.has(seeded.id)) {
          parsed.staff.push(seeded);
          mutated = true;
        }
      }
      for (const s of parsed.staff) {
        const meta = seededById.get(s.id);
        if (!s.qualificationBadge) {
          s.qualificationBadge = meta?.qualificationBadge || `${s.roleTitle} · ${s.experienceYears} yrs`;
          mutated = true;
        }
        if (typeof s.videoRatePerMinInr !== 'number') {
          s.videoRatePerMinInr = meta?.videoRatePerMinInr ?? 15;
          mutated = true;
        }
        if (typeof s.ratingCount !== 'number') {
          s.ratingCount = meta?.ratingCount ?? Math.max(12, Math.round(s.completedVisits * 0.35));
          mutated = true;
        }
        if (typeof s.walletBalanceInr !== 'number') {
          s.walletBalanceInr = 200;
          mutated = true;
        }
        const linkedOwnerUser = db.users.find((u) => u.staffId === s.id);
        if (
          linkedOwnerUser &&
          typeof linkedOwnerUser.walletBalanceInr === 'number' &&
          linkedOwnerUser.walletBalanceInr !== s.walletBalanceInr
        ) {
          const syncedBalance = Number(
            Math.max(linkedOwnerUser.walletBalanceInr, s.walletBalanceInr).toFixed(2),
          );
          s.walletBalanceInr = syncedBalance;
          linkedOwnerUser.walletBalanceInr = syncedBalance;
          mutated = true;
        }
        if (!s.discipline) {
          s.discipline = meta?.discipline || (
            s.serviceIds.includes('doctor-visit')
              ? 'allopathic'
              : s.serviceIds.includes('nursing-care')
                ? 'nursing'
                : s.serviceIds.includes('physiotherapy')
                  ? 'physiotherapy'
                  : s.serviceIds.includes('lab-test')
                    ? 'lab-diagnostics'
                    : 'ayurveda'
          );
          mutated = true;
        }
        if (!s.qualificationDegree) {
          s.qualificationDegree = meta?.qualificationDegree || s.qualificationBadge || s.roleTitle;
          mutated = true;
        }
        if (!Array.isArray(s.specializations) || s.specializations.length === 0) {
          s.specializations = meta?.specializations || [s.roleTitle];
          mutated = true;
        }
        if (!s.presentAvailabilityLabel) {
          s.presentAvailabilityLabel =
            meta?.presentAvailabilityLabel ||
            (s.verificationStatus === 'verified'
              ? `Available Now · ${s.currentLocation?.etaMinutes ?? 12} min away`
              : 'Pending License Clearance');
          mutated = true;
        }
        if (!s.dutyStatus) {
          s.dutyStatus = s.verificationStatus === 'verified' ? 'on_duty' : 'offline';
          mutated = true;
        }
        if (!Array.isArray(s.availableSlots) || s.availableSlots.length === 0) {
          s.availableSlots = createDefaultDutySlots(s.verificationStatus !== 'verified');
          mutated = true;
        }
        if (!s.avatarUrl && meta?.avatarUrl) {
          s.avatarUrl = meta.avatarUrl;
          mutated = true;
        }
        const resolvedIsDoc = isMedicalDoctorDiscipline(s.discipline);
        if (s.isDoctor !== resolvedIsDoc) {
          s.isDoctor = resolvedIsDoc;
          mutated = true;
        }
        const resolvedQualLevel: QualificationLevel =
          meta?.qualificationLevel ||
          s.qualificationLevel ||
          (resolvedIsDoc
            ? /\b(md|ms|dnb|dm|mch|mds)\b/i.test(s.qualificationDegree)
              ? 'postgraduate'
              : 'graduate'
            : 'allied');
        if (s.qualificationLevel !== resolvedQualLevel) {
          s.qualificationLevel = resolvedQualLevel;
          mutated = true;
        }
        const qualCharges = getDoctorQualificationCharges(s.discipline, resolvedQualLevel);
        if (!resolvedIsDoc) {
          if (s.videoRatePerMinInr !== undefined) {
            delete s.videoRatePerMinInr;
            mutated = true;
          }
          if (s.homeVisitFeeInr !== undefined) {
            delete s.homeVisitFeeInr;
            mutated = true;
          }
        } else {
          const targetVideo = meta?.videoRatePerMinInr ?? qualCharges.videoRatePerMinInr ?? 16;
          const targetVisit = meta?.homeVisitFeeInr ?? qualCharges.homeVisitFeeInr ?? 499;
          if (s.videoRatePerMinInr !== targetVideo) {
            s.videoRatePerMinInr = targetVideo;
            mutated = true;
          }
          if (s.homeVisitFeeInr !== targetVisit) {
            s.homeVisitFeeInr = targetVisit;
            mutated = true;
          }
        }
        if (!Array.isArray(s.languagesSpoken) || s.languagesSpoken.length === 0) {
          s.languagesSpoken = STAFF_LANGUAGE_MAP[s.id] || ['English', 'Hindi'];
          mutated = true;
        }
        if (typeof s.conductVerified !== 'boolean') {
          s.conductVerified = true;
          mutated = true;
        }
        if (typeof s.conductStrikes !== 'number') {
          s.conductStrikes = 0;
          mutated = true;
        }
        if (!s.growLifeUserId) {
          s.growLifeUserId = assignGrowLifeUserIdForStaff(s.id, s.discipline, parsed.staff);
          mutated = true;
        }
      }
    }

    if (Array.isArray(parsed.visits)) {
      const hasAnyDispatchDecision = parsed.visits.some((v) => v.dispatchDecision !== undefined);
      if (!hasAnyDispatchDecision && !parsed.visits.some((v) => v.id === 'visit-1003')) {
        parsed.visits.unshift({
          id: 'visit-1003',
          patientId: 'user-patient-1',
          patientName: 'Aarav Sharma',
          serviceId: 'doctor-visit',
          serviceName: 'Doctor Visit & Medication (Evening Follow-up)',
          staffId: 'staff-doc-1',
          staffName: 'Dr. Meera Nair, MD',
          staffRole: 'Senior General Physician',
          scheduledAt: new Date(Date.now() + 1000 * 60 * 115).toISOString(),
          address: '718 12th Main Rd, HAL 2nd Stage, Indiranagar, Bengaluru',
          patientCoords: { lat: 12.9711, lng: 77.6458 },
          status: 'scheduled',
          dispatchDecision: 'pending',
          acceptedAt: null,
          rejectedByStaffIds: [],
          reassignmentHistory: [],
          treatmentConsent: createDefaultTreatmentConsent({
            id: 'visit-1003',
            patientName: 'Aarav Sharma',
            staffName: 'Dr. Meera Nair, MD',
            serviceName: 'Doctor Visit & Medication (Evening Follow-up)',
          }),
          amountPaidInr: 799,
          memberDiscountApplied: false,
          paymentId: 'pay_visit_1003',
          paymentMethod: 'UPI (Grow-Life Pay)',
          symptomsNote: 'Post-fever vitals check, chest auscultation & SpO2 review.',
          reminderSent: false,
          createdAt: new Date().toISOString(),
        });
        mutated = true;
      }
      if (!parsed.visits.some((v) => v.id === 'visit-1004')) {
        const nowIso = new Date().toISOString();
        parsed.visits.unshift({
          id: 'visit-1004',
          patientId: 'user-staff-1',
          patientName: 'Dr. Meera Nair, MD',
          serviceId: 'nursing-care',
          serviceName: 'Nursing Care (Booked for Self)',
          staffId: 'staff-nurse-1',
          staffName: 'Kavya Menon, B.Sc Nursing',
          staffRole: 'Trusted Home-Care Nurse',
          scheduledAt: new Date(Date.now() + 1000 * 60 * 35).toISOString(),
          address: 'Koramangala Clinical Hub, Bengaluru',
          patientCoords: { lat: 12.9352, lng: 77.6245 },
          status: 'en_route',
          dispatchDecision: 'accepted',
          acceptedAt: nowIso,
          rejectedByStaffIds: [],
          reassignmentHistory: [],
          treatmentConsent: createDefaultTreatmentConsent({
            id: 'visit-1004',
            patientName: 'Dr. Meera Nair, MD',
            staffName: 'Kavya Menon, B.Sc Nursing',
            serviceName: 'Nursing Care (Booked for Self)',
          }),
          amountPaidInr: 399,
          memberDiscountApplied: false,
          paymentId: 'pay_visit_1004',
          paymentMethod: 'UPI (Grow-Life Pay)',
          symptomsNote: 'IV hydration & vitals check booked by doctor for personal recovery.',
          reminderSent: true,
          createdAt: nowIso,
        });
        mutated = true;
      }
      for (const v of parsed.visits) {
        if (!v.fulfillmentStatus) {
          v.fulfillmentStatus =
            v.status === 'completed'
              ? 'delivered'
              : v.status === 'cancelled'
                ? 'cancelled_justified'
                : 'on_time';
          mutated = true;
        }
        if (!v.walletFeeState) {
          v.walletFeeState =
            v.status === 'completed'
              ? 'debited_on_delivery'
              : v.status === 'cancelled'
                ? 'refunded'
                : 'held_until_delivered';
          mutated = true;
        }
        if (!v.dispatchDecision) {
          v.dispatchDecision =
            v.status === 'en_route' || v.status === 'in_progress' || v.status === 'completed'
              ? 'accepted'
              : 'pending';
          mutated = true;
        }
        if (!Array.isArray(v.rejectedByStaffIds)) {
          v.rejectedByStaffIds = [];
          mutated = true;
        }
        if (!Array.isArray(v.reassignmentHistory)) {
          v.reassignmentHistory = [];
          mutated = true;
        }
        if (!v.treatmentConsent) {
          v.treatmentConsent = createDefaultTreatmentConsent(v);
          if (v.status === 'completed') {
            v.treatmentConsent.signedByPatientAt = v.createdAt;
            v.treatmentConsent.signedByStaffAt = v.createdAt;
            v.treatmentConsent.confirmedForPayoutAt = v.settlement?.settledAt || v.createdAt;
            v.treatmentConsent.payoutReleasedToStaffInr = v.amountPaidInr;
          }
          mutated = true;
        }
        if (!v.settlement || v.settlement.platformCommissionInr > 0) {
          v.patientDebitInr ??= 5;
          v.staffDebitInr ??= 5;
          const prevDailyDisbursed = v.settlement?.dailyDisbursedAt || null;
          v.settlement = computeVisitSettlement(
            v.amountPaidInr,
            v.status,
            v.settlement?.settledAt || (v.status === 'completed' ? v.createdAt : null),
          );
          if (prevDailyDisbursed) {
            v.settlement.dailyDisbursedAt = prevDailyDisbursed;
          }
          mutated = true;
        }
        const assignedStaff = (parsed.staff || []).find((s) => s.id === v.staffId);
        const patientUser = (parsed.users || []).find((u) => u.id === v.patientId);
        if (!v.patientGrowLifeUserId && patientUser?.growLifeUserId) {
          v.patientGrowLifeUserId = patientUser.growLifeUserId;
          mutated = true;
        }
        if (!v.staffGrowLifeUserId && assignedStaff?.growLifeUserId) {
          v.staffGrowLifeUserId = assignedStaff.growLifeUserId;
          mutated = true;
        }
        if (!v.routeMetrics) {
          v.routeMetrics = computeRouteMetricsForVisit(v, assignedStaff);
          mutated = true;
        }
      }
    }

    if (seed30DayHistoryIntoDb(parsed)) {
      mutated = true;
    }

    if (Array.isArray(parsed.staff)) {
      for (const s of parsed.staff) {
        if (!s.growLifeUserId) {
          s.growLifeUserId = assignGrowLifeUserIdForStaff(s.id, s.discipline, parsed.staff);
          mutated = true;
        }
        const settledSum = (parsed.visits || [])
          .filter((v) => v.staffId === s.id && v.settlement?.settlementStatus === 'settled')
          .reduce((acc, v) => acc + (v.settlement?.staffNetPayoutInr || 0), 0);
        s.settledPayoutsInr = Number(settledSum.toFixed(2));
      }
    }

    // Verify at least one encrypted record can be decrypted by the active server key;
    // if the server restarted with a fresh ephemeral key, re-seal seeded records cleanly.
    if (parsed.records && parsed.records.length > 0) {
      try {
        decryptPHI(parsed.records[0]);
      } catch {
        const freshSeeded = createSeededRecords();
        const seededIds = new Set(freshSeeded.map((r) => r.id));
        parsed.records = [
          ...freshSeeded,
          ...parsed.records.filter((r) => !seededIds.has(r.id)),
        ];
        mutated = true;
      }
    }

    if (Array.isArray(parsed.users)) {
      const seedUsers = createInitialDb().users;
      for (const su of seedUsers) {
        if (!parsed.users.some((u) => u.id === su.id || u.phone === su.phone)) {
          parsed.users.push(su);
          mutated = true;
        }
      }
      for (const u of parsed.users) {
        if (u.subscription?.planName && u.subscription.planName.includes('Grow-Life')) {
          u.subscription.planName = u.subscription.planName.replaceAll('Grow-Life', 'Grow-Life');
          mutated = true;
        }
        if (u.address && u.address.includes('Grow-Life')) {
          u.address = u.address.replaceAll('Grow-Life', 'Grow-Life');
          mutated = true;
        }
        if (!Array.isArray(u.familyMembers)) {
          const defaultFamily: FamilyMemberProfile[] =
            u.id === 'user-patient-1'
              ? [
                  {
                    id: 'fam-parent-1',
                    name: 'Kamala Sharma',
                    relationship: 'parent',
                    ageYears: 68,
                    bloodGroup: 'O+',
                    chronicNotes: 'Hypertension & mild knee osteoarthritis',
                    createdAt: '2026-11-10T09:00:00.000Z',
                  },
                  {
                    id: 'fam-child-1',
                    name: 'Rohan Sharma',
                    relationship: 'child',
                    ageYears: 8,
                    bloodGroup: 'B+',
                    chronicNotes: 'Seasonal allergic rhinitis',
                    createdAt: '2026-11-12T10:30:00.000Z',
                  },
                ]
              : [];
          u.familyMembers = defaultFamily;
          mutated = true;
        }
      }
      if (Array.isArray(parsed.records) && !parsed.records.some((r) => r.id === 'rec-104')) {
        const seededRecs = createSeededRecords();
        const rec104 = seededRecs.find((r) => r.id === 'rec-104');
        if (rec104) {
          parsed.records.unshift(rec104);
          mutated = true;
        }
      }
      if (Array.isArray(parsed.medications) && !parsed.medications.some((m) => m.id === 'med-104')) {
        const seededMeds = createSeededMedications();
        const med104 = seededMeds.find((m) => m.id === 'med-104');
        if (med104) {
          parsed.medications.unshift(med104);
          mutated = true;
        }
      }
      if (
        Array.isArray(parsed.medicationLogs) &&
        !parsed.medicationLogs.some((l) => l.id === 'mlog-203')
      ) {
        const seededLogs = createSeededMedicationLogs();
        const mlog203 = seededLogs.find((l) => l.id === 'mlog-203');
        if (mlog203) {
          parsed.medicationLogs.unshift(mlog203);
          mutated = true;
        }
      }
    }
    if (Array.isArray(parsed.visits)) {
      for (const v of parsed.visits) {
        if (v.paymentMethod && v.paymentMethod.includes('Grow-Life')) {
          v.paymentMethod = v.paymentMethod.replaceAll('Grow-Life', 'Grow-Life');
          mutated = true;
        }
      }
      if (!parsed.visits.some((v) => v.therapyPackage)) {
        const pkgStartIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
        parsed.visits.splice(1, 0, {
          id: 'visit-pkg-1005',
          patientId: 'user-patient-1',
          patientGrowLifeUserId: 'GRW-PT-1001',
          patientName: 'Aarav Sharma',
          serviceId: 'physiotherapy',
          serviceName: 'Physiotherapy · 5-Day Rehab Pack',
          staffId: 'staff-physio-1',
          staffGrowLifeUserId: 'GRW-PH-2008',
          staffName: 'Dr. Siddharth Rao, MPT',
          staffRole: 'Orthopedic Physiotherapist',
          scheduledAt: pkgStartIso,
          selectedSlotId: 'slot-morning',
          selectedSlotLabel: 'Morning Care (08:00–12:00)',
          address: '402 Indiranagar 100 Feet Rd, Bengaluru',
          patientCoords: { lat: 12.9784, lng: 77.6408 },
          status: 'in_progress',
          dispatchDecision: 'accepted',
          acceptedAt: new Date().toISOString(),
          rejectedByStaffIds: [],
          reassignmentHistory: [],
          treatmentConsent: createDefaultTreatmentConsent({
            id: 'visit-pkg-1005',
            patientName: 'Aarav Sharma',
            staffName: 'Dr. Siddharth Rao, MPT',
            serviceName: 'Physiotherapy · 5-Day Rehab Pack',
          }),
          therapyPackage: createTherapyPackageTracker({
            packageDays: 5,
            bundleDiscountPct: 8,
            packageLabel: '5-Day Rehab Bundle (8% Saved)',
            perSessionPriceInr: 549,
            bundleSavingsInr: 219.6,
            startAtIso: pkgStartIso,
            slotLabel: 'Morning Care (08:00–12:00)',
            completedCount: 2,
            completedByName: 'Dr. Siddharth Rao, MPT',
            sampleNotes: [
              'Baseline knee flexion 85°, gentle isometric quads & ice compression done.',
              'Flexion improved to 100°, patellar glide & assisted heel slides completed.',
            ],
          }),
          amountPaidInr: 2525.4,
          memberDiscountApplied: false,
          paymentId: 'pay_visit_pkg_1005',
          paymentMethod: 'UPI (Grow-Life Pay)',
          symptomsNote: '5-day post-ACL knee mobility & gait recovery sessions at home.',
          reminderSent: true,
          createdAt: pkgStartIso,
        });
        mutated = true;
      }
      if (!parsed.visits.some((v) => v.serviceId === 'ambulance-service')) {
        const seedAmbVisits = createInitialDb().visits.filter(
          (v) => v.serviceId === 'ambulance-service',
        );
        if (seedAmbVisits.length > 0) {
          parsed.visits.push(...seedAmbVisits);
          mutated = true;
        }
      }
    }
    if (Array.isArray(parsed.walletTransactions)) {
      for (const tx of parsed.walletTransactions) {
        if (tx.description && tx.description.includes('Grow-Life')) {
          tx.description = tx.description.replaceAll('Grow-Life', 'Grow-Life');
          mutated = true;
        }
      }
    }
    if (Array.isArray(parsed.socialPosts)) {
      for (const p of parsed.socialPosts) {
        if (Array.isArray(p.tags) && p.tags.includes('GrowLifeHealing')) {
          p.tags = p.tags.map((t) => (t === 'GrowLifeHealing' ? 'GrowLifeHealing' : t));
          mutated = true;
        }
      }
    }
    if (!Array.isArray(parsed.pushSubscriptions)) {
      parsed.pushSubscriptions = [];
      mutated = true;
    }
    if (!Array.isArray(parsed.fcmTokens)) {
      parsed.fcmTokens = [];
      mutated = true;
    }
    if (!Array.isArray(parsed.biometricCredentials)) {
      parsed.biometricCredentials = [];
      mutated = true;
    }
    if (!Array.isArray(parsed.deletionRequests)) {
      parsed.deletionRequests = [];
      mutated = true;
    }
    if (!Array.isArray(parsed.familySponsorships)) {
      parsed.familySponsorships = createSeededFamilySponsorships();
      mutated = true;
    }
    if (!Array.isArray(parsed.videoAssets)) {
      parsed.videoAssets = [];
      mutated = true;
    }
    if (!Array.isArray(parsed.referralRewards)) {
      parsed.referralRewards = [];
      mutated = true;
    }
    if (!Array.isArray(parsed.doctorQna)) {
      parsed.doctorQna = createSeededDoctorQna();
      mutated = true;
    }

    if (Array.isArray(parsed.visits)) {
      const seedRef = createInitialDb().visits;
      for (const v of parsed.visits) {
        if (!v.consultationSummary) {
          const seededMatch = seedRef.find((sv) => sv.id === v.id && sv.consultationSummary);
          if (seededMatch?.consultationSummary) {
            v.consultationSummary = seededMatch.consultationSummary;
            mutated = true;
          }
        }
      }
    }

    if (!parsed.serviceOverrides || typeof parsed.serviceOverrides !== 'object') {
      parsed.serviceOverrides = {};
      mutated = true;
    }
    applyServiceOverridesToCatalog(parsed.serviceOverrides);

    if (!parsed.facilityOverrides || typeof parsed.facilityOverrides !== 'object') {
      parsed.facilityOverrides = {};
      mutated = true;
    }
    applyFacilityOverridesToCatalog(parsed.facilityOverrides);

    if (!parsed.portalConfig || typeof parsed.portalConfig !== 'object') {
      parsed.portalConfig = {
        ...DEFAULT_PORTAL_CONFIG,
        announcement: { ...DEFAULT_PORTAL_CONFIG.announcement },
        features: { ...DEFAULT_PORTAL_CONFIG.features },
      };
      mutated = true;
    }

    if (mutated) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(parsed, null, 2), 'utf8');
    }
    return parsed;
  } catch {
    const initial = createInitialDb();
    seed30DayHistoryIntoDb(initial);
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

export const db: GrowLifeDatabase = loadDatabase();

export function saveDatabase(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(db, null, 2), 'utf8');
}
