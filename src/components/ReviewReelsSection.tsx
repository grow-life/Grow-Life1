import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SpiritualEmotionalMediaSection } from './SpiritualEmotionalMediaSection.tsx';
import {
  CommunityProfilesDirectory,
  CreatorProfileModal,
  type PeopleFilterTab,
} from './reels/CommunityProfilesDirectory.tsx';
import type {
  ReelFormatFilter,
  ReelPlaylistFilter,
  ReelsViewMode,
} from './review-reels/reelConstants.ts';
import {
  buildEffectiveCommunityProfiles,
  filterSocialPosts,
  orderAndRankReels,
} from './review-reels/communityProfiles.ts';
import { useReelsComposer } from './review-reels/useReelsComposer.ts';
import { ReelsFilterBar } from './review-reels/ReelsFilterBar.tsx';
import { ReelsProfileHeader } from './review-reels/ReelsProfileHeader.tsx';
import { ReelsCreatorStudio } from './review-reels/ReelsCreatorStudio.tsx';
import { ReelsFeedView } from './review-reels/ReelsFeedView.tsx';
import { ReelsCinemaStage } from './review-reels/ReelsCinemaStage.tsx';
import {
  loadReelSignals,
  recordReelInteraction,
  resetReelSignals,
  type ReelAlgorithmPreset,
  type ReelBehavioralSignals,
} from './review-reels/reelRankingEngine.ts';
import type {
  ChoiceEventKind,
  PatientChoiceProfile,
} from '../utils/patientRecommendationEngine.ts';
import type {
  CommunityProfileSummary,
  ReviewReelItem,
  SocialFeedPost,
  SocialTopicTag,
  StaffMember,
  UserProfile,
  VisitRecord,
} from '../types/grow-life.ts';

interface ReviewReelsSectionProps {
  reels: ReviewReelItem[];
  socialPosts: SocialFeedPost[];
  communityProfiles?: CommunityProfileSummary[];
  staffList: StaffMember[];
  visits: VisitRecord[];
  currentUser: UserProfile | null;
  authToken: string | null;
  isLoading?: boolean;
  choiceProfile?: PatientChoiceProfile;
  favoriteStaffIds?: string[];
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onToggleFollowAccount?: (targetKey: string) => Promise<void> | void;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  onShareReel?: (reel: ReviewReelItem) => Promise<void>;
  onRefreshReels: () => Promise<void>;
  onRefreshSocialPosts: () => Promise<void>;
  onRefreshCommunityProfiles?: () => Promise<void>;
  onStartVideoConsult?: (staffId: string) => void;
  onBookWithStaff?: (staffId: string) => void;
  onRequireAuth: (portal?: 'patient' | 'staff') => void;
  initialStoryVisit?: VisitRecord | null;
  onConsumeInitialStoryVisit?: () => void;
}

const EMPTY_COMMUNITY_PROFILES: CommunityProfileSummary[] = [];
const EMPTY_FAVORITE_STAFF_IDS: string[] = [];

export const ReviewReelsSection: React.FC<ReviewReelsSectionProps> = ({
  reels,
  socialPosts,
  communityProfiles = EMPTY_COMMUNITY_PROFILES,
  staffList,
  visits,
  currentUser,
  authToken,
  isLoading = false,
  choiceProfile,
  favoriteStaffIds = EMPTY_FAVORITE_STAFF_IDS,
  onToggleFavoriteStaff,
  onToggleFollowAccount,
  onTrackChoice,
  onShareReel,
  onRefreshReels,
  onRefreshSocialPosts,
  onRefreshCommunityProfiles,
  onStartVideoConsult,
  onBookWithStaff,
  onRequireAuth,
  initialStoryVisit,
  onConsumeInitialStoryVisit,
}) => {
  const [viewMode, setViewMode] = useState<ReelsViewMode>('feed');
  const [peopleFilter, setPeopleFilter] = useState<PeopleFilterTab>('all');
  const [feedScope, setFeedScope] = useState<'all' | 'following'>('all');
  const [selectedTopic, setSelectedTopic] = useState<SocialTopicTag | 'All'>('All');
  const [activeIndex, setActiveIndex] = useState(0);
  const [feedMode, setFeedMode] = useState<'for_you' | 'following' | 'latest'>('for_you');
  const [searchQuery, setSearchQuery] = useState('');
  const [reelFormatFilter, setReelFormatFilter] = useState<ReelFormatFilter>('all');
  const [reelPlaylist, setReelPlaylist] = useState<ReelPlaylistFilter>('all');
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5>(1);
  const [isSpeakingReel, setIsSpeakingReel] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progressPct, setProgressPct] = useState(18);
  const [aboutCommunityOpen, setAboutCommunityOpen] = useState(false);
  const [selectedProfileKey, setSelectedProfileKey] = useState<string | null>(null);
  const [localProfilesOverride, setLocalProfilesOverride] = useState<CommunityProfileSummary[] | null>(
    null,
  );
  const [localFollowToggles, setLocalFollowToggles] = useState<Record<string, boolean>>({});

  // Double-tap heart animation & comment drawers per post/reel
  const [heartBurstPostId, setHeartBurstPostId] = useState<string | null>(null);
  const [heartBurstReelId, setHeartBurstReelId] = useState<string | null>(null);
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [reelCommentsOpen, setReelCommentsOpen] = useState(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [reelCommentDraft, setReelCommentDraft] = useState('');
  const [playingStoryPostId, setPlayingStoryPostId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [algorithmPreset, setAlgorithmPreset] = useState<ReelAlgorithmPreset>('smart');
  const [reelSignals, setReelSignals] = useState<ReelBehavioralSignals>(() => loadReelSignals());
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [loopReel, setLoopReel] = useState(false);
  const [lastDismissedReel, setLastDismissedReel] = useState<ReviewReelItem | null>(null);
  const reelEnteredAtRef = useRef<{ id: string; at: number } | null>(null);
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);
  const reelVideoRef = useRef<HTMLVideoElement | null>(null);

  const verifiedStaff = useMemo(
    () => staffList.filter((s) => s.verificationStatus === 'verified'),
    [staffList],
  );

  const showQuickFeedback = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 2600);
  };

  const composer = useReelsComposer({
    currentUser,
    authToken,
    verifiedStaff,
    visits,
    onRequireAuth,
    onRefreshReels,
    onRefreshSocialPosts,
    onRefreshCommunityProfiles,
    setViewMode,
    setActiveIndex,
    setProgressPct,
    showQuickFeedback,
  });

  useEffect(() => {
    setLocalProfilesOverride((prev) => (prev === null ? prev : null));
    setLocalFollowToggles((prev) => (Object.keys(prev).length === 0 ? prev : {}));
  }, [communityProfiles, currentUser?.id]);

  useEffect(() => {
    if (initialStoryVisit) {
      composer.openPatientStoryComposer(initialStoryVisit);
      onConsumeInitialStoryVisit?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStoryVisit]);

  const effectiveProfiles = useMemo(
    () =>
      buildEffectiveCommunityProfiles({
        communityProfiles,
        localProfilesOverride,
        localFollowToggles,
        verifiedStaff,
        currentUser,
        favoriteStaffIds,
        socialPosts,
        reels,
      }),
    [
      communityProfiles,
      localProfilesOverride,
      localFollowToggles,
      verifiedStaff,
      currentUser,
      favoriteStaffIds,
      socialPosts,
      reels,
    ],
  );

  const profileByKey = useMemo(() => {
    const map = new Map<string, CommunityProfileSummary>();
    for (const p of effectiveProfiles) {
      map.set(p.accountKey, p);
      if (p.userId) map.set(p.userId, p);
      if (p.staffId) map.set(p.staffId, p);
    }
    return map;
  }, [effectiveProfiles]);

  const resolveAccountKey = (rawId?: string): string => {
    if (!rawId) return '';
    return profileByKey.get(rawId)?.accountKey || rawId;
  };

  const myProfile = currentUser ? profileByKey.get(currentUser.id) || null : null;
  const followingKeysSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of effectiveProfiles) {
      if (p.isFollowing) set.add(p.accountKey);
    }
    return set;
  }, [effectiveProfiles]);

  const myFollowingCount = myProfile?.followingCount ?? followingKeysSet.size;
  const myFollowersCount =
    myProfile?.followersCount ?? effectiveProfiles.filter((p) => p.followsYou).length;

  const filteredPosts = useMemo(
    () =>
      filterSocialPosts({
        socialPosts,
        viewMode,
        feedScope,
        currentUser,
        selectedTopic,
        searchQuery,
        followingKeysSet,
        resolveAccountKey,
      }),
    [socialPosts, viewMode, feedScope, currentUser, selectedTopic, searchQuery, followingKeysSet, profileByKey],
  );

  const savedReels = useMemo(() => {
    if (!currentUser) return [];
    let base = reels.filter((r) => (r.bookmarkedByUserIds || []).includes(currentUser.id));
    if (selectedTopic !== 'All') {
      base = base.filter(
        (r) =>
          r.topicTag === selectedTopic ||
          r.serviceName.toLowerCase().includes(selectedTopic.toLowerCase()),
      );
    }
    return base;
  }, [reels, currentUser, selectedTopic]);

  const totalSavedCount = useMemo(() => {
    if (!currentUser) return 0;
    const savedPostCount = socialPosts.filter((p) =>
      p.bookmarkedByUserIds.includes(currentUser.id),
    ).length;
    const savedReelCount = reels.filter((r) =>
      (r.bookmarkedByUserIds || []).includes(currentUser.id),
    ).length;
    return savedPostCount + savedReelCount;
  }, [socialPosts, reels, currentUser]);

  const orderedEntries = useMemo(
    () =>
      orderAndRankReels({
        reels,
        selectedTopic,
        reelFormatFilter,
        reelPlaylist,
        searchQuery,
        feedMode,
        algorithmPreset,
        reelSignals,
        choiceProfile,
        staffList,
        currentUser,
        followingKeysSet,
        resolveAccountKey,
      }),
    [
      reels,
      selectedTopic,
      reelFormatFilter,
      reelPlaylist,
      searchQuery,
      feedMode,
      algorithmPreset,
      reelSignals,
      choiceProfile,
      staffList,
      currentUser,
      followingKeysSet,
      profileByKey,
    ],
  );

  const orderedReels = useMemo(() => orderedEntries.map((e) => e.reel), [orderedEntries]);

  const safeIndex = orderedReels.length > 0 ? activeIndex % orderedReels.length : 0;
  const activeEntry = orderedEntries[safeIndex] || null;
  const activeReel = activeEntry?.reel || null;

  const stopReelSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeakingReel(false);
  };

  const toggleSpeakReel = (reel: ReviewReelItem) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showQuickFeedback('Voice readout is not supported on this browser.');
      return;
    }
    if (isSpeakingReel) {
      stopReelSpeech();
      return;
    }
    window.speechSynthesis.cancel();
    const spoken = `${reel.title}. Shared by ${reel.authorName || reel.staffName}. ${reel.caption}${
      reel.clinicalKeyTakeaway ? `. Key tip: ${reel.clinicalKeyTakeaway}` : ''
    }`;
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.rate = 0.94;
    utterance.onend = () => setIsSpeakingReel(false);
    utterance.onerror = () => setIsSpeakingReel(false);
    setIsSpeakingReel(true);
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    stopReelSpeech();
  }, [activeReel?.id, viewMode]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (viewMode !== 'reels' || !activeReel || activeReel.mediaType !== 'video') return;
    const videoEl = reelVideoRef.current;
    if (!videoEl) return;
    videoEl.playbackRate = playbackSpeed;
    if (isPlaying) {
      videoEl.play().catch(() => {
        // Browser autoplay policy may wait for direct interaction
      });
    } else {
      videoEl.pause();
    }
  }, [viewMode, activeReel?.id, activeReel?.mediaType, isPlaying, playbackSpeed]);

  // Track reel entry dwell time to detect quick skips vs meaningful watches
  useEffect(() => {
    if (viewMode !== 'reels' || !activeReel) return;
    const prev = reelEnteredAtRef.current;
    if (prev && prev.id !== activeReel.id) {
      const dwellMs = Date.now() - prev.at;
      const prevReel = reels.find((r) => r.id === prev.id);
      if (prevReel && dwellMs > 300 && dwellMs < 2400) {
        const prevKey = resolveAccountKey(
          prevReel.authorAccountKey || prevReel.authorId || prevReel.staffId || prevReel.patientId,
        );
        setReelSignals((cur) =>
          recordReelInteraction(cur, { type: 'skip', reel: prevReel, creatorKey: prevKey }),
        );
      }
    }
    reelEnteredAtRef.current = { id: activeReel.id, at: Date.now() };
  }, [viewMode, activeReel?.id]);

  useEffect(() => {
    if (viewMode !== 'reels' || !isPlaying || !activeReel || activeReel.mediaType === 'video') return;
    const step = 2.5 * playbackSpeed;
    const timer = setInterval(() => {
      setProgressPct((prev) => {
        if (prev >= 100) {
          const creatorKey = resolveAccountKey(
            activeReel.authorAccountKey || activeReel.authorId || activeReel.staffId || activeReel.patientId,
          );
          setReelSignals((cur) =>
            recordReelInteraction(cur, { type: 'complete', reel: activeReel, creatorKey }),
          );
          if (loopReel) {
            return 0;
          }
          if (autoAdvance) {
            setActiveIndex((idx) => (orderedReels.length > 0 ? (idx + 1) % orderedReels.length : 0));
            return 0;
          }
          setIsPlaying(false);
          return 100;
        }
        return prev + step;
      });
    }, 250);
    return () => clearInterval(timer);
  }, [viewMode, isPlaying, playbackSpeed, activeReel, orderedReels.length, loopReel, autoAdvance]);

  const handleToggleReelLike = async (reel: ReviewReelItem, forceLikeOnly = false) => {
    if (!authToken) {
      onRequireAuth('patient');
      return;
    }
    const alreadyLiked = Boolean(currentUser && reel.likedByUserIds.includes(currentUser.id));
    if (forceLikeOnly && alreadyLiked) {
      setHeartBurstReelId(reel.id);
      setTimeout(() => setHeartBurstReelId(null), 700);
      return;
    }
    const res = await fetch(`/api/reels/${encodeURIComponent(reel.id)}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      if (!alreadyLiked) {
        setHeartBurstReelId(reel.id);
        setTimeout(() => setHeartBurstReelId(null), 700);
        const creatorKey = resolveAccountKey(
          reel.authorAccountKey || reel.authorId || reel.staffId || reel.patientId,
        );
        setReelSignals((cur) =>
          recordReelInteraction(cur, { type: 'like', reel, creatorKey }),
        );
      }
      onTrackChoice?.({
        kind: 'like_reel',
        staffId: reel.staffId,
        topicLabel: reel.topicTag || reel.serviceName,
      });
      await onRefreshReels();
    }
  };

  const handleTogglePostLike = async (post: SocialFeedPost, forceLikeOnly = false) => {
    if (!authToken) {
      onRequireAuth('patient');
      return;
    }
    const alreadyLiked = Boolean(currentUser && post.likedByUserIds.includes(currentUser.id));
    if (forceLikeOnly && alreadyLiked) {
      setHeartBurstPostId(post.id);
      setTimeout(() => setHeartBurstPostId(null), 700);
      return;
    }
    const res = await fetch(`/api/social-posts/${encodeURIComponent(post.id)}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      if (!alreadyLiked) {
        setHeartBurstPostId(post.id);
        setTimeout(() => setHeartBurstPostId(null), 700);
      }
      if (post.staffId) {
        onTrackChoice?.({
          kind: 'like_reel',
          staffId: post.staffId,
          topicLabel: post.topic,
        });
      }
      await onRefreshSocialPosts();
    }
  };

  const handleToggleReelBookmark = async (reel: ReviewReelItem) => {
    if (!authToken) {
      onRequireAuth('patient');
      return;
    }
    const res = await fetch(`/api/reels/${encodeURIComponent(reel.id)}/bookmark`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const savedNow = !(reel.bookmarkedByUserIds || []).includes(currentUser?.id || '');
      if (savedNow) {
        const creatorKey = resolveAccountKey(
          reel.authorAccountKey || reel.authorId || reel.staffId || reel.patientId,
        );
        setReelSignals((cur) =>
          recordReelInteraction(cur, { type: 'save', reel, creatorKey }),
        );
      }
      showQuickFeedback(savedNow ? 'Saved to your Favorite Reels' : 'Removed from Saved Reels');
      await onRefreshReels();
    }
  };

  const handleToggleBookmark = async (post: SocialFeedPost) => {
    if (!authToken) {
      onRequireAuth('patient');
      return;
    }
    const res = await fetch(`/api/social-posts/${encodeURIComponent(post.id)}/bookmark`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const savedNow = !post.bookmarkedByUserIds.includes(currentUser?.id || '');
      showQuickFeedback(savedNow ? 'Saved to your Healing Bookmarks' : 'Removed from Saved');
      await onRefreshSocialPosts();
    }
  };

  const handleAddComment = async (postId: string) => {
    if (!authToken) {
      onRequireAuth('patient');
      return;
    }
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    const res = await fetch(`/api/social-posts/${encodeURIComponent(postId)}/comment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!res.ok) {
      showQuickFeedback(data.error || 'Could not add comment');
      return;
    }
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    await onRefreshSocialPosts();
  };

  const handleToggleFollow = async (targetKey: string) => {
    if (!currentUser || !authToken) {
      onRequireAuth('patient');
      return;
    }
    const resolvedKey = resolveAccountKey(targetKey);
    if (!resolvedKey || resolvedKey === currentUser.id) return;

    if (onToggleFollowAccount) {
      await onToggleFollowAccount(resolvedKey);
      return;
    }

    const res = await fetch('/api/community/follow', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ targetKey: resolvedKey }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (Array.isArray(data.profiles)) {
        setLocalProfilesOverride(data.profiles);
      } else {
        setLocalFollowToggles((prev) => ({
          ...prev,
          [resolvedKey]: typeof data.following === 'boolean' ? data.following : !prev[resolvedKey],
        }));
      }
      const targetName = data.targetProfile?.name || profileByKey.get(resolvedKey)?.name || 'creator';
      showQuickFeedback(data.following ? `Now following ${targetName}` : `Unfollowed ${targetName}`);
      await onRefreshCommunityProfiles?.();
    } else {
      showQuickFeedback(data.error || 'Could not update follow status.');
    }
  };

  const handleAddReelComment = async (reelId: string) => {
    if (!authToken) {
      onRequireAuth('patient');
      return;
    }
    const text = reelCommentDraft.trim();
    if (!text) return;
    const res = await fetch(`/api/reels/${encodeURIComponent(reelId)}/comment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showQuickFeedback(data.error || 'Could not post comment.');
      return;
    }
    setReelCommentDraft('');
    await onRefreshReels();
  };

  const handleDeletePost = async (postId: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/social-posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      showQuickFeedback('Post removed from your profile');
      await onRefreshSocialPosts();
      await onRefreshCommunityProfiles?.();
    } else {
      const data = await res.json().catch(() => ({}));
      showQuickFeedback(data.error || 'Could not delete post.');
    }
  };

  const handleDeleteReel = async (reelId: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/reels/${encodeURIComponent(reelId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      showQuickFeedback('Reel removed from your profile');
      await onRefreshReels();
      await onRefreshCommunityProfiles?.();
    } else {
      const data = await res.json().catch(() => ({}));
      showQuickFeedback(data.error || 'Could not delete reel.');
    }
  };

  const handleSharePost = async (post: SocialFeedPost) => {
    try {
      const res = await fetch(`/api/social-posts/${encodeURIComponent(post.id)}/share`, {
        method: 'POST',
      });
      if (res.ok) {
        onTrackChoice?.({
          kind: 'share_referral',
          staffId: post.staffId,
          topicLabel: post.topic,
        });
        await onRefreshSocialPosts();
      }
    } catch {
      // Proceed with share link copy even if network call fails
    }

    const shareText = `${post.authorName}: "${post.title}"${post.recoveryOutcome ? ` (${post.recoveryOutcome})` : ''} — ${post.topic} on Grow-Life Health Community: ${window.location.origin}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, text: shareText });
        showQuickFeedback('Recovery story shared!');
        return;
      }
      await navigator.clipboard.writeText(shareText);
      showQuickFeedback('Story link copied to share!');
    } catch {
      showQuickFeedback('Share count updated!');
    }
  };

  const handleDoubleTapMedia = (
    kind: 'post' | 'reel',
    item: SocialFeedPost | ReviewReelItem,
  ) => {
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.id === item.id && now - lastTapRef.current.at < 350) {
      lastTapRef.current = null;
      if (kind === 'post') {
        void handleTogglePostLike(item as SocialFeedPost, true);
      } else {
        void handleToggleReelLike(item as ReviewReelItem, true);
      }
      return;
    }
    lastTapRef.current = { id: item.id, at: now };
  };

  const storyItems = useMemo(() => {
    return orderedReels.slice(0, 14).map((r, idx) => {
      const creatorName = r.authorName || r.patientName || r.staffName;
      return {
        reel: r,
        idx,
        avatar:
          r.authorAvatarUrl ||
          staffList.find((s) => s.id === r.staffId)?.avatarUrl ||
          r.coverImageUrl,
        shortName: creatorName.split(' ').slice(0, 2).join(' '),
        shortTopic: r.topicTag?.split(' ')[0] || 'Care',
      };
    });
  }, [orderedReels, staffList]);

  const selectedCreatorProfile = selectedProfileKey
    ? profileByKey.get(selectedProfileKey) || null
    : null;

  const selectedCreatorReels = useMemo(() => {
    if (!selectedCreatorProfile) return [];
    return reels.filter((r) => {
      const raw =
        r.authorAccountKey ||
        r.authorId ||
        (r.contentType === 'educational_video' || r.contentType === 'fitness_reel'
          ? r.staffId
          : r.patientId);
      return resolveAccountKey(raw) === selectedCreatorProfile.accountKey;
    });
  }, [selectedCreatorProfile, reels, profileByKey]);

  const selectedCreatorPosts = useMemo(() => {
    if (!selectedCreatorProfile) return [];
    return socialPosts.filter(
      (p) =>
        resolveAccountKey(p.authorAccountKey || p.authorId || p.staffId) ===
        selectedCreatorProfile.accountKey,
    );
  }, [selectedCreatorProfile, socialPosts, profileByKey]);

  return (
    <div className="space-y-5">
      <ReelsProfileHeader
        currentUser={currentUser}
        myProfile={myProfile ?? undefined}
        myFollowersCount={myFollowersCount}
        myFollowingCount={myFollowingCount}
        effectiveProfilesCount={effectiveProfiles.length}
        verifiedStaffCount={verifiedStaff.length}
        orderedReelsCount={orderedReels.length}
        socialPostsCount={socialPosts.length}
        totalSavedCount={totalSavedCount}
        favoriteStaffCount={favoriteStaffIds.length}
        viewMode={viewMode}
        setViewMode={setViewMode}
        setPeopleFilter={setPeopleFilter}
        composerOpen={composerOpenOrFalse(composer.composerOpen)}
        setComposerOpen={composer.setComposerOpen}
        aboutCommunityOpen={aboutCommunityOpen}
        setAboutCommunityOpen={setAboutCommunityOpen}
        storyItems={storyItems}
        safeIndex={safeIndex}
        setSelectedProfileKey={setSelectedProfileKey}
        setSelectedTopic={setSelectedTopic}
        setActiveIndex={setActiveIndex}
        setProgressPct={setProgressPct}
        setIsPlaying={setIsPlaying}
        onOpenPatientStoryComposer={composer.openPatientStoryComposer}
        onRequireAuth={onRequireAuth}
        onTrackChoice={onTrackChoice}
      />

      {actionToast && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          {actionToast}
        </div>
      )}

      {selectedCreatorProfile && (
        <CreatorProfileModal
          profile={selectedCreatorProfile}
          myAccountKey={currentUser?.id || null}
          currentUserRole={currentUser?.role}
          profileReels={selectedCreatorReels}
          profilePosts={selectedCreatorPosts}
          onClose={() => setSelectedProfileKey(null)}
          onToggleFollow={(key) => void handleToggleFollow(key)}
          onOpenComposer={() => {
            setSelectedProfileKey(null);
            composer.setComposerOpen(true);
          }}
          onOpenReel={(reelId) => {
            const idxInAll = orderedReels.findIndex((r) => r.id === reelId);
            setSelectedTopic('All');
            setViewMode('reels');
            setActiveIndex(idxInAll >= 0 ? idxInAll : 0);
            setProgressPct(0);
            setIsPlaying(true);
          }}
          onDeletePost={(postId) => void handleDeletePost(postId)}
          onDeleteReel={(reelId) => void handleDeleteReel(reelId)}
          onBookWithStaff={onBookWithStaff}
          onStartVideoConsult={onStartVideoConsult}
        />
      )}

      {viewMode !== 'soul' && viewMode !== 'people' && (
        <ReelsFilterBar
          viewMode={viewMode}
          setViewMode={setViewMode}
          setPeopleFilter={setPeopleFilter}
          feedScope={feedScope}
          setFeedScope={setFeedScope}
          currentUser={currentUser}
          myFollowingCount={myFollowingCount}
          reelFormatFilter={reelFormatFilter}
          setReelFormatFilter={setReelFormatFilter}
          reelPlaylist={reelPlaylist}
          setReelPlaylist={setReelPlaylist}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedTopic={selectedTopic}
          setSelectedTopic={setSelectedTopic}
          setActiveIndex={setActiveIndex}
          setProgressPct={setProgressPct}
          onRequireAuth={onRequireAuth}
        />
      )}

      {viewMode === 'people' && (
        <CommunityProfilesDirectory
          profiles={effectiveProfiles}
          currentUser={currentUser}
          myAccountKey={currentUser?.id || null}
          initialFilter={peopleFilter}
          onToggleFollow={(key) => void handleToggleFollow(key)}
          onSelectProfile={(key) => setSelectedProfileKey(key)}
          onBookWithStaff={onBookWithStaff}
          onStartVideoConsult={onStartVideoConsult}
        />
      )}

      {viewMode === 'soul' && (
        <SpiritualEmotionalMediaSection
          currentUser={currentUser}
          onBlessingShared={(msg) => showQuickFeedback(msg)}
        />
      )}

      {composer.composerOpen && (
        <ReelsCreatorStudio
          currentUser={currentUser}
          verifiedStaff={verifiedStaff}
          cdnStatus={composer.cdnStatus}
          publishTarget={composer.publishTarget}
          setPublishTarget={composer.setPublishTarget}
          topic={composer.topic}
          setTopic={composer.setTopic}
          postType={composer.postType}
          setPostType={composer.setPostType}
          reelContentType={composer.reelContentType}
          setReelContentType={composer.setReelContentType}
          staffId={composer.staffId}
          setStaffId={composer.setStaffId}
          rating={composer.rating}
          setRating={composer.setRating}
          title={composer.title}
          setTitle={composer.setTitle}
          caption={composer.caption}
          setCaption={composer.setCaption}
          clinicalTip={composer.clinicalTip}
          setClinicalTip={composer.setClinicalTip}
          recoveryOutcome={composer.recoveryOutcome}
          setRecoveryOutcome={composer.setRecoveryOutcome}
          tagsInput={composer.tagsInput}
          setTagsInput={composer.setTagsInput}
          uploadedVideoAsset={composer.uploadedVideoAsset}
          setUploadedVideoAsset={composer.setUploadedVideoAsset}
          uploadedMediaDataUrl={composer.uploadedMediaDataUrl}
          setUploadedMediaDataUrl={composer.setUploadedMediaDataUrl}
          uploadedMediaKind={composer.uploadedMediaKind}
          setUploadedMediaKind={composer.setUploadedMediaKind}
          videoUploading={composer.videoUploading}
          videoUploadProgress={composer.videoUploadProgress}
          setVideoUploadProgress={composer.setVideoUploadProgress}
          videoUploadStatusLabel={composer.videoUploadStatusLabel}
          setVideoUploadStatusLabel={composer.setVideoUploadStatusLabel}
          submitting={composer.submitting}
          error={composer.error}
          onMediaFileChange={composer.handleMediaFileChange}
          onSubmit={composer.handlePublish}
        />
      )}

      {(viewMode === 'feed' || viewMode === 'saved') && (
        <ReelsFeedView
          viewMode={viewMode}
          setViewMode={setViewMode}
          currentUser={currentUser}
          isLoading={isLoading}
          savedReels={savedReels}
          orderedReels={orderedReels}
          socialPosts={socialPosts}
          filteredPosts={filteredPosts}
          favoriteStaffIds={favoriteStaffIds}
          profileByKey={profileByKey}
          resolveAccountKey={resolveAccountKey}
          openCommentsPostId={openCommentsPostId}
          setOpenCommentsPostId={setOpenCommentsPostId}
          heartBurstPostId={heartBurstPostId}
          playingStoryPostId={playingStoryPostId}
          setPlayingStoryPostId={setPlayingStoryPostId}
          commentDrafts={commentDrafts}
          setCommentDrafts={setCommentDrafts}
          setSelectedTopic={setSelectedTopic}
          setActiveIndex={setActiveIndex}
          setProgressPct={setProgressPct}
          setIsPlaying={setIsPlaying}
          setSelectedProfileKey={setSelectedProfileKey}
          setComposerOpen={composer.setComposerOpen}
          onOpenPatientStoryComposer={composer.openPatientStoryComposer}
          onToggleReelBookmark={handleToggleReelBookmark}
          onTogglePostLike={handleTogglePostLike}
          onToggleBookmark={handleToggleBookmark}
          onSharePost={handleSharePost}
          onAddComment={handleAddComment}
          onDeletePost={handleDeletePost}
          onToggleFollow={handleToggleFollow}
          onDoubleTapPost={(post) => handleDoubleTapMedia('post', post)}
          onToggleFavoriteStaff={onToggleFavoriteStaff}
          onStartVideoConsult={onStartVideoConsult}
          onBookWithStaff={onBookWithStaff}
          onTrackChoice={onTrackChoice}
        />
      )}

      {viewMode === 'reels' && (
        <ReelsCinemaStage
          currentUser={currentUser}
          isLoading={isLoading}
          reels={reels}
          orderedReels={orderedReels}
          orderedEntries={orderedEntries}
          activeReel={activeReel}
          safeIndex={safeIndex}
          staffList={staffList}
          favoriteStaffIds={favoriteStaffIds}
          profileByKey={profileByKey}
          resolveAccountKey={resolveAccountKey}
          myFollowingCount={myFollowingCount}
          feedMode={feedMode}
          setFeedMode={setFeedMode}
          setActiveIndex={setActiveIndex}
          progressPct={progressPct}
          setProgressPct={setProgressPct}
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          playbackSpeed={playbackSpeed}
          setPlaybackSpeed={setPlaybackSpeed}
          isSpeakingReel={isSpeakingReel}
          toggleSpeakReel={toggleSpeakReel}
          heartBurstReelId={heartBurstReelId}
          reelCommentsOpen={reelCommentsOpen}
          setReelCommentsOpen={setReelCommentsOpen}
          reelCommentDraft={reelCommentDraft}
          setReelCommentDraft={setReelCommentDraft}
          reelVideoRef={reelVideoRef}
          setSelectedProfileKey={setSelectedProfileKey}
          onRequireAuth={onRequireAuth}
          onDoubleTapReel={(reel) => handleDoubleTapMedia('reel', reel)}
          onToggleReelLike={handleToggleReelLike}
          onToggleReelBookmark={handleToggleReelBookmark}
          onAddReelComment={handleAddReelComment}
          onToggleFollow={handleToggleFollow}
          onShareReel={
            onShareReel
              ? async (reel) => {
                  const creatorKey = resolveAccountKey(
                    reel.authorAccountKey || reel.authorId || reel.staffId || reel.patientId,
                  );
                  setReelSignals((cur) =>
                    recordReelInteraction(cur, { type: 'share', reel, creatorKey }),
                  );
                  await onShareReel(reel);
                }
              : undefined
          }
          onToggleFavoriteStaff={onToggleFavoriteStaff}
          onStartVideoConsult={onStartVideoConsult}
          onBookWithStaff={onBookWithStaff}
          onTrackChoice={onTrackChoice}
          algorithmPreset={algorithmPreset}
          setAlgorithmPreset={(preset) => {
            setAlgorithmPreset(preset);
            setActiveIndex(0);
            setProgressPct(0);
          }}
          reelSignals={reelSignals}
          autoAdvance={autoAdvance}
          setAutoAdvance={setAutoAdvance}
          loopReel={loopReel}
          setLoopReel={setLoopReel}
          lastDismissedReel={lastDismissedReel}
          onBoostReel={(reel) => {
            const creatorKey = resolveAccountKey(
              reel.authorAccountKey || reel.authorId || reel.staffId || reel.patientId,
            );
            setReelSignals((cur) =>
              recordReelInteraction(cur, { type: 'boost', reel, creatorKey }),
            );
            showQuickFeedback(`Boosted "${reel.topicTag || reel.serviceName}" in For You`);
          }}
          onDismissReel={(reel) => {
            const creatorKey = resolveAccountKey(
              reel.authorAccountKey || reel.authorId || reel.staffId || reel.patientId,
            );
            setReelSignals((cur) =>
              recordReelInteraction(cur, { type: 'dismiss', reel, creatorKey }),
            );
            setLastDismissedReel(reel);
            setProgressPct(0);
            showQuickFeedback('Hidden from For You · We will show less like this');
          }}
          onUndoDismissReel={() => {
            if (!lastDismissedReel) return;
            const target = lastDismissedReel;
            setReelSignals((cur) =>
              recordReelInteraction(cur, { type: 'undo_dismiss', reel: target }),
            );
            setLastDismissedReel(null);
            showQuickFeedback(`Restored "${target.title}"`);
          }}
          onResetReelSignals={() => {
            setReelSignals(resetReelSignals());
            setLastDismissedReel(null);
            setActiveIndex(0);
            setProgressPct(0);
            showQuickFeedback('Reel algorithm reset to fresh defaults');
          }}
          onReelVideoCompleted={(reel) => {
            const creatorKey = resolveAccountKey(
              reel.authorAccountKey || reel.authorId || reel.staffId || reel.patientId,
            );
            setReelSignals((cur) =>
              recordReelInteraction(cur, { type: 'complete', reel, creatorKey }),
            );
          }}
        />
      )}
    </div>
  );
};

function composerOpenOrFalse(open: boolean): boolean {
  return Boolean(open);
}
