import React from 'react';
import {
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type {
  ReelAlgorithmPreset,
  ReelBehavioralSignals,
  SmartRankedReelEntry,
} from './reelRankingEngine.ts';
import { getDaypartContext, getTopAffinityTopics } from './reelRankingEngine.ts';

interface ReelAlgorithmInsightsCardProps {
  activeEntry: SmartRankedReelEntry;
  preset: ReelAlgorithmPreset;
  setPreset: (preset: ReelAlgorithmPreset) => void;
  signals: ReelBehavioralSignals;
  isBoosted: boolean;
  onBoostMoreLikeThis: () => void;
  onShowLess: () => void;
  onResetSignals: () => void;
}

const PRESET_LABELS: Array<{ id: ReelAlgorithmPreset; label: string }> = [
  { id: 'smart', label: 'Smart Mix' },
  { id: 'helpful', label: 'Most Helpful' },
  { id: 'fresh', label: 'Fresh First' },
  { id: 'calm', label: 'Calm Mode' },
];

const METRIC_ROWS: Array<{
  key: keyof SmartRankedReelEntry['breakdown'];
  label: string;
  barClass: string;
}> = [
  { key: 'affinity', label: 'Personal Fit', barClass: 'bg-emerald-600 dark:bg-emerald-400' },
  { key: 'trust', label: 'Clinical Trust', barClass: 'bg-teal-600 dark:bg-teal-400' },
  { key: 'engagement', label: 'Community Value', barClass: 'bg-sky-600 dark:bg-sky-400' },
  { key: 'freshness', label: 'Freshness', barClass: 'bg-amber-500 dark:bg-amber-400' },
];

export const ReelAlgorithmInsightsCard: React.FC<ReelAlgorithmInsightsCardProps> = ({
  activeEntry,
  preset,
  setPreset,
  signals,
  isBoosted,
  onBoostMoreLikeThis,
  onShowLess,
  onResetSignals,
}) => {
  const topTopics = getTopAffinityTopics(signals, 3);
  const daypart = getDaypartContext();
  const hasSignals =
    signals.watchedReelIds.length > 0 ||
    signals.completedReelIds.length > 0 ||
    signals.dismissedReelIds.length > 0 ||
    topTopics.length > 0;

  return (
    <div
      data-testid="reel-algorithm-insights"
      className="grow-life-bento-card rounded-3xl border border-[#D5E2DA] dark:border-slate-800 p-4 sm:p-5 space-y-4"
    >
      {/* Header + Match Score */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Why This Reel · {daypart.label}</span>
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
            {activeEntry.reason}
          </p>
        </div>
        <div className="text-right shrink-0">
          <span className="block font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 leading-none">
            {activeEntry.matchPct}%
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Match
          </span>
        </div>
      </div>

      {/* Algorithm Tuning Presets */}
      <div
        role="group"
        aria-label="Reel ranking mode"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-[#EAF1EC] dark:bg-slate-800/80 p-1"
      >
        {PRESET_LABELS.map((item) => {
          const active = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setPreset(item.id)}
              className={`flex-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap min-h-[34px] transition-colors grow-life-press ${
                active
                  ? 'bg-white text-emerald-900 shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 4-Factor Ranking Breakdown Bars */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {METRIC_ROWS.map((row) => {
          const val = activeEntry.breakdown[row.key];
          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-600 dark:text-slate-300">{row.label}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                  {val}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                  style={{ width: `${val}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Feedback Actions & Learned Taste Summary */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="reel-more-like-this-btn"
            onClick={onBoostMoreLikeThis}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold min-h-[36px] transition-colors grow-life-press ${
              isBoosted
                ? 'bg-emerald-700 text-white'
                : 'border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 hover:text-emerald-800 dark:hover:text-emerald-300'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
            {isBoosted ? 'Boosted' : 'More like this'}
          </button>

          <button
            type="button"
            data-testid="reel-show-less-btn"
            onClick={onShowLess}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-rose-300 hover:text-rose-700 dark:hover:text-rose-300 min-h-[36px] transition-colors grow-life-press"
          >
            <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
            Show less
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          {signals.completedReelIds.length > 0 && (
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {signals.completedReelIds.length} finished
            </span>
          )}
          {hasSignals && (
            <button
              type="button"
              onClick={onResetSignals}
              className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset feed
            </button>
          )}
        </div>
      </div>

      {topTopics.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <Sparkles className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="font-semibold">Tuned toward:</span>
          {topTopics.map((item, idx) => (
            <span key={item.topic} className="font-medium text-emerald-800 dark:text-emerald-300">
              {item.topic}
              {idx < topTopics.length - 1 ? ' ·' : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
