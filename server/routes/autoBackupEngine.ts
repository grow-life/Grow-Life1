import type {
  ClinicianDiscipline,
  QualificationLevel,
  StaffMember,
  UserProfile,
  VisitRecord,
} from '../../src/types/grow-life.ts';
import type {
  AutoBackupCandidateMatch,
  AutoBackupDisciplineOption,
  AutoBackupIntelligenceSection,
  AutoBackupLocationPreset,
  AutoBackupPolicyConfig,
  AutoBackupProviderCategory,
  AutoBackupQueueItem,
  AutoBackupSlotMatrixRow,
  AutoBackupSlotOption,
} from '../../src/types/operationalIntelligence.ts';
import {
  appendAuditLog,
  createNotification,
  sanitizeText,
  SERVICE_DEBIT_INR,
  type BroadcastFn,
} from '../shared.ts';
import {
  computeHaversineKm,
  createDefaultDutySlots,
  createDefaultTreatmentConsent,
  db,
  getActiveAutoBackupPolicy,
  isMedicalDoctorDiscipline,
  saveDatabase,
} from '../store.ts';
import { attachLiveRouteMetrics } from './consentRoutes.ts';

export const STANDARD_DUTY_SLOTS: AutoBackupSlotOption[] = createDefaultDutySlots(false).map((s) => ({
  id: s.id,
  label: s.label,
  startHm: s.startHm,
  endHm: s.endHm,
}));

export const DISCIPLINE_CATALOG: AutoBackupDisciplineOption[] = [
  { discipline: 'allopathic', label: 'Allopathic Doctor (MBBS/MD)', category: 'doctor', defaultServiceId: 'doctor-visit' },
  { discipline: 'pediatrician', label: 'Pediatrician', category: 'doctor', defaultServiceId: 'doctor-visit' },
  { discipline: 'gynecology', label: 'Gynecologist & Obstetrician', category: 'doctor', defaultServiceId: 'doctor-visit' },
  { discipline: 'ayurveda', label: 'Ayurveda Physician (BAMS)', category: 'doctor', defaultServiceId: 'panchakarma' },
  { discipline: 'homeopathy', label: 'Homeopathy Physician (BHMS)', category: 'doctor', defaultServiceId: 'doctor-visit' },
  { discipline: 'dental', label: 'Dental Doctor (BDS/MDS)', category: 'doctor', defaultServiceId: 'dental-health' },
  { discipline: 'nursing', label: 'Home-Care Nurse', category: 'staff', defaultServiceId: 'nursing-care' },
  { discipline: 'physiotherapy', label: 'Physiotherapist', category: 'staff', defaultServiceId: 'physiotherapy' },
  { discipline: 'panchakarma', label: 'Panchakarma Therapist', category: 'staff', defaultServiceId: 'panchakarma' },
  { discipline: 'lab-diagnostics', label: 'Lab Technician / Phlebotomist', category: 'staff', defaultServiceId: 'lab-test' },
  { discipline: 'psychology', label: 'Psychologist', category: 'staff', defaultServiceId: 'psychology-therapy' },
  { discipline: 'ambulance', label: 'Ambulance Operator / EMT', category: 'ambulance', defaultServiceId: 'ambulance-service' },
];

const DISCIPLINE_LABEL_MAP = new Map<string, string>(
  DISCIPLINE_CATALOG.map((d) => [d.discipline, d.label]),
);

const ALLOWED_DISCIPLINES = new Set<string>(DISCIPLINE_CATALOG.map((d) => d.discipline));

const CATEGORY_LABELS: Record<AutoBackupProviderCategory, string> = {
  doctor: 'Doctors',
  staff: 'Nursing, Lab & Allied',
  ambulance: 'Ambulances',
};

const FALLBACK_COORDS = { lat: 12.9784, lng: 77.6408 };

export function getDisciplineLabel(discipline: string): string {
  return DISCIPLINE_LABEL_MAP.get(discipline) || discipline;
}

export function isValidDiscipline(raw: unknown): raw is ClinicianDiscipline {
  return typeof raw === 'string' && ALLOWED_DISCIPLINES.has(raw);
}

export function inferQualificationLevel(staff?: StaffMember): QualificationLevel {
  if (staff?.qualificationLevel) return staff.qualificationLevel;
  const deg = staff?.qualificationDegree || '';
  if (/\b(md|ms|dnb|dm|mch|mds|m\.phil|mphil|mpt)\b/i.test(deg)) {
    return 'postgraduate';
  }
  if (staff && isMedicalDoctorDiscipline(staff.discipline)) {
    return 'graduate';
  }
  return 'allied';
}

function qualificationRank(level: QualificationLevel): number {
  if (level === 'postgraduate') return 3;
  if (level === 'graduate') return 2;
  return 1;
}

export function defaultDisciplineForService(serviceId: string): ClinicianDiscipline {
  switch (serviceId) {
    case 'ambulance-service':
      return 'ambulance';
    case 'lab-test':
      return 'lab-diagnostics';
    case 'nursing-care':
      return 'nursing';
    case 'physiotherapy':
      return 'physiotherapy';
    case 'panchakarma':
      return 'panchakarma';
    case 'psychology-therapy':
      return 'psychology';
    case 'dental-health':
      return 'dental';
    case 'child-care':
      return 'pediatrician';
    case 'ayurveda-homeopathy':
      return 'ayurveda';
    case 'doctor-visit':
    default:
      return 'allopathic';
  }
}

export function classifyStaffCategory(staff: StaffMember): AutoBackupProviderCategory {
  if (
    staff.discipline === 'ambulance' ||
    staff.serviceIds.includes('ambulance-service')
  ) {
    return 'ambulance';
  }
  if (staff.isDoctor || isMedicalDoctorDiscipline(staff.discipline)) {
    return 'doctor';
  }
  return 'staff';
}

export function classifyServiceCategory(serviceId: string): AutoBackupProviderCategory {
  if (serviceId === 'ambulance-service') return 'ambulance';
  if (
    serviceId === 'doctor-visit' ||
    serviceId === 'ayurveda-homeopathy' ||
    serviceId === 'child-care' ||
    serviceId === 'dental-health'
  ) {
    return 'doctor';
  }
  return 'staff';
}

export function resolveVisitRequiredDiscipline(visit: VisitRecord): ClinicianDiscipline {
  const primaryStaff = db.staff.find((s) => s.id === visit.staffId);
  if (primaryStaff?.discipline && isValidDiscipline(primaryStaff.discipline)) {
    return primaryStaff.discipline;
  }
  return defaultDisciplineForService(visit.serviceId);
}

export function inferVisitSlotId(visit: VisitRecord): string {
  if (visit.selectedSlotId && STANDARD_DUTY_SLOTS.some((s) => s.id === visit.selectedSlotId)) {
    return visit.selectedSlotId;
  }
  const label = (visit.selectedSlotLabel || '').toLowerCase();
  if (label.includes('morning')) return 'slot-morning';
  if (label.includes('afternoon')) return 'slot-afternoon';
  if (label.includes('evening') || label.includes('night')) return 'slot-evening';

  const parsed = Date.parse(visit.scheduledAt || visit.createdAt || '');
  if (Number.isFinite(parsed)) {
    const istHour =
      (new Date(parsed).getUTCHours() +
        5 +
        (new Date(parsed).getUTCMinutes() + 30 >= 60 ? 1 : 0)) %
      24;
    if (istHour < 12) return 'slot-morning';
    if (istHour < 17) return 'slot-afternoon';
    return 'slot-evening';
  }
  return 'slot-morning';
}

export function getSlotOption(slotId: string): AutoBackupSlotOption {
  return STANDARD_DUTY_SLOTS.find((s) => s.id === slotId) || STANDARD_DUTY_SLOTS[0];
}

function isStaffSlotEnabled(
  staff: StaffMember,
  slotId: string,
  category: AutoBackupProviderCategory,
): boolean {
  if (category === 'ambulance') {
    return staff.dutyStatus !== 'offline';
  }
  const slots =
    Array.isArray(staff.availableSlots) && staff.availableSlots.length > 0
      ? staff.availableSlots
      : createDefaultDutySlots(staff.verificationStatus !== 'verified');
  const match = slots.find((slot) => slot.id === slotId);
  return Boolean(match && match.enabled);
}

function countStaffActiveVisitsInSlot(
  staffId: string,
  slotId: string,
  excludeVisitId?: string,
): number {
  return db.visits.filter((v) => {
    if (v.id === excludeVisitId) return false;
    if (v.status === 'completed' || v.status === 'cancelled') return false;
    if (v.staffId !== staffId) return false;
    return inferVisitSlotId(v) === slotId;
  }).length;
}

function round1(value: number): number {
  return Number((Number.isFinite(value) ? value : 0).toFixed(1));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function computeAreaLabel(staff: StaffMember): string {
  const loc = staff.currentLocation;
  const label =
    (loc as { addressLabel?: string; locality?: string } | undefined)?.addressLabel ||
    (loc as { locality?: string } | undefined)?.locality ||
    staff.presentAvailabilityLabel ||
    'Service Hub';
  return String(label).split('·')[0].trim().slice(0, 48) || 'Service Hub';
}

export function buildLocationPresets(): AutoBackupLocationPreset[] {
  const presets: AutoBackupLocationPreset[] = [
    { id: 'indiranagar', label: 'Indiranagar, Bengaluru', lat: 12.9784, lng: 77.6408 },
    { id: 'koramangala', label: 'Koramangala, Bengaluru', lat: 12.9352, lng: 77.6245 },
    { id: 'hsr-layout', label: 'HSR Layout, Bengaluru', lat: 12.9121, lng: 77.6446 },
    { id: 'jayanagar', label: 'Jayanagar, Bengaluru', lat: 12.9299, lng: 77.5838 },
    { id: 'mg-road', label: 'MG Road Central, Bengaluru', lat: 12.9716, lng: 77.5946 },
  ];

  for (const s of db.staff) {
    if (presets.length >= 8) break;
    if (classifyStaffCategory(s) !== 'ambulance') continue;
    const lat = s.currentLocation?.lat;
    const lng = s.currentLocation?.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const nearExisting = presets.some((p) => computeHaversineKm(p.lat, p.lng, lat, lng) < 2.2);
    if (!nearExisting) {
      presets.push({
        id: `hub-${s.id}`,
        label: `${s.name} Hub`,
        lat: Number(lat.toFixed(4)),
        lng: Number(lng.toFixed(4)),
      });
    }
  }
  return presets;
}

export interface BackupMatchQuery {
  serviceId?: string;
  requiredDiscipline?: ClinicianDiscipline;
  requiredQualificationLevel?: QualificationLevel;
  providerCategory?: AutoBackupProviderCategory;
  slotId: string;
  lat: number;
  lng: number;
  maxRadiusKm?: number;
  excludeStaffId?: string;
  excludePatientStaffId?: string;
  excludeVisitId?: string;
  policy?: AutoBackupPolicyConfig;
  limit?: number;
}

/**
 * STRICT Qualification & Service Auto-Backup Matcher:
 * - ALWAYS enforces EXACT stream/discipline match (e.g., lab-diagnostics -> ONLY lab-diagnostics).
 * - ALWAYS enforces EXACT service authorization when serviceId is provided.
 * - NEVER assigns or suggests a provider from another stream or unqualified service.
 * - When policy.strictQualificationLevel is enabled, also requires same-or-higher qualification tier.
 */
export function findRankedBackupCandidates(query: BackupMatchQuery): AutoBackupCandidateMatch[] {
  const policy = query.policy || getActiveAutoBackupPolicy();

  // Resolve strict required stream/discipline
  const primaryStaff = query.excludeStaffId
    ? db.staff.find((s) => s.id === query.excludeStaffId)
    : undefined;

  const requiredDiscipline: ClinicianDiscipline =
    query.requiredDiscipline ||
    (primaryStaff?.discipline && isValidDiscipline(primaryStaff.discipline)
      ? primaryStaff.discipline
      : query.serviceId
        ? defaultDisciplineForService(query.serviceId)
        : query.providerCategory === 'ambulance'
          ? 'ambulance'
          : query.providerCategory === 'staff'
            ? 'nursing'
            : 'allopathic');

  const requiredQualificationLevel: QualificationLevel =
    query.requiredQualificationLevel ||
    (primaryStaff ? inferQualificationLevel(primaryStaff) : 'allied');

  const requiredRank = qualificationRank(requiredQualificationLevel);
  const targetCategory: AutoBackupProviderCategory =
    requiredDiscipline === 'ambulance'
      ? 'ambulance'
      : isMedicalDoctorDiscipline(requiredDiscipline)
        ? 'doctor'
        : 'staff';

  const effectiveRadius =
    typeof query.maxRadiusKm === 'number' && Number.isFinite(query.maxRadiusKm)
      ? Math.max(1, Math.min(60, query.maxRadiusKm))
      : targetCategory === 'ambulance'
        ? policy.maxAmbulanceRadiusKm
        : policy.maxRadiusKm;

  const minWallet = Math.max(SERVICE_DEBIT_INR, policy.minWalletInr);

  const ranked: AutoBackupCandidateMatch[] = [];
  for (const staff of db.staff) {
    if (staff.id === query.excludeStaffId) continue;
    if (query.excludePatientStaffId && staff.id === query.excludePatientStaffId) continue;
    if (staff.verificationStatus !== 'verified') continue;

    // HARD GATE 1: Exact stream / discipline match — NEVER put anyone from another stream as backup.
    const exactStreamMatch = staff.discipline === requiredDiscipline;
    if (!exactStreamMatch) continue;

    // HARD GATE 2: Exact service authorization match when serviceId is given.
    const exactServiceMatch = query.serviceId
      ? staff.serviceIds.some((id) => id === query.serviceId)
      : true;
    if (!exactServiceMatch) continue;

    const candQualLevel = inferQualificationLevel(staff);
    const candRank = qualificationRank(candQualLevel);
    const qualificationMatch: 'same_or_higher' | 'same_stream_lower_tier' =
      candRank >= requiredRank ? 'same_or_higher' : 'same_stream_lower_tier';

    const category = classifyStaffCategory(staff);
    const staffLat =
      typeof staff.currentLocation?.lat === 'number' ? staff.currentLocation.lat : 12.9716;
    const staffLng =
      typeof staff.currentLocation?.lng === 'number' ? staff.currentLocation.lng : 77.6302;
    const distanceKm = computeHaversineKm(staffLat, staffLng, query.lat, query.lng);
    const speedKmh =
      staff.currentLocation?.speedKmh && staff.currentLocation.speedKmh > 0
        ? staff.currentLocation.speedKmh
        : category === 'ambulance'
          ? 30
          : 22;
    const etaMinutes = Math.max(
      category === 'ambulance' ? 3 : 5,
      Math.round((distanceKm / Math.max(12, speedKmh)) * 60) + (distanceKm > 3 ? 4 : 2),
    );

    const slotMatched = isStaffSlotEnabled(staff, query.slotId, category);
    const walletBalanceInr = Number(staff.walletBalanceInr ?? 200);
    const walletReady = walletBalanceInr >= minWallet;
    const withinRadius = distanceKm <= effectiveRadius;
    const activeInSlotCount = countStaffActiveVisitsInSlot(
      staff.id,
      query.slotId,
      query.excludeVisitId,
    );
    const dutyStatus = staff.dutyStatus || 'on_duty';
    const isOnline = dutyStatus !== 'offline';

    const matchReasons: string[] = [];
    const warnings: string[] = [];

    matchReasons.push(`Exact stream: ${getDisciplineLabel(staff.discipline)}`);
    if (query.serviceId) matchReasons.push('Service authorized');
    if (qualificationMatch === 'same_or_higher') {
      matchReasons.push(`Qualified (${staff.qualificationDegree})`);
    } else {
      warnings.push(
        `Same stream, lower degree tier (${staff.qualificationDegree} vs ${requiredQualificationLevel})`,
      );
    }

    // Distance score (max 35)
    const distanceScore = withinRadius
      ? Math.max(10, 35 - (distanceKm / Math.max(1, effectiveRadius)) * 25)
      : Math.max(0, 10 - (distanceKm - effectiveRadius) * 0.8);
    matchReasons.push(`${distanceKm.toFixed(1)} km · ~${etaMinutes} min ETA`);

    // Slot & duty score (max 25)
    let availabilityScore = 0;
    if (dutyStatus === 'on_duty') {
      availabilityScore += 15;
      matchReasons.push('On duty');
    } else if (dutyStatus === 'on_break') {
      availabilityScore += 7;
      warnings.push('Currently on break');
    } else {
      warnings.push('Offline');
    }
    if (slotMatched) {
      availabilityScore += 10;
      matchReasons.push(category === 'ambulance' ? '24x7 dispatch ready' : 'Time slot matched');
    } else if (policy.fallbackOutsideSlot) {
      availabilityScore += 3;
      warnings.push('Slot fallback (outside preferred window)');
    } else {
      warnings.push('Slot disabled');
    }

    // Workload score (max 15)
    let workloadScore = 15;
    if (activeInSlotCount === 0) {
      matchReasons.push('Free in slot');
    } else {
      workloadScore = Math.max(2, 15 - activeInSlotCount * 6);
      warnings.push(`${activeInSlotCount} active visit${activeInSlotCount === 1 ? '' : 's'} in slot`);
    }

    // Qualification + Wallet readiness score (max 15)
    let readinessScore = 0;
    if (walletReady) {
      readinessScore += 6;
    } else {
      warnings.push(`Wallet ₹${walletBalanceInr} below ₹${minWallet} minimum`);
    }
    if (qualificationMatch === 'same_or_higher') {
      readinessScore += 9;
    } else {
      readinessScore += 4;
    }

    // Rating score (max 10)
    const rating = Number(staff.rating || 0);
    const ratingScore = Math.min(10, Math.max(0, (rating / 5) * 10));

    if (!withinRadius) {
      warnings.push(`Outside ${effectiveRadius} km radius`);
    }

    const matchScore = clampInt(
      distanceScore + availabilityScore + workloadScore + readinessScore + ratingScore,
      0,
      100,
    );

    const slotEligible = !policy.requireSlotMatch || slotMatched || policy.fallbackOutsideSlot;
    const qualificationEligible =
      !policy.strictQualificationLevel || qualificationMatch === 'same_or_higher';

    const eligible =
      isOnline &&
      walletReady &&
      slotEligible &&
      qualificationEligible &&
      (withinRadius || distanceKm <= effectiveRadius * 1.5);

    ranked.push({
      staffId: staff.id,
      name: staff.name,
      roleTitle: staff.roleTitle,
      discipline: staff.discipline,
      disciplineLabel: getDisciplineLabel(staff.discipline),
      qualificationLevel: candQualLevel,
      qualificationDegree: staff.qualificationDegree,
      serviceIds: [...staff.serviceIds],
      category,
      dutyStatus,
      distanceKm: Number(distanceKm.toFixed(2)),
      etaMinutes,
      slotMatched,
      exactStreamMatch,
      exactServiceMatch,
      qualificationMatch,
      withinRadius,
      walletBalanceInr: Number(walletBalanceInr.toFixed(2)),
      walletReady,
      rating: Number(rating.toFixed(1)),
      activeInSlotCount,
      matchScore,
      eligible,
      matchReasons,
      warnings,
      currentAreaLabel: computeAreaLabel(staff),
      lat: staffLat,
      lng: staffLng,
    });
  }

  ranked.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.qualificationMatch !== b.qualificationMatch) {
      return a.qualificationMatch === 'same_or_higher' ? -1 : 1;
    }
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    return b.rating - a.rating;
  });

  const limit = query.limit ?? 8;
  return ranked.slice(0, limit);
}

export function computeAutoBackupIntelligence(): AutoBackupIntelligenceSection {
  const policy = getActiveAutoBackupPolicy();

  const activeVisits = db.visits.filter(
    (v) => v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress',
  );

  // Build exact PER-STREAM (Discipline) × Time-Slot availability matrix
  const slotCoverage: AutoBackupSlotMatrixRow[] = [];
  let slotGapsCount = 0;

  for (const slot of STANDARD_DUTY_SLOTS) {
    for (const disc of DISCIPLINE_CATALOG) {
      const readyProviders = db.staff.filter((s) => {
        if (s.verificationStatus !== 'verified') return false;
        if (s.discipline !== disc.discipline) return false;
        if (s.dutyStatus === 'offline') return false;
        if ((s.walletBalanceInr ?? 200) < Math.max(SERVICE_DEBIT_INR, policy.minWalletInr)) {
          return false;
        }
        return isStaffSlotEnabled(s, slot.id, disc.category);
      }).length;

      const activeInBucket = activeVisits.filter(
        (v) =>
          inferVisitSlotId(v) === slot.id &&
          resolveVisitRequiredDiscipline(v) === disc.discipline,
      ).length;

      const backupHeadroom = readyProviders - activeInBucket;
      // Single-provider streams with 1 ready & 0 active still only have 1 total, flag 'tight' if <= 1 ready
      const status: 'covered' | 'tight' | 'gap' =
        backupHeadroom <= 0
          ? 'gap'
          : readyProviders <= 1 || backupHeadroom === 1
            ? 'tight'
            : 'covered';
      if (status === 'gap') slotGapsCount += 1;

      slotCoverage.push({
        slotId: slot.id,
        slotLabel: slot.label,
        timeRange: `${slot.startHm}–${slot.endHm}`,
        discipline: disc.discipline,
        disciplineLabel: disc.label,
        category: disc.category,
        categoryLabel: CATEGORY_LABELS[disc.category],
        readyProviders,
        activeVisits: activeInBucket,
        backupHeadroom,
        status,
      });
    }
  }

  // Evaluate active visits for strict same-stream & same-service auto-backup readiness
  const backupQueue: AutoBackupQueueItem[] = [];
  for (const visit of activeVisits) {
    const primaryStaff = db.staff.find((s) => s.id === visit.staffId);
    const requiredDiscipline = resolveVisitRequiredDiscipline(visit);
    const requiredDisciplineLabel = getDisciplineLabel(requiredDiscipline);
    const requiredQualificationLevel = inferQualificationLevel(primaryStaff);
    const requiredQualificationDegree =
      primaryStaff?.qualificationDegree || requiredDisciplineLabel;
    const category: AutoBackupProviderCategory =
      requiredDiscipline === 'ambulance'
        ? 'ambulance'
        : isMedicalDoctorDiscipline(requiredDiscipline)
          ? 'doctor'
          : 'staff';

    const slotId = inferVisitSlotId(visit);
    const slotOption = getSlotOption(slotId);
    const patientUser = db.users.find((u) => u.id === visit.patientId);
    const lat = visit.patientCoords?.lat ?? FALLBACK_COORDS.lat;
    const lng = visit.patientCoords?.lng ?? FALLBACK_COORDS.lng;

    const riskReasons: string[] = [];
    const delayMinutes = Number(visit.delayMinutes ?? 0);
    const isPending =
      visit.status === 'scheduled' && (!visit.dispatchDecision || visit.dispatchDecision === 'pending');

    if (category === 'ambulance' && isPending) {
      riskReasons.push('Emergency ambulance pending operator accept');
    } else if (isPending) {
      riskReasons.push('Awaiting provider acceptance');
    }
    if (delayMinutes >= policy.autoTriggerDelayMinutes || visit.fulfillmentStatus === 'delayed') {
      riskReasons.push(`Delayed ${delayMinutes || policy.autoTriggerDelayMinutes}+ min`);
    }
    if (!primaryStaff || primaryStaff.dutyStatus === 'offline') {
      riskReasons.push('Primary provider offline');
    } else if (primaryStaff.dutyStatus === 'on_break') {
      riskReasons.push('Primary provider on break');
    }
    if (primaryStaff && (primaryStaff.walletBalanceInr ?? 200) < SERVICE_DEBIT_INR) {
      riskReasons.push(`Primary wallet below ₹${SERVICE_DEBIT_INR}`);
    }
    if (primaryStaff && !isStaffSlotEnabled(primaryStaff, slotId, category)) {
      riskReasons.push('Primary outside selected time slot');
    }

    const needsBackup = riskReasons.length > 0 && !visit.backupStaffId;
    const riskLevel: 'critical' | 'high' | 'normal' =
      (category === 'ambulance' && (isPending || delayMinutes >= 10)) ||
      delayMinutes >= policy.autoTriggerDelayMinutes * 1.5 ||
      !primaryStaff ||
      primaryStaff.dutyStatus === 'offline'
        ? 'critical'
        : riskReasons.length > 0
          ? 'high'
          : 'normal';

    const topCandidates = findRankedBackupCandidates({
      serviceId: visit.serviceId,
      requiredDiscipline,
      requiredQualificationLevel,
      providerCategory: category,
      slotId,
      lat,
      lng,
      excludeStaffId: visit.staffId,
      excludePatientStaffId: patientUser?.staffId,
      excludeVisitId: visit.id,
      policy,
      limit: 3,
    });

    const recommendedBackup = topCandidates.find((c) => c.eligible) || null;

    backupQueue.push({
      visitId: visit.id,
      serviceId: visit.serviceId,
      serviceName: visit.serviceName,
      category,
      requiredDiscipline,
      requiredDisciplineLabel,
      requiredQualificationLevel,
      requiredQualificationDegree,
      patientName: visit.patientName,
      address: visit.address || 'Service area',
      lat,
      lng,
      slotId,
      slotLabel:
        visit.selectedSlotLabel ||
        `${slotOption.label} (${slotOption.startHm}–${slotOption.endHm})`,
      status: visit.status,
      currentStaffId: visit.staffId,
      currentStaffName: visit.staffName,
      backupStaffId: visit.backupStaffId || undefined,
      backupStaffName: visit.backupStaffName || undefined,
      riskLevel,
      needsBackup,
      riskReasons,
      delayMinutes,
      recommendedBackup,
      topCandidates,
    });
  }

  const riskOrder: Record<string, number> = { critical: 0, high: 1, normal: 2 };
  backupQueue.sort((a, b) => {
    if (a.needsBackup !== b.needsBackup) return a.needsBackup ? -1 : 1;
    if ((riskOrder[a.riskLevel] ?? 3) !== (riskOrder[b.riskLevel] ?? 3)) {
      return (riskOrder[a.riskLevel] ?? 3) - (riskOrder[b.riskLevel] ?? 3);
    }
    return b.delayMinutes - a.delayMinutes;
  });

  const readyByCategory = (category: AutoBackupProviderCategory) =>
    db.staff.filter(
      (s) =>
        s.verificationStatus === 'verified' &&
        classifyStaffCategory(s) === category &&
        s.dutyStatus !== 'offline' &&
        (s.walletBalanceInr ?? 200) >= Math.max(SERVICE_DEBIT_INR, policy.minWalletInr),
    ).length;

  const atRiskVisitsCount = backupQueue.filter((item) => item.riskReasons.length > 0).length;
  const coveredByBackupCount = backupQueue.filter((item) => Boolean(item.backupStaffId)).length;
  const unbackedAtRiskCount = backupQueue.filter((item) => item.needsBackup).length;

  const distances = backupQueue
    .map((item) => item.recommendedBackup?.distanceKm)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));
  const avgRecommendedDistanceKm =
    distances.length > 0
      ? round1(distances.reduce((sum, d) => sum + d, 0) / distances.length)
      : 0;

  const recentAutoShiftsCount = db.visits.filter(
    (v) =>
      Boolean(v.backupStaffId) ||
      (Array.isArray(v.reassignmentHistory) && v.reassignmentHistory.length > 0),
  ).length;

  return {
    policy,
    summary: {
      activeVisitsCount: activeVisits.length,
      atRiskVisitsCount,
      coveredByBackupCount,
      unbackedAtRiskCount,
      readyDoctorsCount: readyByCategory('doctor'),
      readyStaffCount: readyByCategory('staff'),
      readyAmbulancesCount: readyByCategory('ambulance'),
      slotGapsCount,
      avgRecommendedDistanceKm,
      recentAutoShiftsCount,
    },
    slotCoverage,
    backupQueue,
    availableSlots: STANDARD_DUTY_SLOTS,
    availableDisciplines: DISCIPLINE_CATALOG,
    locationPresets: buildLocationPresets(),
  };
}

export function applyAutoBackupAssignment(params: {
  visitId: string;
  actor: UserProfile;
  backupStaffId?: string;
  reason?: string;
  broadcastEvent?: BroadcastFn;
}):
  | {
      ok: true;
      visit: VisitRecord;
      backupStaff: StaffMember;
      match: AutoBackupCandidateMatch;
    }
  | {
      ok: false;
      status: number;
      error: string;
    } {
  const visit = db.visits.find((v) => v.id === params.visitId);
  if (!visit) {
    return { ok: false, status: 404, error: 'Visit not found.' };
  }
  if (visit.status === 'completed' || visit.status === 'cancelled') {
    return {
      ok: false,
      status: 400,
      error: 'Cannot assign auto-backup to a completed or cancelled visit.',
    };
  }

  const policy = getActiveAutoBackupPolicy();
  const primaryStaff = db.staff.find((s) => s.id === visit.staffId);
  const requiredDiscipline = resolveVisitRequiredDiscipline(visit);
  const requiredDisciplineLabel = getDisciplineLabel(requiredDiscipline);
  const requiredQualificationLevel = inferQualificationLevel(primaryStaff);
  const slotId = inferVisitSlotId(visit);
  const patientUser = db.users.find((u) => u.id === visit.patientId);
  const lat = visit.patientCoords?.lat ?? FALLBACK_COORDS.lat;
  const lng = visit.patientCoords?.lng ?? FALLBACK_COORDS.lng;

  const candidates = findRankedBackupCandidates({
    serviceId: visit.serviceId,
    requiredDiscipline,
    requiredQualificationLevel,
    slotId,
    lat,
    lng,
    excludeStaffId: visit.staffId,
    excludePatientStaffId: patientUser?.staffId,
    excludeVisitId: visit.id,
    policy,
    limit: 20,
  });

  // If caller explicitly selected a provider, double-check they belong to the exact stream & service!
  if (params.backupStaffId) {
    const requestedStaff = db.staff.find((s) => s.id === params.backupStaffId);
    if (requestedStaff) {
      if (requestedStaff.discipline !== requiredDiscipline) {
        return {
          ok: false,
          status: 400,
          error: `Cross-stream backup blocked: ${requestedStaff.name} is ${getDisciplineLabel(requestedStaff.discipline)}, but this visit requires a verified ${requiredDisciplineLabel}.`,
        };
      }
      if (!requestedStaff.serviceIds.some((id) => id === visit.serviceId)) {
        return {
          ok: false,
          status: 400,
          error: `Service mismatch blocked: ${requestedStaff.name} is not authorized for ${visit.serviceName}.`,
        };
      }
    }
  }

  const chosenMatch = params.backupStaffId
    ? candidates.find((c) => c.staffId === params.backupStaffId && c.eligible) ||
      candidates.find(
        (c) =>
          c.staffId === params.backupStaffId &&
          c.walletReady &&
          c.dutyStatus !== 'offline' &&
          (!policy.strictQualificationLevel || c.qualificationMatch === 'same_or_higher'),
      )
    : candidates.find((c) => c.eligible);

  if (!chosenMatch) {
    return {
      ok: false,
      status: 409,
      error: `No eligible verified ${requiredDisciplineLabel} backup is currently available for ${visit.serviceName} in this slot. Cross-stream assignment is strictly blocked — escalate to Human Care Support or notify the patient.`,
    };
  }

  const backupStaff = db.staff.find((s) => s.id === chosenMatch.staffId);
  if (!backupStaff) {
    return { ok: false, status: 404, error: 'Selected backup provider record not found.' };
  }

  const nowIso = new Date().toISOString();
  const prevStaffId = visit.staffId;
  const prevStaffName = visit.staffName;
  const reasonText =
    sanitizeText(params.reason, 180) ||
    `Strict ${requiredDisciplineLabel} auto-backup (${chosenMatch.distanceKm} km, ${backupStaff.qualificationDegree})`;

  visit.originalStaffId = visit.originalStaffId || prevStaffId;
  visit.originalStaffName = visit.originalStaffName || prevStaffName;
  visit.reassignmentHistory = visit.reassignmentHistory || [];
  visit.reassignmentHistory.unshift({
    fromStaffId: prevStaffId,
    fromStaffName: prevStaffName,
    toStaffId: backupStaff.id,
    toStaffName: backupStaff.name,
    reason: reasonText,
    at: nowIso,
  });
  visit.backupStaffId = backupStaff.id;
  visit.backupStaffName = backupStaff.name;
  visit.backupAssignedAt = nowIso;
  visit.staffId = backupStaff.id;
  visit.staffName = backupStaff.name;
  visit.staffRole = backupStaff.roleTitle;
  visit.status = 'en_route';
  visit.dispatchDecision = 'accepted';
  visit.acceptedAt = nowIso;
  visit.fulfillmentStatus = 'backup_assigned';
  visit.delayMinutes = 0;
  visit.treatmentConsent = {
    ...createDefaultTreatmentConsent(visit),
    signedByPatientAt: visit.treatmentConsent?.signedByPatientAt || null,
    patientCopyPhotoUrl: visit.treatmentConsent?.patientCopyPhotoUrl || null,
    patientPhotoUploadedAt: visit.treatmentConsent?.patientPhotoUploadedAt || null,
  };

  const enrichedVisit = attachLiveRouteMetrics(visit);

  appendAuditLog({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'AUTO_BACKUP_ENGINE_DISPATCHED',
    targetId: visit.id,
    outcome: 'allowed',
    detail: `Qualified ${requiredDisciplineLabel} backup ${backupStaff.name} (${backupStaff.qualificationDegree}, ${chosenMatch.distanceKm} km, score ${chosenMatch.matchScore}/100) replaced ${prevStaffName} for ${visit.serviceName}.`,
  });

  const patientNotif = createNotification({
    userId: visit.patientId,
    title: `Qualified Backup Assigned: ${backupStaff.name}`,
    body: `${backupStaff.name} (${backupStaff.qualificationDegree} · ${chosenMatch.distanceKm} km away · ~${chosenMatch.etaMinutes} min ETA) took over at ₹0 extra charge.`,
    category: 'tracking',
    visitId: visit.id,
  });

  const newStaffUser = db.users.find((u) => u.staffId === backupStaff.id);
  const staffNotif = newStaffUser
    ? createNotification({
        userId: newStaffUser.id,
        title: `Auto-Backup Dispatch: ${visit.serviceName}`,
        body: `Qualified ${requiredDisciplineLabel} backup assigned ${chosenMatch.distanceKm} km away for ${visit.patientName}. ₹${SERVICE_DEBIT_INR} per-side fee applies on completion.`,
        category: 'tracking',
        visitId: visit.id,
      })
    : null;

  saveDatabase();

  params.broadcastEvent?.({ type: 'visit:updated', payload: enrichedVisit });
  params.broadcastEvent?.({ type: 'notification:reminder', payload: patientNotif }, [
    visit.patientId,
  ]);
  if (newStaffUser && staffNotif) {
    params.broadcastEvent?.({ type: 'notification:reminder', payload: staffNotif }, [
      newStaffUser.id,
    ]);
  }

  return { ok: true, visit: enrichedVisit, backupStaff, match: chosenMatch };
}
