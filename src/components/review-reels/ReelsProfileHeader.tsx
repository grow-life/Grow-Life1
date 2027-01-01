import React from 'react';
import {
  BadgeCheck,
  Bookmark,
  Film,
  HeartHandshake,
  Info,
  LayoutGrid,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  UserCircle2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { MotionCard } from '../MotionCard.tsx';
import { useLanguage } from '../../context/LanguageContext.tsx';
import { buildQuickHandle, type ReelsViewMode } from './reelConstants.ts';
import type { PeopleFilterTab } from '../reels/CommunityProfilesDirectory.tsx';
import type {
  CommunityProfileSummary,
  ReviewReelItem,
  SocialTopicTag,
  UserProfile,
} from '../../types/grow-life.ts';
import type { ChoiceEventKind } from '../../utils/patientRecommendationEngine.ts';

export interface ReelsStoryHighlightItem {
  reel: ReviewReelItem;
  idx: number;
  avatar: string;
  shortName: string;
  shortTopic: string;
}

export interface ReelsProfileHeaderProps {
  currentUser: UserProfile | null;
  myProfile?: CommunityProfileSummary;
  myFollowersCount: number;
  myFollowingCount: number;
  effectiveProfilesCount: number;
  verifiedStaffCount: number;
  orderedReelsCount: number;
  socialPostsCount: number;
  totalSavedCount: number;
  favoriteStaffCount: number;
  viewMode: ReelsViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<ReelsViewMode>>;
  setPeopleFilter: React.Dispatch<React.SetStateAction<PeopleFilterTab>>;
  composerOpen: boolean;
  setComposerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  aboutCommunityOpen: boolean;
  setAboutCommunityOpen: React.Dispatch<React.SetStateAction<boolean>>;
  storyItems: ReelsStoryHighlightItem[];
  safeIndex: number;
  setSelectedProfileKey: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedTopic: React.Dispatch<React.SetStateAction<'All' | SocialTopicTag>>;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  setProgressPct: React.Dispatch<React.SetStateAction<number>>;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenPatientStoryComposer: () => void;
  onRequireAuth: (portal?: 'patient' | 'staff') => void;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    staffId?: string;
    topicLabel?: string;
  }) => void;
}

export const ReelsProfileHeader: React.FC<ReelsProfileHeaderProps> = ({
  currentUser,
  myProfile,
  myFollowersCount,
  myFollowingCount,
  effectiveProfilesCount,
  verifiedStaffCount,
  orderedReelsCount,
  socialPostsCount,
  totalSavedCount,
  favoriteStaffCount,
  viewMode,
  setViewMode,
  setPeopleFilter,
  composerOpen,
  setComposerOpen,
  aboutCommunityOpen,
  setAboutCommunityOpen,
  storyItems,
  safeIndex,
  setSelectedProfileKey,
  setSelectedTopic,
  setActiveIndex,
  setProgressPct,
  setIsPlaying,
  onOpenPatientStoryComposer,
  onRequireAuth,
  onTrackChoice,
}) => {
  const { t } = useLanguage();

  return (
    <MotionCard
      delayIndex={0}
      data-testid="instagram-reels-about-header"
      className="grow-life-bento-card rounded-3xl border border-[#D5E2DA] dark:border-slate-800 overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-rose-500"
      />
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                if (currentUser) {
                  setSelectedProfileKey(currentUser.id);
                } else {
                  onRequireAuth('patient');
                }
              }}
              aria-label={
                currentUser
                  ? `Open ${currentUser.name} Instagram profile`
                  : 'Sign in to Grow-Life community'
              }
              className="grow-life-insta-ring p-[3px] rounded-full shrink-0 shadow-sm hover:scale-[1.03] transition-transform"
            >
              <div className="h-18 w-18 sm:h-20 sm:w-20 rounded-full border-2 border-white dark:border-slate-900 bg-gradient-to-br from-emerald-700 via-teal-600 to-emerald-800 flex items-center justify-center text-white overflow-hidden">
                {currentUser?.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    decoding="async"
                  />
                ) : currentUser ? (
                  <span className="text-lg font-bold font-display">
                    {currentUser.name
                      .split(' ')
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')}
                  </span>
                ) : (
                  <img
                    src="/icon.svg"
                    alt="Grow-Life Community"
                    className="h-11 w-11 rounded-xl"
                    decoding="async"
                  />
                )}
              </div>
            </button>

            <div className="sm:hidden min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  data-testid="logged-in-insta-handle-mobile"
                  className="text-sm font-bold font-display text-slate-900 dark:text-white truncate"
                >
                  {currentUser ? currentUser.name : '@growlife.care'}
                </span>
                {(currentUser?.role === 'staff' ||
                  currentUser?.role === 'admin' ||
                  !currentUser) && (
                  <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" aria-label="Verified" />
                )}
              </div>
              <p className="text-xs font-semibold grow-life-text-beauty mt-0.5 truncate">
                {currentUser
                  ? `${myProfile?.handle || buildQuickHandle(currentUser.name)} · @growlife.care`
                  : 'Verified Home Healing · Sign in to Follow'}
              </p>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="hidden sm:block min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold font-display tracking-tight text-slate-900 dark:text-white">
                    {currentUser ? currentUser.name : t.reels.title}
                  </h2>
                  {(!currentUser ||
                    currentUser.role === 'staff' ||
                    currentUser.role === 'admin') && (
                    <BadgeCheck
                      className="w-4 h-4 text-emerald-500 shrink-0"
                      aria-label="Verified Community"
                    />
                  )}
                  {currentUser && (
                    <span
                      data-testid="logged-in-insta-handle"
                      className="text-xs font-mono text-emerald-700 dark:text-emerald-400"
                    >
                      {myProfile?.handle || buildQuickHandle(currentUser.name)}
                    </span>
                  )}
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    @growlife.care
                  </span>
                </div>
                <p className="text-xs font-semibold grow-life-text-beauty mt-0.5">
                  {currentUser
                    ? `${
                        currentUser.role === 'staff'
                          ? 'Verified Doctor & Staff Creator'
                          : currentUser.role === 'admin'
                            ? 'Clinical Governance Creator'
                            : 'Signed-in Community Member'
                      } · ${t.reels.kicker}`
                    : t.reels.kicker}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2 sm:gap-2.5 text-center sm:text-left">
                <button
                  type="button"
                  onClick={() => setViewMode('reels')}
                  className="rounded-2xl bg-[#F2F7F4] dark:bg-slate-800/75 px-3 py-2 text-left group hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <span className="block text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none group-hover:text-emerald-600">
                    {orderedReelsCount}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Reels
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('feed')}
                  className="rounded-2xl bg-[#F2F7F4] dark:bg-slate-800/75 px-3 py-2 text-left group hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <span className="block text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none group-hover:text-emerald-600">
                    {socialPostsCount}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Posts
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPeopleFilter(currentUser ? 'followers' : 'all');
                    setViewMode('people');
                  }}
                  className="rounded-2xl bg-[#F2F7F4] dark:bg-slate-800/75 px-3 py-2 text-left group hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <span
                    data-testid="header-followers-count"
                    className="block text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none group-hover:text-emerald-600"
                  >
                    {currentUser ? myFollowersCount : effectiveProfilesCount}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {currentUser ? 'Followers' : 'Creators'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPeopleFilter(currentUser ? 'following' : 'clinicians');
                    setViewMode('people');
                  }}
                  className="rounded-2xl bg-[#F2F7F4] dark:bg-slate-800/75 px-3 py-2 text-left group hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <span
                    data-testid="header-following-count"
                    className="block text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none group-hover:text-emerald-600"
                  >
                    {currentUser ? myFollowingCount : verifiedStaffCount}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {currentUser ? 'Following' : 'Clinicians'}
                  </span>
                </button>
              </div>
            </div>

            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {t.reels.subtitle} Follow doctors, care staff &amp; members—every logged-in user can share reels, healing photos &amp; educational videos.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="reels-open-studio-btn"
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuth('patient');
                    return;
                  }
                  setComposerOpen((prev) => !prev);
                }}
                className="grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 px-4 py-2 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap min-h-[40px] shadow-xs"
              >
                {composerOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {composerOpen ? 'Close Studio' : 'Create Reel / Photo / Video'}
              </button>

              {currentUser ? (
                <button
                  type="button"
                  data-testid="reels-my-profile-btn"
                  onClick={() => setSelectedProfileKey(currentUser.id)}
                  className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap min-h-[40px]"
                >
                  <UserCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  My Profile
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="reels-signin-follow-btn"
                  onClick={() => onRequireAuth('patient')}
                  className="grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap min-h-[40px]"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Sign In to Post &amp; Follow
                </button>
              )}

              {!(currentUser && (currentUser.role === 'staff' || currentUser.role === 'admin')) && (
                <button
                  type="button"
                  onClick={() => onOpenPatientStoryComposer()}
                  className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap min-h-[40px]"
                >
                  <HeartHandshake className="w-3.5 h-3.5 text-rose-500" />
                  {t.reels.shareRecoveryStory}
                </button>
              )}

              <button
                type="button"
                data-testid="reels-about-toggle"
                aria-expanded={aboutCommunityOpen}
                onClick={() => setAboutCommunityOpen((prev) => !prev)}
                className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap min-h-[40px] transition-colors ${
                  aboutCommunityOpen
                    ? 'border-emerald-600/40 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Info className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                About
              </button>
            </div>
          </div>
        </div>

        {aboutCommunityOpen && (
          <div
            data-testid="reels-about-drawer"
            className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/60 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs"
          >
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Verified Clinical Content
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Every reel, photo &amp; educational video is moderated strictly for medical education, home fitness, nutrition, and genuine recovery feedback.
              </p>
            </div>
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Follow Doctors, Staff &amp; Users
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Patients, doctors, nurses, and therapists can follow each other mutually and filter feeds by Following.
              </p>
            </div>
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Personalized For You
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Reels adapt to your followed accounts ({myFollowingCount}) and saved clinicians ({favoriteStaffCount}) for zero-clutter discovery.
              </p>
            </div>
          </div>
        )}

        {viewMode !== 'soul' && (
          <div className="pt-1">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold font-display text-slate-800 dark:text-slate-100">
                Story Highlights
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tap a ring to open 9:16 Reel
              </span>
            </div>
            <div className="flex items-start gap-3.5 overflow-x-auto pb-1 no-scrollbar">
              {storyItems.map(({ reel, idx, avatar, shortName, shortTopic }) => {
                const isActiveStory = viewMode === 'reels' && idx === safeIndex;
                return (
                  <button
                    key={reel.id}
                    type="button"
                    onClick={() => {
                      setViewMode('reels');
                      setSelectedTopic('All');
                      setActiveIndex(idx);
                      setProgressPct(0);
                      setIsPlaying(true);
                      onTrackChoice?.({
                        kind: 'watch_reel',
                        staffId: reel.staffId,
                        topicLabel: reel.topicTag || reel.serviceName,
                      });
                    }}
                    className="flex flex-col items-center gap-1.5 w-[70px] shrink-0 group grow-life-press"
                  >
                    <div
                      className={`p-[2.5px] rounded-full transition-transform group-hover:scale-105 ${
                        isActiveStory
                          ? 'bg-gradient-to-tr from-emerald-500 via-teal-400 to-sky-400 shadow-xs'
                          : 'grow-life-insta-ring'
                      }`}
                    >
                      <div className="h-14 w-14 rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-emerald-50 dark:bg-slate-800">
                        <img
                          src={avatar}
                          alt={shortName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                          decoding="async"
                        />
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate w-full text-center leading-tight">
                      {shortName}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate w-full text-center leading-none">
                      {shortTopic}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-[#EDF2EE] dark:border-slate-800 grid grid-cols-5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setViewMode('feed')}
          className={`inline-flex items-center justify-center gap-1.5 py-3 border-t-2 transition-colors whitespace-nowrap min-h-[44px] px-1 ${
            viewMode === 'feed'
              ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t.reels.healingFeed}</span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('reels')}
          className={`inline-flex items-center justify-center gap-1.5 py-3 border-t-2 transition-colors whitespace-nowrap min-h-[44px] px-1 ${
            viewMode === 'reels'
              ? 'border-rose-500 text-rose-600 dark:border-rose-400 dark:text-rose-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Film className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Reels ({orderedReelsCount})</span>
        </button>

        <button
          type="button"
          data-testid="reels-people-tab"
          onClick={() => {
            setPeopleFilter('all');
            setViewMode('people');
          }}
          className={`inline-flex items-center justify-center gap-1.5 py-3 border-t-2 transition-colors whitespace-nowrap min-h-[44px] px-1 ${
            viewMode === 'people'
              ? 'border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">People ({effectiveProfilesCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('soul')}
          className={`inline-flex items-center justify-center gap-1.5 py-3 border-t-2 transition-colors whitespace-nowrap min-h-[44px] px-1 ${
            viewMode === 'soul'
              ? 'border-amber-500 text-amber-700 dark:border-amber-400 dark:text-amber-300'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Sun className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Soul &amp; Region</span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('saved')}
          className={`inline-flex items-center justify-center gap-1.5 py-3 border-t-2 transition-colors whitespace-nowrap min-h-[44px] px-1 ${
            viewMode === 'saved'
              ? 'border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {t.reels.savedTab}
            {currentUser ? ` (${totalSavedCount})` : ''}
          </span>
        </button>
      </div>
    </MotionCard>
  );
};
