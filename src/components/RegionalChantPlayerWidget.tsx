import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Heart,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  REGION_PROFILES,
  type SpiritualRegionId,
} from '../data/spiritualEmotionalStories.ts';
import {
  REGIONAL_CHANT_TRACKS,
  sacredAudioController,
  useSacredAudioState,
} from '../utils/sacredAudioEngine.ts';
import type { UserProfile } from '../types/grow-life.ts';

interface RegionalChantPlayerWidgetProps {
  currentUser: UserProfile | null;
  selectedRegion: SpiritualRegionId;
  variant?: 'compact' | 'full';
}

const TIMER_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Continuous' },
  { value: 3, label: '3m' },
  { value: 5, label: '5m' },
  { value: 10, label: '10m' },
];

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getFavChantsKey(userId?: string): string {
  return `grow_life_fav_chants_v1_${userId || 'guest'}`;
}

function loadFavChants(userId?: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getFavChantsKey(userId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const RegionalChantPlayerWidget: React.FC<RegionalChantPlayerWidgetProps> = ({
  currentUser,
  selectedRegion,
  variant = 'compact',
}) => {
  const { language } = useLanguage();
  const audioSnap = useSacredAudioState();
  const [expanded, setExpanded] = useState(variant === 'full');
  const [showAllRegions, setShowAllRegions] = useState(false);
  const [favChantIds, setFavChantIds] = useState<string[]>(() => loadFavChants(currentUser?.id));

  useEffect(() => {
    setFavChantIds(loadFavChants(currentUser?.id));
  }, [currentUser?.id]);

  // Cue first matching track for selectedRegion if nothing is actively playing
  useEffect(() => {
    if (audioSnap.isPlaying) return;
    const regionMatch = REGIONAL_CHANT_TRACKS.find((t) => t.region === selectedRegion);
    if (regionMatch) {
      sacredAudioController.selectTrackWithoutAutoplay(regionMatch.id);
    }
  }, [selectedRegion, audioSnap.isPlaying]);

  const orderedTracks = useMemo(() => {
    const regionalFirst = [...REGIONAL_CHANT_TRACKS].sort((a, b) => {
      const aScore = a.region === selectedRegion ? 2 : a.region === 'universal' ? 1 : 0;
      const bScore = b.region === selectedRegion ? 2 : b.region === 'universal' ? 1 : 0;
      return bScore - aScore;
    });
    if (showAllRegions) return regionalFirst;
    const matched = regionalFirst.filter(
      (t) => t.region === selectedRegion || t.region === 'universal',
    );
    return matched.length > 0 ? matched : regionalFirst;
  }, [selectedRegion, showAllRegions]);

  const poolIds = useMemo(() => orderedTracks.map((t) => t.id), [orderedTracks]);

  const activeTrack =
    REGIONAL_CHANT_TRACKS.find((t) => t.id === audioSnap.activeTrackId) ||
    orderedTracks[0] ||
    REGIONAL_CHANT_TRACKS[0];

  const isFav = favChantIds.includes(activeTrack.id);
  const progressPct = Math.min(
    100,
    Math.round((audioSnap.elapsedSec / Math.max(1, activeTrack.durationSec)) * 100),
  );
  const regionLabel = REGION_PROFILES[selectedRegion].label;

  const toggleFavoriteChant = (chantId: string) => {
    setFavChantIds((prev) => {
      const next = prev.includes(chantId)
        ? prev.filter((id) => id !== chantId)
        : [...prev, chantId];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getFavChantsKey(currentUser?.id), JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
      }
      return next;
    });
  };

  return (
    <div
      aria-label="Daily regional spiritual chants and meditative mantras audio player"
      className="rounded-2xl border border-[#D5E0D9] dark:border-slate-700 bg-gradient-to-br from-[#F9FBF9] via-white to-[#FBF8F1] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/90 p-4 space-y-3 shadow-xs"
    >
      {/* Top Bar: Audio Header + Live Wave + Expand/Collapse */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${activeTrack.accentGradient} text-white shadow-xs shrink-0`}
          >
            <Headphones className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
              Sacred Chants &amp; Hindi Mantras · {regionLabel}
            </p>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              {activeTrack.title[language]}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Gentle 4-bar harmonic wave (compositor scaleY animation only) */}
          <div
            aria-hidden="true"
            className="flex h-5 items-end gap-0.5 px-1"
            title={audioSnap.isPlaying ? 'Chant playing' : 'Paused'}
          >
            {[0.45, 0.9, 0.65, 1].map((base, idx) => (
              <motion.span
                key={idx}
                animate={
                  audioSnap.isPlaying
                    ? { scaleY: [base, 0.3, 1, base] }
                    : { scaleY: 0.35 }
                }
                transition={
                  audioSnap.isPlaying
                    ? {
                        duration: 1.1 + idx * 0.18,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                    : { duration: 0.2 }
                }
                className="w-1 h-4 origin-bottom rounded-full bg-gradient-to-t from-amber-500 to-violet-600 dark:from-amber-400 dark:to-violet-400"
              />
            ))}
          </div>

          {audioSnap.remainingTimerSec !== null && (
            <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-800 dark:text-amber-300">
              {formatClock(audioSnap.remainingTimerSec)}
            </span>
          )}

          {variant === 'compact' && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
              className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[36px] whitespace-nowrap"
            >
              {expanded ? (
                <>
                  <span>Less</span>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>Chants ({orderedTracks.length})</span>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mantra Script Line & Meaning */}
      <div className="space-y-0.5">
        <p className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-200 leading-snug">
          {activeTrack.chantLine}
        </p>
        <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
          {activeTrack.meaning[language]}
          <span aria-hidden="true"> · </span>
          <span className="text-slate-600 dark:text-slate-400">{activeTrack.acousticsLabel}</span>
        </p>
      </div>

      {/* Playback Controls & Live Scrubber */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => sacredAudioController.stepTrack(-1, poolIds)}
              aria-label="Previous chant"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 grow-life-press"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (audioSnap.activeTrackId !== activeTrack.id && !audioSnap.isPlaying) {
                  sacredAudioController.playTrack(activeTrack.id);
                } else {
                  sacredAudioController.togglePlay();
                }
              }}
              aria-label={audioSnap.isPlaying ? 'Pause chant' : 'Play chant'}
              className={`inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r ${activeTrack.accentGradient} px-4 text-xs font-semibold text-white shadow-sm hover:brightness-105 whitespace-nowrap grow-life-press`}
            >
              {audioSnap.isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-white" aria-hidden="true" />
                  <span>Pause Chant</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                  <span>Listen Calmly</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => sacredAudioController.stepTrack(1, poolIds)}
              aria-label="Next chant"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 grow-life-press"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={audioSnap.voiceGuided}
              onClick={() => sacredAudioController.toggleVoiceGuided()}
              className={`rounded-xl border px-3 py-2 text-[11px] font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
                audioSnap.voiceGuided
                  ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                  : 'border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              {audioSnap.voiceGuided ? 'Hindi Mantra Voice On' : 'Hindi Mantra Voice Off'}
            </button>

            <button
              type="button"
              aria-label={isFav ? 'Remove chant from favorites' : 'Save favorite chant'}
              aria-pressed={isFav}
              onClick={() => toggleFavoriteChant(activeTrack.id)}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                isFav
                  ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300'
                  : 'border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>
          </div>
        </div>

        {/* Time & Scrub Bar */}
        <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span className="w-10 text-left shrink-0">{formatClock(audioSnap.elapsedSec)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, activeTrack.durationSec - 1)}
            value={Math.min(activeTrack.durationSec - 1, audioSnap.elapsedSec)}
            aria-label="Seek within chant track"
            onChange={(e) => sacredAudioController.seekTo(Number(e.target.value))}
            className="flex-1 h-1.5 accent-violet-600 dark:accent-amber-400 cursor-pointer"
          />
          <span className="w-10 text-right shrink-0">{formatClock(activeTrack.durationSec)}</span>
          <span className="sr-only">{progressPct}% elapsed</span>
        </div>
      </div>

      {/* Expanded Section: Volume, Meditation Timer, Regional Playlist */}
      {expanded && (
        <div className="pt-3 border-t border-slate-200/75 dark:border-slate-800 space-y-3">
          {/* Volume & Sleep Timer Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-[160px] flex-1 max-w-xs">
              <button
                type="button"
                aria-label={audioSnap.volume === 0 ? 'Unmute volume' : 'Mute volume'}
                onClick={() =>
                  sacredAudioController.setVolume(audioSnap.volume === 0 ? 0.65 : 0)
                }
                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                {audioSnap.volume === 0 ? (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(audioSnap.volume * 100)}
                aria-label="Chant volume"
                onChange={(e) => sacredAudioController.setVolume(Number(e.target.value) / 100)}
                className="flex-1 h-1.5 accent-emerald-600 dark:accent-emerald-400 cursor-pointer"
              />
              <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 w-8 text-right">
                {Math.round(audioSnap.volume * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
              {TIMER_OPTIONS.map((opt) => {
                const active = audioSnap.timerMinutes === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => sacredAudioController.setTimerMinutes(opt.value)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold min-h-[32px] whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-emerald-600'
                        : 'border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Playlist Header & Region Scope Toggle */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-100">
              Daily Mantras &amp; Regional Chants ({orderedTracks.length})
            </span>
            <button
              type="button"
              onClick={() => setShowAllRegions((prev) => !prev)}
              className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:underline whitespace-nowrap"
            >
              {showAllRegions ? `Filter to ${regionLabel}` : 'Show All 10 Chants'}
            </button>
          </div>

          {/* Clean Hairline List of Chants (No nested cards-within-cards clutter) */}
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90 overflow-hidden">
            {orderedTracks.map((track) => {
              const isCurrent = track.id === activeTrack.id;
              const isTrackPlaying = isCurrent && audioSnap.isPlaying;
              const trackFav = favChantIds.includes(track.id);

              return (
                <div
                  key={track.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                    isCurrent
                      ? 'bg-amber-50/70 dark:bg-amber-950/30'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isTrackPlaying) {
                        sacredAudioController.togglePlay();
                      } else {
                        sacredAudioController.playTrack(track.id);
                      }
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
                        isCurrent
                          ? `bg-gradient-to-br ${track.accentGradient} text-white`
                          : 'bg-[#F2F5F3] dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isTrackPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {track.title[language]}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {track.traditionLabel}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">
                          {formatClock(track.durationSec)}
                        </span>
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={
                      trackFav
                        ? `Remove ${track.title.English} from favorites`
                        : `Favorite ${track.title.English}`
                    }
                    onClick={() => toggleFavoriteChant(track.id)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        trackFav ? 'fill-rose-500 text-rose-500' : ''
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
