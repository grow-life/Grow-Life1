import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  FlaskConical,
  HeartPulse,
  Leaf,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  Video,
} from 'lucide-react';
import type {
  DetailedFacilityItem,
  NursingCareDuration,
  ServiceCategoryId,
  StaffMember,
  UserProfile,
} from '../types/grow-life.ts';
import {
  MotionCard,
  MotionSection,
  MotionStaggerArticle,
  MotionStaggerGrid,
  SKELETON_EXIT_VARIANTS,
} from './MotionCard.tsx';
import { ServiceCatalogGridSkeleton } from './SkeletonLoaders.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';

type FacilityTab = 'all' | 'blood-tests' | 'nursing-care' | 'panchakarma' | 'physiotherapy-types' | 'psychology-therapies';
type BloodSubFilter = 'all' | 'packages' | 'targeted';
type NursingSubFilter = 'all' | 'geriatric' | 'post-op' | 'critical' | 'infusion-tube';
type PanchakarmaSubFilter = 'all' | 'stress-sleep' | 'joint-spine' | 'detox' | 'doctor-rx';
type PsychSubFilter = 'all' | 'anxiety-stress' | 'sleep' | 'illness-recovery' | 'caregiver';

interface FacilitiesDirectorySectionProps {
  items: DetailedFacilityItem[];
  staffList: StaffMember[];
  currentUser: UserProfile | null;
  isLoading?: boolean;
  onBookFacilityItem: (
    serviceId: ServiceCategoryId,
    staffId: string,
    procedureId: string,
    nursingPlan?: NursingCareDuration,
  ) => void;
  onConsultAyurvedaDoctor: (staffId?: string) => void;
}

const FACILITY_TABS: { id: FacilityTab; label: string }[] = [
  { id: 'blood-tests', label: 'Blood Test Packages' },
  { id: 'nursing-care', label: 'Specialized Nursing' },
  { id: 'panchakarma', label: 'Panchakarma & Wellness Guide' },
  { id: 'physiotherapy-types', label: 'Physiotherapists (Speech & Rehab)' },
  { id: 'psychology-therapies', label: 'Psychology Therapies' },
  { id: 'all', label: 'View All Categories' },
];

const FACILITY_TAB_GRADIENT: Record<FacilityTab, string> = {
  'blood-tests': 'border-sky-600 bg-gradient-to-r from-sky-600 to-cyan-500 text-white shadow-sm shadow-sky-600/20',
  'nursing-care': 'border-rose-600 bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm shadow-rose-500/20',
  panchakarma: 'border-amber-600 bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-600 text-white shadow-sm shadow-amber-500/20',
  'physiotherapy-types': 'border-blue-600 bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-sm shadow-blue-600/20',
  'psychology-therapies': 'border-indigo-600 bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-600/20',
  all: 'border-emerald-600 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 text-white shadow-sm shadow-emerald-600/20',
};

const ITEM_CATEGORY_THEME: Record<
  DetailedFacilityItem['category'],
  {
    card: string;
    tagText: string;
    button: string;
  }
> = {
  'blood-tests': {
    card: 'border-sky-200/80 dark:border-sky-800/60 bg-gradient-to-br from-white via-sky-50/45 to-cyan-50/35 dark:from-slate-900 dark:to-sky-950/35',
    tagText: 'text-sky-700 dark:text-sky-400',
    button: 'bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-500 hover:to-cyan-500 shadow-xs shadow-sky-600/20',
  },
  'nursing-care': {
    card: 'border-rose-200/80 dark:border-rose-800/60 bg-gradient-to-br from-white via-rose-50/40 to-orange-50/30 dark:from-slate-900 dark:to-rose-950/35',
    tagText: 'text-rose-700 dark:text-rose-400',
    button: 'bg-gradient-to-r from-rose-600 to-orange-500 hover:from-rose-500 hover:to-orange-400 shadow-xs shadow-rose-600/20',
  },
  'panchakarma-wellness': {
    card: 'border-emerald-200/80 dark:border-emerald-800/60 bg-gradient-to-br from-white via-emerald-50/45 to-amber-50/30 dark:from-slate-900 dark:to-emerald-950/35',
    tagText: 'text-emerald-700 dark:text-emerald-400',
    button: 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-xs shadow-emerald-600/20',
  },
  'panchakarma-special': {
    card: 'border-amber-200/80 dark:border-amber-800/60 bg-gradient-to-br from-white via-amber-50/45 to-orange-50/30 dark:from-slate-900 dark:to-amber-950/30',
    tagText: 'text-amber-700 dark:text-amber-400',
    button: 'bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-500 hover:to-orange-400 shadow-xs shadow-amber-600/20',
  },
  'physiotherapy-types': {
    card: 'border-blue-200/80 dark:border-blue-800/60 bg-gradient-to-br from-white via-blue-50/45 to-sky-50/35 dark:from-slate-900 dark:to-blue-950/35',
    tagText: 'text-blue-700 dark:text-blue-400',
    button: 'bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-xs shadow-blue-600/20',
  },
  'psychology-therapies': {
    card: 'border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-br from-white via-indigo-50/45 to-sky-50/35 dark:from-slate-900 dark:to-indigo-950/35',
    tagText: 'text-indigo-700 dark:text-indigo-400',
    button: 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 shadow-xs shadow-indigo-600/20',
  },
};

export const FacilitiesDirectorySection: React.FC<FacilitiesDirectorySectionProps> = ({
  items,
  staffList,
  currentUser,
  isLoading = false,
  onBookFacilityItem,
  onConsultAyurvedaDoctor,
}) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<FacilityTab>('blood-tests');
  const [query, setQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [bloodFilter, setBloodFilter] = useState<BloodSubFilter>('all');
  const [nursingFilter, setNursingFilter] = useState<NursingSubFilter>('all');
  const [pkFilter, setPkFilter] = useState<PanchakarmaSubFilter>('all');
  const [psychFilter, setPsychFilter] = useState<PsychSubFilter>('all');

  const isMember = currentUser?.subscription.status === 'active';
  const verifiedStaff = useMemo(
    () => staffList.filter((s) => s.verificationStatus === 'verified'),
    [staffList],
  );

  const ayurvedaDoctorId = useMemo(
    () =>
      verifiedStaff.find((s) => s.discipline === 'ayurveda')?.id ||
      'staff-ayur-1',
    [verifiedStaff],
  );

  const pickStaffForService = (serviceId: ServiceCategoryId): StaffMember | undefined => {
    const match = verifiedStaff
      .filter((s) => s.serviceIds.includes(serviceId))
      .sort((a, b) => b.rating - a.rating)[0];
    return match || verifiedStaff[0];
  };

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) || null,
    [items, selectedItemId],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (!q) {
        if (activeTab === 'blood-tests' && item.category !== 'blood-tests') return false;
        if (activeTab === 'nursing-care' && item.category !== 'nursing-care') return false;
        if (
          activeTab === 'panchakarma' &&
          item.category !== 'panchakarma-wellness' &&
          item.category !== 'panchakarma-special'
        ) {
          return false;
        }
        if (activeTab === 'physiotherapy-types' && item.category !== 'physiotherapy-types') {
          return false;
        }
        if (activeTab === 'psychology-therapies' && item.category !== 'psychology-therapies') {
          return false;
        }
      }

      if (activeTab === 'blood-tests' && item.category === 'blood-tests') {
        if (bloodFilter === 'packages' && (item.parameterCount || 0) < 20) return false;
        if (bloodFilter === 'targeted' && (item.parameterCount || 0) >= 20) return false;
      }

      if (activeTab === 'nursing-care' && item.category === 'nursing-care') {
        if (nursingFilter === 'geriatric' && item.id !== 'nurse-elderly-palliative') return false;
        if (nursingFilter === 'post-op' && item.id !== 'nurse-wound-dressing') return false;
        if (nursingFilter === 'critical' && item.id !== 'nurse-tracheostomy-icu') return false;
        if (
          nursingFilter === 'infusion-tube' &&
          !['nurse-iv-infusion', 'nurse-catheter-ryles', 'nurse-injection-neb'].includes(item.id)
        ) {
          return false;
        }
      }

      if (
        activeTab === 'panchakarma' &&
        (item.category === 'panchakarma-wellness' || item.category === 'panchakarma-special')
      ) {
        if (pkFilter === 'doctor-rx' && !item.doctorRecommended) return false;
        if (
          pkFilter === 'stress-sleep' &&
          !['pk-wellness-shirodhara', 'pk-wellness-padabhyanga', 'pk-special-nasya'].includes(item.id)
        ) {
          return false;
        }
        if (
          pkFilter === 'joint-spine' &&
          !['pk-wellness-abhyanga', 'pk-special-kati-janu-basti', 'pk-special-elakizhi-navara'].includes(item.id)
        ) {
          return false;
        }
        if (
          pkFilter === 'detox' &&
          !['pk-wellness-udvartana', 'pk-special-matra-basti', 'pk-wellness-abhyanga'].includes(item.id)
        ) {
          return false;
        }
      }

      if (activeTab === 'psychology-therapies' && item.category === 'psychology-therapies') {
        if (psychFilter === 'anxiety-stress' && item.id !== 'psych-cbt-anxiety') return false;
        if (psychFilter === 'sleep' && item.id !== 'psych-sleep-insomnia') return false;
        if (psychFilter === 'illness-recovery' && item.id !== 'psych-illness-recovery') return false;
        if (psychFilter === 'caregiver' && item.id !== 'psych-family-caregiver') return false;
      }

      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.packageTag?.toLowerCase().includes(q) ?? false) ||
        (item.doshaOrFocus?.toLowerCase().includes(q) ?? false) ||
        item.highlights.some((h) => h.toLowerCase().includes(q)) ||
        (item.biomarkersOrScope?.some((b) => b.toLowerCase().includes(q)) ?? false) ||
        (item.wellnessBenefits?.some((w) => w.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [items, activeTab, bloodFilter, nursingFilter, pkFilter, psychFilter, query]);

  const bloodTests = filteredItems.filter((i) => i.category === 'blood-tests');
  const nursingCare = filteredItems.filter((i) => i.category === 'nursing-care');
  const pkWellness = filteredItems.filter((i) => i.category === 'panchakarma-wellness');
  const pkSpecial = filteredItems.filter((i) => i.category === 'panchakarma-special');
  const physioTypes = filteredItems.filter((i) => i.category === 'physiotherapy-types');
  const psychTherapies = filteredItems.filter((i) => i.category === 'psychology-therapies');

  // Detailed Sub-View when inspecting a specific package, nursing specialty, or Panchakarma therapy
  if (selectedItem) {
    const matchedStaff = pickStaffForService(selectedItem.serviceId);
    const matchedStaffId = matchedStaff?.id || 'staff-doc-1';
    const relatedItems = items
      .filter((i) => i.category === selectedItem.category && i.id !== selectedItem.id)
      .slice(0, 3);

    const scopeHeading =
      selectedItem.category === 'blood-tests'
        ? `Included Biomarkers & Panels${selectedItem.parameterCount ? ` (${selectedItem.parameterCount} Parameters)` : ''}`
        : selectedItem.category === 'nursing-care'
          ? 'Specialized Nursing Scope & Clinical Protocol'
          : selectedItem.category === 'physiotherapy-types'
            ? 'Rehabilitation Techniques & Therapy Modules'
            : selectedItem.category === 'psychology-therapies'
              ? 'Evidence-Based Therapy Modules & Session Focus'
              : 'Classical 3-Stage Panchakarma Protocol';

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedItemId(null)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {t.facilities.backToFacilities}
          </button>

          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {selectedItem.packageTag || 'Verified Doorstep Care Protocol'}
          </span>
        </div>

        {/* Detail Sub-View Hero */}
        <MotionSection delayIndex={0} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between border-b border-slate-100 dark:border-slate-800 pb-5">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <span>
                  {selectedItem.doctorRecommended
                    ? 'Ayurveda Doctor Rx Supervised'
                    : selectedItem.packageTag || 'Doorstep Care Specification'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {selectedItem.durationMinutes} mins
                </span>
                {selectedItem.parameterCount && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {selectedItem.parameterCount} Lab Parameters
                    </span>
                  </>
                )}
              </div>

              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {selectedItem.name}
              </h2>
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{selectedItem.subtitle}</p>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{selectedItem.description}</p>
            </div>

            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 sm:min-w-[270px] space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                    {t.facilities.standardDoorstepCharge}
                  </span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    ₹{selectedItem.priceInr}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ₹49/mo Care Pass required for platform booking access
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onBookFacilityItem(selectedItem.serviceId, matchedStaffId, selectedItem.id)
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-3 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[44px]"
              >
                Book This Care Now
                <ArrowRight className="w-4 h-4" />
              </button>

              {selectedItem.doctorRecommended && (
                <button
                  type="button"
                  onClick={() => onConsultAyurvedaDoctor(ayurvedaDoctorId)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-emerald-950 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[42px]"
                >
                  <Video className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Consult Ayurveda Doctor First
                </button>
              )}
            </div>
          </div>

          {/* 2-Column Clinical Guide Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left Column: Biomarkers / Clinical Scope / Prep */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  {scopeHeading}
                </h3>
                <ul className="space-y-2">
                  {(selectedItem.biomarkersOrScope || selectedItem.highlights).map((line) => (
                    <li
                      key={line}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 p-5 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Preparation, Equipment &amp; Turnaround
                </h3>
                {selectedItem.sampleOrPrep && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white">Prep / Kit:</strong>{' '}
                    {selectedItem.sampleOrPrep}
                  </p>
                )}
                {selectedItem.turnaroundOrCourse && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white">Schedule / SLA:</strong>{' '}
                    {selectedItem.turnaroundOrCourse}
                  </p>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  Highlights: {selectedItem.highlights.join(' · ')}
                </p>
              </div>
            </div>

            {/* Right Column: Wellness Benefits, Target Focus & Matched Clinician */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Associated Health &amp; Wellness Benefits
                </h3>
                {selectedItem.doshaOrFocus && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Focus: {selectedItem.doshaOrFocus}
                  </p>
                )}
                <ul className="space-y-2">
                  {(selectedItem.wellnessBenefits || selectedItem.highlights).map((benefit) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                    >
                      <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
                {selectedItem.idealFor && (
                  <div className="mt-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white">Recommended For:</strong>{' '}
                    {selectedItem.idealFor}
                  </div>
                )}
              </div>

              {matchedStaff && (
                <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Top Verified Specialist Assigned
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      {matchedStaff.rating.toFixed(1)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-full overflow-hidden border border-[#DCE5DF] dark:border-slate-700/80 bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center shrink-0">
                      {matchedStaff.avatarUrl ? (
                        <img
                          src={matchedStaff.avatarUrl}
                          alt={matchedStaff.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                          {matchedStaff.name
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {matchedStaff.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {matchedStaff.qualificationDegree} · {matchedStaff.registrationNumber}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </MotionSection>

        {/* Quick Related Items in Same Sub-Category */}
        {relatedItems.length > 0 && (
          <MotionSection delayIndex={1} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Compare Similar Care Options
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {relatedItems.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => setSelectedItemId(rel.id)}
                  className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 text-left hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors space-y-1.5"
                >
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {rel.packageTag || `${rel.durationMinutes} mins`}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    {rel.name}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    ₹{rel.priceInr} · {rel.durationMinutes} mins
                  </div>
                </button>
              ))}
            </div>
          </MotionSection>
        )}
      </div>
    );
  }

  const renderCard = (item: DetailedFacilityItem) => {
    const displayPrice = item.priceInr;
    const matchedStaffId = pickStaffForService(item.serviceId)?.id || 'staff-doc-1';
    const cTheme = ITEM_CATEGORY_THEME[item.category];

    return (
      <MotionStaggerArticle
        key={item.id}
        className={`grow-life-card-lift flex flex-col justify-between rounded-3xl border p-5 space-y-4 transition-colors ${cTheme.card}`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span className={`${cTheme.tagText} font-bold`}>
              {item.packageTag ||
                (item.doctorRecommended ? 'Ayurveda Doctor Rx Recommended' : 'Doorstep Facility')}
            </span>
            <span className="font-mono tabular-nums">
              {item.parameterCount ? `${item.parameterCount} Tests · ` : ''}
              {item.durationMinutes} mins
            </span>
          </div>

          <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{item.name}</h4>
          <p className={`text-xs font-semibold ${cTheme.tagText}`}>{item.subtitle}</p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.description}</p>

          {item.doshaOrFocus && (
            <p className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
              <strong className="text-slate-900 dark:text-white">Focus:</strong> {item.doshaOrFocus}
            </p>
          )}

          {item.biomarkersOrScope && item.biomarkersOrScope.length > 0 && (
            <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white/90 dark:bg-slate-800/90 px-3 py-2 space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {item.category === 'blood-tests'
                  ? 'Key Panels Included'
                  : item.category === 'nursing-care'
                    ? 'Clinical Nursing Scope'
                    : 'Protocol & Benefits'}
              </span>
              <ul className="space-y-0.5 text-[11px] text-slate-700 dark:text-slate-200">
                {item.biomarkersOrScope.slice(0, 3).map((entry) => (
                  <li key={entry} className="truncate">
                    · {entry}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {item.wellnessBenefits && item.wellnessBenefits.length > 0 && (
            <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
              <strong>Benefit:</strong> {item.wellnessBenefits[0]}
            </p>
          )}
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                ₹{displayPrice}
              </span>
              <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                0% commission
              </span>
            </div>

            <button
              type="button"
              onClick={() => onBookFacilityItem(item.serviceId, matchedStaffId, item.id)}
              className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px] ${cTheme.button}`}
            >
              {t.actions.bookCare}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSelectedItemId(item.id)}
            className="grow-life-press w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[38px]"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {t.facilities.viewFullDetails}
          </button>

          {item.doctorRecommended && (
            <button
              type="button"
              onClick={() => onConsultAyurvedaDoctor(ayurvedaDoctorId)}
              className="grow-life-press w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-950 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/50 min-h-[38px]"
            >
              <Video className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              {t.facilities.consultAyurvedaFirst}
            </button>
          )}
        </div>
      </MotionStaggerArticle>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <MotionSection delayIndex={0} className="relative overflow-hidden rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-br from-white via-emerald-50/45 to-sky-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-6 space-y-5 shadow-sm">
        <div
          aria-hidden="true"
          className="h-1 w-full rounded-full bg-gradient-to-r from-sky-500 via-rose-400 to-amber-400 opacity-85"
        />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="max-w-2xl">
            <p className="text-xs font-bold bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 bg-clip-text text-transparent dark:from-sky-400 dark:to-emerald-400">
              {t.facilities.kicker}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.facilities.title}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.facilities.subtitle}
            </p>
          </div>

          <div className="flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 focus-within:border-emerald-600 lg:w-80 shadow-xs">
            <Search className="w-4 h-4 text-sky-500 mr-2 shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.facilities.searchPlaceholder}
              className="w-full bg-transparent py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {FACILITY_TABS.map((tab) => {
            const tabLabel =
              tab.id === 'blood-tests'
                ? t.facilities.tabs.bloodTests
                : tab.id === 'nursing-care'
                  ? t.facilities.tabs.nursingCare
                  : tab.id === 'panchakarma'
                    ? t.facilities.tabs.panchakarma
                    : tab.id === 'physiotherapy-types'
                      ? t.facilities.tabs.physio
                      : tab.id === 'psychology-therapies'
                        ? t.facilities.tabs.psychology
                        : t.facilities.tabs.all;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`grow-life-press rounded-xl px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[42px] border ${
                  activeTab === tab.id
                    ? FACILITY_TAB_GRADIENT[tab.id]
                    : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>

        {/* Contextual Sub-View Filters */}
        {activeTab === 'blood-tests' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">Package Tier:</span>
            {[
              { id: 'all' as const, label: 'All Blood Tests & Packages' },
              { id: 'packages' as const, label: 'Comprehensive & Senior Packages (24–84 Markers)' },
              { id: 'targeted' as const, label: 'Thyroid, Lipid, HbA1c & Vitamin Panels' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setBloodFilter(chip.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[38px] border ${
                  bloodFilter === chip.id
                    ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200'
                    : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'nursing-care' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">Nursing Specialty:</span>
            {[
              { id: 'all' as const, label: 'All Nursing Types' },
              { id: 'geriatric' as const, label: 'Geriatric & Palliative' },
              { id: 'post-op' as const, label: 'Post-Operative & Wound' },
              { id: 'critical' as const, label: 'ICU Step-Down & Tracheostomy' },
              { id: 'infusion-tube' as const, label: 'IV, Catheter & Injections' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setNursingFilter(chip.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[38px] border ${
                  nursingFilter === chip.id
                    ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200'
                    : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'panchakarma' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">Wellness Goal:</span>
            {[
              { id: 'all' as const, label: 'All Therapies' },
              { id: 'stress-sleep' as const, label: 'Stress, Sleep & Nervous Calm' },
              { id: 'joint-spine' as const, label: 'Joint, Spine & Pain Relief' },
              { id: 'detox' as const, label: 'Lymphatic & Metabolic Detox' },
              { id: 'doctor-rx' as const, label: 'Ayurveda Doctor Rx Only' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setPkFilter(chip.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[38px] border ${
                  pkFilter === chip.id
                    ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200'
                    : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'psychology-therapies' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">Therapy Focus:</span>
            {[
              { id: 'all' as const, label: 'All Psychology Therapies' },
              { id: 'anxiety-stress' as const, label: 'CBT Anxiety & Stress' },
              { id: 'sleep' as const, label: 'CBT-I Sleep & Insomnia' },
              { id: 'illness-recovery' as const, label: 'Post-Illness Emotional Recovery' },
              { id: 'caregiver' as const, label: 'Family & Caregiver Support' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setPsychFilter(chip.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[38px] border ${
                  psychFilter === chip.id
                    ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-200'
                    : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3 text-xs text-slate-700 dark:text-slate-200">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            {isMember
              ? 'Care Pass ₹49/mo Active — Verified doorstep pricing with transparent clinician fees.'
              : 'Lab panels provide screening data for physician review; wellness therapies support comfort alongside your doctor’s care.'}
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Showing {filteredItems.length} verified care options
          </span>
        </div>
      </MotionSection>

      {/* 1. Specific Blood Test Packages & Panels */}
      {bloodTests.length > 0 && (
        <MotionSection delayIndex={1} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white shadow-sm shadow-sky-500/20 shrink-0">
                <FlaskConical className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  01. Blood Test Packages &amp; Targeted Lab Panels
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Full-body preventive &amp; senior blood packages plus targeted NABL 2–8 °C home sample draws
                </p>
              </div>
            </div>
            {activeTab !== 'blood-tests' && (
              <button
                type="button"
                onClick={() => setActiveTab('blood-tests')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Open Blood Packages Sub-View →
              </button>
            )}
          </div>
          <MotionStaggerGrid
            key={`blood-${activeTab}-${bloodFilter}-${query}`}
            staggerInterval={0.045}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {bloodTests.map(renderCard)}
          </MotionStaggerGrid>
        </MotionSection>
      )}

      {/* 2. Specialized Types of Nursing Care */}
      {nursingCare.length > 0 && (
        <MotionSection delayIndex={2} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-sm shadow-rose-500/20 shrink-0">
                <HeartPulse className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  02. Specialized Home Nursing Types (Geriatric, Post-Op &amp; Critical Care)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Licensed B.Sc &amp; Critical Care nurses delivering aseptic post-operative, geriatric, ICU step-down, and IV care
                </p>
              </div>
            </div>
            {activeTab !== 'nursing-care' && (
              <button
                type="button"
                onClick={() => setActiveTab('nursing-care')}
                className="text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline whitespace-nowrap"
              >
                Filter Nursing Specialties →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="grow-life-card-lift rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-gradient-to-br from-teal-50/70 to-white dark:from-teal-950/35 dark:to-slate-900 p-4 flex flex-col justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">Option 1 · Single Visit</span>
                <div className="mt-0.5 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">One-Time Nursing Visit</span>
                  <span className="font-mono text-base font-bold tabular-nums text-teal-700 dark:text-teal-400">
                    ₹399 <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(₹249–₹899)</span>
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Single doorstep procedure (IV drip, injection, wound dressing, catheter, or vitals).
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onBookFacilityItem(
                    'nursing-care',
                    pickStaffForService('nursing-care')?.id || 'staff-nurse-1',
                    '',
                    'one-time',
                  )
                }
                className="grow-life-press self-start rounded-xl border border-teal-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-teal-900 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-slate-700"
              >
                Book One-Time (₹399)
              </button>
            </div>

            <div className="grow-life-card-lift rounded-2xl border border-rose-200/80 dark:border-rose-800/60 bg-gradient-to-br from-rose-50/70 to-white dark:from-rose-950/35 dark:to-slate-900 p-4 flex flex-col justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400">Option 2 · 12 Hours</span>
                <div className="mt-0.5 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Full Care · 12 Hrs Shift</span>
                  <span className="font-mono text-base font-bold tabular-nums text-rose-700 dark:text-rose-400">
                    ₹1,499
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Continuous 12-hour day or night bedside monitoring, medicines, feeds, and mobility care.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onBookFacilityItem(
                    'nursing-care',
                    pickStaffForService('nursing-care')?.id || 'staff-nurse-1',
                    '',
                    'full-care-12h',
                  )
                }
                className="grow-life-press self-start rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:from-rose-500 hover:to-orange-400 shadow-xs"
              >
                Book 12 Hrs Care (₹1,499)
              </button>
            </div>

            <div className="grow-life-card-lift rounded-2xl border border-emerald-400/60 dark:border-emerald-700/70 bg-gradient-to-br from-emerald-50/80 via-white to-sky-50/60 dark:from-emerald-950/45 dark:to-slate-900 p-4 flex flex-col justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">Option 3 · 24 Hours</span>
                <div className="mt-0.5 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Full Care · 24 Hrs Continuous</span>
                  <span className="font-mono text-base font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                    ₹2,699
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Round-the-clock 24-hour nursing across coordinated 12-hour clinical shifts.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onBookFacilityItem(
                    'nursing-care',
                    pickStaffForService('nursing-care')?.id || 'staff-nurse-1',
                    '',
                    'full-care-24h',
                  )
                }
                className="grow-life-press self-start rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 shadow-xs"
              >
                Book 24 Hrs Care (₹2,699)
              </button>
            </div>
          </div>

          <MotionStaggerGrid
            key={`nursing-${activeTab}-${nursingFilter}-${query}`}
            staggerInterval={0.045}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {nursingCare.map(renderCard)}
          </MotionStaggerGrid>
        </MotionSection>
      )}

      {/* Comprehensive Panchakarma 3-Stage Guide Banner (shown in Overview or Panchakarma Sub-View) */}
      {(pkWellness.length > 0 || pkSpecial.length > 0) && (
        <MotionSection delayIndex={2} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-emerald-600 text-white shadow-sm shadow-amber-500/20 shrink-0">
                <BookOpen className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  03. Panchakarma Clinical Guide &amp; Associated Wellness Benefits
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  How each classical home therapy balances Vata, Pitta, and Kapha across three structured stages
                </p>
              </div>
            </div>
            {activeTab !== 'panchakarma' && (
              <button
                type="button"
                onClick={() => setActiveTab('panchakarma')}
                className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
              >
                Open Panchakarma Wellness Guide →
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/60 to-white dark:from-amber-950/25 dark:to-slate-900 p-4 space-y-1">
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400">Stage 1 · Purvakarma</span>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Dosha &amp; Thermal Priming</div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Gentle oil temperature calibration (39–42 °C), Prakriti assessment, and skin preparation to support comfortable relaxation.
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/60 to-white dark:from-emerald-950/25 dark:to-slate-900 p-4 space-y-1">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Stage 2 · Pradhankarma</span>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Targeted Classical Therapy</div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Synchronized Abhyanga, Shirodhara calm stream, Basti oil pooling, or BAMS-guided Nasya and herbal bolus (Kizhi).
              </p>
            </div>
            <div className="rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-gradient-to-br from-teal-50/60 to-white dark:from-teal-950/25 dark:to-slate-900 p-4 space-y-1">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-400">Stage 3 · Paschatkarma</span>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Rest &amp; Wellness Integration</div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Warm herbal wipe-down, unhurried rest without cold drafts, and light meal guidance for comfort after your session.
              </p>
            </div>
          </div>
        </MotionSection>
      )}

      {/* 3A. Panchakarma Wellness Therapies */}
      {pkWellness.length > 0 && (
        <MotionSection delayIndex={3} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/20 shrink-0">
              <Leaf className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                03A. Panchakarma Therapies for Daily Wellness
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supportive relaxation, evening calm, gentle stiffness easing, and traditional Ayurvedic home care (non-emergency wellness support)
              </p>
            </div>
          </div>
          <MotionStaggerGrid
            key={`pk-wellness-${activeTab}-${pkFilter}-${query}`}
            staggerInterval={0.045}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {pkWellness.map(renderCard)}
          </MotionStaggerGrid>
        </MotionSection>
      )}

      {/* 3B. Special Panchakarma Therapies Recommended by Ayurveda Doctor */}
      {pkSpecial.length > 0 && (
        <MotionSection delayIndex={3} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/20 shrink-0">
                <Stethoscope className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  03B. Special Therapies Recommended by Ayurveda Doctor
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clinical Panchakarma procedures supervised by BAMS / MD (Ayurveda) physicians
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onConsultAyurvedaDoctor(ayurvedaDoctorId)}
              className="grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-semibold text-white hover:from-amber-400 hover:to-orange-400 whitespace-nowrap min-h-[40px] shadow-xs"
            >
              <Video className="w-4 h-4" />
              Video Consult Ayurveda Doctor
            </button>
          </div>
          <MotionStaggerGrid
            key={`pk-special-${activeTab}-${pkFilter}-${query}`}
            staggerInterval={0.045}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {pkSpecial.map(renderCard)}
          </MotionStaggerGrid>
        </MotionSection>
      )}

      {/* 4. Types of Physiotherapists Required (Speech & Specialized Rehab) */}
      {physioTypes.length > 0 && (
        <MotionSection delayIndex={4} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-sm shadow-blue-500/20 shrink-0">
              <Activity className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                04. Types of Physiotherapists Required (Speech, Neuro, Ortho &amp; More)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose the exact physiotherapy specialty needed — from Speech &amp; Swallowing therapy to Neuro, Orthopedic, Cardio-Pulmonary, Pediatric, and Geriatric rehab
              </p>
            </div>
          </div>
          <MotionStaggerGrid
            key={`physio-${activeTab}-${query}`}
            staggerInterval={0.045}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {physioTypes.map(renderCard)}
          </MotionStaggerGrid>
        </MotionSection>
      )}

      {/* 5. Psychology Therapies (CBT, Sleep CBT-I, Illness Recovery & Caregiver Support) */}
      {psychTherapies.length > 0 && (
        <MotionSection delayIndex={4} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-500/20 shrink-0">
                <Brain className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  05. Psychology Therapies (CBT, Sleep Recovery &amp; Counseling)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Confidential 50-minute sessions with RCI-licensed clinical &amp; counseling psychologists at home or via encrypted video consult
                </p>
              </div>
            </div>
            {activeTab !== 'psychology-therapies' && (
              <button
                type="button"
                onClick={() => setActiveTab('psychology-therapies')}
                className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap"
              >
                Filter Psychology Therapies →
              </button>
            )}
          </div>
          <MotionStaggerGrid
            key={`psych-${activeTab}-${psychFilter}-${query}`}
            staggerInterval={0.045}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            {psychTherapies.map(renderCard)}
          </MotionStaggerGrid>
        </MotionSection>
      )}

      <AnimatePresence mode="wait">
        {isLoading && items.length === 0 ? (
          <motion.div
            key="facilities-catalog-skeleton"
            variants={SKELETON_EXIT_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <ServiceCatalogGridSkeleton count={6} label="Loading care facilities & packages…" />
          </motion.div>
        ) : (
          filteredItems.length === 0 && (
            <MotionCard
              key="facilities-empty"
              delayIndex={1}
              className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-10 text-center space-y-2"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No matching facilities found for your current filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveTab('all');
                  setBloodFilter('all');
                  setNursingFilter('all');
                  setPkFilter('all');
                  setPsychFilter('all');
                }}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                Reset Facility Filter
              </button>
            </MotionCard>
          )
        )}
      </AnimatePresence>
    </div>
  );
};
