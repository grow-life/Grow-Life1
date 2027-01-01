import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Calendar,
  Film,
  Heart,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { MotionCard } from '../MotionCard.tsx';
import { SharedCardExpandMotion } from '../navigation/SharedCardExpandMotion.tsx';
import type {
  CommunityProfileSummary,
  ReviewReelItem,
  SocialFeedPost,
  UserProfile,
} from '../../types/grow-life.ts';

export type PeopleFilterTab = 'all' | 'clinicians' | 'members' | 'followers' | 'following';

interface CommunityProfilesDirectoryProps {
  profiles: CommunityProfileSummary[];
  currentUser: UserProfile | null;
  myAccountKey: string | null;
  initialFilter?: PeopleFilterTab;
  onToggleFollow: (targetKey: string) => void;
  onSelectProfile: (accountKey: string) => void;
  onBookWithStaff?: (staffId: string) => void;
  onStartVideoConsult?: (staffId: string) => void;
}

export const CommunityProfilesDirectory: React.FC<CommunityProfilesDirectoryProps> = ({
  profiles,
  currentUser,
  myAccountKey,
  initialFilter = 'all',
  onToggleFollow,
  onSelectProfile,
  onBookWithStaff,
  onStartVideoConsult,
}) => {
  const [filterTab, setFilterTab] = useState<PeopleFilterTab>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    setFilterTab(initialFilter);
  }, [initialFilter]);

  const counts = useMemo(() => {
    const clinicians = profiles.filter((p) => p.role === 'staff' || p.verifiedClinician).length;
    const members = profiles.filter((p) => p.role !== 'staff' && !p.verifiedClinician).length;
    const followers = profiles.filter((p) => p.followsYou).length;
    const following = profiles.filter((p) => p.isFollowing).length;
    return {
      all: profiles.length,
      clinicians,
      members,
      followers,
      following,
    };
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (filterTab === 'clinicians' && p.role !== 'staff' && !p.verifiedClinician) return false;
      if (filterTab === 'members' && (p.role === 'staff' || p.verifiedClinician)) return false;
      if (filterTab === 'followers' && !p.followsYou) return false;
      if (filterTab === 'following' && !p.isFollowing) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.bio.toLowerCase().includes(q)
      );
    });
  }, [profiles, filterTab, searchQuery]);

  const tabs: Array<{ id: PeopleFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All Accounts', count: counts.all },
    { id: 'clinicians', label: 'Doctors & Staff', count: counts.clinicians },
    { id: 'members', label: 'Users & Patients', count: counts.members },
    { id: 'followers', label: 'Followers', count: counts.followers },
    { id: 'following', label: 'Following', count: counts.following },
  ];

  return (
    <div className="space-y-4" data-testid="community-people-directory">
      <MotionCard
        delayIndex={1}
        className="grow-life-bento-card rounded-3xl border border-[#D5E2DA] dark:border-slate-800 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Follow Doctors, Care Staff &amp; Community Creators
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Connect mutually with clinicians and patients — follow updates, educational videos, and recovery milestones.
            </p>
          </div>

          <label className="relative block sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, specialty or @handle…"
              aria-label="Search community profiles"
              className="w-full rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-[#F4F8F6] dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[40px]"
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto p-1 rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#EAF1EC] dark:bg-slate-800/80 no-scrollbar">
          {tabs.map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] transition-all ${
                  active
                    ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-white/75 dark:hover:bg-slate-900/70'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>
      </MotionCard>

      {filteredProfiles.length === 0 ? (
        <MotionCard
          delayIndex={2}
          className="grow-life-bento-card rounded-3xl border border-[#D5E2DA] dark:border-slate-800 p-8 text-center space-y-2"
        >
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {filterTab === 'followers'
              ? 'No followers listed yet'
              : filterTab === 'following'
                ? currentUser
                  ? 'You are not following anyone yet'
                  : 'Sign in to follow doctors, care staff, and community members'
                : 'No matching accounts found'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Switch to All Accounts or Doctors &amp; Staff to discover creators and start following each other.
          </p>
        </MotionCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProfiles.map((profile, idx) => {
            const isSelf = Boolean(myAccountKey && profile.accountKey === myAccountKey);
            const mutual = profile.isFollowing && profile.followsYou;
            return (
              <MotionCard
                key={profile.accountKey}
                delayIndex={Math.min(idx + 1, 6)}
                data-testid={`community-profile-card-${profile.accountKey}`}
                className="grow-life-bento-card grow-life-card-lift rounded-3xl border border-[#D5E2DA] dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectProfile(profile.accountKey)}
                      className="flex items-center gap-3 min-w-0 text-left group"
                    >
                      <div className="grow-life-insta-ring p-[2px] rounded-full shrink-0">
                        <div className="h-12 w-12 rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-emerald-50 dark:bg-slate-800 flex items-center justify-center">
                          {profile.avatarUrl ? (
                            <img
                              src={profile.avatarUrl}
                              alt={profile.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                              decoding="async"
                            />
                          ) : (
                            <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                              {profile.name
                                .split(' ')
                                .slice(0, 2)
                                .map((w) => w[0])
                                .join('')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:underline">
                            {profile.name}
                          </span>
                          {profile.verifiedClinician && (
                            <BadgeCheck
                              className="w-4 h-4 text-emerald-500 shrink-0"
                              aria-label="Verified Clinician"
                            />
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                          {profile.handle}
                        </p>
                      </div>
                    </button>

                    {!isSelf ? (
                      <button
                        type="button"
                        data-testid={`follow-btn-${profile.accountKey}`}
                        onClick={() => onToggleFollow(profile.accountKey)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
                          profile.isFollowing
                            ? 'border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                            : 'bg-emerald-600 text-white hover:bg-emerald-500'
                        }`}
                      >
                        {profile.isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{profile.followsYou ? 'Follow Back' : 'Follow'}</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        You
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {profile.title}
                      </span>
                      {mutual && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            Mutual
                          </span>
                        </>
                      )}
                      {!mutual && profile.followsYou && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-teal-700 dark:text-teal-300">
                            Follows you
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {profile.bio}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                    <div>
                      <span className="block font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {profile.reelsCount}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">Reels</span>
                    </div>
                    <div>
                      <span className="block font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {profile.postsCount}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">Posts</span>
                    </div>
                    <div>
                      <span className="block font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {profile.followersCount}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">Followers</span>
                    </div>
                    <div>
                      <span className="block font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {profile.followingCount}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">Following</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectProfile(profile.accountKey)}
                      className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[38px]"
                    >
                      View Profile
                    </button>
                    {profile.staffId && profile.verifiedClinician && onBookWithStaff && !isSelf && (
                      <button
                        type="button"
                        onClick={() => onBookWithStaff(profile.staffId!)}
                        className="rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3 py-2 text-xs font-semibold text-white min-h-[38px] whitespace-nowrap"
                      >
                        Book Visit
                      </button>
                    )}
                    {profile.staffId && profile.verifiedClinician && onStartVideoConsult && !isSelf && (
                      <button
                        type="button"
                        onClick={() => onStartVideoConsult(profile.staffId!)}
                        aria-label={`Video call ${profile.name}`}
                        className="inline-flex items-center justify-center rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-2 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 min-h-[38px] min-w-[38px]"
                      >
                        <Video className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </MotionCard>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface CreatorProfileModalProps {
  profile: CommunityProfileSummary;
  myAccountKey: string | null;
  currentUserRole?: UserProfile['role'];
  profileReels: ReviewReelItem[];
  profilePosts: SocialFeedPost[];
  onClose: () => void;
  onToggleFollow: (targetKey: string) => void;
  onOpenComposer: () => void;
  onOpenReel: (reelId: string) => void;
  onDeletePost?: (postId: string) => void;
  onDeleteReel?: (reelId: string) => void;
  onBookWithStaff?: (staffId: string) => void;
  onStartVideoConsult?: (staffId: string) => void;
}

export const CreatorProfileModal: React.FC<CreatorProfileModalProps> = ({
  profile,
  myAccountKey,
  currentUserRole,
  profileReels,
  profilePosts,
  onClose,
  onToggleFollow,
  onOpenComposer,
  onOpenReel,
  onDeletePost,
  onDeleteReel,
  onBookWithStaff,
  onStartVideoConsult,
}) => {
  const [tab, setTab] = useState<'reels' | 'posts'>(profileReels.length > 0 ? 'reels' : 'posts');
  const isSelf = Boolean(myAccountKey && profile.accountKey === myAccountKey);
  const canDeleteItems = isSelf || currentUserRole === 'admin';

  return (
    <SharedCardExpandMotion
      testId="creator-profile-drawer"
      placement="inline"
      className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-md"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="grow-life-insta-ring p-[3px] rounded-full shrink-0">
            <div className="h-16 w-16 rounded-full overflow-hidden border-2 border-white dark:border-slate-900 bg-emerald-50 dark:bg-slate-800 flex items-center justify-center">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  decoding="async"
                />
              ) : (
                <span className="text-base font-bold text-emerald-900 dark:text-emerald-200">
                  {profile.name
                    .split(' ')
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')}
                </span>
              )}
            </div>
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white truncate">
                {profile.name}
              </h3>
              {profile.verifiedClinician && (
                <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" aria-label="Verified Clinician" />
              )}
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {profile.handle}
              </span>
            </div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {profile.title}
              {profile.isFollowing && profile.followsYou
                ? ' · Mutual Followers'
                : profile.followsYou
                  ? ' · Follows you'
                  : ''}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              {profile.bio}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close creator profile"
          className="self-end sm:self-start inline-flex items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 h-10 w-10 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-y border-slate-100 dark:border-slate-800 py-3">
        <div className="grid grid-cols-4 gap-5 text-center sm:text-left">
          <div>
            <span className="block text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {profileReels.length}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Reels</span>
          </div>
          <div>
            <span className="block text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {profilePosts.length}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Photos &amp; Guides</span>
          </div>
          <div>
            <span className="block text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {profile.followersCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Followers</span>
          </div>
          <div>
            <span className="block text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {profile.followingCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Following</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSelf ? (
            <button
              type="button"
              onClick={onOpenComposer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              Post Reel / Photo / Edu Video
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onToggleFollow(profile.accountKey)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] ${
                profile.isFollowing
                  ? 'border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {profile.isFollowing ? (
                <>
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Following</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{profile.followsYou ? 'Follow Back' : 'Follow'}</span>
                </>
              )}
            </button>
          )}

          {profile.staffId && profile.verifiedClinician && onBookWithStaff && !isSelf && (
            <button
              type="button"
              onClick={() => onBookWithStaff(profile.staffId!)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white min-h-[40px]"
            >
              <Calendar className="w-3.5 h-3.5" />
              Book Visit
            </button>
          )}

          {profile.staffId && profile.verifiedClinician && onStartVideoConsult && !isSelf && (
            <button
              type="button"
              onClick={() => onStartVideoConsult(profile.staffId!)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 min-h-[40px]"
            >
              <Video className="w-3.5 h-3.5" />
              Video Call
            </button>
          )}
        </div>
      </div>

      {/* Profile Content Sub-Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('reels')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[38px] ${
            tab === 'reels'
              ? 'bg-rose-500 text-white'
              : 'border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          Reels &amp; Edu Videos ({profileReels.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('posts')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[38px] ${
            tab === 'posts'
              ? 'bg-slate-900 dark:bg-emerald-600 text-white'
              : 'border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          Photos &amp; Guides ({profilePosts.length})
        </button>
      </div>

      {tab === 'reels' ? (
        profileReels.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No reels or educational videos published yet.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {profileReels.map((reel) => (
              <div
                key={`prof-reel-${reel.id}`}
                className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-slate-950 border border-[#DCE5DF] dark:border-slate-800 group"
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpenReel(reel.id);
                    onClose();
                  }}
                  className="h-full w-full text-left block"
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
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 text-white space-y-1">
                    <p className="text-xs font-bold line-clamp-2 leading-snug">{reel.title}</p>
                    <p className="text-[11px] font-mono tabular-nums text-white/80 inline-flex items-center gap-1">
                      <Heart className="w-3 h-3" /> {reel.likesCount} · {reel.durationSec}s
                    </p>
                  </div>
                </button>
                {canDeleteItems && onDeleteReel && (
                  <button
                    type="button"
                    onClick={() => onDeleteReel(reel.id)}
                    aria-label={`Delete reel ${reel.title}`}
                    className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : profilePosts.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
          No photo posts or educational guides published yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {profilePosts.map((post) => (
            <div
              key={`prof-post-${post.id}`}
              className="relative rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800 overflow-hidden"
            >
              <div className="aspect-[4/3] bg-slate-950 overflow-hidden relative">
                {post.mediaType === 'video' ? (
                  <video
                    src={post.mediaUrl}
                    controls
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={post.mediaUrl}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    decoding="async"
                  />
                )}
                {canDeleteItems && onDeletePost && (
                  <button
                    type="button"
                    onClick={() => onDeletePost(post.id)}
                    aria-label={`Delete post ${post.title}`}
                    className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="p-3 space-y-1">
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {post.topic} · ♥ {post.likesCount}
                </p>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                  {post.title}
                </h4>
              </div>
            </div>
          ))}
        </div>
      )}
    </SharedCardExpandMotion>
  );
};
