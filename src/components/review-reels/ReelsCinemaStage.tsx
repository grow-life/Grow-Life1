import React, { useEffect, useState } from 'react';
import { SharedCardExpandMotion } from '../navigation/SharedCardExpandMotion.tsx';
import {
  BadgeCheck,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  Heart,
  Lightbulb,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Repeat,
  Send,
  Share2,
  SkipForward,
  Sparkles,
  Star,
  ThumbsDown,
  Undo2,
  UserCheck,
  UserPlus,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MotionArticle, MotionCard } from '../MotionCard.tsx';
import { ReelsFeedSkeleton } from '../SkeletonLoaders.tsx';
import { resolveApiUrl } from '../../utils/apiUrl.ts';
import type {
  CommunityProfileSummary,
  ReviewReelItem,
  StaffMember,
  UserProfile,
} from '../../types/grow-life.ts';
import type { ChoiceEventKind } from '../../utils/patientRecommendationEngine.ts';
import { ReelAlgorithmInsightsCard } from './ReelAlgorithmInsightsCard.tsx';
import type {
  ReelAlgorithmPreset,
  ReelBehavioralSignals,
  SmartRankedReelEntry,
} from './reelRankingEngine.ts';

export type OrderedReelEntry = SmartRankedReelEntry;

export interface ReelsCinemaStageProps {
  currentUser: UserProfile | null;
  isLoading: boolean;
  reels: ReviewReelItem[];
  orderedReels: ReviewReelItem[];
  orderedEntries: SmartRankedReelEntry[];
  activeReel: ReviewReelItem | null | undefined;
  safeIndex: number;
  staffList: StaffMember[];
  favoriteStaffIds: string[];
  profileByKey: Map<string, CommunityProfileSummary>;
  resolveAccountKey: (rawId?: string) => string;
  myFollowingCount: number;
  feedMode: 'for_you' | 'following' | 'latest';
  setFeedMode: React.Dispatch<React.SetStateAction<'for_you' | 'following' | 'latest'>>;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  progressPct: number;
  setProgressPct: React.Dispatch<React.SetStateAction<number>>;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  playbackSpeed: 1 | 1.5;
  setPlaybackSpeed: React.Dispatch<React.SetStateAction<1 | 1.5>>;
  isSpeakingReel: boolean;
  toggleSpeakReel: (reel: ReviewReelItem) => void;
  heartBurstReelId: string | null;
  reelCommentsOpen: boolean;
  setReelCommentsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  reelCommentDraft: string;
  setReelCommentDraft: React.Dispatch<React.SetStateAction<string>>;
  reelVideoRef: React.RefObject<HTMLVideoElement | null>;
  setSelectedProfileKey: React.Dispatch<React.SetStateAction<string | null>>;
  onRequireAuth: (portal?: 'patient' | 'staff') => void;
  onDoubleTapReel: (reel: ReviewReelItem) => void;
  onToggleReelLike: (reel: ReviewReelItem) => Promise<void>;
  onToggleReelBookmark: (reel: ReviewReelItem) => Promise<void>;
  onAddReelComment: (reelId: string) => Promise<void>;
  onToggleFollow: (targetKey: string) => Promise<void>;
  onShareReel?: (reel: ReviewReelItem) => Promise<void>;
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onStartVideoConsult?: (staffId: string) => void;
  onBookWithStaff?: (staffId: string) => void;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  algorithmPreset: ReelAlgorithmPreset;
  setAlgorithmPreset: (preset: ReelAlgorithmPreset) => void;
  reelSignals: ReelBehavioralSignals;
  autoAdvance: boolean;
  setAutoAdvance: React.Dispatch<React.SetStateAction<boolean>>;
  loopReel: boolean;
  setLoopReel: React.Dispatch<React.SetStateAction<boolean>>;
  lastDismissedReel: ReviewReelItem | null;
  onBoostReel: (reel: ReviewReelItem) => void;
  onDismissReel: (reel: ReviewReelItem) => void;
  onUndoDismissReel: () => void;
  onResetReelSignals: () => void;
  onReelVideoCompleted: (reel: ReviewReelItem) => void;
}

export const ReelsCinemaStage: React.FC<ReelsCinemaStageProps> = ({
  currentUser,
  isLoading,
  reels,
  orderedReels,
  orderedEntries,
  activeReel,
  safeIndex,
  staffList,
  favoriteStaffIds,
  profileByKey,
  resolveAccountKey,
  myFollowingCount,
  feedMode,
  setFeedMode,
  setActiveIndex,
  progressPct,
  setProgressPct,
  isPlaying,
  setIsPlaying,
  playbackSpeed,
  setPlaybackSpeed,
  isSpeakingReel,
  toggleSpeakReel,
  heartBurstReelId,
  reelCommentsOpen,
  setReelCommentsOpen,
  reelCommentDraft,
  setReelCommentDraft,
  reelVideoRef,
  setSelectedProfileKey,
  onRequireAuth,
  onDoubleTapReel,
  onToggleReelLike,
  onToggleReelBookmark,
  onAddReelComment,
  onToggleFollow,
  onShareReel,
  onToggleFavoriteStaff,
  onStartVideoConsult,
  onBookWithStaff,
  onTrackChoice,
  algorithmPreset,
  setAlgorithmPreset,
  reelSignals,
  autoAdvance,
  setAutoAdvance,
  loopReel,
  setLoopReel,
  lastDismissedReel,
  onBoostReel,
  onDismissReel,
  onUndoDismissReel,
  onResetReelSignals,
  onReelVideoCompleted,
}) => {
  const [showKeyTipOverlay, setShowKeyTipOverlay] = useState(false);

  useEffect(() => {
    setShowKeyTipOverlay(false);
  }, [activeReel?.id]);

  const activeEntry = orderedEntries[safeIndex] ?? null;
  const activeCreatorKey = activeReel
    ? resolveAccountKey(
        activeReel.authorAccountKey ||
          activeReel.authorId ||
          (activeReel.contentType === 'educational_video' ||
          activeReel.contentType === 'fitness_reel'
            ? activeReel.staffId
            : activeReel.patientId),
      )
    : '';
  const activeCreatorProf = activeCreatorKey ? profileByKey.get(activeCreatorKey) : null;
  const activeCreatorName =
    activeReel?.authorName || activeReel?.patientName || activeReel?.staffName || 'Creator';
  const isSelfActiveReel = Boolean(currentUser && activeCreatorKey === currentUser.id);
  const isFollowingActiveCreator = Boolean(activeCreatorProf?.isFollowing);
  const activeCreatorFollowsYou = Boolean(activeCreatorProf?.followsYou);
  const isActiveReelBoosted = Boolean(
    activeReel && reelSignals.boostedReelIds.includes(activeReel.id),
  );

  const nextIdx = orderedReels.length > 0 ? (safeIndex + 1) % orderedReels.length : 0;
  const nextReel = orderedReels.length > 1 ? orderedReels[nextIdx] : null;
  const nextEntry = orderedEntries.length > 1 ? orderedEntries[nextIdx] : null;
  const visibleProgressReels = orderedReels.slice(0, 12);

  return (
    <div
      className="space-y-5"
      data-testid="instagram-reels-stage-view"
      onKeyDown={(e) => {
        if (orderedReels.length === 0) return;
        if (e.key === 'ArrowRight') {
          setActiveIndex((prev) => (prev + 1) % orderedReels.length);
          setProgressPct(0);
        } else if (e.key === 'ArrowLeft') {
          setActiveIndex((prev) => (prev - 1 + orderedReels.length) % orderedReels.length);
          setProgressPct(0);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#EAF1EC] dark:bg-slate-800/80 p-1 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setFeedMode('for_you');
              setActiveIndex(0);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[34px] transition-colors ${
              feedMode === 'for_you'
                ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            For You
          </button>
          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequireAuth('patient');
                return;
              }
              setFeedMode('following');
              setActiveIndex(0);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[34px] transition-colors ${
              feedMode === 'following'
                ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Following ({myFollowingCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedMode('latest');
              setActiveIndex(0);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[34px] transition-colors ${
              feedMode === 'latest'
                ? 'bg-slate-900 dark:bg-teal-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            All Reels ({reels.length})
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          {orderedReels.length > 0 && (
            <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
              Reel {safeIndex + 1} / {orderedReels.length}
            </span>
          )}
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#EAF1EC] dark:bg-slate-800/80 p-0.5">
            <button
              type="button"
              data-testid="reel-autonext-toggle"
              aria-pressed={autoAdvance}
              onClick={() => {
                setAutoAdvance((prev) => {
                  const next = !prev;
                  if (next) setLoopReel(false);
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold min-h-[28px] transition-colors ${
                autoAdvance && !loopReel
                  ? 'bg-white text-emerald-800 shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SkipForward className="w-3 h-3" aria-hidden="true" />
              Auto-Next
            </button>
            <button
              type="button"
              data-testid="reel-loop-toggle"
              aria-pressed={loopReel}
              onClick={() => {
                setLoopReel((prev) => {
                  const next = !prev;
                  if (next) setAutoAdvance(false);
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold min-h-[28px] transition-colors ${
                loopReel
                  ? 'bg-white text-emerald-800 shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Repeat className="w-3 h-3" aria-hidden="true" />
              Loop
            </button>
          </div>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span className="hidden sm:inline">Double-tap to like · Tap Listen for voice</span>
        </div>
      </div>

      {lastDismissedReel && (
        <div
          data-testid="reel-dismiss-undo-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200"
        >
          <span className="min-w-0 truncate">
            Hidden <span className="font-semibold">“{lastDismissedReel.title}”</span> from For You.
          </span>
          <button
            type="button"
            onClick={onUndoDismissReel}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-900 dark:bg-amber-500 px-3 py-1 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 min-h-[30px] shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            Undo
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <MotionCard delayIndex={2} className="lg:col-span-5 flex justify-center relative">
          {activeReel ? (
            <div className="relative w-full max-w-[390px]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-[2.25rem] bg-gradient-to-br from-emerald-500/20 via-teal-400/10 to-rose-500/20 blur-xl dark:from-emerald-500/25 dark:to-rose-500/20"
              />
              <SharedCardExpandMotion
                key={activeReel.id}
                placement="inline"
                onClick={() => onDoubleTapReel(activeReel)}
                className="relative w-full aspect-[9/16] max-h-[660px] overflow-hidden rounded-3xl border border-white/25 dark:border-slate-700 bg-slate-950 text-white flex flex-col justify-between cursor-pointer select-none shadow-2xl"
              >
                {activeReel.mediaType === 'video' && (activeReel.hlsUrl || activeReel.videoUrl) ? (
                  <video
                    ref={reelVideoRef}
                    src={resolveApiUrl(activeReel.hlsUrl || activeReel.videoUrl || '')}
                    poster={activeReel.coverImageUrl}
                    controls
                    loop={loopReel}
                    preload="metadata"
                    playsInline
                    onTimeUpdate={(e) => {
                      const el = e.currentTarget;
                      if (el.duration > 0) {
                        setProgressPct(Math.min(100, (el.currentTime / el.duration) * 100));
                      }
                    }}
                    onEnded={() => {
                      onReelVideoCompleted(activeReel);
                      if (loopReel) {
                        setProgressPct(0);
                        return;
                      }
                      if (autoAdvance && orderedReels.length > 0) {
                        setActiveIndex((prev) => (prev + 1) % orderedReels.length);
                        setProgressPct(0);
                      }
                    }}
                    className="absolute inset-0 h-full w-full object-cover opacity-95"
                  />
                ) : (
                  <img
                    src={activeReel.coverImageUrl}
                    alt={activeReel.title}
                    referrerPolicy="no-referrer"
                    className={`absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-1000 ${
                      isPlaying ? 'scale-105' : 'scale-100'
                    }`}
                    decoding="async"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/94 via-black/30 to-black/60"
                />

                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center transition-all duration-500 ${
                    heartBurstReelId === activeReel.id
                      ? 'opacity-100 scale-125'
                      : 'opacity-0 scale-50'
                  }`}
                >
                  <Heart className="w-20 h-20 fill-rose-500 text-white drop-shadow-lg" />
                </div>

                <div className="relative z-10 p-4 space-y-3">
                  <div className="flex items-center gap-1">
                    {visibleProgressReels.map((r, idx) => (
                      <button
                        key={r.id}
                        type="button"
                        aria-label={`Jump to reel ${idx + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveIndex(idx);
                          setProgressPct(0);
                          onTrackChoice?.({
                            kind: 'watch_reel',
                            staffId: r.staffId,
                            topicLabel: r.topicTag || r.serviceName,
                          });
                        }}
                        className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden"
                      >
                        <div
                          className="h-full bg-white transition-all duration-200"
                          style={{
                            width:
                              idx < safeIndex
                                ? '100%'
                                : idx === safeIndex
                                  ? `${Math.min(100, progressPct)}%`
                                  : '0%',
                          }}
                        />
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (activeCreatorKey) setSelectedProfileKey(activeCreatorKey);
                        }}
                        className="flex items-center gap-2 min-w-0 text-left group"
                      >
                        <div className="grow-life-insta-ring p-[2px] rounded-full shrink-0">
                          <div className="h-9 w-9 rounded-full overflow-hidden border border-black bg-slate-800">
                            <img
                              src={
                                activeReel.authorAvatarUrl ||
                                staffList.find((s) => s.id === activeReel.staffId)?.avatarUrl ||
                                activeReel.coverImageUrl
                              }
                              alt={activeCreatorName}
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-bold text-white truncate group-hover:underline">
                              {activeCreatorName}
                            </span>
                            {(activeReel.authorRole === 'staff' || activeCreatorProf?.verifiedClinician) && (
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                          </div>
                          <p className="text-[10px] text-white/75 truncate">
                            {activeReel.topicTag || activeReel.serviceName}
                          </p>
                        </div>
                      </button>

                      {!isSelfActiveReel && activeCreatorKey && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onToggleFollow(activeCreatorKey);
                          }}
                          className={`rounded-lg px-2 py-1 text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                            isFollowingActiveCreator
                              ? 'bg-white/20 text-white backdrop-blur-xs'
                              : 'bg-emerald-500 text-white hover:bg-emerald-400'
                          }`}
                        >
                          {isFollowingActiveCreator
                            ? 'Following'
                            : activeCreatorFollowsYou
                              ? 'Follow Back'
                              : 'Follow'}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSpeakReel(activeReel);
                        }}
                        aria-label={isSpeakingReel ? 'Stop voice narration' : 'Listen to reel'}
                        className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-xs transition-colors ${
                          isSpeakingReel
                            ? 'bg-emerald-500 text-white'
                            : 'bg-black/45 text-white hover:bg-black/65'
                        }`}
                      >
                        {isSpeakingReel ? (
                          <Volume2 className="w-3.5 h-3.5" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPlaybackSpeed((s) => (s === 1 ? 1.5 : 1));
                        }}
                        aria-label="Toggle playback speed"
                        className="flex h-8 px-2 items-center justify-center rounded-full bg-black/45 text-[10px] font-mono font-bold text-white hover:bg-black/65 backdrop-blur-xs"
                      >
                        {playbackSpeed}x
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveIndex(
                            (prev) => (prev - 1 + orderedReels.length) % orderedReels.length,
                          );
                          setProgressPct(0);
                        }}
                        aria-label="Previous reel"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65 backdrop-blur-xs"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsPlaying((p) => !p);
                        }}
                        aria-label={isPlaying ? 'Pause reel' : 'Play reel'}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65 backdrop-blur-xs"
                      >
                        {isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 ml-0.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveIndex((prev) => (prev + 1) % orderedReels.length);
                          setProgressPct(0);
                        }}
                        aria-label="Next reel"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65 backdrop-blur-xs"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {activeEntry && (
                    <div className="flex items-center gap-2 rounded-xl bg-black/45 px-2.5 py-1.5 text-[10px] text-white/95 backdrop-blur-xs border border-white/15">
                      <span className="font-mono font-bold tabular-nums text-emerald-300 shrink-0">
                        {activeEntry.matchPct}% Match
                      </span>
                      <span aria-hidden="true" className="text-white/40">
                        ·
                      </span>
                      <span className="truncate font-medium">{activeEntry.reason}</span>
                    </div>
                  )}
                </div>

                {showKeyTipOverlay && activeReel.clinicalKeyTakeaway && (
                  <div
                    data-testid="reel-key-tip-overlay"
                    onClick={(e) => e.stopPropagation()}
                    className="relative z-20 mx-4 rounded-2xl border border-emerald-300/40 bg-emerald-950/90 p-3.5 text-left text-white shadow-xl backdrop-blur-md space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                        <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                        Key Clinical Tip
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowKeyTipOverlay(false);
                        }}
                        className="text-[10px] font-semibold text-white/75 hover:text-white"
                      >
                        Close
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-white/95">
                      {activeReel.clinicalKeyTakeaway}
                    </p>
                  </div>
                )}

                <div className="relative z-10 p-4 flex items-end justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                      {activeReel.contentType === 'educational_video' ||
                      activeReel.contentType === 'fitness_reel' ? (
                        <span className="text-emerald-300">
                          {activeReel.contentType === 'fitness_reel'
                            ? 'Fitness Mobility Drill'
                            : 'Educational Video Reel'}
                          {activeReel.staffId && activeReel.staffName && activeReel.staffName !== activeCreatorName
                            ? ` · with ${activeReel.staffName}`
                            : ''}
                        </span>
                      ) : (
                        <>
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span className="font-mono tabular-nums">{activeReel.rating}.0</span>
                          <span className="text-white/80 truncate">
                            · with {activeReel.staffName}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-bold font-display leading-snug text-white line-clamp-2">
                      {activeReel.title}
                    </h3>

                    <p className="text-xs leading-relaxed text-white/90 line-clamp-2">
                      {activeReel.caption}
                    </p>

                    {activeReel.recoveryOutcome && (
                      <p className="text-[11px] font-medium text-rose-200 line-clamp-1">
                        Recovery: {activeReel.recoveryOutcome}
                      </p>
                    )}

                    <div className="flex items-center gap-1.5 pt-1 text-[11px] text-white/80">
                      <Music2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate font-medium">
                        {activeReel.serviceName} · {activeReel.durationSec}s
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-2.5 shrink-0 pb-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleReelLike(activeReel);
                      }}
                      aria-label="Like reel"
                      className="flex flex-col items-center gap-0.5 text-white grow-life-press min-w-[44px]"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 backdrop-blur-xs hover:bg-black/65">
                        <Heart
                          className={`w-5 h-5 ${
                            currentUser && activeReel.likedByUserIds.includes(currentUser.id)
                              ? 'fill-rose-500 text-rose-500'
                              : 'text-white'
                          }`}
                        />
                      </span>
                      <span className="text-[11px] font-mono font-bold tabular-nums">
                        {activeReel.likesCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReelCommentsOpen((prev) => !prev);
                      }}
                      aria-label="Comment on reel"
                      className="flex flex-col items-center gap-0.5 text-white grow-life-press min-w-[44px]"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 backdrop-blur-xs hover:bg-black/65">
                        <MessageCircle className="w-4.5 h-4.5" />
                      </span>
                      <span className="text-[11px] font-mono font-bold tabular-nums">
                        {activeReel.comments?.length ?? 0}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleReelBookmark(activeReel);
                      }}
                      aria-label={
                        currentUser && (activeReel.bookmarkedByUserIds || []).includes(currentUser.id)
                          ? 'Remove saved reel'
                          : 'Save favorite reel'
                      }
                      className="flex flex-col items-center gap-0.5 text-white grow-life-press min-w-[44px]"
                    >
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-xs ${
                          currentUser && (activeReel.bookmarkedByUserIds || []).includes(currentUser.id)
                            ? 'bg-white text-slate-900'
                            : 'bg-black/45 text-white hover:bg-black/65'
                        }`}
                      >
                        <Bookmark
                          className={`w-4.5 h-4.5 ${
                            currentUser && (activeReel.bookmarkedByUserIds || []).includes(currentUser.id)
                              ? 'fill-slate-900'
                              : ''
                          }`}
                        />
                      </span>
                      <span className="text-[10px] font-semibold">Save</span>
                    </button>

                    {onShareReel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onShareReel(activeReel);
                        }}
                        aria-label="Share care story"
                        className="flex flex-col items-center gap-0.5 text-white grow-life-press min-w-[44px]"
                      >
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 backdrop-blur-xs hover:bg-black/65">
                          <Share2 className="w-4.5 h-4.5" />
                        </span>
                        <span className="text-[11px] font-mono font-bold tabular-nums">
                          {activeReel.sharesCount ?? 0}
                        </span>
                      </button>
                    )}

                    {activeReel.clinicalKeyTakeaway && (
                      <button
                        type="button"
                        data-testid="reel-key-tip-toggle"
                        aria-pressed={showKeyTipOverlay}
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowKeyTipOverlay((prev) => !prev);
                        }}
                        aria-label="Toggle key clinical tip"
                        className="flex flex-col items-center gap-0.5 text-white grow-life-press min-w-[44px]"
                      >
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-xs transition-colors ${
                            showKeyTipOverlay
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-black/45 text-white hover:bg-black/65'
                          }`}
                        >
                          <Lightbulb className="w-4.5 h-4.5" />
                        </span>
                        <span className="text-[10px] font-semibold">Tip</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDismissReel(activeReel);
                      }}
                      aria-label="Show less like this reel"
                      className="flex flex-col items-center gap-0.5 text-white grow-life-press min-w-[44px]"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 backdrop-blur-xs hover:bg-rose-600/80 transition-colors">
                        <ThumbsDown className="w-4 h-4" />
                      </span>
                      <span className="text-[10px] font-semibold">Less</span>
                    </button>

                    {activeReel.staffId && onStartVideoConsult && !isSelfActiveReel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTrackChoice?.({
                            kind: 'video_consult',
                            staffId: activeReel.staffId,
                            topicLabel: activeReel.staffName,
                          });
                          onStartVideoConsult(activeReel.staffId);
                        }}
                        aria-label="Video Call"
                        className="flex flex-col items-center gap-0.5 text-white grow-life-press min-w-[44px]"
                      >
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 shadow-md hover:bg-emerald-500">
                          <Video className="w-4.5 h-4.5" />
                        </span>
                        <span className="text-[10px] font-semibold">Call</span>
                      </button>
                    )}
                  </div>
                </div>
              </SharedCardExpandMotion>
            </div>
          ) : isLoading && reels.length === 0 ? (
            <ReelsFeedSkeleton count={1} label="Loading clinical review reels…" />
          ) : (
            <div className="w-full rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {feedMode === 'following'
                ? 'No reels from accounts you follow yet. Discover doctors & members in People.'
                : 'No reels match this filter or search query.'}
            </div>
          )}
        </MotionCard>

        <div className="lg:col-span-7 space-y-4">
          {activeReel && (
            <MotionCard
              delayIndex={2}
              className="grow-life-bento-card rounded-3xl border border-[#D5E2DA] dark:border-slate-800 p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    About This Reel · {activeCreatorName} ({activeReel.staffRole})
                  </p>
                  <h3 className="text-base font-bold font-display text-slate-900 dark:text-white leading-snug">
                    {activeReel.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeReel.caption}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {!isSelfActiveReel && activeCreatorKey && (
                    <button
                      type="button"
                      onClick={() => void onToggleFollow(activeCreatorKey)}
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold min-h-[38px] ${
                        isFollowingActiveCreator
                          ? 'border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          : 'bg-emerald-600 text-white hover:bg-emerald-500'
                      }`}
                    >
                      {isFollowingActiveCreator ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{activeCreatorFollowsYou ? 'Follow Back' : 'Follow'}</span>
                        </>
                      )}
                    </button>
                  )}
                  {activeReel.staffId && onToggleFavoriteStaff && (
                    <button
                      type="button"
                      onClick={() => void onToggleFavoriteStaff(activeReel.staffId)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold min-h-[38px] ${
                        favoriteStaffIds.includes(activeReel.staffId)
                          ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          favoriteStaffIds.includes(activeReel.staffId)
                            ? 'fill-rose-500 text-rose-500'
                            : ''
                        }`}
                      />
                      {favoriteStaffIds.includes(activeReel.staffId) ? 'Saved Dr' : 'Fav Dr'}
                    </button>
                  )}
                  {activeReel.staffId && onBookWithStaff && !isSelfActiveReel && (
                    <button
                      type="button"
                      onClick={() => {
                        onTrackChoice?.({
                          kind: 'book_staff',
                          staffId: activeReel.staffId,
                          topicLabel: activeReel.staffName,
                        });
                        onBookWithStaff(activeReel.staffId);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white min-h-[38px]"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Book Visit
                    </button>
                  )}
                </div>
              </div>

              {(activeReel.recoveryOutcome || activeReel.clinicalKeyTakeaway) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {activeReel.recoveryOutcome && (
                    <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25 px-3 py-2 text-xs text-rose-950 dark:text-rose-200">
                      <span className="font-semibold">Outcome:</span> {activeReel.recoveryOutcome}
                    </div>
                  )}
                  {activeReel.clinicalKeyTakeaway && (
                    <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-2 text-xs text-emerald-950 dark:text-emerald-200">
                      <span className="font-semibold">Clinical Tip:</span>{' '}
                      {activeReel.clinicalKeyTakeaway}
                    </div>
                  )}
                </div>
              )}

              {(reelCommentsOpen || (activeReel.comments && activeReel.comments.length > 0)) && (
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  {activeReel.comments && activeReel.comments.length > 0 && (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {activeReel.comments.map((cmt) => (
                        <div key={cmt.id} className="text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white mr-1.5">
                            {cmt.authorName}
                          </span>
                          <span>{cmt.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={reelCommentDraft}
                      onChange={(e) => setReelCommentDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void onAddReelComment(activeReel.id);
                        }
                      }}
                      placeholder={
                        currentUser
                          ? 'Add a clinical question or encouraging comment…'
                          : 'Sign in to comment on reels…'
                      }
                      className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[38px]"
                    />
                    <button
                      type="button"
                      onClick={() => void onAddReelComment(activeReel.id)}
                      aria-label="Send reel comment"
                      className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 min-h-[38px]"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </MotionCard>
          )}

          {activeEntry && activeReel && (
            <ReelAlgorithmInsightsCard
              activeEntry={activeEntry}
              preset={algorithmPreset}
              setPreset={setAlgorithmPreset}
              signals={reelSignals}
              isBoosted={isActiveReelBoosted}
              onBoostMoreLikeThis={() => onBoostReel(activeReel)}
              onShowLess={() => onDismissReel(activeReel)}
              onResetSignals={onResetReelSignals}
            />
          )}

          {nextReel && (
            <button
              type="button"
              onClick={() => {
                setActiveIndex(nextIdx);
                setProgressPct(0);
                setIsPlaying(true);
              }}
              className="grow-life-bento-card grow-life-card-lift w-full rounded-2xl border border-[#D5E2DA] dark:border-slate-800 p-3 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative h-12 w-10 rounded-xl overflow-hidden bg-slate-950 shrink-0">
                  <img
                    src={nextReel.coverImageUrl}
                    alt={nextReel.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    decoding="async"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                    <Play className="w-3.5 h-3.5 text-white fill-white" />
                  </span>
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                    Up Next · {nextReel.topicTag || nextReel.serviceName} · {nextReel.durationSec}s
                    {nextEntry ? ` · ${nextEntry.matchPct}% match` : ''}
                  </p>
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {nextReel.title}
                  </p>
                  {nextEntry && (
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {nextEntry.reason}
                    </p>
                  )}
                </div>
              </div>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 inline-flex items-center gap-1">
                Play Next
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
            {isLoading && reels.length === 0 && (
              <div className="col-span-2 sm:col-span-3">
                <ReelsFeedSkeleton count={2} label="Loading reels playlist…" />
              </div>
            )}
            {orderedEntries.map((entry, idx) => {
              const { reel, matchPct, isWatched, isFollowedCreator } = entry;
              const isSelected = idx === safeIndex;
              const liked = Boolean(currentUser && reel.likedByUserIds.includes(currentUser.id));
              const tileCreator = reel.authorName || reel.patientName || reel.staffName;
              return (
                <MotionArticle
                  key={reel.id}
                  delayIndex={Math.min(idx + 2, 6)}
                  className={`grow-life-card-lift relative aspect-[9/16] rounded-2xl overflow-hidden bg-slate-950 group transition-all ${
                    isSelected
                      ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-[#F5F8F6] dark:ring-offset-[#070B12] shadow-lg'
                      : 'border border-[#D5E2DA] dark:border-slate-800 hover:shadow-lg'
                  }`}
                >
                  <button
                    type="button"
                    data-card-expand="reel"
                    onClick={() => {
                      setActiveIndex(idx);
                      setProgressPct(0);
                      setIsPlaying(true);
                      onTrackChoice?.({
                        kind: 'watch_reel',
                        staffId: reel.staffId,
                        topicLabel: reel.topicTag || reel.serviceName,
                      });
                    }}
                    className="relative h-full w-full text-left block focus:outline-none"
                  >
                    <img
                      src={reel.coverImageUrl}
                      alt={reel.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                      decoding="async"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/30 to-black/25"
                    />

                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs border border-white/25">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </span>
                    </span>

                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 text-[11px] font-mono font-bold text-white drop-shadow-xs">
                      <Film className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{reel.durationSec}s</span>
                    </div>

                    {isSelected ? (
                      <div className="absolute top-2.5 left-2.5 rounded-md bg-gradient-to-r from-emerald-600 to-teal-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        Playing
                      </div>
                    ) : isWatched ? (
                      <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-black/60 backdrop-blur-xs px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        Watched
                      </div>
                    ) : null}

                    <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3 space-y-1 text-white">
                      <div className="flex items-center justify-between gap-1.5 text-[10px]">
                        <span className="font-semibold text-emerald-300 truncate">
                          {reel.topicTag || reel.serviceName}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-white/95 shrink-0">
                          {matchPct}%
                        </span>
                      </div>
                      <h4 className="text-xs font-bold font-display leading-snug line-clamp-2">
                        {reel.title}
                      </h4>
                      <p className="text-[10px] text-white/80 truncate">
                        {tileCreator}
                        {isFollowedCreator ? ' · Following' : ''}
                      </p>
                      <div className="flex items-center justify-between pt-0.5 text-[11px] font-mono tabular-nums text-white/90">
                        <span className="inline-flex items-center gap-1">
                          <Heart
                            className={`w-3 h-3 ${liked ? 'fill-rose-400 text-rose-400' : ''}`}
                          />
                          {reel.likesCount}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-amber-300">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {reel.rating}.0
                        </span>
                      </div>
                    </div>
                  </button>
                </MotionArticle>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
