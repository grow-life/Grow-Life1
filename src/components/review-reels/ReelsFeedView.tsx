import React from 'react';
import {
  BadgeCheck,
  Bookmark,
  Heart,
  HeartHandshake,
  MessageCircle,
  Pause,
  Play,
  Send,
  Share2,
  Stethoscope,
  Trash2,
  UserCheck,
  UserPlus,
  Video,
} from 'lucide-react';
import { MotionArticle, MotionCard, MotionSection } from '../MotionCard.tsx';
import { ReelsFeedSkeleton } from '../SkeletonLoaders.tsx';
import { resolveApiUrl } from '../../utils/apiUrl.ts';
import {
  CURATED_PRESET_MEDIA,
  formatRelativeTime,
  type ReelsViewMode,
} from './reelConstants.ts';
import type {
  CommunityProfileSummary,
  ReviewReelItem,
  SocialFeedPost,
  SocialTopicTag,
  UserProfile,
} from '../../types/grow-life.ts';
import type { ChoiceEventKind } from '../../utils/patientRecommendationEngine.ts';

export interface ReelsFeedViewProps {
  viewMode: ReelsViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<ReelsViewMode>>;
  currentUser: UserProfile | null;
  isLoading: boolean;
  savedReels: ReviewReelItem[];
  orderedReels: ReviewReelItem[];
  socialPosts: SocialFeedPost[];
  filteredPosts: SocialFeedPost[];
  favoriteStaffIds: string[];
  profileByKey: Map<string, CommunityProfileSummary>;
  resolveAccountKey: (rawId?: string) => string;
  openCommentsPostId: string | null;
  setOpenCommentsPostId: React.Dispatch<React.SetStateAction<string | null>>;
  heartBurstPostId: string | null;
  playingStoryPostId: string | null;
  setPlayingStoryPostId: React.Dispatch<React.SetStateAction<string | null>>;
  commentDrafts: Record<string, string>;
  setCommentDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setSelectedTopic: React.Dispatch<React.SetStateAction<'All' | SocialTopicTag>>;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  setProgressPct: React.Dispatch<React.SetStateAction<number>>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedProfileKey: React.Dispatch<React.SetStateAction<string | null>>;
  setComposerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenPatientStoryComposer: () => void;
  onToggleReelBookmark: (reel: ReviewReelItem) => Promise<void>;
  onTogglePostLike: (post: SocialFeedPost) => Promise<void>;
  onToggleBookmark: (post: SocialFeedPost) => Promise<void>;
  onSharePost: (post: SocialFeedPost) => Promise<void>;
  onAddComment: (postId: string) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onToggleFollow: (targetKey: string) => Promise<void>;
  onDoubleTapPost: (post: SocialFeedPost) => void;
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onStartVideoConsult?: (staffId: string) => void;
  onBookWithStaff?: (staffId: string) => void;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    staffId?: string;
    topicLabel?: string;
  }) => void;
}

export const ReelsFeedView: React.FC<ReelsFeedViewProps> = ({
  viewMode,
  setViewMode,
  currentUser,
  isLoading,
  savedReels,
  orderedReels,
  socialPosts,
  filteredPosts,
  favoriteStaffIds,
  profileByKey,
  resolveAccountKey,
  openCommentsPostId,
  setOpenCommentsPostId,
  heartBurstPostId,
  playingStoryPostId,
  setPlayingStoryPostId,
  commentDrafts,
  setCommentDrafts,
  setSelectedTopic,
  setActiveIndex,
  setProgressPct,
  setIsPlaying,
  setSelectedProfileKey,
  setComposerOpen,
  onOpenPatientStoryComposer,
  onToggleReelBookmark,
  onTogglePostLike,
  onToggleBookmark,
  onSharePost,
  onAddComment,
  onDeletePost,
  onToggleFollow,
  onDoubleTapPost,
  onToggleFavoriteStaff,
  onStartVideoConsult,
  onBookWithStaff,
  onTrackChoice,
}) => {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-8 space-y-6">
        {viewMode === 'saved' && (
          <MotionSection
            delayIndex={2}
            className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Saved Reels &amp; Educational Videos ({savedReels.length})
                </p>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Your Bookmarked Clinical &amp; Fitness Reels
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('reels')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Browse All Reels →
              </button>
            </div>

            {savedReels.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {currentUser
                  ? 'Tap the bookmark icon on any reel or educational video to save it here for quick replay.'
                  : 'Sign in to view your saved reels and favorite healing posts.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {savedReels.map((reel) => {
                  const isFavStaff = favoriteStaffIds.includes(reel.staffId);
                  return (
                    <div
                      key={`saved-reel-${reel.id}`}
                      className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            const idxInAll = orderedReels.findIndex((r) => r.id === reel.id);
                            setSelectedTopic('All');
                            setViewMode('reels');
                            setActiveIndex(idxInAll >= 0 ? idxInAll : 0);
                            setProgressPct(0);
                            setIsPlaying(true);
                          }}
                          className="relative h-16 w-14 rounded-xl overflow-hidden bg-slate-950 shrink-0"
                        >
                          <img
                            src={reel.coverImageUrl}
                            alt={reel.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                            decoding="async"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <Play className="w-4 h-4 text-white fill-white" />
                          </span>
                        </button>
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-semibold text-teal-800 dark:text-teal-300 block truncate">
                            {reel.topicTag || reel.serviceName} · {reel.durationSec}s
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug mt-0.5">
                            {reel.title}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {reel.staffName}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onToggleReelBookmark(reel)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[34px]"
                        >
                          <Bookmark className="w-3.5 h-3.5 fill-slate-900 dark:fill-white" />
                          Saved
                        </button>
                        {onToggleFavoriteStaff && (
                          <button
                            type="button"
                            onClick={() => void onToggleFavoriteStaff(reel.staffId)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px] ${
                              isFavStaff
                                ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${isFavStaff ? 'fill-rose-500 text-rose-500' : ''}`}
                            />
                            {isFavStaff ? 'Fav Clinician' : 'Save Clinician'}
                          </button>
                        )}
                        {onBookWithStaff && (
                          <button
                            type="button"
                            onClick={() => onBookWithStaff(reel.staffId)}
                            className="ml-auto rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 min-h-[34px]"
                          >
                            Rebook
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </MotionSection>
        )}

        {isLoading && socialPosts.length === 0 ? (
          <ReelsFeedSkeleton count={2} />
        ) : filteredPosts.length === 0 ? (
          <MotionCard
            delayIndex={2}
            className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-10 text-center space-y-3"
          >
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {viewMode === 'saved'
                ? currentUser
                  ? 'No saved healing posts yet'
                  : 'Sign in to view your saved healing & fitness posts'
                : 'No posts match this category yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {viewMode === 'saved'
                ? 'Tap the bookmark icon on any doctor tip, fitness drill, or nutrition guide to keep it handy.'
                : 'Switch category filters or publish a new healing or educational video.'}
            </p>
          </MotionCard>
        ) : (
          filteredPosts.map((post, idx) => {
            const liked = Boolean(currentUser && post.likedByUserIds.includes(currentUser.id));
            const bookmarked = Boolean(
              currentUser && post.bookmarkedByUserIds.includes(currentUser.id),
            );
            const commentsOpen = openCommentsPostId === post.id;
            const isBursting = heartBurstPostId === post.id;
            const isStoryPlaying = playingStoryPostId === post.id;
            const authorKey = resolveAccountKey(post.authorAccountKey || post.authorId || post.staffId);
            const authorProf = profileByKey.get(authorKey);
            const isSelfPost = Boolean(currentUser && authorKey === currentUser.id);
            const canDeletePost = Boolean(isSelfPost || currentUser?.role === 'admin');
            const isFollowingAuthor = Boolean(authorProf?.isFollowing);
            const authorFollowsYou = Boolean(authorProf?.followsYou);

            return (
              <MotionArticle
                key={post.id}
                delayIndex={Math.min(idx + 2, 6)}
                className="grow-life-bento-card overflow-hidden rounded-3xl border border-[#D5E2DA] dark:border-slate-700/80"
              >
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => authorKey && setSelectedProfileKey(authorKey)}
                    className="flex items-center gap-3 min-w-0 text-left group"
                  >
                    <div className="h-11 w-11 rounded-full overflow-hidden border border-[#DCE5DF] dark:border-slate-700 bg-emerald-50 dark:bg-emerald-950 flex items-center justify-center shrink-0">
                      {post.authorAvatarUrl ? (
                        <img
                          src={post.authorAvatarUrl}
                          alt={post.authorName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                          decoding="async"
                        />
                      ) : (
                        <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                          {post.authorName
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:underline">
                          {post.authorName}
                        </span>
                        {post.verifiedClinician && (
                          <BadgeCheck
                            className="w-4 h-4 text-emerald-500 shrink-0"
                            aria-label="Verified Clinician"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {post.topic}
                        {post.locationLabel ? ` · ${post.locationLabel}` : ''} ·{' '}
                        {formatRelativeTime(post.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isSelfPost && authorKey && (
                      <button
                        type="button"
                        onClick={() => void onToggleFollow(authorKey)}
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap ${
                          isFollowingAuthor
                            ? 'border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                            : 'bg-emerald-600 text-white hover:bg-emerald-500'
                        }`}
                      >
                        {isFollowingAuthor ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{authorFollowsYou ? 'Follow Back' : 'Follow'}</span>
                          </>
                        )}
                      </button>
                    )}
                    {post.staffId && onToggleFavoriteStaff && (
                      <button
                        type="button"
                        onClick={() => void onToggleFavoriteStaff(post.staffId!)}
                        aria-label={
                          favoriteStaffIds.includes(post.staffId)
                            ? `Remove ${post.authorName} from favorites`
                            : `Save ${post.authorName} as favorite`
                        }
                        className={`inline-flex items-center justify-center rounded-xl border px-2.5 py-1.5 min-h-[36px] ${
                          favoriteStaffIds.includes(post.staffId)
                            ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-rose-50/40'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            favoriteStaffIds.includes(post.staffId)
                              ? 'fill-rose-500 text-rose-500'
                              : ''
                          }`}
                        />
                      </button>
                    )}
                    {post.staffId && onBookWithStaff && !isSelfPost && (
                      <button
                        type="button"
                        onClick={() => {
                          onTrackChoice?.({
                            kind: 'book_staff',
                            staffId: post.staffId,
                            topicLabel: post.topic,
                          });
                          onBookWithStaff(post.staffId!);
                        }}
                        className="rounded-xl border border-emerald-200 dark:border-teal-700 bg-emerald-50/60 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 min-h-[36px]"
                      >
                        Book Visit
                      </button>
                    )}
                    {canDeletePost && (
                      <button
                        type="button"
                        onClick={() => void onDeletePost(post.id)}
                        aria-label={`Delete post ${post.title}`}
                        className="inline-flex items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-slate-500 hover:text-red-600 min-h-[36px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  onClick={() => onDoubleTapPost(post)}
                  className="relative bg-slate-950 select-none cursor-pointer overflow-hidden max-h-[540px]"
                >
                  {post.mediaType === 'video' ? (
                    <video
                      src={resolveApiUrl(post.hlsUrl || post.mediaUrl)}
                      poster={CURATED_PRESET_MEDIA.find((p) => p.topic === post.topic)?.url}
                      controls
                      preload="metadata"
                      playsInline
                      className="w-full max-h-[520px] object-cover"
                    />
                  ) : (
                    <img
                      src={post.mediaUrl}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      className={`w-full aspect-[4/3] sm:aspect-[16/11] object-cover transition-transform duration-700 ${
                        isStoryPlaying ? 'scale-105' : 'scale-100'
                      }`}
                      decoding="async"
                    />
                  )}

                  {post.mediaType !== 'video' && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
                    />
                  )}

                  {post.mediaType !== 'video' && (
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                      <div className="text-white">
                        <span className="text-[11px] font-semibold text-emerald-200">
                          {post.postType === 'educational_video'
                            ? `Educational Briefing · ${post.durationSec || 45}s`
                            : post.postType === 'fitness_healing_reel'
                              ? `Fitness & Healing Guide · ${post.durationSec || 40}s`
                              : `${post.topic} · Double-tap to appreciate`}
                        </span>
                        <h3 className="text-sm sm:text-base font-bold leading-snug text-white">
                          {post.title}
                        </h3>
                      </div>

                      {post.postType !== 'photo_post' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPlayingStoryPostId((cur) => (cur === post.id ? null : post.id));
                          }}
                          aria-label={isStoryPlaying ? 'Pause interactive guide' : 'Play interactive guide'}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-xs hover:bg-white/30 shrink-0"
                        >
                          {isStoryPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 ml-0.5" />
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-500 ${
                      isBursting ? 'opacity-100 scale-125' : 'opacity-0 scale-50'
                    }`}
                  >
                    <Heart className="w-20 h-20 fill-rose-500 text-white drop-shadow-lg" />
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void onTogglePostLike(post)}
                        aria-label="Like post"
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-transform active:scale-95 min-h-[40px] ${
                          liked
                            ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Heart
                          className={`w-4 h-4 transition-transform ${
                            liked ? 'fill-rose-500 text-rose-500 scale-110' : ''
                          }`}
                        />
                        <span className="tabular-nums">{post.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsPostId((cur) => (cur === post.id ? null : post.id))
                        }
                        aria-label="Toggle comments"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 min-h-[40px]"
                      >
                        <MessageCircle className="w-4 h-4 text-slate-500 dark:text-slate-300" />
                        <span className="tabular-nums">{post.comments.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onSharePost(post)}
                        aria-label="Share post"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 min-h-[40px]"
                      >
                        <Share2 className="w-4 h-4 text-slate-500 dark:text-slate-300" />
                        <span className="tabular-nums">{post.sharesCount ?? 0}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {post.staffId && onStartVideoConsult && (
                        <button
                          type="button"
                          onClick={() => onStartVideoConsult(post.staffId!)}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 min-h-[40px]"
                        >
                          <Video className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span className="hidden sm:inline">Video Call</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void onToggleBookmark(post)}
                        aria-label={bookmarked ? 'Remove bookmark' : 'Save post'}
                        className={`inline-flex items-center justify-center rounded-xl px-3 py-2 transition-colors min-h-[40px] ${
                          bookmarked
                            ? 'bg-slate-900 dark:bg-sky-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {post.mediaType === 'video' && (
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{post.title}</h3>
                  )}

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    <span className="font-bold text-slate-900 dark:text-white mr-1.5">
                      {post.authorName}
                    </span>
                    {post.caption}
                  </p>

                  {post.recoveryOutcome && (
                    <div className="flex items-start gap-2 rounded-2xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-950 dark:text-rose-200">
                      <HeartHandshake className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-semibold">Recovery Milestone:</strong>{' '}
                        {post.recoveryOutcome}
                      </span>
                    </div>
                  )}

                  {post.clinicalTip && (
                    <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-950 dark:text-emerald-200">
                      <Stethoscope className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-semibold">Clinical Key Takeaway:</strong>{' '}
                        {post.clinicalTip}
                      </span>
                    </div>
                  )}

                  {post.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-teal-800 dark:text-teal-300">
                      {post.tags.map((tg) => (
                        <span key={tg}>#{tg}</span>
                      ))}
                    </div>
                  )}

                  {(commentsOpen || post.comments.length > 0) && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      {post.comments.length > 0 && (
                        <div className="space-y-1.5">
                          {(commentsOpen ? post.comments : post.comments.slice(-2)).map((cmt) => (
                            <div key={cmt.id} className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                              <span className="font-semibold text-slate-900 dark:text-white mr-1.5">
                                {cmt.authorName}
                              </span>
                              <span>{cmt.text}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={commentDrafts[post.id] || ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void onAddComment(post.id);
                            }
                          }}
                          placeholder={
                            currentUser
                              ? 'Add a healing question or supportive note…'
                              : 'Sign in to comment on clinician posts…'
                          }
                          className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none min-h-[40px]"
                        />
                        <button
                          type="button"
                          onClick={() => void onAddComment(post.id)}
                          aria-label="Send comment"
                          className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 min-h-[40px]"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </MotionArticle>
            );
          })
        )}
      </div>

      <aside className="lg:col-span-4 space-y-5">
        <MotionCard
          delayIndex={2}
          className="grow-life-bento-card rounded-3xl border border-[#D5E2DA] dark:border-slate-700/80 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Featured Doctor Edu Reels ({orderedReels.length})
            </h3>
            <button
              type="button"
              onClick={() => setViewMode('reels')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Watch All →
            </button>
          </div>

          <div className="space-y-2.5">
            {orderedReels.slice(0, 6).map((reel, idx) => (
              <button
                key={reel.id}
                type="button"
                onClick={() => {
                  setViewMode('reels');
                  setActiveIndex(idx);
                  setProgressPct(0);
                  setIsPlaying(true);
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/85 p-2.5 text-left hover:border-emerald-500/60 hover:bg-emerald-50/70 dark:hover:bg-slate-700 transition-colors"
              >
                <div className="relative h-16 w-14 rounded-xl overflow-hidden bg-slate-950 shrink-0">
                  <img
                    src={reel.coverImageUrl}
                    alt={reel.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover opacity-90"
                    decoding="async"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <Play className="w-4 h-4 text-white fill-white" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 truncate">
                    {reel.topicTag || reel.serviceName} · {reel.durationSec}s
                  </p>
                  <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                    {reel.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {reel.staffName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </MotionCard>

        <MotionCard
          delayIndex={3}
          className="rounded-3xl border border-rose-200/80 dark:border-rose-800/60 bg-white dark:bg-slate-900 p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              Patient Recovery Stories
            </h3>
            <button
              type="button"
              onClick={() => {
                setViewMode('feed');
                setSelectedTopic('Patient Story');
              }}
              className="text-xs font-semibold text-rose-700 dark:text-rose-300 hover:underline"
            >
              View All →
            </button>
          </div>
          <div className="space-y-2.5">
            {socialPosts
              .filter((p) => p.topic === 'Patient Story' || Boolean(p.recoveryOutcome))
              .slice(0, 3)
              .map((story) => (
                <button
                  key={`spotlight-${story.id}`}
                  type="button"
                  onClick={() => {
                    setViewMode('feed');
                    setSelectedTopic('Patient Story');
                  }}
                  className="w-full rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-3 text-left hover:border-rose-300 dark:hover:border-rose-700 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {story.authorName}
                    </span>
                    <span className="font-mono tabular-nums text-rose-700 dark:text-rose-300 shrink-0">
                      ♥ {story.likesCount} · ↗ {story.sharesCount ?? 0}
                    </span>
                  </div>
                  {story.recoveryOutcome && (
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                      {story.recoveryOutcome}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {story.title}
                  </p>
                </button>
              ))}
          </div>
          {!(currentUser && (currentUser.role === 'staff' || currentUser.role === 'admin')) && (
            <button
              type="button"
              onClick={() => onOpenPatientStoryComposer()}
              className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 py-2.5 text-xs font-bold text-white min-h-[40px]"
            >
              Write Your Recovery Story
            </button>
          )}
        </MotionCard>

        {currentUser && (currentUser.role === 'staff' || currentUser.role === 'admin') && (
          <MotionCard
            delayIndex={4}
            className="rounded-3xl border border-emerald-200 dark:border-emerald-700/60 bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-700 p-5 text-white space-y-3"
          >
            <p className="text-xs font-semibold text-emerald-100">
              For Doctors, Therapists &amp; Care Staff
            </p>
            <h3 className="text-base font-bold leading-snug">
              Share an educational video or recovery guide with patients
            </h3>
            <p className="text-xs text-emerald-50 leading-relaxed">
              Post short preventive tips, physiotherapy mobility demos, CBT coping skills, or nutrition guides to help patients heal faster between visits.
            </p>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="w-full rounded-xl bg-white py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-50 min-h-[42px]"
            >
              Open Creator Studio
            </button>
          </MotionCard>
        )}
      </aside>
    </div>
  );
};
