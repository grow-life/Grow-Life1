import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  SHARED_CARD_EXPAND_SPRING,
  computeSharedCardOffset,
  consumeCardOrigin,
  type SharedCardOffset,
} from '../utils/sharedCardOrigin.ts';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Droplets,
  Flame,
  Footprints,
  Heart,
  HeartHandshake,
  Moon,
  Pill,
  Plus,
  Quote,
  RefreshCw,
  Share2,
  Sparkles,
  Sun,
  Target,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import { GoalConfettiBurst } from './GoalConfettiBurst.tsx';
import { RegionalChantPlayerWidget } from './RegionalChantPlayerWidget.tsx';
import {
  DailyFreshFloatingWordsPanel,
  RotatingHighlightWord,
  StaggeredWordsText,
} from './AnimatedWords.tsx';
import { LocationWeatherAqiWidget } from './LocationWeatherAqiWidget.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  REGION_PROFILES,
  SPIRITUAL_REGION_CHANGE_EVENT,
  getDailyRegionalQuote,
  inferRegionFromContext,
  loadUserRegionPreference,
  playGentlePrayerChime,
  saveUserRegionPreference,
  type SpiritualRegionId,
} from '../data/spiritualEmotionalStories.ts';
import type {
  MedicationIntakeLog,
  MedicationPlan,
  ServiceCategoryId,
  StaffMember,
  UserProfile,
  WellnessGoal,
} from '../types/grow-life.ts';

type MoodChoice = 'energized' | 'calm' | 'tired' | 'recovering';

interface DailyHabitSnapshot {
  dateKey: string;
  completedIds: string[];
  mood: MoodChoice | null;
  dailyNote: string;
  streakDays: number;
  lastActiveDateKey: string | null;
  viewedStoryIds: string[];
  likedStoryIds: string[];
  prayerOfferedDateKey: string | null;
  prayerAmenCount: number;
  savedQuoteIds: string[];
}

interface CareStoryItem {
  id: string;
  ringTitle: string;
  subtitle: string;
  headline: string;
  body: string;
  imageUrl: string;
  gradientFallback: string;
  tag: string;
  ctaLabel: string;
  ctaAction: () => void;
}

interface InstagramCareHomeHeaderProps {
  currentUser: UserProfile | null;
  staffList?: StaffMember[];
  medications?: MedicationPlan[];
  medicationLogs?: MedicationIntakeLog[];
  wellnessGoals?: WellnessGoal[];
  reviewReelsCount?: number;
  onBookService: (serviceId: ServiceCategoryId) => void;
  onOpenVideoConsult: (staffId?: string) => void;
  onOpenReviewReels: () => void;
  onOpenWellnessGoals?: () => void;
  onOpenMedications?: () => void;
  onQuickIncrementGoal?: (goalId: string) => Promise<void>;
  selectedRegion?: SpiritualRegionId;
  onSelectRegion?: (region: SpiritualRegionId) => void;
  onOpenRegionalStories?: () => void;
  compactHome?: boolean;
}

const DAILY_MICRO_HABITS = [
  { id: 'hydrate', label: '2.5L Water', icon: Droplets },
  { id: 'walk', label: '15m Mobility', icon: Footprints },
  { id: 'breathe', label: 'Calm Breath', icon: Wind },
  { id: 'sleep', label: 'Rest Routine', icon: Moon },
] as const;

const MOOD_OPTIONS: Array<{
  id: MoodChoice;
  label: string;
  tip: string;
  surfaceClass: string;
  pillGradient: string;
  ringColor: string;
  haloGradient: string;
  kickerColor: string;
}> = [
  {
    id: 'energized',
    label: 'Energized',
    tip: 'Bright momentum today — channel it into your walking goal and stay well hydrated.',
    surfaceClass:
      'from-white via-emerald-50/70 to-amber-50/55 dark:from-slate-900 dark:via-emerald-950/35 dark:to-amber-950/25',
    pillGradient: 'from-emerald-500 via-teal-500 to-lime-500',
    ringColor: '#10B981',
    haloGradient: 'from-emerald-400 via-teal-400 to-amber-400',
    kickerColor: 'text-emerald-700 dark:text-emerald-400',
  },
  {
    id: 'calm',
    label: 'Calm & Steady',
    tip: 'Peaceful rhythm today — keep medicines on time and enjoy a calm unhurried evening.',
    surfaceClass:
      'from-white via-violet-50/65 to-sky-50/60 dark:from-slate-900 dark:via-violet-950/35 dark:to-sky-950/30',
    pillGradient: 'from-violet-600 via-indigo-500 to-sky-500',
    ringColor: '#8B5CF6',
    haloGradient: 'from-violet-400 via-indigo-400 to-sky-400',
    kickerColor: 'text-violet-700 dark:text-violet-400',
  },
  {
    id: 'tired',
    label: 'Need Rest',
    tip: 'Listen to your body gently — pause for a 1-minute breath halo or rest with warm tea.',
    surfaceClass:
      'from-white via-amber-50/70 to-rose-50/55 dark:from-slate-900 dark:via-amber-950/30 dark:to-rose-950/25',
    pillGradient: 'from-amber-500 via-orange-500 to-rose-500',
    ringColor: '#F59E0B',
    haloGradient: 'from-amber-400 via-orange-400 to-rose-400',
    kickerColor: 'text-amber-700 dark:text-amber-400',
  },
  {
    id: 'recovering',
    label: 'Recovering',
    tip: 'Every small milestone counts — you are cared for, and your doctor is a tap away.',
    surfaceClass:
      'from-white via-rose-50/65 to-teal-50/50 dark:from-slate-900 dark:via-rose-950/30 dark:to-teal-950/25',
    pillGradient: 'from-rose-500 via-pink-500 to-teal-500',
    ringColor: '#F43F5E',
    haloGradient: 'from-rose-400 via-pink-400 to-teal-400',
    kickerColor: 'text-rose-700 dark:text-rose-400',
  },
];

const DAILY_AFFIRMATION_PROMPTS = [
  'Resting today helps my body heal stronger',
  'Grateful for gentle care at home',
  'One calm breath and one steady step at a time',
];

const BREATH_CYCLE: Array<{ label: string; seconds: number; scale: number; cue: string }> = [
  { label: 'Breathe in slowly', seconds: 4, scale: 1.24, cue: 'Fill your lungs gently through your nose' },
  { label: 'Hold softly', seconds: 4, scale: 1.18, cue: 'Let your shoulders drop and relax' },
  { label: 'Exhale completely', seconds: 6, scale: 0.88, cue: 'Release tension out with a long sigh' },
];

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getStorageKey(userId?: string): string {
  return `grow_life_daily_habit_v1_${userId || 'guest'}`;
}

function loadHabitSnapshot(userId?: string): DailyHabitSnapshot {
  const today = getTodayDateKey();
  const yesterday = getYesterdayDateKey();
  const fallback: DailyHabitSnapshot = {
    dateKey: today,
    completedIds: [],
    mood: null,
    dailyNote: '',
    streakDays: 1,
    lastActiveDateKey: null,
    viewedStoryIds: [],
    likedStoryIds: [],
    prayerOfferedDateKey: null,
    prayerAmenCount: 0,
    savedQuoteIds: [],
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DailyHabitSnapshot>;
    const sameDay = parsed.dateKey === today;
    const streakStillValid =
      parsed.lastActiveDateKey === today || parsed.lastActiveDateKey === yesterday;
    return {
      dateKey: today,
      completedIds: sameDay && Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      mood: sameDay && parsed.mood ? parsed.mood : null,
      dailyNote: sameDay && typeof parsed.dailyNote === 'string' ? parsed.dailyNote : '',
      streakDays:
        typeof parsed.streakDays === 'number' && parsed.streakDays >= 1
          ? streakStillValid
            ? parsed.streakDays
            : 1
          : 1,
      lastActiveDateKey: parsed.lastActiveDateKey || null,
      viewedStoryIds: Array.isArray(parsed.viewedStoryIds) ? parsed.viewedStoryIds : [],
      likedStoryIds: Array.isArray(parsed.likedStoryIds) ? parsed.likedStoryIds : [],
      prayerOfferedDateKey:
        typeof parsed.prayerOfferedDateKey === 'string' ? parsed.prayerOfferedDateKey : null,
      prayerAmenCount:
        typeof parsed.prayerAmenCount === 'number' && parsed.prayerAmenCount >= 0
          ? parsed.prayerAmenCount
          : 0,
      savedQuoteIds: Array.isArray(parsed.savedQuoteIds) ? parsed.savedQuoteIds : [],
    };
  } catch {
    return fallback;
  }
}

export const InstagramCareHomeHeader: React.FC<InstagramCareHomeHeaderProps> = ({
  currentUser,
  staffList = [],
  medications = [],
  medicationLogs = [],
  wellnessGoals = [],
  reviewReelsCount = 0,
  onBookService,
  onOpenVideoConsult,
  onOpenReviewReels,
  onOpenWellnessGoals,
  onOpenMedications,
  onQuickIncrementGoal,
  selectedRegion: controlledRegion,
  onSelectRegion,
  onOpenRegionalStories,
  compactHome = false,
}) => {
  const { language } = useLanguage();
  const prefersReducedMotion = useReducedMotion();
  const inferredRegion = useMemo(
    () => inferRegionFromContext(currentUser?.address, language),
    [currentUser?.address, language],
  );
  const [localRegion, setLocalRegion] = useState<SpiritualRegionId>(
    () => loadUserRegionPreference(currentUser?.id) || inferredRegion.region,
  );
  const [hasExplicitRegion, setHasExplicitRegion] = useState<boolean>(() =>
    Boolean(loadUserRegionPreference(currentUser?.id)),
  );
  const [blessingSharedNote, setBlessingSharedNote] = useState(false);
  const [quoteCycleOffset, setQuoteCycleOffset] = useState(0);
  const [quoteSharedFeedback, setQuoteSharedFeedback] = useState(false);
  const [intentionAppliedId, setIntentionAppliedId] = useState<string | null>(null);

  const activeRegion = controlledRegion || localRegion;
  const activeRegionProfile = REGION_PROFILES[activeRegion];
  const dailyQuoteInfo = useMemo(
    () => getDailyRegionalQuote(activeRegion, quoteCycleOffset),
    [activeRegion, quoteCycleOffset],
  );
  const dailyQuote = dailyQuoteInfo.quote;

  const [habitState, setHabitState] = useState<DailyHabitSnapshot>(() =>
    loadHabitSnapshot(currentUser?.id),
  );
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [storyLaunchOrigin, setStoryLaunchOrigin] = useState<SharedCardOffset | null>(null);
  const [storyImgFailed, setStoryImgFailed] = useState<Record<string, boolean>>({});
  const [goalBusyId, setGoalBusyId] = useState<string | null>(null);
  const [homeConfettiSeq, setHomeConfettiSeq] = useState(0);
  const [homeConfettiActive, setHomeConfettiActive] = useState(false);

  // Interactive Calm Breath Sanctuary state
  const [breathOpen, setBreathOpen] = useState(false);
  const [breathStepIdx, setBreathStepIdx] = useState(0);
  const [breathRemaining, setBreathRemaining] = useState(BREATH_CYCLE[0].seconds);
  const [breathCyclesDone, setBreathCyclesDone] = useState(0);

  // Personal daily care note editor state
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSavedToast, setNoteSavedToast] = useState(false);
  const [ritualDetailsExpanded, setRitualDetailsExpanded] = useState(!compactHome);

  useEffect(() => {
    const snap = loadHabitSnapshot(currentUser?.id);
    setHabitState(snap);
    setNoteDraft(snap.dailyNote);
    const saved = loadUserRegionPreference(currentUser?.id);
    if (saved) {
      setLocalRegion(saved);
      setHasExplicitRegion(true);
    } else {
      setHasExplicitRegion(false);
      setLocalRegion(inferredRegion.region);
    }
  }, [currentUser?.id, inferredRegion.region]);

  useEffect(() => {
    if (!hasExplicitRegion && !controlledRegion) {
      setLocalRegion(inferredRegion.region);
    }
  }, [controlledRegion, hasExplicitRegion, inferredRegion.region]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleRegionSync = (ev: Event) => {
      const customEv = ev as CustomEvent<{ region?: SpiritualRegionId }>;
      const next = customEv.detail?.region;
      if (next && next in REGION_PROFILES) {
        setLocalRegion(next);
        setHasExplicitRegion(true);
      }
    };
    window.addEventListener(SPIRITUAL_REGION_CHANGE_EVENT, handleRegionSync);
    return () => window.removeEventListener(SPIRITUAL_REGION_CHANGE_EVENT, handleRegionSync);
  }, []);

  useEffect(() => {
    if (!breathOpen) return;
    const timer = window.setInterval(() => {
      setBreathRemaining((prev) => {
        if (prev > 1) return prev - 1;
        setBreathStepIdx((curStep) => {
          const nextStep = (curStep + 1) % BREATH_CYCLE.length;
          if (nextStep === 0) {
            setBreathCyclesDone((c) => c + 1);
          }
          setBreathRemaining(BREATH_CYCLE[nextStep].seconds);
          return nextStep;
        });
        return 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [breathOpen]);

  const persistHabit = (updater: (prev: DailyHabitSnapshot) => DailyHabitSnapshot) => {
    setHabitState((prev) => {
      const next = updater(prev);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getStorageKey(currentUser?.id), JSON.stringify(next));
        } catch {
          // Ignore storage quota failures
        }
      }
      return next;
    });
  };

  const today = getTodayDateKey();
  const topDoctor =
    staffList.find((s) => s.verificationStatus === 'verified' && s.isDoctor) || staffList[0];
  const ayurvedaDoctor = staffList.find(
    (s) => s.verificationStatus === 'verified' && s.discipline === 'ayurveda',
  );

  const activeMedsCount = medications.filter((m) => m.active).length;
  const takenTodayCount = medicationLogs.filter(
    (l) => l.status === 'taken' && l.takenAt.slice(0, 10) === today,
  ).length;
  const featuredGoal =
    wellnessGoals.find((g) => g.status !== 'completed') || wellnessGoals[0] || null;

  const stories: CareStoryItem[] = useMemo(
    () => [
      {
        id: 'story-ritual',
        ringTitle: 'My Streak',
        subtitle: `${habitState.streakDays}-day care streak`,
        headline: `${habitState.completedIds.length}/4 Daily Habits Done`,
        body: 'Small daily moments—water, short walks, calm breathing, and timely rest—turn preventive care into a calm daily ritual.',
        imageUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
        gradientFallback: 'from-emerald-600 via-teal-600 to-sky-700',
        tag: 'Daily Ritual',
        ctaLabel: onOpenWellnessGoals ? 'Open Wellness Goals' : 'Explore Home Care',
        ctaAction: () => {
          setActiveStoryIndex(null);
          if (onOpenWellnessGoals) onOpenWellnessGoals();
          else onBookService('doctor-visit');
        },
      },
      {
        id: 'story-doctor',
        ringTitle: 'Dr. Spotlight',
        subtitle: topDoctor ? `${topDoctor.name} · ★ ${topDoctor.rating.toFixed(1)}` : 'Verified Doctor',
        headline: topDoctor
          ? `${topDoctor.name} (${topDoctor.currentLocation.etaMinutes} min away)`
          : 'Trusted Doctors at Home',
        body: topDoctor
          ? `${topDoctor.qualificationDegree} · Instant video consult at ₹${topDoctor.videoRatePerMinInr || 18}/min or doorstep home visit with Consent QR protection.`
          : 'Verified clinicians ready for home visits or instant video consults.',
        imageUrl:
          topDoctor?.avatarUrl ||
          '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
        gradientFallback: 'from-violet-700 via-indigo-600 to-sky-600',
        tag: 'Clinician Spotlight',
        ctaLabel: topDoctor ? 'Video Call Now' : 'Book Doctor Visit',
        ctaAction: () => {
          setActiveStoryIndex(null);
          onOpenVideoConsult(topDoctor?.id);
        },
      },
      {
        id: 'story-meds',
        ringTitle: 'Today Meds',
        subtitle:
          activeMedsCount > 0 ? `${takenTodayCount}/${activeMedsCount} logged today` : 'Smart Alerts',
        headline:
          activeMedsCount > 0
            ? `${activeMedsCount} Active Dose Schedule${activeMedsCount === 1 ? '' : 's'}`
            : 'Never Miss a Daily Dose',
        body: 'Snap pill packaging photos, set soft custom chimes, and sync intake logs directly to your encrypted Health Vault.',
        imageUrl: '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
        gradientFallback: 'from-teal-600 via-emerald-600 to-cyan-700',
        tag: 'Medication Habit',
        ctaLabel: onOpenMedications ? 'Open Med Tracker' : 'Book Lab Check',
        ctaAction: () => {
          setActiveStoryIndex(null);
          if (onOpenMedications) onOpenMedications();
          else onBookService('lab-test');
        },
      },
      {
        id: 'story-reels',
        ringTitle: 'Patient Reels',
        subtitle: `${reviewReelsCount} healing stories`,
        headline: 'Real Recovery Stories from Nearby Homes',
        body: 'Watch short recovery updates from families and clinicians—double-tap to save your favorite specialists.',
        imageUrl: '/src/assets/images/postop_recovery_walk_1796134548842.jpg',
        gradientFallback: 'from-rose-600 via-pink-600 to-amber-500',
        tag: 'Community Reels',
        ctaLabel: 'Watch Review Reels',
        ctaAction: () => {
          setActiveStoryIndex(null);
          onOpenReviewReels();
        },
      },
      {
        id: 'story-ayurveda',
        ringTitle: 'Calm & Ayur',
        subtitle: ayurvedaDoctor ? ayurvedaDoctor.name : 'Holistic Balance',
        headline: 'Evening Breathwork & Panchakarma Care',
        body: 'Pair 5 minutes of restorative breathing with doctor-supervised Ayurveda recovery therapy at home.',
        imageUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
        gradientFallback: 'from-amber-600 via-orange-600 to-rose-600',
        tag: 'Holistic Wellness',
        ctaLabel: 'Book Panchakarma / Calm',
        ctaAction: () => {
          setActiveStoryIndex(null);
          onBookService('panchakarma');
        },
      },
      {
        id: 'story-physio',
        ringTitle: '5m Mobility',
        subtitle: 'Joint & spine relief',
        headline: 'Guided Home Physiotherapy & Posture Reset',
        body: 'Track multi-session therapy progress and daily movement streaks together with your physiotherapist.',
        imageUrl: '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
        gradientFallback: 'from-indigo-600 via-violet-600 to-rose-500',
        tag: 'Mobility Ritual',
        ctaLabel: 'Book Home Physio',
        ctaAction: () => {
          setActiveStoryIndex(null);
          onBookService('physiotherapy');
        },
      },
    ],
    [
      habitState.streakDays,
      habitState.completedIds.length,
      topDoctor,
      ayurvedaDoctor,
      activeMedsCount,
      takenTodayCount,
      reviewReelsCount,
      onOpenWellnessGoals,
      onOpenMedications,
      onBookService,
      onOpenVideoConsult,
      onOpenReviewReels,
    ],
  );

  const toggleHabit = (habitId: string, forceComplete?: boolean) => {
    const yesterday = getYesterdayDateKey();
    persistHabit((prev) => {
      const exists = prev.completedIds.includes(habitId);
      if (forceComplete && exists) return prev;
      const completedIds = exists && !forceComplete
        ? prev.completedIds.filter((id) => id !== habitId)
        : exists
          ? prev.completedIds
          : [...prev.completedIds, habitId];
      let streakDays = prev.streakDays;
      let lastActiveDateKey = prev.lastActiveDateKey;
      if (!exists && completedIds.length > 0 && prev.lastActiveDateKey !== today) {
        streakDays = prev.lastActiveDateKey === yesterday ? prev.streakDays + 1 : Math.max(1, prev.streakDays);
        lastActiveDateKey = today;
      }
      return { ...prev, completedIds, streakDays, lastActiveDateKey };
    });
  };

  const selectMood = (mood: MoodChoice) => {
    persistHabit((prev) => ({
      ...prev,
      mood: prev.mood === mood ? null : mood,
      lastActiveDateKey: prev.lastActiveDateKey || today,
    }));
  };

  const saveDailyNote = (value: string) => {
    setNoteDraft(value);
    persistHabit((prev) => ({
      ...prev,
      dailyNote: value,
      lastActiveDateKey: prev.lastActiveDateKey || today,
    }));
    setNoteSavedToast(true);
    window.setTimeout(() => setNoteSavedToast(false), 1600);
  };

  const completeCalmBreathSession = () => {
    toggleHabit('breathe', true);
    setBreathOpen(false);
    setBreathStepIdx(0);
    setBreathRemaining(BREATH_CYCLE[0].seconds);
  };

  const openStoryAt = (idx: number) => {
    if (activeStoryIndex === null && typeof window !== 'undefined' && !prefersReducedMotion) {
      const source = consumeCardOrigin();
      if (source) {
        const vw = window.innerWidth || 390;
        const vh = window.innerHeight || 844;
        setStoryLaunchOrigin(
          computeSharedCardOffset(
            source,
            { cx: vw / 2, cy: vh / 2, width: Math.min(vw - 24, 448), height: Math.min(vh * 0.86, 680) },
            { maxX: 160, maxY: 220, minScale: 0.62, maxScale: 0.88 },
          ),
        );
      } else {
        setStoryLaunchOrigin(null);
      }
    }
    setActiveStoryIndex(idx);
    const story = stories[idx];
    if (story && !habitState.viewedStoryIds.includes(story.id)) {
      persistHabit((prev) => ({
        ...prev,
        viewedStoryIds: [...prev.viewedStoryIds, story.id],
      }));
    }
  };

  const toggleStoryLike = (storyId: string) => {
    persistHabit((prev) => ({
      ...prev,
      likedStoryIds: prev.likedStoryIds.includes(storyId)
        ? prev.likedStoryIds.filter((id) => id !== storyId)
        : [...prev.likedStoryIds, storyId],
    }));
  };

  const handleHeaderRegionChange = (region: SpiritualRegionId) => {
    setLocalRegion(region);
    setHasExplicitRegion(true);
    setQuoteCycleOffset(0);
    saveUserRegionPreference(currentUser?.id, region);
    onSelectRegion?.(region);
  };

  const toggleTodayPrayerBlessing = () => {
    const alreadyOffered = habitState.prayerOfferedDateKey === today;
    persistHabit((prev) => ({
      ...prev,
      prayerOfferedDateKey: alreadyOffered ? null : today,
      prayerAmenCount: alreadyOffered
        ? Math.max(0, prev.prayerAmenCount - 1)
        : prev.prayerAmenCount + 1,
      lastActiveDateKey: prev.lastActiveDateKey || today,
    }));
  };

  const handleShareDailyPrayer = async () => {
    const shareText = `${activeRegionProfile.sharedPrayerTitle[language]}: ${activeRegionProfile.sharedPrayerLine} — ${activeRegionProfile.dailyGreeting[language]}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: activeRegionProfile.sharedPrayerTitle[language],
          text: shareText,
        });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
    } catch {
      // Ignore user-cancelled share dialog
    }
    setBlessingSharedNote(true);
    window.setTimeout(() => setBlessingSharedNote(false), 2200);
  };

  const isDailyQuoteSaved = habitState.savedQuoteIds.includes(dailyQuote.id);

  const toggleSaveDailyQuote = (quoteId: string) => {
    persistHabit((prev) => ({
      ...prev,
      savedQuoteIds: prev.savedQuoteIds.includes(quoteId)
        ? prev.savedQuoteIds.filter((id) => id !== quoteId)
        : [...prev.savedQuoteIds, quoteId],
    }));
  };

  const handleAdoptDailyAffirmation = () => {
    const affirmationText = dailyQuote.wellbeingAffirmation[language];
    saveDailyNote(affirmationText);
    setIntentionAppliedId(dailyQuote.id);
    window.setTimeout(() => setIntentionAppliedId(null), 2200);
  };

  const handleShareDailyQuoteAndAffirmation = async () => {
    const text = `${dailyQuote.traditionSource}: "${dailyQuote.quoteOriginal}" — ${dailyQuote.quoteTranslation[language]}\n\nAffirmation: ${dailyQuote.wellbeingAffirmation[language]}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Daily Spiritual Blessing & Emotional Well-Being Affirmation',
          text,
        });
      } else {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Ignore cancelled share dialog
    }
    setQuoteSharedFeedback(true);
    window.setTimeout(() => setQuoteSharedFeedback(false), 2200);
  };

  const prayerOfferedToday = habitState.prayerOfferedDateKey === today;

  const triggerHomeGoalPlusOne = async (goal: WellnessGoal) => {
    if (!onQuickIncrementGoal || goalBusyId) return;
    setGoalBusyId(goal.id);
    try {
      await onQuickIncrementGoal(goal.id);
      if (goal.currentValue + 1 >= goal.targetValue && goal.status !== 'completed') {
        setHomeConfettiSeq((s) => s + 1);
        setHomeConfettiActive(true);
        window.setTimeout(() => setHomeConfettiActive(false), 2600);
      }
    } finally {
      setGoalBusyId(null);
    }
  };

  const activeStory = activeStoryIndex !== null ? stories[activeStoryIndex] : null;
  const activeMoodMeta = MOOD_OPTIONS.find((m) => m.id === habitState.mood) || null;
  const habitPct = Math.round((habitState.completedIds.length / DAILY_MICRO_HABITS.length) * 100);
  const ringStrokeDash = 2 * Math.PI * 16;
  const ringOffset = ringStrokeDash - (habitPct / 100) * ringStrokeDash;
  const activeBreath = BREATH_CYCLE[breathStepIdx];

  return (
    <section aria-label="Daily care stories and habit ritual" className="space-y-4">
      {/* Mood-Adaptive Aurora Greeting + Instagram Stories Strip */}
      <div
        className={`rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-gradient-to-br ${
          activeMoodMeta
            ? activeMoodMeta.surfaceClass
            : 'from-white via-[#F9FBFA] to-[#F4F8F6] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/90'
        } p-4 sm:p-5 shadow-[0_2px_12px_-6px_rgba(15,23,42,0.06)] space-y-4 transition-colors duration-300`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p
              className={`text-xs font-semibold ${
                activeMoodMeta ? activeMoodMeta.kickerColor : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {getTimeGreeting()}
              {currentUser ? `, ${currentUser.name.split(' ')[0]}` : ''} ·{' '}
              <RotatingHighlightWord
                words={[
                  'Daily Care Ritual',
                  'Fresh Healing',
                  'Morning Prana',
                  'Mindful Healing',
                  'Peaceful Recovery',
                  'Heartfelt Support',
                ]}
                intervalMs={1500}
                className="font-bold grow-life-text-beauty"
              />
            </p>
            <h2 className="mt-0.5 text-base sm:text-lg font-bold font-display text-slate-900 dark:text-white truncate">
              <StaggeredWordsText
                text="Your Care Stories & Emotional Check-In"
                highlightTailCount={2}
                highlightClassName="grow-life-text-beauty"
                staggerMs={34}
              />
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Compact Circular SVG Habit Ring */}
            <div
              className="inline-flex items-center gap-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-800/80 px-2.5 py-1"
              title={`${habitState.completedIds.length} of ${DAILY_MICRO_HABITS.length} daily habits completed`}
            >
              <svg width="36" height="36" viewBox="0 0 40 40" className="-rotate-90 shrink-0" aria-hidden="true">
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  className="text-slate-200 dark:text-slate-700"
                />
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  fill="none"
                  stroke={activeMoodMeta?.ringColor || '#10B981'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={ringStrokeDash}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="pr-1">
                <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-none">
                  Ritual
                </span>
                <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                  {habitPct}%
                </span>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/80 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/40 px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 tabular-nums min-h-[40px]">
              <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span>{habitState.streakDays}d Streak</span>
            </div>

            {onOpenWellnessGoals && currentUser && (
              <button
                type="button"
                onClick={onOpenWellnessGoals}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50/85 dark:bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 whitespace-nowrap min-h-[40px]"
              >
                <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Goals ({wellnessGoals.length})
              </button>
            )}
          </div>
        </div>

        {/* Instagram Stories Circular Avatar Rail */}
        <div
          role="list"
          aria-label="Daily Care Stories"
          className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-1"
        >
          {stories.map((story, idx) => {
            const seen = habitState.viewedStoryIds.includes(story.id);
            return (
              <button
                key={story.id}
                role="listitem"
                type="button"
                data-card-expand="story"
                onClick={() => openStoryAt(idx)}
                className="group flex flex-col items-center gap-1.5 w-[72px] shrink-0 text-center focus:outline-none grow-life-press"
              >
                <span
                  className={`flex h-16 w-16 items-center justify-center rounded-full p-[2.5px] transition-transform group-hover:scale-[1.04] ${
                    seen
                      ? 'bg-slate-200 dark:bg-slate-700'
                      : 'bg-gradient-to-tr from-emerald-600 via-teal-500 to-amber-500 shadow-xs'
                  }`}
                >
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-white dark:bg-slate-900 p-[2px] overflow-hidden">
                    {!storyImgFailed[story.id] ? (
                      <img
                        src={story.imageUrl}
                        alt={story.ringTitle}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setStoryImgFailed((prev) => ({ ...prev, [story.id]: true }))}
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      <span
                        className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${story.gradientFallback} text-xs font-bold text-white`}
                      >
                        {story.ringTitle.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </span>
                </span>
                <span className="max-w-full truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {story.ringTitle}
                </span>
              </button>
            );
          })}
        </div>

        {compactHome && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-w-0">
              <span className="font-semibold text-slate-900 dark:text-white">
                {habitState.completedIds.length}/{DAILY_MICRO_HABITS.length} habits today
              </span>
              {activeMoodMeta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${activeMoodMeta.kickerColor}`}>
                    {activeMoodMeta.label}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate">{activeRegionProfile.label}</span>
            </div>
            <button
              type="button"
              data-testid="home-ritual-expand-toggle"
              aria-expanded={ritualDetailsExpanded}
              onClick={() => setRitualDetailsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[38px] whitespace-nowrap shrink-0 grow-life-press"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {ritualDetailsExpanded ? 'Hide Daily Check-In & Prayer' : 'Daily Check-In, Prayer & AQI'}
            </button>
          </div>
        )}

        {(!compactHome || ritualDetailsExpanded) && (
          <>
            {/* Daily Wellness Habit Ritual + Mood Check-In + Guided Breath Halo */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 border-t border-slate-100 dark:border-slate-800 pt-4">
          {/* 4-Tile Micro-Habit Tracker + Daily Personal Kindness Note */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                Today&apos;s Daily Rituals
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setBreathStepIdx(0);
                    setBreathRemaining(BREATH_CYCLE[0].seconds);
                    setBreathOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline whitespace-nowrap"
                >
                  <Wind className="w-3.5 h-3.5" />
                  {breathOpen ? 'Hide Breath Halo' : '1-Min Breath Halo'}
                </button>
                <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                  {habitState.completedIds.length}/{DAILY_MICRO_HABITS.length} · {habitPct}%
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DAILY_MICRO_HABITS.map((habit) => {
                const Icon = habit.icon;
                const done = habitState.completedIds.includes(habit.id);
                return (
                  <button
                    key={habit.id}
                    type="button"
                    aria-pressed={done}
                    onClick={() => toggleHabit(habit.id)}
                    className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-semibold transition-all min-h-[46px] grow-life-press ${
                      done
                        ? 'border-emerald-300 dark:border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/55 text-emerald-950 dark:text-emerald-200'
                        : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-xl shrink-0 transition-colors ${
                        done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#F9FBFA] dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-[#DCE5DF] dark:border-slate-700'
                      }`}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                    </span>
                    <span className="leading-tight truncate">{habit.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Inline 1-Minute Guided Breathing Halo (if opened) */}
            <AnimatePresence>
              {breathOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-2xl border border-violet-200/90 dark:border-violet-700/60 bg-gradient-to-r from-violet-50/85 via-white to-rose-50/75 dark:from-violet-950/45 dark:via-slate-900 dark:to-rose-950/35 p-4 flex flex-col sm:flex-row items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <div className="relative flex h-16 w-16 items-center justify-center shrink-0">
                      <motion.div
                        animate={{ scale: activeBreath.scale, opacity: breathStepIdx === 2 ? 0.55 : 0.9 }}
                        transition={{ duration: activeBreath.seconds, ease: 'easeInOut' }}
                        className={`absolute inset-1 rounded-full bg-gradient-to-br ${
                          activeMoodMeta?.haloGradient || 'from-violet-400 via-rose-400 to-amber-300'
                        } blur-[1px]`}
                      />
                      <span className="relative z-10 font-mono text-sm font-bold tabular-nums text-white drop-shadow-xs">
                        {breathRemaining}s
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {activeBreath.label}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {activeBreath.cue}
                        {breathCyclesDone > 0 ? ` · ${breathCyclesDone} cycle${breathCyclesDone === 1 ? '' : 's'} done` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={completeCalmBreathSession}
                    className="rounded-xl bg-gradient-to-r from-violet-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap min-h-[40px] shrink-0 grow-life-press"
                  >
                    Mark Calm Breath Done
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Quick Personal Kindness / Self-Care Note */}
            <div className="pt-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => saveDailyNote(e.target.value)}
                  maxLength={120}
                  placeholder="Write a gentle intention or gratitude note for today…"
                  aria-label="Daily personal care intention"
                  className="flex-1 min-w-0 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none min-h-[38px]"
                />
                {noteSavedToast && (
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                    Saved
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Quick inspiration:</span>
                {DAILY_AFFIRMATION_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => saveDailyNote(prompt)}
                    className="text-left font-medium text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-300 hover:underline"
                  >
                    &ldquo;{prompt}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mood Check-In + Active Weekly Goal Quick Shortcut */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-2.5 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA]/90 dark:bg-slate-800/70 p-3.5 relative overflow-hidden">
            <GoalConfettiBurst
              active={homeConfettiActive}
              burstKey={homeConfettiSeq}
              goalTitle={featuredGoal?.title}
            />

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <HeartHandshake className="w-3.5 h-3.5 text-rose-500" />
                  How are you feeling today?
                </span>
                {activeMoodMeta && (
                  <span className={`text-[11px] font-semibold ${activeMoodMeta.kickerColor}`}>
                    {activeMoodMeta.label}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((opt) => {
                  const selected = habitState.mood === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectMood(opt.id)}
                      className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap min-h-[36px] ${
                        selected
                          ? `bg-gradient-to-r ${opt.pillGradient} text-white shadow-xs`
                          : 'border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {activeMoodMeta && (
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeMoodMeta.tip}
                </p>
              )}

              {featuredGoal ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 dark:border-emerald-700/70 bg-white/95 dark:bg-slate-900 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                      {featuredGoal.title}
                    </p>
                    <p className="text-[10px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {featuredGoal.currentValue}/{featuredGoal.targetValue} {featuredGoal.unitLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onQuickIncrementGoal && (
                      <button
                        type="button"
                        disabled={goalBusyId === featuredGoal.id}
                        onClick={() => void triggerHomeGoalPlusOne(featuredGoal)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 min-h-[32px]"
                      >
                        <Plus className="w-3 h-3" />
                        1
                      </button>
                    )}
                    {onOpenWellnessGoals && (
                      <button
                        type="button"
                        onClick={onOpenWellnessGoals}
                        className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 min-h-[32px]"
                      >
                        Goals
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                !activeMoodMeta && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      Tap a mood above to adapt your daily color aura and care tip.
                    </span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Regional Daily Spiritual Prayer & Blessing Widget */}
        <motion.div
          aria-label="Regional daily spiritual prayer and blessing"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-2xl border border-[#D5E0D9] dark:border-slate-700 bg-gradient-to-br from-[#FFFDF7] via-white to-[#F7FAF8] dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20 p-4 space-y-3"
        >
          {/* Gentle pulsating warm highlight glow */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 rounded-3xl bg-[radial-gradient(circle_at_18%_22%,rgba(217,119,6,0.12),transparent_48%),radial-gradient(circle_at_85%_78%,rgba(16,185,129,0.09),transparent_50%)] dark:bg-[radial-gradient(circle_at_18%_22%,rgba(245,158,11,0.16),transparent_48%),radial-gradient(circle_at_85%_78%,rgba(52,211,153,0.12),transparent_50%)]"
            animate={
              prefersReducedMotion
                ? undefined
                : { opacity: [0.35, 0.9, 0.35], scale: [1, 1.03, 1] }
            }
            transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
          />

          <div className="relative space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
                <motion.span
                  className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-100/90 dark:bg-amber-950/70 shrink-0"
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }
                  }
                  transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                </motion.span>
                <span className="font-bold text-amber-950 dark:text-amber-200">
                  {activeRegionProfile.sharedPrayerTitle[language]}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                  <Compass className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  {activeRegionProfile.label}
                </span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
                {(Object.keys(REGION_PROFILES) as SpiritualRegionId[]).map((rKey) => {
                  const profile = REGION_PROFILES[rKey];
                  const isSelected = activeRegion === rKey;
                  const shortBtnLabel =
                    rKey === 'north'
                      ? 'North'
                      : rKey === 'south'
                        ? 'South'
                        : rKey === 'west'
                          ? 'West & Punjab'
                          : rKey === 'east'
                            ? 'East & Hills'
                            : 'All Regions';
                  return (
                    <button
                      key={rKey}
                      type="button"
                      aria-pressed={isSelected}
                      title={profile.statesHint}
                      onClick={() => handleHeaderRegionChange(rKey)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 min-h-[34px] transition-all grow-life-press ${
                        isSelected
                          ? 'bg-amber-700 hover:bg-amber-800 text-white shadow-xs'
                          : 'border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-[#F7FAF8] dark:hover:bg-slate-700'
                      }`}
                    >
                      {shortBtnLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`prayer-content-${activeRegion}-${language}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.28, ease: 'easeOut' }}
                className="space-y-1"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  {activeRegionProfile.sharedPrayerLine}
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeRegionProfile.dailyGreeting[language]}
                  <span aria-hidden="true"> · </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {activeRegionProfile.faithTraditionsNote[language]}
                  </span>
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6EDE8] dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={prayerOfferedToday}
                  onClick={toggleTodayPrayerBlessing}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 transition-colors grow-life-press ${
                    prayerOfferedToday
                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                      : 'border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-[#F7FAF8] dark:hover:bg-slate-700'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      prayerOfferedToday ? 'fill-emerald-600 text-emerald-600 dark:fill-emerald-400 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{prayerOfferedToday ? 'Blessing Offered Today' : 'Offer Morning Prayer'}</span>
                  {habitState.prayerAmenCount > 0 && (
                    <span className="font-mono tabular-nums text-[11px] opacity-80">
                      ({habitState.prayerAmenCount})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => playGentlePrayerChime(activeRegion)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-[#FFFDF7] dark:hover:bg-slate-700 min-h-[38px] whitespace-nowrap shrink-0 grow-life-press"
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  Soft Chime
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareDailyPrayer()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F7FAF8] dark:hover:bg-slate-700 min-h-[38px] whitespace-nowrap shrink-0 grow-life-press"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {blessingSharedNote ? 'Blessing Copied' : 'Share Blessing'}
                </button>
              </div>

              {onOpenRegionalStories && (
                <button
                  type="button"
                  onClick={onOpenRegionalStories}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:underline whitespace-nowrap shrink-0 min-h-[36px]"
                >
                  Regional Stories &amp; Videos
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </motion.div>

        {/* Daily Regional Spiritual Blessing Quote & Emotional Well-Being Affirmation Card */}
        <motion.div
          aria-label="Daily regional spiritual blessing quote and emotional well-being affirmation"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-2xl border border-[#D5E0D9] dark:border-slate-700 bg-gradient-to-br from-[#FFFDF7] via-white to-[#F5F7FA] dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 p-4"
        >
          {/* Gentle ambient breathing pulse glow */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 rounded-3xl bg-[radial-gradient(circle_at_20%_25%,rgba(180,83,9,0.08),transparent_48%),radial-gradient(circle_at_82%_75%,rgba(67,56,202,0.09),transparent_50%)] dark:bg-[radial-gradient(circle_at_20%_25%,rgba(245,158,11,0.12),transparent_48%),radial-gradient(circle_at_82%_75%,rgba(129,140,248,0.14),transparent_50%)]"
            animate={
              prefersReducedMotion
                ? undefined
                : { opacity: [0.35, 0.85, 0.35], scale: [1, 1.03, 1] }
            }
            transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Block: Regional Spiritual Blessing Quote */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-3 lg:pr-4 lg:border-r border-[#E4ECE7] dark:border-slate-800">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs min-w-0">
                    <motion.span
                      className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-100/90 dark:bg-amber-950/70 shrink-0"
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { scale: [1, 1.09, 1], opacity: [0.85, 1, 0.85] }
                      }
                      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    >
                      <Quote className="w-3.5 h-3.5 text-amber-800 dark:text-amber-300" aria-hidden="true" />
                    </motion.span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      Daily Blessing Quote
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-300 truncate">
                      {dailyQuote.traditionSource}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {dailyQuoteInfo.indexInRegion + 1}/{dailyQuoteInfo.totalInRegion}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.blockquote
                    key={`${dailyQuote.id}-quote-${language}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.28, ease: 'easeOut' }}
                    className="space-y-1.5"
                  >
                    <p className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                      “{dailyQuote.quoteOriginal}”
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {dailyQuote.quoteTranslation[language]}
                    </p>
                  </motion.blockquote>
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setQuoteCycleOffset((prev) => prev + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#FFFDF7] dark:hover:bg-slate-700 min-h-[38px] whitespace-nowrap shrink-0 grow-life-press"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  Another Blessing
                </button>
                <button
                  type="button"
                  aria-pressed={isDailyQuoteSaved}
                  onClick={() => toggleSaveDailyQuote(dailyQuote.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 transition-colors grow-life-press ${
                    isDailyQuoteSaved
                      ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200'
                      : 'border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-[#FFFDF7] dark:hover:bg-slate-700'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      isDailyQuoteSaved ? 'fill-amber-600 text-amber-600' : 'text-amber-700 dark:text-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  {isDailyQuoteSaved ? 'Saved Blessing' : 'Save Quote'}
                </button>
              </div>
            </div>

            {/* Right Block: Emotional Well-Being Affirmation */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E4ECE7] dark:border-slate-800">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs min-w-0">
                    <motion.span
                      className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-indigo-100/90 dark:bg-indigo-950/70 shrink-0"
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { scale: [1, 1.09, 1], opacity: [0.85, 1, 0.85] }
                      }
                      transition={{
                        duration: 4.5,
                        delay: 0.8,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
                    </motion.span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      Emotional Well-Being Affirmation
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 truncate">
                    {activeRegionProfile.label}
                    {activeMoodMeta ? ` · ${activeMoodMeta.label}` : ''}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${dailyQuote.id}-affirmation-${language}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.28, delay: 0.04, ease: 'easeOut' }}
                    className="space-y-1.5"
                  >
                    <p className="text-sm font-semibold text-indigo-950 dark:text-indigo-100 leading-snug">
                      {dailyQuote.wellbeingAffirmation[language]}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {dailyQuote.mindfulCue[language]}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleAdoptDailyAffirmation}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 transition-all grow-life-press ${
                    intentionAppliedId === dailyQuote.id ||
                    habitState.dailyNote === dailyQuote.wellbeingAffirmation[language]
                      ? 'bg-emerald-700 text-white'
                      : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {intentionAppliedId === dailyQuote.id ||
                  habitState.dailyNote === dailyQuote.wellbeingAffirmation[language]
                    ? "Adopted as Today's Intention"
                    : "Use as Today's Intention"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareDailyQuoteAndAffirmation()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F7FAF8] dark:hover:bg-slate-700 min-h-[38px] whitespace-nowrap shrink-0 grow-life-press"
                >
                  <Share2 className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                  {quoteSharedFeedback ? 'Copied to Share' : 'Share Affirmation'}
                </button>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Soothing Daily Regional Spiritual Chants & Meditative Mantras Audio Player */}
        <RegionalChantPlayerWidget
          currentUser={currentUser}
          selectedRegion={activeRegion}
          variant="compact"
        />

        {/* Floating Live Location Weather + AQI & High-Frequency Daily Fresh Words Windows */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-6">
            <LocationWeatherAqiWidget currentUser={currentUser} region={activeRegion} />
          </div>
          <div className="lg:col-span-6">
            <DailyFreshFloatingWordsPanel
              region={activeRegion}
              onSelectWordIntention={(wordLine) => saveDailyNote(wordLine)}
            />
          </div>
        </div>
          </>
        )}
      </div>

      {/* Instagram-Style Story Viewer Modal */}
      <AnimatePresence>
        {activeStory && activeStoryIndex !== null && (
          <motion.div
            key="care-story-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-6"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={activeStory.headline}
              data-shared-card-expand={storyLaunchOrigin ? 'true' : 'false'}
              initial={
                prefersReducedMotion
                  ? { scale: 1, x: 0, y: 0, opacity: 1 }
                  : storyLaunchOrigin
                    ? {
                        scale: storyLaunchOrigin.scale,
                        x: storyLaunchOrigin.x,
                        y: storyLaunchOrigin.y,
                        opacity: 0.16,
                      }
                    : { scale: 0.94, x: 0, y: 12, opacity: 0 }
              }
              animate={{ scale: 1, x: 0, y: 0, opacity: 1 }}
              exit={{ scale: 0.94, x: 0, y: 12, opacity: 0 }}
              transition={prefersReducedMotion ? { duration: 0 } : SHARED_CARD_EXPAND_SPRING}
              className="relative w-full max-w-md aspect-[9/14] max-h-[86vh] rounded-3xl overflow-hidden border border-white/15 bg-slate-950 shadow-2xl flex flex-col justify-between"
            >
              {/* Background Story Photography or Gradient Fallback */}
              {!storyImgFailed[activeStory.id] ? (
                <img
                  src={activeStory.imageUrl}
                  alt={activeStory.headline}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setStoryImgFailed((prev) => ({ ...prev, [activeStory.id]: true }))
                  }
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div
                  className={`absolute inset-0 bg-gradient-to-br ${activeStory.gradientFallback}`}
                />
              )}

              {/* Legibility Gradient Scrims */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/20 to-slate-950/92"
              />

              {/* Top Story Segments & Controls */}
              <div className="relative z-10 p-4 space-y-3">
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${stories.length}, minmax(0, 1fr))` }}>
                  {stories.map((s, idx) => (
                    <div
                      key={s.id}
                      className="h-1 rounded-full bg-white/30 overflow-hidden"
                    >
                      <motion.div
                        className="h-full bg-white"
                        initial={{ width: idx < activeStoryIndex ? '100%' : '0%' }}
                        animate={{
                          width: idx <= activeStoryIndex ? '100%' : '0%',
                        }}
                        transition={{ duration: idx === activeStoryIndex ? 0.55 : 0.15 }}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 text-white">
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{activeStory.ringTitle}</p>
                    <p className="text-[11px] text-white/80 truncate">{activeStory.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Previous story"
                      disabled={activeStoryIndex === 0}
                      onClick={() => openStoryAt(Math.max(0, activeStoryIndex - 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/55 disabled:opacity-35"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next story"
                      onClick={() => {
                        if (activeStoryIndex + 1 < stories.length) {
                          openStoryAt(activeStoryIndex + 1);
                        } else {
                          setActiveStoryIndex(null);
                        }
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/55"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Close story viewer"
                      onClick={() => setActiveStoryIndex(null)}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/55"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Bottom Story Content & 1-Tap Action */}
              <div className="relative z-10 p-5 space-y-4 text-white">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    <Bookmark className="w-3 h-3" />
                    {activeStory.tag}
                  </span>
                  <h3 className="text-xl font-bold leading-snug">{activeStory.headline}</h3>
                  <p className="text-xs leading-relaxed text-emerald-50/95">{activeStory.body}</p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleStoryLike(activeStory.id)}
                    aria-label={`Love story ${activeStory.ringTitle}`}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors shrink-0 ${
                      habitState.likedStoryIds.includes(activeStory.id)
                        ? 'border-rose-400 bg-rose-500 text-white'
                        : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <Heart
                      className={`w-5 h-5 ${
                        habitState.likedStoryIds.includes(activeStory.id) ? 'fill-white' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={activeStory.ctaAction}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-emerald-950 hover:bg-emerald-50 min-h-[44px]"
                  >
                    {activeStory.ctaLabel}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
