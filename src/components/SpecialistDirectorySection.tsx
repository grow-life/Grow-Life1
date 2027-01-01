import React, { useMemo, useState } from 'react';
import {
  Activity,
  Ambulance,
  Award,
  Brain,
  Check,
  Clock,
  FlaskConical,
  Heart,
  HeartPulse,
  Leaf,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  TrendingUp,
  Video,
} from 'lucide-react';
import {
  rankSpecialistsForPatient,
  type ChoiceEventKind,
  type PatientChoiceProfile,
} from '../utils/patientRecommendationEngine.ts';
import type {
  CareFacilityAddon,
  ClinicianDiscipline,
  MedicationPlan,
  NursingCareDuration,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  UserIdLookupResult,
  UserProfile,
  VisitRecord,
} from '../types/grow-life.ts';
import { AnimatedStatusLabel, LivePulseIndicator } from './MotionCard.tsx';
import { SpecialistGridSkeleton } from './SkeletonLoaders.tsx';

type SpecialistFilter = 'all' | 'favorites' | ClinicianDiscipline;

interface SpecialistDirectorySectionProps {
  staffList: StaffMember[];
  services: ServiceOffering[];
  facilitiesCatalog: CareFacilityAddon[];
  currentUser: UserProfile | null;
  isLoading?: boolean;
  selectedFacilityIds: string[];
  choiceProfile?: PatientChoiceProfile;
  visits?: VisitRecord[];
  medications?: MedicationPlan[];
  favoriteStaffIds?: string[];
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onLookupUserId?: (userId: string) => Promise<UserIdLookupResult | null>;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    discipline?: ClinicianDiscipline;
    serviceId?: ServiceCategoryId;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  onToggleFacility: (facilityId: string) => void;
  onBookSpecialist: (
    serviceId: ServiceCategoryId,
    staffId: string,
    facilityIds: string[],
    nursingPlan?: NursingCareDuration,
  ) => void;
  onStartVideoConsult: (staffId: string) => void;
  onOpenChat?: (staffId: string) => void;
  onOpenPolicies: () => void;
  onOpenFacilities?: () => void;
  onOpenAmbulanceAuth?: () => void;
}

const FILTER_TABS: {
  id: SpecialistFilter;
  label: string;
  subtitle: string;
}[] = [
  { id: 'all', label: 'All Trusted Care', subtitle: 'Every verified specialist' },
  { id: 'favorites', label: 'Saved Favorites', subtitle: 'Revisit & rebook' },
  { id: 'allopathic', label: 'Allopathic Doctors', subtitle: 'MBBS / MD / DNB (NMC)' },
  { id: 'pediatrician', label: 'Pediatricians (Pedia)', subtitle: 'MBBS / MD Pediatrics / DCH' },
  { id: 'gynecology', label: 'Gynecologists (Gyne)', subtitle: 'MBBS / MD / MS OB-GYN' },
  { id: 'ayurveda', label: 'Ayurveda Doctors', subtitle: 'BAMS / MD Ayurveda (NCISM)' },
  { id: 'homeopathy', label: 'Homeopathy Doctors', subtitle: 'BHMS / MD (Hom.)' },
  { id: 'dental', label: 'Dental Health', subtitle: 'BDS / MDS Oral Care' },
  { id: 'nursing', label: 'Trusted Nurses', subtitle: 'B.Sc Critical Care' },
  { id: 'physiotherapy', label: 'Physiotherapists', subtitle: 'Speech, Neuro & Ortho' },
  { id: 'panchakarma', label: 'Panchakarma Therapists', subtitle: 'Wellness & BAMS Rx' },
  { id: 'lab-diagnostics', label: 'Lab Test at Doorstep', subtitle: 'NABL Cold-Chain' },
  { id: 'psychology', label: 'Mental Health & Psychology', subtitle: 'Stress, Anxiety & Counseling' },
  { id: 'ambulance', label: '24×7 Ambulance & EMT', subtitle: 'BLS, ICU & Emergency Dispatch' },
];

const DISCIPLINE_LABEL: Record<ClinicianDiscipline, string> = {
  allopathic: 'Allopathic Doctor (NMC)',
  pediatrician: 'Pediatrician · Child Specialist',
  gynecology: 'Gynecologist · OB-GYN (NMC)',
  ayurveda: 'Ayurveda Doctor (NCISM)',
  homeopathy: 'Homeopathy Doctor',
  dental: 'Dental Health Doctor (DCI)',
  nursing: 'Trusted Home Nurse',
  physiotherapy: 'Physiotherapist',
  panchakarma: 'Panchakarma Therapist',
  'lab-diagnostics': 'Lab Test at Doorstep',
  psychology: 'Mental Health & Psychology (RCI)',
  ambulance: '24×7 Ambulance & EMT Partner',
};

const DISCIPLINE_SERVICE_FALLBACK: Record<ClinicianDiscipline, ServiceCategoryId> = {
  allopathic: 'doctor-visit',
  pediatrician: 'doctor-visit',
  gynecology: 'doctor-visit',
  ayurveda: 'panchakarma',
  homeopathy: 'doctor-visit',
  dental: 'dental-health',
  nursing: 'nursing-care',
  physiotherapy: 'physiotherapy',
  panchakarma: 'panchakarma',
  'lab-diagnostics': 'lab-test',
  psychology: 'psychology-therapy',
  ambulance: 'ambulance-service',
};

const DOCTOR_DISCIPLINES: ClinicianDiscipline[] = [
  'allopathic',
  'pediatrician',
  'gynecology',
  'ayurveda',
  'homeopathy',
  'dental',
  'psychology',
];

const DISCIPLINE_THEME: Record<
  SpecialistFilter,
  {
    activeTab: string;
    cardSurface: string;
    labelText: string;
    avatarRing: string;
    buttonGrad: string;
  }
> = {
  all: {
    activeTab: 'border-emerald-600 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white shadow-sm shadow-emerald-600/20',
    cardSurface: 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900',
    labelText: 'text-emerald-700 dark:text-emerald-300',
    avatarRing: 'border-emerald-300/80 dark:border-emerald-600/70 bg-emerald-100 dark:bg-emerald-950',
    buttonGrad: 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-xs shadow-emerald-600/20',
  },
  favorites: {
    activeTab: 'border-rose-600 bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-sm shadow-rose-500/25',
    cardSurface: 'border-rose-200/80 dark:border-rose-800/60 bg-gradient-to-br from-white via-rose-50/40 to-amber-50/30 dark:from-slate-900 dark:to-rose-950/30',
    labelText: 'text-rose-700 dark:text-rose-300',
    avatarRing: 'border-rose-300 dark:border-rose-700 bg-rose-100 dark:bg-rose-950',
    buttonGrad: 'bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 shadow-xs shadow-rose-500/20',
  },
  allopathic: {
    activeTab: 'border-emerald-600 bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-600/20',
    cardSurface: 'border-emerald-200/80 dark:border-emerald-700/60 bg-gradient-to-br from-white via-emerald-50/45 to-teal-50/35 dark:from-slate-900 dark:to-emerald-950/35',
    labelText: 'text-emerald-700 dark:text-emerald-300',
    avatarRing: 'border-emerald-300 dark:border-emerald-700 bg-emerald-100 dark:bg-emerald-950',
    buttonGrad: 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-xs shadow-emerald-600/20',
  },
  pediatrician: {
    activeTab: 'border-sky-600 bg-gradient-to-r from-sky-500 via-cyan-500 to-teal-500 text-white shadow-sm shadow-sky-500/25',
    cardSurface: 'border-sky-200/80 dark:border-sky-700/60 bg-gradient-to-br from-white via-sky-50/45 to-cyan-50/35 dark:from-slate-900 dark:to-sky-950/35',
    labelText: 'text-sky-700 dark:text-sky-300',
    avatarRing: 'border-sky-300 dark:border-sky-700 bg-sky-100 dark:bg-sky-950',
    buttonGrad: 'bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-500 hover:to-cyan-500 shadow-xs shadow-sky-600/20',
  },
  gynecology: {
    activeTab: 'border-rose-600 bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 text-white shadow-sm shadow-rose-500/25',
    cardSurface: 'border-rose-200/80 dark:border-rose-700/60 bg-gradient-to-br from-white via-rose-50/45 to-pink-50/35 dark:from-slate-900 dark:to-rose-950/35',
    labelText: 'text-rose-700 dark:text-rose-300',
    avatarRing: 'border-rose-300 dark:border-rose-700 bg-rose-100 dark:bg-rose-950',
    buttonGrad: 'bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 shadow-xs shadow-rose-600/20',
  },
  ayurveda: {
    activeTab: 'border-amber-600 bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-600 text-white shadow-sm shadow-amber-500/25',
    cardSurface: 'border-amber-200/80 dark:border-amber-700/60 bg-gradient-to-br from-white via-amber-50/45 to-emerald-50/30 dark:from-slate-900 dark:to-amber-950/30',
    labelText: 'text-amber-700 dark:text-amber-300',
    avatarRing: 'border-amber-300 dark:border-amber-700 bg-amber-100 dark:bg-amber-950',
    buttonGrad: 'bg-gradient-to-r from-amber-600 to-emerald-600 hover:from-amber-500 hover:to-emerald-500 shadow-xs shadow-amber-600/20',
  },
  homeopathy: {
    activeTab: 'border-teal-600 bg-gradient-to-r from-teal-500 to-cyan-600 text-white shadow-sm shadow-teal-500/25',
    cardSurface: 'border-teal-200/80 dark:border-teal-700/60 bg-gradient-to-br from-white via-teal-50/45 to-cyan-50/30 dark:from-slate-900 dark:to-teal-950/35',
    labelText: 'text-teal-700 dark:text-teal-300',
    avatarRing: 'border-teal-300 dark:border-teal-700 bg-teal-100 dark:bg-teal-950',
    buttonGrad: 'bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 shadow-xs shadow-teal-600/20',
  },
  dental: {
    activeTab: 'border-cyan-600 bg-gradient-to-r from-cyan-600 to-sky-600 text-white shadow-sm shadow-cyan-500/25',
    cardSurface: 'border-cyan-200/80 dark:border-cyan-700/60 bg-gradient-to-br from-white via-cyan-50/45 to-sky-50/35 dark:from-slate-900 dark:to-cyan-950/35',
    labelText: 'text-cyan-700 dark:text-cyan-300',
    avatarRing: 'border-cyan-300 dark:border-cyan-700 bg-cyan-100 dark:bg-cyan-950',
    buttonGrad: 'bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 shadow-xs shadow-cyan-600/20',
  },
  nursing: {
    activeTab: 'border-rose-600 bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm shadow-rose-500/25',
    cardSurface: 'border-rose-200/80 dark:border-rose-700/60 bg-gradient-to-br from-white via-rose-50/40 to-orange-50/30 dark:from-slate-900 dark:to-rose-950/35',
    labelText: 'text-rose-700 dark:text-rose-300',
    avatarRing: 'border-rose-300 dark:border-rose-700 bg-rose-100 dark:bg-rose-950',
    buttonGrad: 'bg-gradient-to-r from-rose-600 to-orange-500 hover:from-rose-500 hover:to-orange-400 shadow-xs shadow-rose-600/20',
  },
  physiotherapy: {
    activeTab: 'border-blue-600 bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-sm shadow-blue-500/25',
    cardSurface: 'border-blue-200/80 dark:border-blue-700/60 bg-gradient-to-br from-white via-blue-50/45 to-sky-50/35 dark:from-slate-900 dark:to-blue-950/35',
    labelText: 'text-blue-700 dark:text-blue-300',
    avatarRing: 'border-blue-300 dark:border-blue-700 bg-blue-100 dark:bg-blue-950',
    buttonGrad: 'bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-xs shadow-blue-600/20',
  },
  panchakarma: {
    activeTab: 'border-orange-600 bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/25',
    cardSurface: 'border-orange-200/80 dark:border-orange-700/60 bg-gradient-to-br from-white via-orange-50/40 to-amber-50/35 dark:from-slate-900 dark:to-orange-950/30',
    labelText: 'text-orange-700 dark:text-orange-300',
    avatarRing: 'border-orange-300 dark:border-orange-700 bg-orange-100 dark:bg-orange-950',
    buttonGrad: 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 shadow-xs shadow-orange-500/20',
  },
  'lab-diagnostics': {
    activeTab: 'border-teal-600 bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm shadow-teal-500/25',
    cardSurface: 'border-teal-200/80 dark:border-teal-700/60 bg-gradient-to-br from-white via-sky-50/40 to-teal-50/35 dark:from-slate-900 dark:to-teal-950/35',
    labelText: 'text-teal-700 dark:text-teal-300',
    avatarRing: 'border-teal-300 dark:border-teal-700 bg-teal-100 dark:bg-teal-950',
    buttonGrad: 'bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 shadow-xs shadow-teal-600/20',
  },
  psychology: {
    activeTab: 'border-indigo-600 bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-500/25',
    cardSurface: 'border-indigo-200/80 dark:border-indigo-700/60 bg-gradient-to-br from-white via-indigo-50/45 to-sky-50/35 dark:from-slate-900 dark:to-indigo-950/35',
    labelText: 'text-indigo-700 dark:text-indigo-300',
    avatarRing: 'border-indigo-300 dark:border-indigo-700 bg-indigo-100 dark:bg-indigo-950',
    buttonGrad: 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 shadow-xs shadow-indigo-600/20',
  },
  ambulance: {
    activeTab: 'border-red-600 bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-sm shadow-red-500/25',
    cardSurface: 'border-red-200/80 dark:border-red-800/60 bg-gradient-to-br from-white via-red-50/45 to-rose-50/35 dark:from-slate-900 dark:to-red-950/35',
    labelText: 'text-red-700 dark:text-red-300',
    avatarRing: 'border-red-300 dark:border-red-700 bg-red-100 dark:bg-red-950',
    buttonGrad: 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 shadow-xs shadow-red-600/20',
  },
};

export const SpecialistDirectorySection: React.FC<SpecialistDirectorySectionProps> = ({
  staffList,
  services,
  facilitiesCatalog,
  currentUser,
  isLoading = false,
  selectedFacilityIds,
  choiceProfile,
  visits = [],
  medications = [],
  favoriteStaffIds = [],
  onToggleFavoriteStaff,
  onLookupUserId,
  onTrackChoice,
  onToggleFacility,
  onBookSpecialist,
  onStartVideoConsult,
  onOpenChat,
  onOpenPolicies,
  onOpenFacilities,
  onOpenAmbulanceAuth,
}) => {
  const [directoryView, setDirectoryView] = useState<'specialists' | 'estimator'>('specialists');
  const [showStandards, setShowStandards] = useState(false);
  const [showAllSpecialists, setShowAllSpecialists] = useState(false);
  const [filter, setFilter] = useState<SpecialistFilter>('all');
  const [sortMode, setSortMode] = useState<'for_you' | 'top_rated'>('for_you');
  const [estimatorServiceId, setEstimatorServiceId] = useState<ServiceCategoryId>('doctor-visit');
  const [imgErrorIds, setImgErrorIds] = useState<Record<string, boolean>>({});
  const [userIdQuery, setUserIdQuery] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<UserIdLookupResult | null>(null);

  const verifiedStaff = useMemo(
    () => staffList.filter((s) => s.verificationStatus === 'verified'),
    [staffList],
  );

  const visitCountByStaff = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const v of visits) {
      if (currentUser && v.patientId !== currentUser.id) continue;
      counts[v.staffId] = (counts[v.staffId] || 0) + 1;
    }
    return counts;
  }, [visits, currentUser]);

  const handleSearchUserId = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = userIdQuery.trim();
    if (!cleaned) return;
    setLookupError(null);
    if (!onLookupUserId) {
      const localMatch = verifiedStaff.find(
        (s) =>
          (s.growLifeUserId || '').toUpperCase() === cleaned.toUpperCase() ||
          s.id.toUpperCase() === cleaned.toUpperCase(),
      );
      if (!localMatch) {
        setLookupResult(null);
        setLookupError(`No verified clinician found for User ID "${cleaned.toUpperCase()}".`);
        return;
      }
      setLookupResult({
        kind: 'staff',
        growLifeUserId: localMatch.growLifeUserId || localMatch.id,
        priorVisitCount: visitCountByStaff[localMatch.id] || 0,
        isFavorite: favoriteStaffIds.includes(localMatch.id),
        staff: localMatch,
      });
      return;
    }
    setLookupBusy(true);
    try {
      const res = await onLookupUserId(cleaned);
      if (!res) {
        setLookupResult(null);
        setLookupError(`No Grow-Life profile found for User ID "${cleaned.toUpperCase()}".`);
      } else {
        setLookupResult(res);
      }
    } catch (err) {
      setLookupResult(null);
      setLookupError(err instanceof Error ? err.message : 'User ID lookup failed.');
    } finally {
      setLookupBusy(false);
    }
  };

  const rankedItems = useMemo(() => {
    if (sortMode === 'for_you' && choiceProfile) {
      const ranked = rankSpecialistsForPatient(verifiedStaff, choiceProfile, visits, medications);
      if (filter === 'all') return ranked;
      if (filter === 'favorites') {
        return ranked.filter((r) => favoriteStaffIds.includes(r.staff.id));
      }
      return ranked.filter((r) => r.staff.discipline === filter);
    }
    const base =
      filter === 'all'
        ? verifiedStaff
        : filter === 'favorites'
          ? verifiedStaff.filter((s) => favoriteStaffIds.includes(s.id))
          : verifiedStaff.filter((s) => s.discipline === filter);
    return [...base]
      .sort((a, b) => b.rating - a.rating || b.completedVisits - a.completedVisits)
      .map((staff) => ({
        staff,
        score: staff.rating,
        reason: `Top rated · ${staff.rating.toFixed(1)}★ (${staff.ratingCount ?? staff.completedVisits} reviews)`,
        isPersonalizedMatch: false,
      }));
  }, [verifiedStaff, filter, sortMode, choiceProfile, visits, medications, favoriteStaffIds]);

  const [estimatorStaffId, setEstimatorStaffId] = useState<string>('staff-doc-1');
  const [estimatorNursingPlan, setEstimatorNursingPlan] =
    useState<NursingCareDuration>('one-time');
  const estimatorService =
    services.find((s) => s.id === estimatorServiceId) || services[0];
  const estimatorNursingPlans = estimatorService?.nursingPlanOptions || [
    {
      id: 'one-time' as const,
      label: 'One-Time Nursing Visit',
      shortLabel: 'One-Time',
      durationHoursLabel: 'Single Visit',
      durationHours: 1,
      priceInr: 399,
      summary: 'Single visit',
    },
    {
      id: 'full-care-12h' as const,
      label: 'Full Care · 12 Hrs Shift',
      shortLabel: '12 Hrs Full',
      durationHoursLabel: '12 Hours',
      durationHours: 12,
      priceInr: 1499,
      summary: '12-hour shift',
    },
    {
      id: 'full-care-24h' as const,
      label: 'Full Care · 24 Hrs Continuous',
      shortLabel: '24 Hrs Full',
      durationHoursLabel: '24 Hours',
      durationHours: 24,
      priceInr: 2699,
      summary: '24-hour continuous care',
    },
  ];
  const selectedEstimatorNursingPlan =
    estimatorNursingPlans.find((p) => p.id === estimatorNursingPlan) || estimatorNursingPlans[0];
  const estimatorDoctors = useMemo(
    () =>
      verifiedStaff.filter(
        (s) =>
          s.isDoctor === true &&
          (estimatorServiceId === 'panchakarma'
            ? s.discipline === 'ayurveda'
            : estimatorServiceId === 'doctor-visit'),
      ),
    [verifiedStaff, estimatorServiceId],
  );
  const selectedEstimatorDoc =
    estimatorDoctors.find((d) => d.id === estimatorStaffId) || estimatorDoctors[0] || null;
  const baseVisitFee =
    estimatorServiceId === 'nursing-care'
      ? selectedEstimatorNursingPlan.priceInr
      : selectedEstimatorDoc?.homeVisitFeeInr ?? estimatorService?.standardPriceInr ?? 499;

  const facilitiesAdjustmentInr = useMemo(() => {
    let sum = 0;
    for (const id of selectedFacilityIds) {
      const item = facilitiesCatalog.find((f) => f.id === id);
      if (!item) continue;
      if (!item.includedServiceIds?.includes(estimatorServiceId)) {
        sum += item.priceInr;
      }
    }
    return sum;
  }, [selectedFacilityIds, facilitiesCatalog, estimatorServiceId]);

  const totalEstimatedInr = baseVisitFee + facilitiesAdjustmentInr;

  const visibleRankedItems = showAllSpecialists ? rankedItems : rankedItems.slice(0, 6);

  return (
    <div className="space-y-5">
      {/* Compact Header + Sub-View Switcher (Eliminates Long Vertical Stacking) */}
      <section className="relative overflow-hidden rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-br from-white via-emerald-50/35 to-sky-50/45 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
        <div
          aria-hidden="true"
          className="h-1 w-full rounded-full bg-gradient-to-r from-emerald-500 via-sky-500 to-rose-400 opacity-85"
        />
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="max-w-2xl">
            <p className="text-xs font-bold bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 bg-clip-text text-transparent dark:from-emerald-400 dark:to-sky-400">
              Trusted Clinical Care · Separated Allopathic &amp; Ayurveda Disciplines
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
              Verified Doctors, Nurses, Physio, Panchakarma &amp; Doorstep Labs
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setDirectoryView('specialists')}
                className={`grow-life-press rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap min-h-[36px] transition-all ${
                  directoryView === 'specialists'
                    ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white shadow-sm shadow-emerald-600/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-700'
                }`}
              >
                Specialists ({rankedItems.length})
              </button>
              <button
                type="button"
                onClick={() => setDirectoryView('estimator')}
                className={`grow-life-press rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap min-h-[36px] transition-all ${
                  directoryView === 'estimator'
                    ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm shadow-sky-600/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-700'
                }`}
              >
                Charge Estimator
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowStandards((v) => !v)}
              className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50 whitespace-nowrap min-h-[40px]"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {showStandards ? 'Hide Fees & Standards' : 'Fees & Standards'}
            </button>

            <button
              type="button"
              onClick={onOpenPolicies}
              className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-sky-200 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/40 px-3.5 py-2 text-xs font-semibold text-sky-900 dark:text-sky-200 hover:bg-sky-100/80 dark:hover:bg-sky-900/50 whitespace-nowrap min-h-[40px]"
            >
              Care Charter
            </button>
          </div>
        </div>

        {showStandards && (
          <div className="space-y-3 pt-1">
            {/* 4 Concrete Clinical Trust Pillars */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="grow-life-card-lift rounded-2xl border border-emerald-200/80 dark:border-emerald-700/60 bg-gradient-to-br from-emerald-50/80 to-white dark:from-emerald-950/40 dark:to-slate-900 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shrink-0">
                    <Stethoscope className="w-3.5 h-3.5" />
                  </span>
                  Allopathic vs Ayurveda
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  NMC MD/MBBS and NCISM BAMS systems clearly separated—zero cross-pathy risk.
                </p>
              </div>
              <div className="grow-life-card-lift rounded-2xl border border-sky-200/80 dark:border-sky-700/60 bg-gradient-to-br from-sky-50/80 to-white dark:from-sky-950/40 dark:to-slate-900 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-800 dark:text-sky-300">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-cyan-600 text-white shrink-0">
                    <Award className="w-3.5 h-3.5" />
                  </span>
                  Live DP + Police Check
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Real-time camera DP photos, Aadhaar eKYC, and Police Clearance verified.
                </p>
              </div>
              <div className="grow-life-card-lift rounded-2xl border border-cyan-200/80 dark:border-cyan-700/60 bg-gradient-to-br from-cyan-50/80 to-white dark:from-cyan-950/40 dark:to-slate-900 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-800 dark:text-cyan-300">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 text-white shrink-0">
                    <FlaskConical className="w-3.5 h-3.5" />
                  </span>
                  2–8 °C NABL Lab Cold-Chain
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Barcoded doorstep blood collection with encrypted reports under 12 hours.
                </p>
              </div>
              <div className="grow-life-card-lift rounded-2xl border border-amber-200/80 dark:border-amber-700/60 bg-gradient-to-br from-amber-50/80 to-white dark:from-amber-950/35 dark:to-slate-900 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 text-white shrink-0">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </span>
                  Qualification-Based Doctor Fees
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Graduate (MBBS/BAMS/BHMS/BDS) &amp; Post-Grad (MD/MS/MDS) fees settle 100% to doctors.
                </p>
              </div>
            </div>

            {/* Doctor Qualification & Nursing Shift Charge Schedule */}
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/80 p-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Graduate Doctors (MBBS · BAMS · BHMS · BDS)
                </p>
                <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  MBBS ₹499 home (₹16/m) · BAMS ₹449 (₹14/m) · BHMS ₹399 (₹12/m) · BDS ₹449 (₹15/m)
                </p>
              </div>
              <div>
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                  Post-Graduate Specialists (MD · MS · DNB · MDS)
                </p>
                <p className="mt-1 text-[11px] font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                  MD Allopathic ₹799 home (₹25/m) · MD Ayurveda ₹699 (₹20/m) · MDS ₹649 (₹20/m)
                </p>
              </div>
              <div>
                <p className="text-xs font-bold text-teal-900 dark:text-teal-300">
                  Home Nursing Care (One-Time vs Full Care)
                </p>
                <p className="mt-1 text-[11px] font-mono tabular-nums text-teal-800 dark:text-teal-300">
                  One-Time ₹399 (procedures ₹249–₹899) · Full Care 12 Hrs ₹1,499 · Full Care 24 Hrs ₹2,699
                </p>
              </div>
            </div>
          </div>
        )}

        {directoryView === 'specialists' ? (
          <>
            {/* Category Tabs + Personalized Sort Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Browse by Qualification &amp; Care Specialty
              </span>
              <div className="inline-flex rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 p-0.5">
                <button
                  type="button"
                  onClick={() => setSortMode('for_you')}
                  className={`grow-life-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap min-h-[30px] transition-colors ${
                    sortMode === 'for_you'
                      ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  For You
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode('top_rated')}
                  className={`grow-life-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap min-h-[30px] transition-colors ${
                    sortMode === 'top_rated'
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  Top Rated
                </button>
              </div>
            </div>

            {/* User ID Revisit & Rebook Bar */}
            <div className="rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-gradient-to-r from-sky-50/60 via-white to-emerald-50/60 dark:from-sky-950/30 dark:via-slate-900 dark:to-emerald-950/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Revisit &amp; Rebook by Grow-Life User ID
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Enter a doctor or staff User ID (e.g. GRW-DR-2001, GRW-NR-2007, GRW-PH-2008) to save or rebook directly
                  </p>
                </div>
                {currentUser?.growLifeUserId && (
                  <span className="text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-300">
                    Your User ID: {currentUser.growLifeUserId}
                  </span>
                )}
              </div>
              <form onSubmit={handleSearchUserId} className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userIdQuery}
                    onChange={(e) => setUserIdQuery(e.target.value)}
                    placeholder="Enter User ID (e.g. GRW-DR-2001)"
                    className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[40px]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupBusy}
                  className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 whitespace-nowrap min-h-[40px]"
                >
                  {lookupBusy ? 'Checking…' : 'Find User ID'}
                </button>
                {lookupResult && (
                  <button
                    type="button"
                    onClick={() => {
                      setLookupResult(null);
                      setUserIdQuery('');
                      setLookupError(null);
                    }}
                    className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px]"
                  >
                    Clear
                  </button>
                )}
              </form>
              {lookupError && (
                <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{lookupError}</p>
              )}
              {lookupResult?.staff && (
                <div className="overflow-hidden rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 basis-[220px]">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className="font-mono font-bold text-emerald-900 dark:text-emerald-300">
                        {lookupResult.growLifeUserId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-slate-900 dark:text-white">{lookupResult.staff.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{lookupResult.staff.roleTitle}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      ★ {lookupResult.staff.rating.toFixed(1)} ·{' '}
                      {lookupResult.priorVisitCount > 0
                        ? `Revisit · You booked ${lookupResult.priorVisitCount}× before`
                        : 'Verified Grow-Life Clinician'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    {onToggleFavoriteStaff && (
                      <button
                        type="button"
                        onClick={() => void onToggleFavoriteStaff(lookupResult.staff!.id)}
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold min-h-[40px] ${
                          favoriteStaffIds.includes(lookupResult.staff.id)
                            ? 'border-rose-200 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            : 'border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-rose-50/60'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 shrink-0 ${
                            favoriteStaffIds.includes(lookupResult.staff.id)
                              ? 'fill-rose-500 text-rose-500'
                              : ''
                          }`}
                        />
                        {favoriteStaffIds.includes(lookupResult.staff.id) ? 'Saved' : 'Save Fav'}
                      </button>
                    )}
                    {onOpenChat && (
                      <button
                        type="button"
                        onClick={() => onOpenChat(lookupResult.staff!.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 min-h-[40px]"
                      >
                        <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                        Chat
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const svcId =
                          lookupResult.staff!.serviceIds[0] ||
                          DISCIPLINE_SERVICE_FALLBACK[lookupResult.staff!.discipline];
                        onBookSpecialist(svcId, lookupResult.staff!.id, selectedFacilityIds);
                      }}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap min-h-[40px]"
                    >
                      Rebook Visit
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Category Tabs Separating Qualifications */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.id;
                const theme = DISCIPLINE_THEME[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setFilter(tab.id);
                      setShowAllSpecialists(false);
                      if (tab.id !== 'all' && tab.id !== 'favorites') {
                        onTrackChoice?.({
                          kind: 'view_discipline',
                          discipline: tab.id,
                          topicLabel: tab.label,
                        });
                      }
                    }}
                      className={`grow-life-press rounded-xl px-3.5 py-2 text-left transition-all whitespace-nowrap shrink-0 min-h-[44px] border ${
                      active
                        ? theme.activeTab
                        : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight">
                      {tab.id === 'favorites'
                        ? `${tab.label} (${favoriteStaffIds.length})`
                        : tab.label}
                    </div>
                    <div
                      className={`text-[10px] leading-tight mt-0.5 ${
                        active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {tab.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {filter === 'ambulance' && onOpenAmbulanceAuth && (!currentUser || currentUser.role === 'patient') && (
              <div className="rounded-2xl border border-rose-200/90 dark:border-rose-800/60 bg-gradient-to-r from-rose-50/90 via-white to-amber-50/70 dark:from-rose-950/35 dark:via-slate-900 dark:to-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600 text-white shrink-0">
                    <Ambulance className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Own a Commercial Ambulance? Earn with 0% Platform Commission
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      Sign in as an Ambulance Owner and upload RTO RC Permit, Insurance &amp; Fitness, Driver DL/EMT, and Oxygen Checklist for instant verification.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAmbulanceAuth}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-2 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Ambulance className="w-4 h-4" />
                  Ambulance Owner Sign In
                </button>
              </div>
            )}

            {isLoading && verifiedStaff.length === 0 ? (
              <SpecialistGridSkeleton count={4} />
            ) : (
              rankedItems.length === 0 && (
                <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-6 text-center text-xs text-slate-600 dark:text-slate-300">
                  {filter === 'favorites'
                    ? 'No favorite doctors or staff saved yet. Tap the heart icon on any specialist or search their Grow-Life User ID to save them for quick rebooking.'
                    : 'No verified clinicians match this filter right now.'}
                </div>
              )
            )}

            {/* Specialist Cards Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleRankedItems.map(({ staff, reason, isPersonalizedMatch }) => {
                const bookServiceId =
                  staff.serviceIds[0] || DISCIPLINE_SERVICE_FALLBACK[staff.discipline];
                const showAvatar = Boolean(staff.avatarUrl) && !imgErrorIds[staff.id];
                const dTheme = DISCIPLINE_THEME[staff.discipline] || DISCIPLINE_THEME.all;

                const showVideoOption =
                  staff.isDoctor === true || DOCTOR_DISCIPLINES.includes(staff.discipline);
                const hasSecondaryLeft = showVideoOption || Boolean(onOpenFacilities);

                return (
                  <article
                    key={staff.id}
                    className={`grow-life-card-lift overflow-hidden min-w-0 flex flex-col justify-between rounded-3xl border p-5 space-y-4 transition-all ${
                      isPersonalizedMatch
                        ? 'border-teal-400/80 dark:border-teal-600/70 bg-gradient-to-br from-teal-50/60 via-white to-sky-50/45 dark:from-slate-900 dark:to-slate-900 shadow-sm'
                        : dTheme.cardSurface
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Live DP Portrait + Identity */}
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`h-16 w-16 rounded-2xl overflow-hidden border-2 shrink-0 flex items-center justify-center shadow-xs ${dTheme.avatarRing}`}
                        >
                          {showAvatar ? (
                            <img
                              src={staff.avatarUrl}
                              alt={staff.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setImgErrorIds((prev) => ({ ...prev, [staff.id]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className={`text-base font-bold ${dTheme.labelText}`}>
                              {staff.name
                                .split(' ')
                                .slice(0, 2)
                                .map((w) => w[0])
                                .join('')}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className={`font-bold truncate ${dTheme.labelText}`}>
                              {DISCIPLINE_LABEL[staff.discipline]}
                            </span>
                            <span className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                              {staff.rating.toFixed(1)}
                            </span>
                          </div>

                          <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white truncate">
                            {staff.name}
                          </h3>
                          <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                            {staff.qualificationDegree}
                          </p>
                          <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {staff.growLifeUserId ? `ID: ${staff.growLifeUserId} · ` : ''}
                            Reg: {staff.registrationNumber} · {staff.experienceYears} yrs
                          </p>
                        </div>
                      </div>

                      {/* Present-Time Specializations */}
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Present-Time Specializations
                        </p>
                        <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {staff.specializations.join(' · ')}
                        </div>
                      </div>

                      {/* Live Availability + Rating Flow */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium transition-colors duration-200 ${
                            staff.dutyStatus === 'offline'
                              ? 'text-rose-700 dark:text-rose-300'
                              : staff.dutyStatus === 'on_break'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          {staff.dutyStatus !== 'offline' && staff.dutyStatus !== 'on_break' ? (
                            <LivePulseIndicator
                              tone="live"
                              size="xs"
                              testId={`specialist-duty-live-pulse-${staff.id}`}
                            />
                          ) : (
                            <Clock
                              className={`w-3.5 h-3.5 ${
                                staff.dutyStatus === 'offline'
                                  ? 'text-rose-500 dark:text-rose-400'
                                  : 'text-amber-500'
                              }`}
                            />
                          )}
                          <AnimatedStatusLabel
                            statusKey={`specialist-duty-${staff.id}-${staff.dutyStatus || 'on_duty'}-${staff.presentAvailabilityLabel}`}
                          >
                            {staff.presentAvailabilityLabel}
                          </AnimatedStatusLabel>
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {(visitCountByStaff[staff.id] || 0) > 0
                            ? `Revisit (${visitCountByStaff[staff.id]}×) · `
                            : ''}
                          {staff.completedVisits} visits
                        </span>
                      </div>

                      {isPersonalizedMatch && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                          <Sparkles className="w-3 h-3 text-rose-500 shrink-0" />
                          <span>{reason}</span>
                        </div>
                      )}

                      {staff.isDoctor && staff.homeVisitFeeInr && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-xs font-mono tabular-nums">
                          <span className="font-sans text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            {staff.qualificationLevel === 'postgraduate' ? 'Post-Grad Fee' : 'Graduate Fee'}
                          </span>
                          <span className="font-bold text-emerald-900 dark:text-emerald-300">
                            Home ₹{staff.homeVisitFeeInr} · Video ₹{staff.videoRatePerMinInr ?? 16}/m
                          </span>
                        </div>
                      )}

                      {!staff.isDoctor && staff.discipline === 'nursing' && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-[11px] font-mono tabular-nums">
                          <span className="font-sans font-semibold text-slate-600 dark:text-slate-300">Nursing Shift</span>
                          <span className="font-bold text-emerald-900 dark:text-emerald-300">
                            1x ₹399 · 12h ₹1,499 · 24h ₹2,699
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Action Footer — Strictly contained inside card border on all viewports */}
                    <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        {onToggleFavoriteStaff && (
                          <button
                            type="button"
                            onClick={() => void onToggleFavoriteStaff(staff.id)}
                            aria-label={
                              favoriteStaffIds.includes(staff.id)
                                ? `Remove ${staff.name} from favorites`
                                : `Save ${staff.name} as favorite`
                            }
                            title={
                              favoriteStaffIds.includes(staff.id)
                                ? 'Saved Favorite — tap to remove'
                                : 'Save as Favorite for Revisit & Rebook'
                            }
                            className={`inline-flex items-center justify-center rounded-xl border px-3 py-2.5 min-h-[42px] transition-colors shrink-0 ${
                              favoriteStaffIds.includes(staff.id)
                                ? 'border-rose-200 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:bg-rose-50/60'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${
                                favoriteStaffIds.includes(staff.id) ? 'fill-rose-500 text-rose-500' : ''
                              }`}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onTrackChoice?.({
                              kind: 'book_staff',
                              discipline: staff.discipline,
                              serviceId: bookServiceId,
                              staffId: staff.id,
                              topicLabel: staff.name,
                            });
                            onBookSpecialist(bookServiceId, staff.id, selectedFacilityIds);
                          }}
                          className={`grow-life-press flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-white min-h-[42px] ${dTheme.buttonGrad}`}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {(visitCountByStaff[staff.id] || 0) > 0 ? 'Rebook Visit' : 'Book Home Visit'}
                          </span>
                        </button>
                      </div>

                      {(hasSecondaryLeft || onOpenChat) && (
                        <div
                          className={`grid gap-2 min-w-0 ${
                            hasSecondaryLeft && onOpenChat ? 'grid-cols-2' : 'grid-cols-1'
                          }`}
                        >
                          {showVideoOption ? (
                            <button
                              type="button"
                              onClick={() => {
                                onTrackChoice?.({
                                  kind: 'video_consult',
                                  discipline: staff.discipline,
                                  staffId: staff.id,
                                  topicLabel: staff.name,
                                });
                                onStartVideoConsult(staff.id);
                              }}
                              className="grow-life-press w-full min-w-0 inline-flex items-center justify-center gap-1 rounded-xl border border-sky-200 dark:border-sky-700 bg-sky-50/80 dark:bg-sky-950/50 px-2.5 py-2 text-xs font-semibold text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50 min-h-[40px] font-mono tabular-nums"
                            >
                              <Video className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              <span className="truncate">Video ₹{staff.videoRatePerMinInr ?? 16}/m</span>
                            </button>
                          ) : onOpenFacilities ? (
                            <button
                              type="button"
                              onClick={onOpenFacilities}
                              className="grow-life-press w-full min-w-0 inline-flex items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px]"
                            >
                              <span className="truncate">Care Types</span>
                            </button>
                          ) : null}

                          {onOpenChat && (
                            <button
                              type="button"
                              onClick={() => onOpenChat(staff.id)}
                              aria-label={`Profile and chat with ${staff.name}`}
                              className="grow-life-press w-full min-w-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/80 dark:bg-indigo-950/50 px-2.5 py-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 min-h-[40px]"
                            >
                              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Profile &amp; Chat</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {rankedItems.length > 6 && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllSpecialists((v) => !v)}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[42px]"
                >
                  {showAllSpecialists
                    ? 'Show Top 6 Specialists'
                    : `Show All ${rankedItems.length} Specialists`}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-5 pt-1">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Flexible Care Pricing · Adjusted With Your Facilities
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                  Customize Doorstep Facilities &amp; Live Charge Estimator
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Charges adjust automatically based on selected equipment, express arrival, starter Rx, or cold-chain lab add-ons.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#F9FBFA] dark:bg-slate-800 p-1">
                {services.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => setEstimatorServiceId(svc.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[34px] ${
                      estimatorServiceId === svc.id
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                    }`}
                  >
                    {svc.shortName}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {facilitiesCatalog.map((facility) => {
                  const isIncluded = facility.includedServiceIds?.includes(estimatorServiceId);
                  const isSelected = isIncluded || selectedFacilityIds.includes(facility.id);

                  return (
                    <button
                      key={facility.id}
                      type="button"
                      disabled={isIncluded}
                      onClick={() => onToggleFacility(facility.id)}
                      className={`rounded-2xl border p-4 text-left transition-colors flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/45'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-md border text-[11px] shrink-0 ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                            {facility.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed pl-7">
                          {facility.description}
                        </p>
                      </div>

                      <span className="font-mono text-xs font-bold tabular-nums text-emerald-900 dark:text-emerald-300 shrink-0">
                        {isIncluded ? 'Included' : `+₹${facility.priceInr}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-4 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 p-5 space-y-3">
                {estimatorDoctors.length > 0 && (
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Doctor Qualification Tier
                    </span>
                    <select
                      value={selectedEstimatorDoc?.id || ''}
                      onChange={(e) => setEstimatorStaffId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                    >
                      {estimatorDoctors.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.name} ({doc.qualificationLevel === 'postgraduate' ? 'Post-Grad' : 'Graduate'}) — ₹{doc.homeVisitFeeInr}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {estimatorServiceId === 'nursing-care' && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Nursing Care Duration Plan
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {estimatorNursingPlans.map((plan) => (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setEstimatorNursingPlan(plan.id)}
                          className={`rounded-xl border px-2 py-2 text-left transition-colors ${
                            estimatorNursingPlan === plan.id
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200'
                              : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span className="block text-[10px] font-semibold truncate">
                            {plan.shortLabel}
                          </span>
                          <span className="block font-mono text-xs font-bold tabular-nums text-emerald-800 dark:text-emerald-400">
                            ₹{plan.priceInr}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    {estimatorServiceId === 'nursing-care'
                      ? selectedEstimatorNursingPlan.label
                      : estimatorService?.name || 'Doorstep Care'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    ₹{baseVisitFee}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Selected Facility Adjustments</span>
                  <span className="font-mono font-semibold tabular-nums text-emerald-800 dark:text-emerald-400">
                    +₹{facilitiesAdjustmentInr}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>Patient &amp; Staff Platform Fee</span>
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">₹5 each</span>
                </div>
                <div className="border-t border-[#DCE5DF] dark:border-slate-700 pt-3 flex items-baseline justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">Adjusted Visit Total</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-emerald-900 dark:text-emerald-300">
                    ₹{totalEstimatedInr}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {currentUser?.subscription.status === 'active'
                    ? '₹49/mo Care Pass active (platform access only — standard qualification fees apply).'
                    : '₹49/mo Care Pass unlocks bookings & live tracking (no discounts on service fees).'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onBookSpecialist(
                      estimatorServiceId,
                      selectedEstimatorDoc?.id ||
                        verifiedStaff.find((s) => s.serviceIds.includes(estimatorServiceId))?.id ||
                        verifiedStaff[0]?.id ||
                        'staff-doc-1',
                      selectedFacilityIds,
                      estimatorServiceId === 'nursing-care' ? estimatorNursingPlan : undefined,
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
                >
                  {estimatorServiceId === 'panchakarma' ? (
                    <Leaf className="w-4 h-4" />
                  ) : estimatorServiceId === 'psychology-therapy' ? (
                    <Brain className="w-4 h-4" />
                  ) : estimatorServiceId === 'nursing-care' ? (
                    <HeartPulse className="w-4 h-4" />
                  ) : (
                    <Activity className="w-4 h-4" />
                  )}
                  Book Visit with Facilities (₹{totalEstimatedInr})
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
