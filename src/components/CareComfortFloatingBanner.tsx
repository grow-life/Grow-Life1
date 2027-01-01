import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  HeartHandshake,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/grow-life.ts';

const STORAGE_MINIMIZED_KEY = 'grow_life_care_comfort_minimized';

interface CareMessageItem {
  id: string;
  kicker: string;
  headline: string;
  message: string;
  ctaLabel: string;
  ctaTarget: 'breathe' | 'medications' | 'support' | 'book';
}

interface CareComfortFloatingBannerProps {
  currentUser: UserProfile | null;
  activeVisitsCount: number;
  todayTakenMedsCount: number;
  onOpenSupport: () => void;
  onOpenMedications: () => void;
  onBookVisit: () => void;
}

const BREATH_PHASES: Array<{ label: string; seconds: number; scaleClass: string }> = [
  { label: 'Breathe in slowly', seconds: 4, scaleClass: 'scale-110 opacity-100' },
  { label: 'Hold gently', seconds: 4, scaleClass: 'scale-105 opacity-95' },
  { label: 'Exhale softly', seconds: 4, scaleClass: 'scale-95 opacity-80' },
];

export const CareComfortFloatingBanner: React.FC<CareComfortFloatingBannerProps> = ({
  currentUser,
  activeVisitsCount,
  todayTakenMedsCount,
  onOpenSupport,
  onOpenMedications,
  onBookVisit,
}) => {
  const [isMinimized, setIsMinimized] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_MINIMIZED_KEY) !== 'false_expanded';
    } catch {
      return true;
    }
  });

  const [dismissedSession, setDismissedSession] = useState(false);
  const [messageIdx, setMessageIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathStepIdx, setBreathStepIdx] = useState(0);
  const [breathCountdown, setBreathCountdown] = useState(4);

  const firstName = useMemo(() => {
    if (!currentUser?.name) return 'there';
    const clean = currentUser.name.replace(/^(Dr\.|Vaidya)\s+/i, '').trim();
    return clean.split(/\s+/)[0] || 'there';
  }, [currentUser?.name]);

  const careMessages = useMemo<CareMessageItem[]>(() => {
    return [
      {
        id: 'comfort-rest',
        kicker: 'Gentle Comfort',
        headline: `You are in caring hands, ${firstName}`,
        message:
          activeVisitsCount > 0
            ? 'Your home care visit is tracked step by step. Stay comfortable at home while our team coordinates the visit.'
            : 'Take things at your own pace. Rest comfortably at home while verified clinicians visit your doorstep.',
        ctaLabel: '1-Min Calm Breath',
        ctaTarget: 'breathe',
      },
      {
        id: 'comfort-hydration',
        kicker: 'Daily Routine',
        headline: 'Small steady steps help each day',
        message:
          todayTakenMedsCount > 0
            ? `Nice work logging ${todayTakenMedsCount} dose${todayTakenMedsCount === 1 ? '' : 's'} today. Keep sipping water and resting comfortably.`
            : 'Drinking water, unhurried rest, and taking prescribed medicines on time support your daily care routine.',
        ctaLabel: 'Open Med Tracker',
        ctaTarget: 'medications',
      },
      {
        id: 'comfort-human',
        kicker: 'Always Here',
        headline: 'Real human care whenever you need',
        message:
          'You do not have to coordinate care alone. Connect directly with a Grow-Life care coordinator or speak with a doctor anytime.',
        ctaLabel: 'Human Support',
        ctaTarget: 'support',
      },
      {
        id: 'comfort-breath',
        kicker: 'Mindful Pause',
        headline: 'Drop your shoulders & take an easy breath',
        message:
          'A few slow, unhurried breaths can help you pause and feel more settled while resting at home.',
        ctaLabel: 'Start Calm Breath',
        ctaTarget: 'breathe',
      },
      {
        id: 'comfort-doorstep',
        kicker: 'Calm Doorstep Care',
        headline: 'No clinic queues or travel fatigue',
        message:
          'Stay in your quiet home space — from sample pickup to physiotherapy and wellness visits, care arrives at your door.',
        ctaLabel: 'Book Home Visit',
        ctaTarget: 'book',
      },
    ];
  }, [firstName, activeVisitsCount, todayTakenMedsCount]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MINIMIZED_KEY, isMinimized ? 'true' : 'false_expanded');
    } catch {
      // Ignore storage quota issues
    }
  }, [isMinimized]);

  useEffect(() => {
    if (isMinimized || dismissedSession || isPaused || breathingActive) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setMessageIdx((prev) => (prev + 1) % careMessages.length);
    }, 18000);
    return () => window.clearInterval(timer);
  }, [isMinimized, dismissedSession, isPaused, breathingActive, careMessages.length]);

  useEffect(() => {
    if (!breathingActive) return;
    const interval = window.setInterval(() => {
      setBreathCountdown((prev) => {
        if (prev > 1) return prev - 1;
        setBreathStepIdx((step) => (step + 1) % BREATH_PHASES.length);
        return 4;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [breathingActive]);

  if (dismissedSession) {
    return null;
  }

  const currentMessage = careMessages[messageIdx % careMessages.length];

  const handlePrimaryCta = () => {
    if (currentMessage.ctaTarget === 'breathe') {
      setBreathStepIdx(0);
      setBreathCountdown(4);
      setBreathingActive((v) => !v);
      return;
    }
    if (currentMessage.ctaTarget === 'medications') {
      onOpenMedications();
      return;
    }
    if (currentMessage.ctaTarget === 'support') {
      onOpenSupport();
      return;
    }
    onBookVisit();
  };

  if (isMinimized) {
    return (
      <div className="fixed bottom-20 left-4 z-30 md:bottom-20 md:left-6">
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          aria-label="Open Care Note"
          title="Care Note"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-rose-200/80 dark:border-violet-600/70 bg-gradient-to-br from-rose-500 via-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/25 transition-transform hover:brightness-105 active:scale-95"
        >
          <HeartHandshake className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const activeBreathPhase = BREATH_PHASES[breathStepIdx];

  return (
    <aside
      aria-label="Patient comfort message"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="fixed bottom-36 left-3 right-3 sm:bottom-20 sm:right-auto sm:left-5 md:bottom-20 md:left-6 z-30 sm:w-[368px] rounded-3xl border border-violet-200/85 dark:border-violet-700/70 bg-gradient-to-br from-white/95 via-rose-50/75 to-violet-50/85 dark:from-slate-900/95 dark:via-slate-900/95 dark:to-violet-950/85 p-4 shadow-xl shadow-slate-900/10 backdrop-blur-md transition-opacity duration-200"
    >
      {/* Top Row: Comfort Category + Window Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-violet-600 text-white shadow-xs shrink-0">
            <HeartHandshake className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 truncate">
            <span>{currentMessage.kicker}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">
              {messageIdx + 1}/{careMessages.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            aria-label="Minimize care message"
            title="Minimize"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-violet-100/70 dark:hover:bg-violet-900/50 transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setDismissedSession(true)}
            aria-label="Dismiss care message"
            title="Hide for now"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-rose-100/70 dark:hover:bg-rose-900/50 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Message or Guided Calm Breath View */}
      {breathingActive ? (
        <div className="mt-3 rounded-2xl border border-violet-200/80 dark:border-violet-700/70 bg-white/90 dark:bg-slate-800/90 p-3.5 text-center">
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
            <span
              className={`absolute inset-0 rounded-full bg-gradient-to-br from-rose-400/35 via-violet-400/35 to-sky-400/35 transition-transform duration-1000 ${activeBreathPhase.scaleClass}`}
              aria-hidden="true"
            />
            <div
              className={`relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 via-violet-600 to-indigo-600 text-white shadow-md transition-transform duration-1000 ${activeBreathPhase.scaleClass}`}
              aria-hidden="true"
            >
              <HeartHandshake className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
            {activeBreathPhase.label}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300" data-step-tick={breathCountdown}>
            Gentle unhurried pace · Inhale, pause, exhale softly
          </p>
          <button
            type="button"
            onClick={() => setBreathingActive(false)}
            className="mt-2.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px]"
          >
            Back to Care Note
          </button>
        </div>
      ) : (
        <div className="mt-2.5">
          <p className="text-sm font-bold leading-snug text-slate-900 dark:text-white">
            {currentMessage.headline}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {currentMessage.message}
          </p>
          <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
            Supportive comfort note · Does not replace your doctor&apos;s medical advice.
          </p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 via-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-105 shadow-xs transition-all whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <span>{currentMessage.ctaLabel}</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMessageIdx((prev) => (prev + 1) % careMessages.length)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Next Note
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
