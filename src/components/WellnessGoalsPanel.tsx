import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Droplets,
  Flame,
  Footprints,
  HeartPulse,
  Moon,
  Plus,
  RotateCcw,
  Salad,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { GoalConfettiBurst } from './GoalConfettiBurst.tsx';
import { MotionArticle, MotionCard, MotionSection } from './MotionCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type {
  UserProfile,
  WellnessGoal,
  WellnessGoalCategory,
  WellnessGoalStatus,
} from '../types/grow-life.ts';

interface WellnessGoalsPanelProps {
  currentUser: UserProfile;
  goals: WellnessGoal[];
  activeFamilyProfileId: string;
  onAddGoal: (payload: {
    title: string;
    category: WellnessGoalCategory;
    unitLabel: string;
    targetValue: number;
    currentValue?: number;
    weekLabel?: string;
    familyMemberId?: string;
  }) => Promise<void>;
  onUpdateGoalProgress: (
    goalId: string,
    payload: {
      incrementBy?: number;
      currentValue?: number;
      status?: WellnessGoalStatus;
      note?: string;
      resetWeek?: boolean;
    },
  ) => Promise<void>;
  onDeleteGoal: (goalId: string) => Promise<void>;
}

const PRESET_GOALS: Array<{
  title: string;
  category: WellnessGoalCategory;
  targetValue: number;
  unitLabel: string;
}> = [
  { title: 'Walk 5k steps daily', category: 'movement', targetValue: 7, unitLabel: 'days' },
  { title: 'Drink 2.5L water daily', category: 'hydration', targetValue: 7, unitLabel: 'days' },
  { title: 'Sleep 7+ hrs nightly', category: 'sleep', targetValue: 7, unitLabel: 'nights' },
  { title: '20 min morning yoga or physio', category: 'mindfulness', targetValue: 5, unitLabel: 'sessions' },
];

const CATEGORY_META: Record<
  WellnessGoalCategory,
  { label: string; icon: React.ReactNode; barClass: string; iconBgClass: string }
> = {
  movement: {
    label: 'Movement',
    icon: <Footprints className="w-4 h-4" />,
    barClass: 'from-emerald-500 to-teal-500',
    iconBgClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  hydration: {
    label: 'Hydration',
    icon: <Droplets className="w-4 h-4" />,
    barClass: 'from-sky-500 to-cyan-500',
    iconBgClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  sleep: {
    label: 'Sleep & Recovery',
    icon: <Moon className="w-4 h-4" />,
    barClass: 'from-indigo-500 to-sky-500',
    iconBgClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  nutrition: {
    label: 'Nutrition',
    icon: <Salad className="w-4 h-4" />,
    barClass: 'from-lime-600 to-emerald-500',
    iconBgClass: 'bg-lime-50 text-lime-700 dark:bg-lime-950/60 dark:text-lime-300',
  },
  mindfulness: {
    label: 'Mindfulness',
    icon: <Sparkles className="w-4 h-4" />,
    barClass: 'from-teal-500 to-emerald-500',
    iconBgClass: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
  },
  vitals: {
    label: 'Vitals Check',
    icon: <HeartPulse className="w-4 h-4" />,
    barClass: 'from-rose-500 to-amber-500',
    iconBgClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

const STATUS_META: Record<
  WellnessGoalStatus,
  {
    label: string;
    hiLabel: string;
    bgcLabel: string;
    textClass: string;
    barClass: string;
    icon: React.ReactNode;
  }
> = {
  completed: {
    label: 'Completed',
    hiLabel: 'पूर्ण',
    bgcLabel: 'पूरा होया',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    barClass: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    icon: <CheckCircle2 className="w-4 h-4 shrink-0" />,
  },
  on_track: {
    label: 'On Track',
    hiLabel: 'सही गति पर',
    bgcLabel: 'सही चाल्या',
    textClass: 'text-sky-700 dark:text-sky-400',
    barClass: 'bg-gradient-to-r from-teal-500 to-sky-500',
    icon: <Flame className="w-4 h-4 shrink-0" />,
  },
  at_risk: {
    label: 'Needs Focus',
    hiLabel: 'ध्यान आवश्यक',
    bgcLabel: 'ध्यान चाहिए',
    textClass: 'text-amber-700 dark:text-amber-400',
    barClass: 'bg-gradient-to-r from-amber-500 to-orange-500',
    icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
  },
  not_started: {
    label: 'Not Started',
    hiLabel: 'शुरू नहीं',
    bgcLabel: 'शुरू नी होया',
    textClass: 'text-slate-500 dark:text-slate-400',
    barClass: 'bg-slate-400 dark:bg-slate-600',
    icon: <CircleDashed className="w-4 h-4 shrink-0" />,
  },
};

export const WellnessGoalsPanel: React.FC<WellnessGoalsPanelProps> = ({
  currentUser,
  goals,
  activeFamilyProfileId,
  onAddGoal,
  onUpdateGoalProgress,
  onDeleteGoal,
}) => {
  const { language, t } = useLanguage();
  const [statusFilter, setStatusFilter] = useState<'all' | WellnessGoalStatus>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WellnessGoalCategory>('movement');
  const [targetValue, setTargetValue] = useState('7');
  const [unitLabel, setUnitLabel] = useState('days');
  const [weekLabel, setWeekLabel] = useState('This Week (Mon–Sun)');
  const [savingGoal, setSavingGoal] = useState(false);

  const [busyGoalId, setBusyGoalId] = useState<string | null>(null);
  const [noteByGoalId, setNoteByGoalId] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confettiByGoalId, setConfettiByGoalId] = useState<
    Record<string, { active: boolean; seq: number }>
  >({});
  const confettiSeqRef = useRef(0);
  const confettiTimersRef = useRef<Record<string, number>>({});
  const prevGoalCompletionRef = useRef<Record<string, boolean>>({});
  const hydratedRef = useRef(false);

  const isGoalFullComplete = (g: WellnessGoal) =>
    g.status === 'completed' || (g.targetValue > 0 && g.currentValue >= g.targetValue);

  const triggerConfetti = useCallback((goalId: string) => {
    confettiSeqRef.current += 1;
    const seq = confettiSeqRef.current;
    if (confettiTimersRef.current[goalId]) {
      window.clearTimeout(confettiTimersRef.current[goalId]);
    }
    setConfettiByGoalId((prev) => ({
      ...prev,
      [goalId]: { active: true, seq },
    }));
    confettiTimersRef.current[goalId] = window.setTimeout(() => {
      setConfettiByGoalId((prev) => {
        const cur = prev[goalId];
        if (!cur || cur.seq !== seq) return prev;
        return { ...prev, [goalId]: { active: false, seq } };
      });
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      Object.values(confettiTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      confettiTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) {
      const initial: Record<string, boolean> = {};
      for (const g of goals) {
        initial[g.id] = isGoalFullComplete(g);
      }
      prevGoalCompletionRef.current = initial;
      hydratedRef.current = true;
      return;
    }

    const nextSnapshot: Record<string, boolean> = {};
    for (const g of goals) {
      const wasComplete = Boolean(prevGoalCompletionRef.current[g.id]);
      const nowComplete = isGoalFullComplete(g);
      nextSnapshot[g.id] = nowComplete;
      if (!wasComplete && nowComplete) {
        triggerConfetti(g.id);
      }
    }
    prevGoalCompletionRef.current = nextSnapshot;
  }, [goals, triggerConfetti]);

  const activeFamilyMember =
    (currentUser.familyMembers || []).find((m) => m.id === activeFamilyProfileId) || null;

  const getStatusText = (status: WellnessGoalStatus) => {
    const meta = STATUS_META[status];
    if (language === 'Hindi') return meta.hiLabel;
    if (language === 'Haryanvi') return meta.bgcLabel;
    return meta.label;
  };

  const summary = useMemo(() => {
    if (goals.length === 0) {
      return { total: 0, completed: 0, onTrack: 0, atRisk: 0, avgPercent: 0 };
    }
    let completed = 0;
    let onTrack = 0;
    let atRisk = 0;
    let sumPct = 0;
    for (const g of goals) {
      if (g.status === 'completed') completed += 1;
      else if (g.status === 'on_track') onTrack += 1;
      else if (g.status === 'at_risk') atRisk += 1;
      const pct = g.targetValue > 0 ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
      sumPct += pct;
    }
    return {
      total: goals.length,
      completed,
      onTrack,
      atRisk,
      avgPercent: Math.round(sumPct / goals.length),
    };
  }, [goals]);

  const filteredGoals = useMemo(() => {
    if (statusFilter === 'all') return goals;
    return goals.filter((g) => g.status === statusFilter);
  }, [goals, statusFilter]);

  const handleApplyPreset = (preset: (typeof PRESET_GOALS)[number]) => {
    setTitle(preset.title);
    setCategory(preset.category);
    setTargetValue(String(preset.targetValue));
    setUnitLabel(preset.unitLabel);
    setShowCreateForm(true);
    setErrorMsg(null);
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericTarget = Number(targetValue);
    if (!title.trim() || title.trim().length < 3) {
      setErrorMsg('Please enter a weekly milestone title (e.g. "Walk 5k steps daily").');
      return;
    }
    if (!Number.isFinite(numericTarget) || numericTarget < 1) {
      setErrorMsg('Weekly target must be at least 1.');
      return;
    }

    setSavingGoal(true);
    setErrorMsg(null);
    try {
      await onAddGoal({
        title: title.trim(),
        category,
        unitLabel: unitLabel.trim() || 'days',
        targetValue: numericTarget,
        currentValue: 0,
        weekLabel: weekLabel.trim() || 'This Week (Mon–Sun)',
        familyMemberId: activeFamilyMember?.id,
      });
      setTitle('');
      setTargetValue('7');
      setUnitLabel('days');
      setShowCreateForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save wellness milestone.');
    } finally {
      setSavingGoal(false);
    }
  };

  const runGoalUpdate = async (
    goalId: string,
    payload: Parameters<WellnessGoalsPanelProps['onUpdateGoalProgress']>[1],
  ) => {
    const targetGoal = goals.find((g) => g.id === goalId);
    const wasAlreadyCompleted = targetGoal ? isGoalFullComplete(targetGoal) : false;
    const willHitFullCompletion = Boolean(
      targetGoal &&
        (payload.status === 'completed' ||
          (typeof payload.incrementBy === 'number' &&
            targetGoal.currentValue + payload.incrementBy >= targetGoal.targetValue) ||
          (typeof payload.currentValue === 'number' &&
            payload.currentValue >= targetGoal.targetValue)),
    );

    const requestPayload =
      payload.status === 'completed' && targetGoal && targetGoal.currentValue < targetGoal.targetValue
        ? { ...payload, currentValue: targetGoal.targetValue }
        : payload;

    setBusyGoalId(goalId);
    setErrorMsg(null);
    try {
      const pendingNote = (noteByGoalId[goalId] || '').trim();
      await onUpdateGoalProgress(goalId, {
        ...requestPayload,
        note: requestPayload.note ?? (pendingNote || undefined),
      });
      if (!wasAlreadyCompleted && willHitFullCompletion && !payload.resetWeek) {
        prevGoalCompletionRef.current[goalId] = true;
        triggerConfetti(goalId);
      }
      if (pendingNote && requestPayload.incrementBy !== undefined) {
        setNoteByGoalId((prev) => ({ ...prev, [goalId]: '' }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update milestone.');
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleDelete = async (goalId: string) => {
    setBusyGoalId(goalId);
    setErrorMsg(null);
    try {
      await onDeleteGoal(goalId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete milestone.');
    } finally {
      setBusyGoalId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Weekly Completion Summary */}
      <MotionSection
        delayIndex={0}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-500 text-white shadow-sm shrink-0">
              <Target className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {t.vault.wellnessGoals}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Set weekly health milestones, log daily check-ins, and track completion status across household profiles.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowCreateForm((v) => !v);
              setErrorMsg(null);
            }}
            className="grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[44px] whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            {showCreateForm ? 'Cancel' : 'New Weekly Goal'}
          </button>
        </div>

        {/* Weekly Summary Strip (tabular figures, clean flat containers) */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Weekly Progress
            </span>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {summary.avgPercent}%
            </div>
          </div>
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Completed Milestones
            </span>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {summary.completed}/{summary.total}
            </div>
          </div>
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              On Track
            </span>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
              {summary.onTrack}
            </div>
          </div>
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Needs Focus
            </span>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {summary.atRisk}
            </div>
          </div>
        </div>

        {/* Interactive Status Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
          <div
            role="group"
            aria-label="Filter wellness goals by status"
            className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
          >
            {(
              [
                { id: 'all', label: `All (${goals.length})` },
                { id: 'on_track', label: getStatusText('on_track') },
                { id: 'at_risk', label: getStatusText('at_risk') },
                { id: 'completed', label: getStatusText('completed') },
                { id: 'not_started', label: getStatusText('not_started') },
              ] as const
            ).map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(opt.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              Quick add:
            </span>
            {PRESET_GOALS.map((preset) => (
              <button
                key={preset.title}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className="rounded-lg border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
              >
                + {preset.title}
              </button>
            ))}
          </div>
        </div>
      </MotionSection>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-200 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Create Weekly Wellness Milestone Form */}
      {showCreateForm && (
        <MotionCard
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs"
        >
          <form onSubmit={handleCreateGoal} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Add Weekly Health Milestone
                {activeFamilyMember ? ` for ${activeFamilyMember.name}` : ''}
              </h4>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Milestone Goal
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Walk 5k steps daily"
                  maxLength={120}
                  required
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Focus Category
                </span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as WellnessGoalCategory)}
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[44px]"
                >
                  {(Object.keys(CATEGORY_META) as WellnessGoalCategory[]).map((catKey) => (
                    <option key={catKey} value={catKey}>
                      {CATEGORY_META[catKey].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Week Label
                </span>
                <input
                  type="text"
                  value={weekLabel}
                  onChange={(e) => setWeekLabel(e.target.value)}
                  placeholder="This Week (Mon–Sun)"
                  maxLength={48}
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none min-h-[44px]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Weekly Target
                </span>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  step="any"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[44px]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Unit Label
                </span>
                <input
                  type="text"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                  placeholder="days, sessions, k steps, liters"
                  maxLength={24}
                  required
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none min-h-[44px]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={savingGoal}
                className="grow-life-press inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 min-h-[44px] whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                {savingGoal ? 'Saving Milestone…' : 'Save Weekly Goal'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
              >
                Cancel
              </button>
            </div>
          </form>
        </MotionCard>
      )}

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <MotionCard
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-8 text-center"
        >
          <Activity className="mx-auto w-8 h-8 text-emerald-600 dark:text-emerald-400" />
          <h4 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
            {goals.length === 0
              ? 'No weekly wellness milestones set yet'
              : 'No milestones match this status filter'}
          </h4>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {goals.length === 0
              ? 'Add a weekly goal like "Walk 5k steps daily" to track progress bars and status updates inside your Health Vault.'
              : 'Try switching back to All or log a check-in on another goal.'}
          </p>
          {goals.length === 0 ? (
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              Create First Milestone
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 min-h-[40px]"
            >
              Show All Goals
            </button>
          )}
        </MotionCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredGoals.map((goal, idx) => {
            const catMeta = CATEGORY_META[goal.category] || CATEGORY_META.movement;
            const statusMeta = STATUS_META[goal.status] || STATUS_META.not_started;
            const rawPct =
              goal.targetValue > 0 ? Math.round((goal.currentValue / goal.targetValue) * 100) : 0;
            const clampedPct = Math.max(0, Math.min(100, rawPct));
            const isBusy = busyGoalId === goal.id;
            const latestLog = goal.progressLogs?.[0];

            const celebration = confettiByGoalId[goal.id];

            return (
              <MotionArticle
                key={goal.id}
                delayIndex={Math.min(idx + 1, 6)}
                className="relative overflow-hidden rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 shadow-xs"
              >
                <GoalConfettiBurst
                  active={Boolean(celebration?.active)}
                  burstKey={celebration?.seq || 0}
                  goalTitle={goal.title}
                />
                <div className="space-y-4">
                  {/* Top Title + Clean Unboxed Metadata + Explicit Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${catMeta.iconBgClass}`}
                      >
                        {catMeta.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {catMeta.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{goal.weekLabel}</span>
                          {goal.familyMemberName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                For {goal.familyMemberName}
                              </span>
                            </>
                          )}
                        </div>
                        <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white leading-snug">
                          {goal.title}
                        </h4>
                      </div>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-bold shrink-0 whitespace-nowrap ${statusMeta.textClass}`}
                    >
                      {statusMeta.icon}
                      <span>{getStatusText(goal.status)}</span>
                    </div>
                  </div>

                  {/* Progress Ratio & Accessible Animated Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {goal.currentValue} / {goal.targetValue} {goal.unitLabel}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-slate-300">
                        {clampedPct}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${goal.title} progress`}
                      aria-valuemin={0}
                      aria-valuemax={goal.targetValue}
                      aria-valuenow={Math.min(goal.currentValue, goal.targetValue)}
                      className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ease-out ${statusMeta.barClass}`}
                        style={{ width: `${clampedPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Check-in Controls & Quick Note */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Log +1 ${goal.unitLabel} for ${goal.title}`}
                      onClick={() => void runGoalUpdate(goal.id, { incrementBy: 1 })}
                      className="grow-life-press inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 min-h-[44px] whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      +1 {goal.unitLabel}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || goal.currentValue <= 0}
                      aria-label={`Decrease progress by 1 for ${goal.title}`}
                      onClick={() => void runGoalUpdate(goal.id, { incrementBy: -1 })}
                      className="grow-life-press rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[44px] whitespace-nowrap"
                    >
                      -1
                    </button>

                    <input
                      type="text"
                      value={noteByGoalId[goal.id] || ''}
                      onChange={(e) =>
                        setNoteByGoalId((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      placeholder="Optional check-in note…"
                      maxLength={140}
                      aria-label={`Check-in note for ${goal.title}`}
                      className="flex-1 min-w-[150px] rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none min-h-[44px]"
                    />
                  </div>
                </div>

                {/* Status Selector & Maintenance Actions separated by Hairline Divider */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="group"
                      aria-label={`Update status for ${goal.title}`}
                      className="flex flex-wrap items-center gap-1"
                    >
                      {(['on_track', 'at_risk', 'completed'] as WellnessGoalStatus[]).map(
                        (statusOpt) => {
                          const selected = goal.status === statusOpt;
                          return (
                            <button
                              key={statusOpt}
                              type="button"
                              disabled={isBusy}
                              aria-pressed={selected}
                              onClick={() =>
                                void runGoalUpdate(goal.id, { status: statusOpt })
                              }
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors min-h-[36px] whitespace-nowrap ${
                                selected
                                  ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                              }`}
                            >
                              {getStatusText(statusOpt)}
                            </button>
                          );
                        },
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Reset weekly progress for ${goal.title}`}
                        onClick={() => void runGoalUpdate(goal.id, { resetWeek: true })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] dark:border-slate-700/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[36px]"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Remove ${goal.title}`}
                        onClick={() => void handleDelete(goal.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200/80 dark:border-red-900/60 px-2.5 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 min-h-[36px]"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>

                  {latestLog && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Latest update:{' '}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {latestLog.note || `${latestLog.newValue}/${goal.targetValue} ${goal.unitLabel}`}
                      </span>{' '}
                      <span aria-hidden="true">·</span>{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(latestLog.loggedAt).toLocaleDateString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </p>
                  )}
                </div>
              </MotionArticle>
            );
          })}
        </div>
      )}
    </div>
  );
};
