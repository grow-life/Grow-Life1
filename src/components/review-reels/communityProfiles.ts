import {
  createEmptyReelSignals,
  smartRankReels,
  type ReelAlgorithmPreset,
  type ReelBehavioralSignals,
  type SmartRankedReelEntry,
} from './reelRankingEngine.ts';
import type { PatientChoiceProfile } from '../../utils/patientRecommendationEngine.ts';
import type {
  CommunityProfileSummary,
  ReviewReelItem,
  SocialFeedPost,
  SocialTopicTag,
  StaffMember,
  UserProfile,
} from '../../types/grow-life.ts';
import {
  buildQuickHandle,
  type ReelFormatFilter,
  type ReelPlaylistFilter,
  type ReelsViewMode,
} from './reelConstants.ts';

export type RankedReelEntry = SmartRankedReelEntry;

interface BuildProfilesInput {
  communityProfiles: CommunityProfileSummary[];
  localProfilesOverride: CommunityProfileSummary[] | null;
  localFollowToggles: Record<string, boolean>;
  verifiedStaff: StaffMember[];
  currentUser: UserProfile | null;
  favoriteStaffIds: string[];
  socialPosts: SocialFeedPost[];
  reels: ReviewReelItem[];
}

export function buildEffectiveCommunityProfiles({
  communityProfiles,
  localProfilesOverride,
  localFollowToggles,
  verifiedStaff,
  currentUser,
  favoriteStaffIds,
  socialPosts,
  reels,
}: BuildProfilesInput): CommunityProfileSummary[] {
  const sourceList = localProfilesOverride || communityProfiles;
  const map = new Map<string, CommunityProfileSummary>();
  for (const prof of sourceList) {
    map.set(prof.accountKey, {
      ...prof,
      isFollowing:
        prof.accountKey in localFollowToggles
          ? localFollowToggles[prof.accountKey]
          : prof.isFollowing,
    });
  }

  if (sourceList.length === 0) {
    const staffToKey = new Map<string, string>();
    for (const s of verifiedStaff) {
      const key = currentUser?.staffId === s.id ? currentUser.id : s.id;
      staffToKey.set(s.id, key);
      const isFav = favoriteStaffIds.includes(s.id);
      const isFollow = key in localFollowToggles ? localFollowToggles[key] : isFav;
      map.set(key, {
        accountKey: key,
        userId: currentUser?.staffId === s.id ? currentUser.id : undefined,
        staffId: s.id,
        name: s.name,
        handle: buildQuickHandle(s.name),
        role: 'staff',
        title: s.roleTitle,
        bio: `${s.qualificationBadge || s.qualificationDegree}`,
        avatarUrl: s.avatarUrl,
        verifiedClinician: true,
        specialty: s.discipline,
        followersCount: isFollow ? 1 : 0,
        followingCount: 0,
        postsCount: 0,
        reelsCount: 0,
        isFollowing: isFollow,
        followsYou: false,
      });
    }

    if (currentUser && !map.has(currentUser.id)) {
      map.set(currentUser.id, {
        accountKey: currentUser.id,
        userId: currentUser.id,
        staffId: currentUser.staffId,
        name: currentUser.name,
        handle: buildQuickHandle(currentUser.name),
        role: currentUser.role,
        title:
          currentUser.role === 'staff'
            ? 'Verified Care Clinician'
            : currentUser.role === 'admin'
              ? 'Clinical Governance Officer'
              : 'Grow-Life Care Member',
        bio: 'Sharing home recovery milestones, fitness & wellness habits',
        avatarUrl: currentUser.avatarUrl,
        verifiedClinician: currentUser.role === 'staff',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        reelsCount: 0,
        isFollowing: false,
        followsYou: false,
      });
    }

    for (const p of socialPosts) {
      const key =
        p.authorAccountKey ||
        p.authorId ||
        (p.staffId ? staffToKey.get(p.staffId) || p.staffId : '');
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.postsCount += 1;
      } else {
        const isFollow = key in localFollowToggles ? localFollowToggles[key] : false;
        map.set(key, {
          accountKey: key,
          userId: key,
          staffId: p.staffId,
          name: p.authorName,
          handle: buildQuickHandle(p.authorName),
          role: p.authorRole,
          title: p.authorTitle || 'Community Member',
          bio: `${p.topic} contributor`,
          avatarUrl: p.authorAvatarUrl,
          verifiedClinician: Boolean(p.verifiedClinician),
          followersCount: isFollow ? 1 : 0,
          followingCount: 0,
          postsCount: 1,
          reelsCount: 0,
          isFollowing: isFollow,
          followsYou: false,
        });
      }
    }

    for (const r of reels) {
      const rawKey =
        r.authorAccountKey ||
        r.authorId ||
        (r.contentType === 'educational_video' || r.contentType === 'fitness_reel'
          ? r.staffId
          : r.patientId);
      const key = staffToKey.get(rawKey) || rawKey;
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.reelsCount += 1;
      } else {
        const creatorName = r.authorName || r.patientName || r.staffName;
        const isFollow = key in localFollowToggles ? localFollowToggles[key] : false;
        map.set(key, {
          accountKey: key,
          userId: key,
          staffId: r.staffId || undefined,
          name: creatorName,
          handle: buildQuickHandle(creatorName),
          role: r.authorRole || (r.contentType === 'patient_review' ? 'patient' : 'staff'),
          title: r.staffRole || 'Community Creator',
          bio: `${r.topicTag || r.serviceName} creator`,
          avatarUrl: r.authorAvatarUrl,
          verifiedClinician: r.authorRole === 'staff',
          followersCount: isFollow ? 1 : 0,
          followingCount: 0,
          postsCount: 0,
          reelsCount: 1,
          isFollowing: isFollow,
          followsYou: false,
        });
      }
    }
  }

  return Array.from(map.values());
}

interface FilterPostsInput {
  socialPosts: SocialFeedPost[];
  viewMode: ReelsViewMode;
  feedScope: 'all' | 'following';
  currentUser: UserProfile | null;
  selectedTopic: SocialTopicTag | 'All';
  searchQuery: string;
  followingKeysSet: Set<string>;
  resolveAccountKey: (rawId?: string) => string;
}

export function filterSocialPosts({
  socialPosts,
  viewMode,
  feedScope,
  currentUser,
  selectedTopic,
  searchQuery,
  followingKeysSet,
  resolveAccountKey,
}: FilterPostsInput): SocialFeedPost[] {
  let base = socialPosts;
  if (viewMode === 'saved' && currentUser) {
    base = base.filter((p) => p.bookmarkedByUserIds.includes(currentUser.id));
  } else if (viewMode === 'saved' && !currentUser) {
    base = [];
  } else if (viewMode === 'feed' && feedScope === 'following') {
    base = base.filter((p) => {
      const key = resolveAccountKey(p.authorAccountKey || p.authorId || p.staffId);
      return (currentUser && key === currentUser.id) || followingKeysSet.has(key);
    });
  }
  if (selectedTopic !== 'All') {
    base = base.filter((p) => p.topic === selectedTopic);
  }
  const q = searchQuery.trim().toLowerCase();
  if (q) {
    base = base.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.topic.toLowerCase().includes(q),
    );
  }
  return base;
}

interface OrderReelsInput {
  reels: ReviewReelItem[];
  selectedTopic: SocialTopicTag | 'All';
  reelFormatFilter: ReelFormatFilter;
  reelPlaylist: ReelPlaylistFilter;
  searchQuery: string;
  feedMode: 'for_you' | 'following' | 'latest';
  algorithmPreset?: ReelAlgorithmPreset;
  reelSignals?: ReelBehavioralSignals;
  choiceProfile?: PatientChoiceProfile;
  staffList: StaffMember[];
  currentUser: UserProfile | null;
  followingKeysSet: Set<string>;
  resolveAccountKey: (rawId?: string) => string;
}

export function orderAndRankReels({
  reels,
  selectedTopic,
  reelFormatFilter,
  reelPlaylist,
  searchQuery,
  feedMode,
  algorithmPreset = 'smart',
  reelSignals,
  choiceProfile,
  staffList,
  currentUser,
  followingKeysSet,
  resolveAccountKey,
}: OrderReelsInput): RankedReelEntry[] {
  let pool =
    selectedTopic === 'All'
      ? reels
      : reels.filter(
          (r) =>
            r.topicTag === selectedTopic ||
            r.serviceName.toLowerCase().includes(selectedTopic.toLowerCase()),
        );

  if (reelFormatFilter !== 'all') {
    pool = pool.filter((r) => (r.contentType || 'patient_review') === reelFormatFilter);
  }

  if (reelPlaylist === 'trending') {
    pool = [...pool].sort((a, b) => b.likesCount - a.likesCount);
  } else if (reelPlaylist === 'quick') {
    pool = pool.filter((r) => r.durationSec <= 42);
  } else if (reelPlaylist === 'mind_sleep') {
    pool = pool.filter(
      (r) =>
        r.topicTag === 'Ayurveda & Mind' ||
        /sleep|breath|calm|cbt|grounding/i.test(`${r.title} ${r.caption}`),
    );
  } else if (reelPlaylist === 'family_emergency') {
    pool = pool.filter((r) =>
      /pediatric|child|ambulance|tooth|parent|post-op|walk/i.test(
        `${r.title} ${r.serviceName} ${r.caption}`,
      ),
    );
  }

  const q = searchQuery.trim().toLowerCase();
  if (q) {
    pool = pool.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.caption.toLowerCase().includes(q) ||
        r.staffName.toLowerCase().includes(q) ||
        r.serviceName.toLowerCase().includes(q) ||
        (r.topicTag || '').toLowerCase().includes(q),
    );
  }

  if (feedMode === 'following') {
    pool = pool.filter((r) => {
      const raw =
        r.authorAccountKey ||
        r.authorId ||
        (r.contentType === 'educational_video' || r.contentType === 'fitness_reel'
          ? r.staffId
          : r.patientId);
      const key = resolveAccountKey(raw);
      return (currentUser && key === currentUser.id) || followingKeysSet.has(key);
    });
  } else if (
    pool.length === 0 &&
    !q &&
    reelFormatFilter === 'all' &&
    reelPlaylist === 'all'
  ) {
    pool = reels;
  }

  if (feedMode === 'for_you' && reelPlaylist !== 'trending') {
    return smartRankReels({
      reels: pool,
      preset: algorithmPreset,
      choiceProfile,
      signals: reelSignals || createEmptyReelSignals(),
      staffList,
      currentUser,
      followingKeysSet,
      resolveAccountKey,
    });
  }

  const watchedSet = new Set(reelSignals?.watchedReelIds || []);
  const completedSet = new Set(reelSignals?.completedReelIds || []);
  const maxLikes = Math.max(1, ...pool.map((r) => r.likesCount || 0));

  return pool.map((reel) => {
    const engPct = Math.round(Math.min(100, 35 + ((reel.likesCount || 0) / maxLikes) * 65));
    const trustPct = Math.round(
      Math.min(100, 52 + (reel.rating || 4.5) * 6 + (reel.clinicalKeyTakeaway ? 14 : 0)),
    );
    const ageDays = reel.createdAt
      ? Math.max(0, (Date.now() - new Date(reel.createdAt).getTime()) / 86400000)
      : 5;
    const freshPct = Math.round(Math.max(25, Math.min(100, 100 * Math.exp(-ageDays / 12))));
    return {
      reel,
      reason:
        reelPlaylist === 'trending'
          ? `Most Loved · ${reel.likesCount} likes`
          : reel.contentType === 'educational_video'
            ? `Doctor Edu Video · ${reel.likesCount} likes`
            : reel.contentType === 'fitness_reel'
              ? `Fitness & Mobility · ${reel.likesCount} likes`
              : `Verified Story · ${reel.likesCount} likes`,
      score: reel.likesCount,
      matchPct: Math.round(Math.min(99, 68 + engPct * 0.25)),
      isWatched: watchedSet.has(reel.id) || completedSet.has(reel.id),
      isFollowedCreator: false,
      breakdown: {
        affinity: 70,
        trust: trustPct,
        engagement: engPct,
        freshness: freshPct,
        context: 65,
      },
    };
  });
}
