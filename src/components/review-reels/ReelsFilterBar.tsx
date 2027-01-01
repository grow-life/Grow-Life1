import React from 'react';
import { Clock, Flame, Search, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import type { PeopleFilterTab } from '../reels/CommunityProfilesDirectory.tsx';
import type { SocialTopicTag, UserProfile } from '../../types/grow-life.ts';
import {
  TOPIC_OPTIONS,
  type ReelFormatFilter,
  type ReelPlaylistFilter,
  type ReelsViewMode,
} from './reelConstants.ts';

interface ReelsFilterBarProps {
  viewMode: ReelsViewMode;
  setViewMode: (mode: ReelsViewMode) => void;
  setPeopleFilter: (filter: PeopleFilterTab) => void;
  feedScope: 'all' | 'following';
  setFeedScope: (scope: 'all' | 'following') => void;
  currentUser: UserProfile | null;
  myFollowingCount: number;
  reelFormatFilter: ReelFormatFilter;
  setReelFormatFilter: (filter: ReelFormatFilter) => void;
  reelPlaylist: ReelPlaylistFilter;
  setReelPlaylist: (playlist: ReelPlaylistFilter) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedTopic: SocialTopicTag | 'All';
  setSelectedTopic: (topic: SocialTopicTag | 'All') => void;
  setActiveIndex: (idx: number) => void;
  setProgressPct: (pct: number) => void;
  onRequireAuth: (portal?: 'patient' | 'staff') => void;
}

const PLAYLIST_ITEMS = [
  { id: 'all', label: 'All Collections', Icon: Sparkles },
  { id: 'trending', label: 'Most Loved Doctors', Icon: Flame },
  { id: 'quick', label: 'Quick ≤42s Drills', Icon: Clock },
  { id: 'mind_sleep', label: 'Sleep & Calm Mind', Icon: Sun },
  { id: 'family_emergency', label: 'Family & Emergency', Icon: ShieldCheck },
] as const;

const FORMAT_ITEMS = [
  { id: 'all', label: 'All Formats' },
  { id: 'educational_video', label: 'Doctor Edu' },
  { id: 'fitness_reel', label: 'Fitness' },
  { id: 'patient_review', label: 'Stories' },
] as const;

export const ReelsFilterBar: React.FC<ReelsFilterBarProps> = ({
  viewMode,
  setViewMode,
  setPeopleFilter,
  feedScope,
  setFeedScope,
  currentUser,
  myFollowingCount,
  reelFormatFilter,
  setReelFormatFilter,
  reelPlaylist,
  setReelPlaylist,
  searchQuery,
  setSearchQuery,
  selectedTopic,
  setSelectedTopic,
  setActiveIndex,
  setProgressPct,
  onRequireAuth,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'feed' && (
            <div className="inline-flex rounded-xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#EAF1EC] dark:bg-slate-800/80 p-1 shadow-xs">
              <button
                type="button"
                data-testid="feed-scope-all"
                onClick={() => setFeedScope('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[34px] transition-colors ${
                  feedScope === 'all'
                    ? 'bg-white dark:bg-emerald-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                All Community
              </button>
              <button
                type="button"
                data-testid="feed-scope-following"
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth('patient');
                    return;
                  }
                  setFeedScope('following');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[34px] transition-colors ${
                  feedScope === 'following'
                    ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Following ({myFollowingCount})
              </button>
            </div>
          )}

          {viewMode === 'reels' && (
            <div
              aria-label="Filter reels by format"
              className="inline-flex rounded-xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#EAF1EC] dark:bg-slate-800/80 p-1 shadow-xs overflow-x-auto no-scrollbar max-w-full"
            >
              {FORMAT_ITEMS.map((fmt) => {
                const active = reelFormatFilter === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      setReelFormatFilter(fmt.id);
                      setActiveIndex(0);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[34px] transition-colors ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <label className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Search doctors, reels, recovery tips…"
              aria-label="Search reels and healing feed"
              className="w-full rounded-xl border border-[#D5E2DA] dark:border-slate-700/80 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[38px]"
            />
          </label>

          {viewMode === 'feed' && (
            <button
              type="button"
              onClick={() => {
                setPeopleFilter('all');
                setViewMode('people');
              }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              Find Doctors →
            </button>
          )}
        </div>
      </div>

      {/* Curated Care Playlists Row inside Reels Stage */}
      {viewMode === 'reels' && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          {PLAYLIST_ITEMS.map((pl) => {
            const active = reelPlaylist === pl.id;
            const PlIcon = pl.Icon;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  setReelPlaylist(pl.id);
                  setActiveIndex(0);
                  setProgressPct(0);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] transition-all grow-life-press ${
                  active
                    ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-xs'
                    : 'border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <PlIcon className="w-3.5 h-3.5" />
                {pl.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {(['All', ...TOPIC_OPTIONS] as const).map((t) => {
          const active = selectedTopic === t;
          const activeGrad =
            t === 'All'
              ? 'bg-gradient-to-r from-emerald-700 via-teal-600 to-emerald-600 text-white shadow-xs'
              : t === 'Patient Story'
                ? 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-xs'
                : t === 'Fitness & Mobility'
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-xs'
                  : t === 'Ayurveda & Mind'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs'
                    : t === 'Medical Education'
                      ? 'bg-gradient-to-r from-sky-600 to-cyan-600 text-white shadow-xs'
                      : t === 'Nutrition & Wellness'
                        ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-xs'
                        : 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-xs';
          return (
            <button
              key={t}
              type="button"
              onClick={() => {
                setSelectedTopic(t);
                setActiveIndex(0);
              }}
              className={`grow-life-press rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all min-h-[38px] ${
                active
                  ? activeGrad
                  : 'border border-[#D5E2DA] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50/50 dark:hover:bg-slate-700'
              }`}
            >
              {t}
            </button>
          );
        })}
      </div>
    </div>
  );
};
