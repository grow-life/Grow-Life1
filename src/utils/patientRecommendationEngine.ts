import type {
  ClinicianDiscipline,
  DetailedFacilityItem,
  MedicationPlan,
  ReviewReelItem,
  ServiceCategoryId,
  StaffMember,
  VisitRecord,
} from '../types/grow-life.ts';

export type ChoiceEventKind =
  | 'view_discipline'
  | 'book_service'
  | 'book_staff'
  | 'video_consult'
  | 'like_reel'
  | 'watch_reel'
  | 'view_facility'
  | 'share_referral';

export interface PatientChoiceProfile {
  disciplineScores: Partial<Record<ClinicianDiscipline, number>>;
  serviceScores: Partial<Record<ServiceCategoryId, number>>;
  staffScores: Record<string, number>;
  recentTopics: string[];
  totalInteractions: number;
  referralShares: number;
  updatedAt: string;
}

export interface RankedSpecialist {
  staff: StaffMember;
  score: number;
  reason: string;
  isPersonalizedMatch: boolean;
}

export interface PersonalizedDiscoveryPick {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  reason: string;
  accentTheme: 'emerald' | 'teal' | 'coral' | 'amber';
  actionType: 'book_staff' | 'video_call' | 'open_facilities' | 'book_facility';
  serviceId: ServiceCategoryId;
  staffId?: string;
  procedureId?: string;
  priceLabel: string;
}

const STORAGE_KEY = 'grow_life_patient_choice_profile_v1';

const DEFAULT_PROFILE: PatientChoiceProfile = {
  disciplineScores: {},
  serviceScores: {},
  staffScores: {},
  recentTopics: [],
  totalInteractions: 0,
  referralShares: 0,
  updatedAt: new Date().toISOString(),
};

const DISCIPLINE_DISPLAY: Record<ClinicianDiscipline, string> = {
  allopathic: 'Allopathic Care',
  pediatrician: 'Pediatrician Care',
  gynecology: 'Gynecology & Women\'s Health',
  ayurveda: 'Ayurveda Care',
  homeopathy: 'Homeopathy Care',
  dental: 'Dental Care',
  nursing: 'Home Nursing',
  physiotherapy: 'Physiotherapy',
  panchakarma: 'Panchakarma',
  'lab-diagnostics': 'Lab Tests',
  psychology: 'Mental Health & Psychology',
  ambulance: '24×7 Ambulance & EMT',
};

const SERVICE_TO_DISCIPLINE: Record<ServiceCategoryId, ClinicianDiscipline> = {
  'doctor-visit': 'allopathic',
  'dental-health': 'dental',
  'nursing-care': 'nursing',
  physiotherapy: 'physiotherapy',
  'lab-test': 'lab-diagnostics',
  panchakarma: 'panchakarma',
  'psychology-therapy': 'psychology',
  'ambulance-service': 'ambulance',
};

const EVENT_WEIGHTS: Record<ChoiceEventKind, number> = {
  book_staff: 6,
  book_service: 5,
  video_consult: 4.5,
  like_reel: 4,
  view_facility: 3.5,
  view_discipline: 2.5,
  watch_reel: 2,
  share_referral: 1,
};

export function loadPatientChoiceProfile(): PatientChoiceProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_PROFILE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PatientChoiceProfile>;
    return {
      disciplineScores: parsed.disciplineScores || {},
      serviceScores: parsed.serviceScores || {},
      staffScores: parsed.staffScores || {},
      recentTopics: Array.isArray(parsed.recentTopics) ? parsed.recentTopics.slice(0, 6) : [],
      totalInteractions: typeof parsed.totalInteractions === 'number' ? parsed.totalInteractions : 0,
      referralShares: typeof parsed.referralShares === 'number' ? parsed.referralShares : 0,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function savePatientChoiceProfile(profile: PatientChoiceProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage limits
  }
}

function decayScores<K extends string>(scores: Partial<Record<K, number>>): Partial<Record<K, number>> {
  const next: Partial<Record<K, number>> = {};
  for (const [k, v] of Object.entries(scores) as [K, number | undefined][]) {
    if (typeof v === 'number' && v > 0.25) {
      next[k] = Number((v * 0.94).toFixed(2));
    }
  }
  return next;
}

export function recordPatientChoice(
  prev: PatientChoiceProfile,
  event: {
    kind: ChoiceEventKind;
    discipline?: ClinicianDiscipline;
    serviceId?: ServiceCategoryId;
    staffId?: string;
    topicLabel?: string;
  },
): PatientChoiceProfile {
  const weight = EVENT_WEIGHTS[event.kind];
  const disciplineScores = decayScores(prev.disciplineScores);
  const serviceScores = decayScores(prev.serviceScores);
  const staffScores = decayScores(prev.staffScores) as Record<string, number>;

  const inferredDiscipline =
    event.discipline ?? (event.serviceId ? SERVICE_TO_DISCIPLINE[event.serviceId] : undefined);

  if (inferredDiscipline) {
    disciplineScores[inferredDiscipline] = Number(
      ((disciplineScores[inferredDiscipline] ?? 0) + weight).toFixed(2),
    );
  }
  if (event.serviceId) {
    serviceScores[event.serviceId] = Number(
      ((serviceScores[event.serviceId] ?? 0) + weight).toFixed(2),
    );
  }
  if (event.staffId) {
    staffScores[event.staffId] = Number(((staffScores[event.staffId] ?? 0) + weight).toFixed(2));
  }

  const nextTopics = event.topicLabel
    ? [event.topicLabel, ...prev.recentTopics.filter((t) => t !== event.topicLabel)].slice(0, 5)
    : prev.recentTopics;

  const updated: PatientChoiceProfile = {
    disciplineScores,
    serviceScores,
    staffScores,
    recentTopics: nextTopics,
    totalInteractions: prev.totalInteractions + 1,
    referralShares: prev.referralShares + (event.kind === 'share_referral' ? 1 : 0),
    updatedAt: new Date().toISOString(),
  };

  savePatientChoiceProfile(updated);
  return updated;
}

export function rankSpecialistsForPatient(
  staffList: StaffMember[],
  profile: PatientChoiceProfile,
  visits: VisitRecord[],
  medications: MedicationPlan[],
): RankedSpecialist[] {
  const verified = staffList.filter((s) => s.verificationStatus === 'verified');
  const visitedStaffIds = new Set(visits.map((v) => v.staffId));
  const visitedServiceIds = new Set(visits.map((v) => v.serviceId));
  const hasActiveMeds = medications.some((m) => m.active);

  return verified
    .map((staff) => {
      const discAffinity = profile.disciplineScores[staff.discipline] ?? 0;
      const staffAffinity = profile.staffScores[staff.id] ?? 0;
      const serviceAffinity = staff.serviceIds.reduce(
        (max, svc) => Math.max(max, profile.serviceScores[svc] ?? 0),
        0,
      );
      const historyBonus = visitedStaffIds.has(staff.id)
        ? 14
        : staff.serviceIds.some((s) => visitedServiceIds.has(s))
          ? 7
          : 0;
      const medAffinityBonus =
        hasActiveMeds && (staff.isDoctor || staff.discipline === 'lab-diagnostics') ? 5 : 0;

      const qualityBase = staff.rating * 10 + Math.min(staff.ratingCount ?? staff.completedVisits, 400) / 40;
      const personalBoost = discAffinity * 2.4 + staffAffinity * 2.8 + serviceAffinity * 1.6;
      const score = Number((qualityBase + personalBoost + historyBonus + medAffinityBonus).toFixed(2));

      let reason = `Top rated in ${DISCIPLINE_DISPLAY[staff.discipline]} · ${staff.rating.toFixed(1)}★`;
      let isPersonalizedMatch = false;

      if (staffAffinity >= 3.5) {
        reason = 'Matched to your saved Reels & profile views';
        isPersonalizedMatch = true;
      } else if (visitedStaffIds.has(staff.id)) {
        reason = 'Trusted clinician from your visit history';
        isPersonalizedMatch = true;
      } else if (discAffinity >= 2.5 || serviceAffinity >= 3) {
        reason = `Picked from your ${DISCIPLINE_DISPLAY[staff.discipline]} interest`;
        isPersonalizedMatch = true;
      } else if (hasActiveMeds && staff.discipline === 'lab-diagnostics') {
        reason = 'Recommended follow-up lab check for active Rx';
        isPersonalizedMatch = true;
      }

      return { staff, score, reason, isPersonalizedMatch };
    })
    .sort((a, b) => b.score - a.score);
}

export function rankReelsForPatient(
  reels: ReviewReelItem[],
  profile: PatientChoiceProfile,
  staffList: StaffMember[],
): { reel: ReviewReelItem; reason: string; score: number }[] {
  const staffMap = new Map(staffList.map((s) => [s.id, s]));

  return reels
    .map((reel) => {
      const staff = staffMap.get(reel.staffId);
      const staffAffinity = profile.staffScores[reel.staffId] ?? 0;
      const discAffinity = staff ? profile.disciplineScores[staff.discipline] ?? 0 : 0;
      const engagement = reel.rating * 9 + Math.min(reel.likesCount, 200) * 0.45;
      const score = Number((engagement + staffAffinity * 3 + discAffinity * 2.5).toFixed(2));

      let reason = `Trending story · ${reel.likesCount} likes`;
      if (staffAffinity >= 3 || discAffinity >= 2.5) {
        reason = `For You · Matches ${staff ? DISCIPLINE_DISPLAY[staff.discipline] : reel.serviceName}`;
      } else if (reel.rating === 5 && reel.likesCount >= 15) {
        reason = 'Community Favorite · 5.0★ verified story';
      }

      return { reel, reason, score };
    })
    .sort((a, b) => b.score - a.score);
}

export function buildCareDiscoveryPicks(
  detailedFacilities: DetailedFacilityItem[],
  staffList: StaffMember[],
  profile: PatientChoiceProfile,
  visits: VisitRecord[],
  medications: MedicationPlan[],
): PersonalizedDiscoveryPick[] {
  const rankedStaff = rankSpecialistsForPatient(staffList, profile, visits, medications);
  const topMatch = rankedStaff[0];
  const secondMatch = rankedStaff.find((r) => r.staff.discipline !== topMatch?.staff.discipline) || rankedStaff[1];

  const picks: PersonalizedDiscoveryPick[] = [];

  if (topMatch) {
    const s = topMatch.staff;
    picks.push({
      id: `pick-staff-${s.id}`,
      eyebrow: topMatch.isPersonalizedMatch ? 'Picked For You' : 'Most Booked Nearby',
      title: s.name,
      subtitle: `${s.qualificationDegree} · ${s.specializations[0] || s.roleTitle}`,
      reason: topMatch.reason,
      accentTheme: 'emerald',
      actionType: s.isDoctor ? 'video_call' : 'book_staff',
      serviceId: s.serviceIds[0] || 'doctor-visit',
      staffId: s.id,
      priceLabel: s.isDoctor
        ? `Home ₹${s.homeVisitFeeInr ?? 499} · Video ₹${s.videoRatePerMinInr ?? 16}/m`
        : s.presentAvailabilityLabel,
    });
  }

  // Pick a matching facility package (e.g. Blood Test or Panchakarma or Physio based on affinity)
  const sortedFacilities = [...detailedFacilities].sort((a, b) => {
    const aScore = (profile.serviceScores[a.serviceId] ?? 0) + (a.doctorRecommended ? 1.5 : 0);
    const bScore = (profile.serviceScores[b.serviceId] ?? 0) + (b.doctorRecommended ? 1.5 : 0);
    return bScore - aScore;
  });
  const topFacility = sortedFacilities[0];
  if (topFacility) {
    picks.push({
      id: `pick-fac-${topFacility.id}`,
      eyebrow:
        (profile.serviceScores[topFacility.serviceId] ?? 0) > 0
          ? 'Based on Your Browsing'
          : 'Popular Doorstep Package',
      title: topFacility.name,
      subtitle: topFacility.subtitle,
      reason:
        topFacility.category === 'blood-tests'
          ? 'NABL cold-chain doorstep pickup · Digital report under 12 hrs'
          : topFacility.doctorRecommended
            ? 'Ayurveda Doctor supervised doorstep wellness'
            : 'Verified doorstep care protocol with transparent fee',
      accentTheme: 'teal',
      actionType: 'book_facility',
      serviceId: topFacility.serviceId,
      procedureId: topFacility.id,
      priceLabel: `₹${topFacility.priceInr} · ${topFacility.durationMinutes} mins`,
    });
  }

  if (secondMatch) {
    const s = secondMatch.staff;
    picks.push({
      id: `pick-second-${s.id}`,
      eyebrow: 'Explore Holistic Care',
      title: s.name,
      subtitle: `${s.qualificationDegree} · ${s.specializations[0] || s.roleTitle}`,
      reason: secondMatch.reason,
      accentTheme: s.discipline === 'ayurveda' || s.discipline === 'panchakarma' ? 'amber' : 'coral',
      actionType: 'book_staff',
      serviceId: s.serviceIds[0] || 'doctor-visit',
      staffId: s.id,
      priceLabel: s.isDoctor
        ? `Home ₹${s.homeVisitFeeInr ?? 449} · ${s.rating.toFixed(1)}★`
        : `${s.rating.toFixed(1)}★ · ${s.completedVisits} visits`,
    });
  }

  return picks;
}

export function buildReferralSharePayload(userName?: string): {
  title: string;
  text: string;
  url: string;
  inviteCode: string;
} {
  const prefix = (userName || 'GROWLIFE')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 4)
    .toUpperCase() || 'CARE';
  const inviteCode = `${prefix}-CARE49`;
  const url = typeof window !== 'undefined' ? window.location.origin : 'https://growlife.care';
  const title = 'Grow-Life Doorstep Healthcare — Doctors, Nurses, Labs & Ayurveda';
  const text = `Try Grow-Life for doorstep doctor visits, live GPS tracking, NABL blood tests, video calls (₹12–₹25/min), and daily medicine alerts. Join with invite code ${inviteCode}: ${url}`;
  return { title, text, url, inviteCode };
}
