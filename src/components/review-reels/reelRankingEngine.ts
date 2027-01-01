import type { PatientChoiceProfile } from '../../utils/patientRecommendationEngine.ts';
import type {
  ReviewReelItem,
  SocialTopicTag,
  StaffMember,
  UserProfile,
} from '../../types/grow-life.ts';

export type ReelAlgorithmPreset = 'smart' | 'helpful' | 'fresh' | 'calm';

export interface ReelSignalBreakdown {
  affinity: number; // 0..100 normalized
  trust: number; // 0..100
  engagement: number; // 0..100
  freshness: number; // 0..100
  context: number; // 0..100
}

export interface SmartRankedReelEntry {
  reel: ReviewReelItem;
  reason: string;
  score: number;
  matchPct: number;
  isWatched: boolean;
  isFollowedCreator: boolean;
  breakdown: ReelSignalBreakdown;
}

export interface ReelBehavioralSignals {
  topicScores: Record<string, number>;
  creatorScores: Record<string, number>;
  watchedReelIds: string[];
  completedReelIds: string[];
  lastWatchedAtByReel: Record<string, number>;
  skippedCounts: Record<string, number>;
  dismissedReelIds: string[];
  boostedReelIds: string[];
  totalWatchSeconds: number;
}

const STORAGE_KEY = 'grow_life_reel_signals_v1';

export function createEmptyReelSignals(): ReelBehavioralSignals {
  return {
    topicScores: {},
    creatorScores: {},
    watchedReelIds: [],
    completedReelIds: [],
    lastWatchedAtByReel: {},
    skippedCounts: {},
    dismissedReelIds: [],
    boostedReelIds: [],
    totalWatchSeconds: 0,
  };
}

export function loadReelSignals(): ReelBehavioralSignals {
  if (typeof window === 'undefined') return createEmptyReelSignals();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyReelSignals();
    const parsed = JSON.parse(raw) as Partial<ReelBehavioralSignals>;
    return {
      topicScores: parsed.topicScores && typeof parsed.topicScores === 'object' ? parsed.topicScores : {},
      creatorScores:
        parsed.creatorScores && typeof parsed.creatorScores === 'object' ? parsed.creatorScores : {},
      watchedReelIds: Array.isArray(parsed.watchedReelIds) ? parsed.watchedReelIds.slice(-150) : [],
      completedReelIds: Array.isArray(parsed.completedReelIds)
        ? parsed.completedReelIds.slice(-150)
        : [],
      lastWatchedAtByReel:
        parsed.lastWatchedAtByReel && typeof parsed.lastWatchedAtByReel === 'object'
          ? parsed.lastWatchedAtByReel
          : {},
      skippedCounts:
        parsed.skippedCounts && typeof parsed.skippedCounts === 'object' ? parsed.skippedCounts : {},
      dismissedReelIds: Array.isArray(parsed.dismissedReelIds)
        ? parsed.dismissedReelIds.slice(-100)
        : [],
      boostedReelIds: Array.isArray(parsed.boostedReelIds) ? parsed.boostedReelIds.slice(-100) : [],
      totalWatchSeconds:
        typeof parsed.totalWatchSeconds === 'number' && Number.isFinite(parsed.totalWatchSeconds)
          ? Math.max(0, parsed.totalWatchSeconds)
          : 0,
    };
  } catch {
    return createEmptyReelSignals();
  }
}

export function saveReelSignals(signals: ReelBehavioralSignals): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(signals));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetReelSignals(): ReelBehavioralSignals {
  const empty = createEmptyReelSignals();
  saveReelSignals(empty);
  return empty;
}

function getReelTopic(reel: ReviewReelItem): SocialTopicTag | string {
  return reel.topicTag || reel.serviceName || 'Healing & Recovery';
}

function getReelCreatorKey(
  reel: ReviewReelItem,
  resolveAccountKey: (rawId?: string) => string,
): string {
  const raw =
    reel.authorAccountKey ||
    reel.authorId ||
    (reel.contentType === 'educational_video' || reel.contentType === 'fitness_reel'
      ? reel.staffId
      : reel.patientId);
  return resolveAccountKey(raw) || reel.staffId || reel.authorName || reel.staffName || 'creator';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function recordReelInteraction(
  prev: ReelBehavioralSignals,
  event:
    | { type: 'complete' | 'watch_tick'; reel: ReviewReelItem; creatorKey: string; seconds?: number }
    | { type: 'skip'; reel: ReviewReelItem; creatorKey: string }
    | { type: 'like' | 'save' | 'share' | 'boost'; reel: ReviewReelItem; creatorKey: string }
    | { type: 'dismiss'; reel: ReviewReelItem; creatorKey: string }
    | { type: 'undo_dismiss'; reel: ReviewReelItem },
): ReelBehavioralSignals {
  const now = Date.now();
  const next: ReelBehavioralSignals = {
    topicScores: { ...prev.topicScores },
    creatorScores: { ...prev.creatorScores },
    watchedReelIds: [...prev.watchedReelIds],
    completedReelIds: [...prev.completedReelIds],
    lastWatchedAtByReel: { ...prev.lastWatchedAtByReel },
    skippedCounts: { ...prev.skippedCounts },
    dismissedReelIds: [...prev.dismissedReelIds],
    boostedReelIds: [...prev.boostedReelIds],
    totalWatchSeconds: prev.totalWatchSeconds,
  };

  if (event.type === 'undo_dismiss') {
    next.dismissedReelIds = next.dismissedReelIds.filter((id) => id !== event.reel.id);
    saveReelSignals(next);
    return next;
  }

  const topic = getReelTopic(event.reel);
  const bumpTopic = (delta: number) => {
    next.topicScores[topic] = Number(clamp((next.topicScores[topic] ?? 0) + delta, -8, 40).toFixed(2));
  };
  const bumpCreator = (delta: number) => {
    next.creatorScores[event.creatorKey] = Number(
      clamp((next.creatorScores[event.creatorKey] ?? 0) + delta, -8, 40).toFixed(2),
    );
  };

  switch (event.type) {
    case 'watch_tick': {
      const secs = event.seconds ?? 2;
      next.totalWatchSeconds = Math.round(next.totalWatchSeconds + secs);
      if (!next.watchedReelIds.includes(event.reel.id)) {
        next.watchedReelIds.push(event.reel.id);
      }
      next.lastWatchedAtByReel[event.reel.id] = now;
      bumpTopic(0.25);
      break;
    }
    case 'complete': {
      if (!next.watchedReelIds.includes(event.reel.id)) {
        next.watchedReelIds.push(event.reel.id);
      }
      if (!next.completedReelIds.includes(event.reel.id)) {
        next.completedReelIds.push(event.reel.id);
        bumpTopic(2.5);
        bumpCreator(2.0);
      }
      next.lastWatchedAtByReel[event.reel.id] = now;
      break;
    }
    case 'skip': {
      next.skippedCounts[event.reel.id] = (next.skippedCounts[event.reel.id] ?? 0) + 1;
      bumpTopic(-0.8);
      break;
    }
    case 'like': {
      bumpTopic(3.2);
      bumpCreator(2.6);
      break;
    }
    case 'save': {
      bumpTopic(4.0);
      bumpCreator(3.2);
      break;
    }
    case 'share': {
      bumpTopic(3.5);
      bumpCreator(2.8);
      break;
    }
    case 'boost': {
      if (!next.boostedReelIds.includes(event.reel.id)) {
        next.boostedReelIds.push(event.reel.id);
      }
      next.dismissedReelIds = next.dismissedReelIds.filter((id) => id !== event.reel.id);
      bumpTopic(5.5);
      bumpCreator(4.0);
      break;
    }
    case 'dismiss': {
      if (!next.dismissedReelIds.includes(event.reel.id)) {
        next.dismissedReelIds.push(event.reel.id);
      }
      next.boostedReelIds = next.boostedReelIds.filter((id) => id !== event.reel.id);
      bumpTopic(-3.5);
      bumpCreator(-2.5);
      break;
    }
  }

  saveReelSignals(next);
  return next;
}

export function getDaypartContext(date = new Date()): {
  label: string;
  slot: 'morning' | 'midday' | 'evening';
} {
  const hr = date.getHours();
  if (hr >= 5 && hr < 11) return { label: 'Morning Mobility Window', slot: 'morning' };
  if (hr >= 11 && hr < 18) return { label: 'Midday Quick-Learn Window', slot: 'midday' };
  return { label: 'Evening Calm & Recovery Window', slot: 'evening' };
}

/**
 * Multi-signal health-first reel ranking algorithm with:
 * - Logarithmic engagement velocity (likes, comments, saves, shares)
 * - Clinical trust & educational depth weighting
 * - Hybrid personal affinity (booking history + live watch/like/save signals)
 * - Followed clinician/creator social boost
 * - Recency decay + watched cooldown fatigue
 * - Time-of-day health context (morning mobility / midday learn / evening calm)
 * - Explicit Boost ("More Like This") and Dismiss ("Show Less") feedback
 * - MMR-style creator & topic diversity re-ranking (prevents repetitive streaks)
 */
export function smartRankReels({
  reels,
  preset = 'smart',
  choiceProfile,
  signals,
  staffList,
  currentUser,
  followingKeysSet,
  resolveAccountKey,
  nowMs = Date.now(),
}: {
  reels: ReviewReelItem[];
  preset?: ReelAlgorithmPreset;
  choiceProfile?: PatientChoiceProfile;
  signals: ReelBehavioralSignals;
  staffList: StaffMember[];
  currentUser: UserProfile | null;
  followingKeysSet: Set<string>;
  resolveAccountKey: (rawId?: string) => string;
  nowMs?: number;
}): SmartRankedReelEntry[] {
  const staffMap = new Map(staffList.map((s) => [s.id, s]));
  const dismissedSet = new Set(signals.dismissedReelIds);
  const completedSet = new Set(signals.completedReelIds);
  const watchedSet = new Set(signals.watchedReelIds);
  const boostedSet = new Set(signals.boostedReelIds);
  const daypart = getDaypartContext(new Date(nowMs));

  const eligible =
    reels.filter((r) => !dismissedSet.has(r.id)).length > 0
      ? reels.filter((r) => !dismissedSet.has(r.id))
      : reels;

  const scored: Array<SmartRankedReelEntry & { creatorKey: string; topic: string }> = eligible.map(
    (reel) => {
      const staff = staffMap.get(reel.staffId);
      const creatorKey = getReelCreatorKey(reel, resolveAccountKey);
      const topic = getReelTopic(reel);
      const isFollowed = followingKeysSet.has(creatorKey);
      const isSelf = Boolean(currentUser && creatorKey === currentUser.id);
      const isWatched = watchedSet.has(reel.id) || completedSet.has(reel.id);

      // 1. Clinical Trust & Depth (0..28)
      let trustRaw = 6 + (reel.rating || 4.5) * 2.2;
      if (staff?.verificationStatus === 'verified' || reel.authorRole === 'staff') trustRaw += 6;
      if (reel.clinicalKeyTakeaway) trustRaw += 4.5;
      if (reel.recoveryOutcome) trustRaw += 3;
      if (reel.contentType === 'educational_video') trustRaw += 3;
      const trustPts = clamp(trustRaw, 0, 28);

      // 2. Engagement Velocity with logarithmic damping (0..26)
      const weightedEng =
        reel.likesCount * 1.0 +
        (reel.comments?.length ?? 0) * 2.2 +
        (reel.bookmarkedByUserIds?.length ?? 0) * 3.0 +
        (reel.sharesCount ?? 0) * 2.8;
      const engagementPts = clamp(Math.log1p(Math.max(0, weightedEng)) * 6.4, 0, 26);

      // 3. Personal Affinity (0..30)
      const staffHistory = choiceProfile?.staffScores[reel.staffId] ?? 0;
      const discHistory = staff ? choiceProfile?.disciplineScores[staff.discipline] ?? 0 : 0;
      const localTopic = signals.topicScores[topic] ?? 0;
      const localCreator = signals.creatorScores[creatorKey] ?? 0;
      const boostedBonus = boostedSet.has(reel.id) ? 14 : 0;
      const skipPenalty = Math.min(12, (signals.skippedCounts[reel.id] ?? 0) * 4.5);
      const affinityRaw =
        8 +
        staffHistory * 2.4 +
        discHistory * 2.0 +
        localTopic * 1.9 +
        localCreator * 1.8 +
        boostedBonus -
        skipPenalty;
      const affinityPts = clamp(affinityRaw, 0, 30);

      // 4. Social Graph Boost (0..18)
      const followPts = isFollowed ? 16 : isSelf ? 4 : 0;

      // 5. Recency Decay & Watch Cooldown (0..14)
      const createdMs = reel.createdAt ? new Date(reel.createdAt).getTime() : nowMs - 86400000 * 3;
      const ageDays = Math.max(0, (nowMs - createdMs) / 86400000);
      const recencyPts = 14 * Math.exp(-ageDays / 10); // ~10-day half-life feel
      const lastWatchedMs = signals.lastWatchedAtByReel[reel.id] ?? 0;
      const hoursSinceWatched = lastWatchedMs > 0 ? (nowMs - lastWatchedMs) / 3600000 : 999;
      const watchedFatigue =
        hoursSinceWatched < 4 ? 7.5 : hoursSinceWatched < 24 ? 4.0 : completedSet.has(reel.id) ? 2.0 : 0;
      const freshnessPts = clamp(recencyPts - watchedFatigue * 0.45, 0, 14);

      // 6. Time-of-Day Context (0..10)
      const text = `${reel.title} ${reel.caption} ${reel.topicTag || ''} ${reel.serviceName}`.toLowerCase();
      let contextPts = 3;
      if (daypart.slot === 'morning' && /fitness|mobility|stretch|walk|morning|vitals|nutrition/.test(text)) {
        contextPts = 10;
      } else if (daypart.slot === 'midday' && (/edu|quick|desk|posture|dental|blood/.test(text) || reel.durationSec <= 42)) {
        contextPts = 9.5;
      } else if (daypart.slot === 'evening' && /sleep|breath|calm|mind|ayurveda|cbt|recovery|stress/.test(text)) {
        contextPts = 10;
      }

      // Apply preset weights
      let totalScore = 0;
      if (preset === 'helpful') {
        totalScore = trustPts * 1.65 + engagementPts * 0.9 + affinityPts * 0.65 + followPts * 0.5 + freshnessPts * 0.4;
      } else if (preset === 'fresh') {
        totalScore = freshnessPts * 2.5 + engagementPts * 0.9 + trustPts * 0.8 + followPts * 0.9 + affinityPts * 0.6;
      } else if (preset === 'calm') {
        const calmBonus = /sleep|breath|calm|mind|ayurveda|cbt|stress|gentle|healing/.test(text) ? 24 : 0;
        const fastPenalty = reel.durationSec <= 25 && !calmBonus ? -4 : 0;
        totalScore = calmBonus + fastPenalty + trustPts * 1.1 + affinityPts * 0.75 + contextPts + freshnessPts * 0.5;
      } else {
        totalScore =
          trustPts * 0.95 +
          engagementPts * 0.85 +
          affinityPts * 1.15 +
          followPts +
          freshnessPts * 1.0 +
          contextPts -
          watchedFatigue;
      }

      // Human-friendly explanation reason
      let reason = `Top ${topic} Pick`;
      if (boostedSet.has(reel.id)) {
        reason = 'Boosted by You · Similar queued next';
      } else if (preset === 'calm' && /sleep|breath|calm|mind|ayurveda|cbt/.test(text)) {
        reason = 'Calm Mind & Evening Wind-Down Pick';
      } else if (preset === 'helpful' && reel.clinicalKeyTakeaway) {
        reason = 'High Clinical Depth · Verified Tip';
      } else if (preset === 'fresh' && ageDays <= 4) {
        reason = 'Freshly Published This Week';
      } else if (isFollowed) {
        reason = `From ${reel.authorName || reel.staffName} · Following`;
      } else if (localTopic >= 3.5 || staffHistory >= 2.5 || discHistory >= 2) {
        reason = `Matches Your Interest in ${topic}`;
      } else if (contextPts >= 9.5) {
        reason = daypart.label;
      } else if (reel.rating >= 5 && reel.likesCount >= 12) {
        reason = 'Community Favorite · 5.0★ Story';
      } else if (reel.durationSec <= 42) {
        reason = `Quick ${reel.durationSec}s Watch`;
      }

      const matchPct = Math.round(clamp(62 + totalScore * 0.42, 62, 99));

      return {
        reel,
        creatorKey,
        topic,
        reason,
        score: Number(totalScore.toFixed(2)),
        matchPct,
        isWatched,
        isFollowedCreator: isFollowed,
        breakdown: {
          affinity: Math.round(clamp((affinityPts / 30) * 100, 18, 100)),
          trust: Math.round(clamp((trustPts / 28) * 100, 25, 100)),
          engagement: Math.round(clamp((engagementPts / 26) * 100, 12, 100)),
          freshness: Math.round(clamp((freshnessPts / 14) * 100, 15, 100)),
          context: Math.round(clamp((contextPts / 10) * 100, 20, 100)),
        },
      };
    },
  );

  // MMR-style Diversity Re-ranking: avoid back-to-back same creator & 3+ same topic
  const remaining = [...scored].sort((a, b) => b.score - a.score);
  const finalOrder: SmartRankedReelEntry[] = [];
  let lastCreator = '';
  let lastTopic = '';
  let topicStreak = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestAdjusted = -Infinity;
    const scanWindow = Math.min(remaining.length, 6);

    for (let i = 0; i < scanWindow; i++) {
      const cand = remaining[i];
      let penalty = 0;
      if (cand.creatorKey === lastCreator && remaining.length > 1) penalty += 14;
      if (cand.topic === lastTopic && topicStreak >= 2) penalty += 12;
      else if (cand.topic === lastTopic) penalty += 4;
      const adjusted = cand.score - penalty;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIdx = i;
      }
    }

    const [picked] = remaining.splice(bestIdx, 1);
    if (picked.topic === lastTopic) {
      topicStreak += 1;
    } else {
      lastTopic = picked.topic;
      topicStreak = 1;
    }
    lastCreator = picked.creatorKey;
    finalOrder.push({
      reel: picked.reel,
      reason: picked.reason,
      score: picked.score,
      matchPct: picked.matchPct,
      isWatched: picked.isWatched,
      isFollowedCreator: picked.isFollowedCreator,
      breakdown: picked.breakdown,
    });
  }

  return finalOrder;
}

export function getTopAffinityTopics(signals: ReelBehavioralSignals, limit = 3): Array<{
  topic: string;
  score: number;
}> {
  return Object.entries(signals.topicScores)
    .filter(([, score]) => score > 0.5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([topic, score]) => ({ topic, score: Number(score.toFixed(1)) }));
}
