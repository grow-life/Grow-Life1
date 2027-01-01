import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Headphones,
  HeartPulse,
  Pill,
  Search,
  Sparkles,
  Star,
  Video,
  X,
} from 'lucide-react';
import type {
  MedicationIntakeLog,
  MedicationPlan,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  UserProfile,
} from '../../types/grow-life.ts';
import { triggerHapticTap } from '../../utils/haptics.ts';
import {
  SERVICE_ICONS,
  SERVICE_ICON_BADGES,
  formatShortClinicianName,
  resolveCareServiceImage,
} from './overviewConstants.tsx';

interface SymptomQuickChip {
  id: string;
  label: string;
  query: string;
  preferredServiceId: ServiceCategoryId;
}

interface SymptomIntentRule {
  serviceId: ServiceCategoryId;
  reasonLabel: string;
  keywords: string[];
}

const SYMPTOM_INTENT_RULES: SymptomIntentRule[] = [
  {
    serviceId: 'dental-health',
    reasonLabel: 'Dental & Oral Care',
    keywords: [
      'tooth',
      'toothache',
      'teeth',
      'dental',
      'dentist',
      'cavity',
      'cavities',
      'gum',
      'gums',
      'bleeding gum',
      'molar',
      'wisdom',
      'jaw pain',
      'root canal',
      'braces',
      'scaling',
      'mouth ulcer',
      'bad breath',
      'bds',
      'mds',
    ],
  },
  {
    serviceId: 'psychology-therapy',
    reasonLabel: 'Mental Health & Psychology',
    keywords: [
      'mental',
      'mental health',
      'stress',
      'anxiety',
      'anxious',
      'depression',
      'depressed',
      'sad',
      'sadness',
      'panic',
      'overthinking',
      'insomnia',
      'cant sleep',
      'sleep',
      'lonely',
      'grief',
      'burnout',
      'trauma',
      'ocd',
      'phobia',
      'counseling',
      'counselling',
      'therapy',
      'therapist',
      'psychologist',
      'mood',
      'anger',
      'worry',
    ],
  },
  {
    serviceId: 'ambulance-service',
    reasonLabel: '24×7 Ambulance & Emergency Dispatch',
    keywords: [
      'ambulance',
      'emergency',
      'accident',
      'chest pain',
      'heart attack',
      'stroke',
      'unconscious',
      'fainting',
      'fainted',
      'breathing',
      'shortness of breath',
      'breathless',
      'icu',
      'oxygen',
      'stretcher',
      'hospital transfer',
      'trauma',
      'bleeding',
      'seizure',
      'emt',
      '108',
    ],
  },
  {
    serviceId: 'doctor-visit',
    reasonLabel: 'Doctor Home Consultation',
    keywords: [
      'fever',
      'cold',
      'cough',
      'sore throat',
      'throat',
      'flu',
      'viral',
      'headache',
      'migraine',
      'infection',
      'rash',
      'allergy',
      'stomach',
      'abdominal',
      'vomiting',
      'nausea',
      'diarrhea',
      'loose motion',
      'acidity',
      'bp',
      'blood pressure',
      'diabetes',
      'sugar',
      'child',
      'baby',
      'pediatric',
      'period',
      'pregnancy',
      'gyne',
      'doctor',
      'mbbs',
      'checkup',
    ],
  },
  {
    serviceId: 'nursing-care',
    reasonLabel: 'Home Nursing & Recovery',
    keywords: [
      'nurse',
      'nursing',
      'iv',
      'drip',
      'saline',
      'injection',
      'dressing',
      'wound',
      'bandage',
      'catheter',
      'stitches',
      'suture',
      'bedridden',
      'elder care',
      'post surgery',
      'icu home',
      'nebulizer',
      'vitals',
    ],
  },
  {
    serviceId: 'physiotherapy',
    reasonLabel: 'Physiotherapy & Mobility Rehab',
    keywords: [
      'physio',
      'physiotherapy',
      'back pain',
      'lower back',
      'knee',
      'neck pain',
      'shoulder',
      'frozen shoulder',
      'joint',
      'arthritis',
      'sciatica',
      'slip disc',
      'fracture',
      'sprain',
      'stiff',
      'paralysis',
      'stroke rehab',
      'muscle pain',
      'cramp',
      'walk',
      'speech therapy',
    ],
  },
  {
    serviceId: 'lab-test',
    reasonLabel: 'Doorstep Lab Diagnostics',
    keywords: [
      'lab',
      'blood',
      'blood test',
      'cbc',
      'thyroid',
      'tsh',
      'hba1c',
      'vitamin',
      'vitamin d',
      'b12',
      'cholesterol',
      'lipid',
      'liver',
      'lft',
      'kidney',
      'kft',
      'urine',
      'dengue',
      'malaria',
      'typhoid',
      'crp',
      'fasting',
      'sample',
    ],
  },
  {
    serviceId: 'panchakarma',
    reasonLabel: 'Panchakarma & Holistic Ayurveda',
    keywords: [
      'ayurveda',
      'panchakarma',
      'detox',
      'shirodhara',
      'abhyanga',
      'basti',
      'dosha',
      'digestion',
      'bloating',
      'constipation',
      'massage',
      'fatigue',
      'sinus',
      'nasya',
      'holistic',
      'herbal',
      'vaidya',
    ],
  },
];

const SYMPTOM_CHIPS: SymptomQuickChip[] = [
  {
    id: 'fever',
    label: 'Fever & Cold',
    query: 'fever cold cough',
    preferredServiceId: 'doctor-visit',
  },
  {
    id: 'dental',
    label: 'Toothache & Dental',
    query: 'toothache dental gum cavity',
    preferredServiceId: 'dental-health',
  },
  {
    id: 'mind',
    label: 'Mental Health & Stress',
    query: 'mental health stress anxiety depression',
    preferredServiceId: 'psychology-therapy',
  },
  {
    id: 'ambulance',
    label: '24×7 Ambulance',
    query: 'ambulance emergency chest pain oxygen',
    preferredServiceId: 'ambulance-service',
  },
  {
    id: 'pain',
    label: 'Back / Joint Pain',
    query: 'back knee joint physio',
    preferredServiceId: 'physiotherapy',
  },
  {
    id: 'blood',
    label: 'Blood Check',
    query: 'blood test lab thyroid',
    preferredServiceId: 'lab-test',
  },
  {
    id: 'nurse',
    label: 'Nurse & IV',
    query: 'nursing iv dressing injection',
    preferredServiceId: 'nursing-care',
  },
  {
    id: 'ayurveda',
    label: 'Ayurveda & Calm',
    query: 'ayurveda panchakarma detox',
    preferredServiceId: 'panchakarma',
  },
];

interface CareCommandHubProps {
  currentUser: UserProfile | null;
  services: ServiceOffering[];
  staffList: StaffMember[];
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  emergencyContactsCount: number;
  onBookService: (serviceId: ServiceCategoryId) => void;
  onOpenVideoConsult: (staffId?: string) => void;
  onOpenMedications?: () => void;
  onOpenSupport?: () => void;
  onOpenMedicalId: () => void;
}

function findNextScheduledDose(
  medications: MedicationPlan[],
): { medicineName: string; dosage: string; timeLabel: string } | null {
  const active = medications.filter((m) => m.active && m.reminderTimes.length > 0);
  if (active.length === 0) return null;
  const now = new Date();
  const curMinutes = now.getHours() * 60 + now.getMinutes();

  let bestUpcoming: { medicineName: string; dosage: string; timeLabel: string; delta: number } | null =
    null;

  for (const med of active) {
    for (const rawTime of med.reminderTimes) {
      const [hStr, mStr] = rawTime.split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      if (Number.isNaN(h) || Number.isNaN(m)) continue;
      const slotMinutes = h * 60 + m;
      const delta = slotMinutes >= curMinutes ? slotMinutes - curMinutes : 1440 - curMinutes + slotMinutes;
      if (!bestUpcoming || delta < bestUpcoming.delta) {
        bestUpcoming = {
          medicineName: med.medicineName,
          dosage: med.dosage,
          timeLabel: rawTime,
          delta,
        };
      }
    }
  }

  return bestUpcoming
    ? {
        medicineName: bestUpcoming.medicineName,
        dosage: bestUpcoming.dosage,
        timeLabel: bestUpcoming.timeLabel,
      }
    : null;
}

export const CareCommandHub: React.FC<CareCommandHubProps> = React.memo(({
  currentUser,
  services,
  staffList,
  medications,
  medicationLogs,
  emergencyContactsCount,
  onBookService,
  onOpenVideoConsult,
  onOpenMedications,
  onOpenSupport,
  onOpenMedicalId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChipId, setSelectedChipId] = useState<string | null>(null);
  const [thumbFailed, setThumbFailed] = useState<Record<string, boolean>>({});

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const activeChip = SYMPTOM_CHIPS.find((c) => c.id === selectedChipId) || null;
  const hasSearchOrChip = normalizedQuery.length > 0 || activeChip !== null;
  const effectiveQueryText = normalizedQuery || activeChip?.query || '';

  const symptomScores = useMemo(() => {
    const scoreByService = new Map<ServiceCategoryId, { score: number; reasonLabel: string }>();
    if (!hasSearchOrChip) return scoreByService;
    if (activeChip) {
      const rule = SYMPTOM_INTENT_RULES.find((r) => r.serviceId === activeChip.preferredServiceId);
      scoreByService.set(activeChip.preferredServiceId, {
        score: 100,
        reasonLabel: rule?.reasonLabel || activeChip.label,
      });
    }
    const tokens = effectiveQueryText.split(/\s+/).filter(Boolean);
    for (const rule of SYMPTOM_INTENT_RULES) {
      let ruleScore = scoreByService.get(rule.serviceId)?.score || 0;
      for (const kw of rule.keywords) {
        if (effectiveQueryText.includes(kw)) {
          ruleScore += kw.includes(' ') ? 25 : 14;
        } else if (tokens.some((tok) => tok.length >= 3 && kw.startsWith(tok))) {
          ruleScore += 8;
        }
      }
      if (ruleScore > 0) {
        scoreByService.set(rule.serviceId, {
          score: ruleScore,
          reasonLabel: rule.reasonLabel,
        });
      }
    }
    return scoreByService;
  }, [hasSearchOrChip, activeChip, effectiveQueryText]);

  const matchedServices = useMemo(() => {
    if (!hasSearchOrChip) return [];
    const tokens = effectiveQueryText.split(/\s+/).filter(Boolean);
    const ranked = services
      .map((svc) => {
        const intentHit = symptomScores.get(svc.id);
        const haystack = `${svc.name} ${svc.shortName} ${svc.tagline} ${svc.includes.join(' ')}`.toLowerCase();
        const textScore = tokens.reduce(
          (acc, tok) => (haystack.includes(tok) ? acc + (tok.length >= 4 ? 10 : 5) : acc),
          0,
        );
        const totalScore = (intentHit?.score || 0) + textScore;
        return {
          svc,
          totalScore,
          reasonLabel: intentHit?.reasonLabel || svc.shortName,
        };
      })
      .filter((entry) => entry.totalScore > 0)
      .sort((a, b) => b.totalScore - a.totalScore);

    if (ranked.length > 0) {
      return ranked.slice(0, 4);
    }
    if (activeChip) {
      const fallback = services.find((s) => s.id === activeChip.preferredServiceId);
      return fallback ? [{ svc: fallback, totalScore: 50, reasonLabel: activeChip.label }] : [];
    }
    return [];
  }, [hasSearchOrChip, effectiveQueryText, services, symptomScores, activeChip]);

  const matchedClinicians = useMemo(() => {
    if (!hasSearchOrChip) return [];
    const tokens = effectiveQueryText.split(/\s+/).filter(Boolean);
    const topMatchedServiceIds = new Set(matchedServices.map((m) => m.svc.id));
    return staffList
      .filter((member) => member.verificationStatus === 'verified')
      .map((member) => {
        let score = 0;
        if (activeChip && member.serviceIds.includes(activeChip.preferredServiceId)) score += 30;
        for (const sid of member.serviceIds) {
          if (topMatchedServiceIds.has(sid)) {
            score += symptomScores.get(sid)?.score ? 20 : 12;
          }
        }
        const haystack = `${member.name} ${member.roleTitle} ${member.discipline} ${member.specializations.join(' ')}`.toLowerCase();
        for (const tok of tokens) {
          if (haystack.includes(tok)) score += 10;
        }
        return { member, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => item.member);
  }, [hasSearchOrChip, effectiveQueryText, matchedServices, staffList, activeChip, symptomScores]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const activeMedsCount = medications.filter((m) => m.active).length;
  const loggedTodayCount = medicationLogs.filter(
    (l) => l.status === 'taken' && l.takenAt.slice(0, 10) === todayKey,
  ).length;
  const nextDose = useMemo(() => findNextScheduledDose(medications), [medications]);

  return (
    <section
      data-testid="care-command-hub"
      aria-label="Quick care search and daily care pulse"
      className="space-y-3"
    >
      {/* Modern 2026 Smart Symptom & Care Finder */}
      <div className="grow-life-bento-card rounded-3xl border p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/85 px-3.5 py-2 focus-within:border-emerald-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-500/12 dark:focus-within:border-emerald-500 dark:focus-within:bg-slate-900 transition-[border-color,background-color,box-shadow] duration-150">
          <Search
            className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (e.target.value.trim()) setSelectedChipId(null);
            }}
            placeholder="Describe any symptom (toothache, anxiety, fever, back pain, ambulance, blood test)…"
            aria-label="Search symptoms, dental, mental health, ambulance, doctors, lab tests, or physiotherapy"
            data-testid="care-finder-input"
            className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none min-h-[36px]"
          />
          {hasSearchOrChip && (
            <button
              type="button"
              onClick={() => {
                triggerHapticTap('light');
                setSearchQuery('');
                setSelectedChipId(null);
              }}
              aria-label="Clear care search"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Horizontal Quick Triage Intents */}
        <div
          role="group"
          aria-label="Quick symptom and care filters"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
        >
          {SYMPTOM_CHIPS.map((chip) => {
            const active = selectedChipId === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHapticTap('light');
                  setSelectedChipId((cur) => (cur === chip.id ? null : chip.id));
                  setSearchQuery('');
                }}
                className={`rounded-xl px-3.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 min-h-[36px] transition-[transform,background-color,color] duration-150 grow-life-press ${
                  active
                    ? 'bg-gradient-to-r from-emerald-700 to-teal-600 text-white shadow-xs'
                    : 'bg-[#EEF4F0] dark:bg-slate-800/85 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 hover:text-emerald-900 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Live Filtered Matches */}
        {hasSearchOrChip && (
          <div
            data-testid="care-finder-results"
            className="border-t border-[#EDF2EE] dark:border-slate-800 pt-3 space-y-2.5"
          >
            {matchedServices.length === 0 && matchedClinicians.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>No exact match yet — connect directly with a Doctor on Duty.</span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticTap('medium');
                    onBookService('doctor-visit');
                  }}
                  className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white min-h-[38px]"
                >
                  Book Doctor Visit
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {matchedServices[0] && (
                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    Matched symptom → {matchedServices[0].reasonLabel}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {matchedServices.map(({ svc, reasonLabel }) => (
                  <button
                    key={`finder-svc-${svc.id}`}
                    type="button"
                    onClick={() => {
                      triggerHapticTap('medium');
                      onBookService(svc.id);
                    }}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/75 px-3.5 py-2.5 text-left hover:border-emerald-500/70 transition-colors min-h-[58px] grow-life-service-card"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="relative h-10 w-10 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-700 shrink-0 ring-1 ring-black/5 dark:ring-white/10">
                        {!thumbFailed[svc.id] ? (
                          <img
                            src={resolveCareServiceImage(svc)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setThumbFailed((prev) => ({ ...prev, [svc.id]: true }))
                            }
                            className="h-full w-full object-cover grow-life-media-zoom"
                          />
                        ) : (
                          <span
                            className={`flex h-full w-full items-center justify-center ${SERVICE_ICON_BADGES[svc.id]}`}
                          >
                            {SERVICE_ICONS[svc.id]}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {svc.name}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                          {reasonLabel} · ₹{svc.standardPriceInr}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white shrink-0">
                      Book
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}

                {matchedClinicians.map((doc) => (
                  <div
                    key={`finder-doc-${doc.id}`}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800/75 px-3.5 py-2.5 min-h-[56px]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {formatShortClinicianName(doc.name)}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate flex items-center gap-1">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" />
                        <span className="font-mono tabular-nums">{doc.rating.toFixed(1)}</span>
                        <span>· {doc.presentAvailabilityLabel}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {doc.isDoctor && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHapticTap('medium');
                            onOpenVideoConsult(doc.id);
                          }}
                          aria-label={`Video call ${doc.name}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 min-h-[36px]"
                        >
                          <Video className="w-3 h-3" />
                          Video
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          triggerHapticTap('medium');
                          onBookService(doc.serviceIds[0] || 'doctor-visit');
                        }}
                        className="rounded-xl bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white min-h-[36px]"
                      >
                        Visit
                      </button>
                    </div>
                  </div>
                ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2026 Today's Care Pulse Bento Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {/* Bento 1: Next Dose & Med Tracker */}
        <button
          type="button"
          data-testid="bento-next-dose-card"
          onClick={() => {
            triggerHapticTap('light');
            onOpenMedications?.();
          }}
          className="grow-life-bento-card grow-life-card-lift grow-life-press rounded-2xl border bg-gradient-to-br from-white via-white to-teal-50/65 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/35 p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 min-h-[80px] hover:border-teal-500/60"
        >
          <div className="min-w-0 space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
              <Pill className="w-3.5 h-3.5 shrink-0" />
              Today&apos;s Meds
            </span>
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {nextDose
                ? `${nextDose.medicineName} · ${nextDose.timeLabel}`
                : activeMedsCount > 0
                  ? `${loggedTodayCount}/${activeMedsCount} Doses Logged`
                  : 'Add Daily Medicines'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 truncate">
              {nextDose
                ? `${nextDose.dosage} · ${loggedTodayCount} logged today`
                : 'Smart dose alerts & photo logs'}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-100/80 dark:from-teal-950/70 dark:to-emerald-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60 shrink-0 shadow-xs">
            <Clock className="w-4 h-4" />
          </span>
        </button>

        {/* Bento 2: Emergency SOS Medical ID */}
        <button
          type="button"
          data-testid="bento-emergency-id-card"
          onClick={() => {
            triggerHapticTap('medium');
            onOpenMedicalId();
          }}
          className="grow-life-bento-card grow-life-card-lift grow-life-press rounded-2xl border bg-gradient-to-br from-white via-white to-rose-50/65 dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/30 p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 min-h-[80px] hover:border-rose-400/70"
        >
          <div className="min-w-0 space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              <HeartPulse className="w-3.5 h-3.5 shrink-0" />
              SOS &amp; Medical ID
            </span>
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {currentUser?.growLifeUserId ? `ID ${currentUser.growLifeUserId}` : '1-Tap Emergency Card'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate tabular-nums">
              108 Ambulance · {emergencyContactsCount} Contacts Ready
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-50 to-orange-100/70 dark:from-rose-950/70 dark:to-red-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </span>
        </button>

        {/* Bento 3: Instant Video / Concierge Support */}
        <button
          type="button"
          data-testid="bento-instant-video-card"
          onClick={() => {
            triggerHapticTap('light');
            if (onOpenSupport && staffList.length === 0) {
              onOpenSupport();
            } else {
              onOpenVideoConsult();
            }
          }}
          className="grow-life-bento-card grow-life-card-lift grow-life-press rounded-2xl border bg-gradient-to-br from-white via-white to-indigo-50/65 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/35 p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 min-h-[80px] hover:border-indigo-400/70"
        >
          <div className="min-w-0 space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
              <Video className="w-3.5 h-3.5 shrink-0" />
              Instant Doctor Call
            </span>
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
              ₹12–₹25/min Live Video
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
              Registered doctors · No clinic wait
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-sky-100/70 dark:from-indigo-950/70 dark:to-sky-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 shrink-0 shadow-xs">
            <Headphones className="w-4 h-4" />
          </span>
        </button>
      </div>
    </section>
  );
});
