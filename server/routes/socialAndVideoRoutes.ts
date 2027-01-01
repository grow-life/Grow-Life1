import crypto from 'node:crypto';
import fs from 'node:fs';
import express from 'express';

import type {
  CommunityProfileSummary,
  ReviewReelItem,
  SocialFeedPost,
  SocialPostComment,
  SocialTopicTag,
  VideoConsultMessage,
  VideoConsultSession,
} from '../../src/types/grow-life.ts';
import { verifySessionToken } from '../crypto.ts';
import {
  containsContactDetails,
  db,
  isMedicalDoctorDiscipline,
  saveDatabase,
  screenConductLanguage,
  screenMedicalHealthOnlyContent,
  SERVICES_CATALOG,
} from '../store.ts';
import {
  appendAuditLog,
  applyClinicianRating,
  enrichStaffWithFlow,
  getBearerToken,
  recordWalletTx,
  requireActiveMonthlyRecharge,
  requireAuth,
  sanitizeText,
  SERVICE_DEBIT_INR,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';
import {
  appendVideoUploadChunk,
  deleteStoredVideoAssetIfUnused,
  finalizeVideoUploadSession,
  findVideoAssetById,
  getVideoCdnStatus,
  initiateVideoUploadSession,
  markVideoAssetAttached,
  parseHttpByteRange,
  resolveSafeVideoFilePath,
  resolveTrustedVideoReference,
  saveDirectBinaryVideoAsset,
} from '../videoStorageCdn.ts';

const VALID_SOCIAL_TOPICS: SocialTopicTag[] = [
  'Fitness & Mobility',
  'Healing & Recovery',
  'Medical Education',
  'Nutrition & Wellness',
  'Ayurveda & Mind',
  'Patient Story',
];

const CURATED_SOCIAL_IMAGES: Record<SocialTopicTag, string> = {
  'Fitness & Mobility': '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
  'Healing & Recovery': '/src/assets/images/postop_recovery_walk_1796134548842.jpg',
  'Medical Education': '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
  'Nutrition & Wellness': '/src/assets/images/medical_nutrition_healing_1796134548384.jpg',
  'Ayurveda & Mind': '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
  'Patient Story': '/src/assets/images/grow_life_hero_care_1795882004620.jpg',
};

function validateSocialMediaInput(
  rawMedia: unknown,
  fallbackImageUrl: string,
): { ok: true; mediaType: 'image' | 'video'; mediaUrl: string } | { ok: false; error: string } {
  if (typeof rawMedia !== 'string' || !rawMedia.trim()) {
    return { ok: true, mediaType: 'image', mediaUrl: fallbackImageUrl };
  }
  const trimmed = rawMedia.trim();
  if (trimmed.startsWith('/src/assets/images/')) {
    return { ok: true, mediaType: 'image', mediaUrl: trimmed };
  }
  const imagePattern = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  if (imagePattern.test(trimmed)) {
    if (trimmed.length > 1_200_000) {
      return { ok: false, error: 'Image upload exceeds 900 KB limit. Please compress and retry.' };
    }
    return { ok: true, mediaType: 'image', mediaUrl: trimmed };
  }
  const videoPattern = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/;
  if (videoPattern.test(trimmed)) {
    if (trimmed.length > 4_800_000) {
      return { ok: false, error: 'Video clip exceeds 3.5 MB upload limit for quick streaming.' };
    }
    return { ok: true, mediaType: 'video', mediaUrl: trimmed };
  }
  return { ok: false, error: 'Unsupported media format. Upload JPEG, PNG, WebP, MP4, or WebM.' };
}

function getOptionalAuthUser(req: express.Request) {
  const token = getBearerToken(req);
  if (!token) return null;
  const verified = verifySessionToken(token);
  if (!verified) return null;
  return db.users.find((u) => u.id === verified.uid) || null;
}

function resolveCanonicalAccountKey(rawId?: string): string {
  const trimmed = (rawId || '').trim();
  if (!trimmed) return '';
  const directUser = db.users.find(
    (u) =>
      u.id === trimmed ||
      (u.growLifeUserId && u.growLifeUserId.toUpperCase() === trimmed.toUpperCase()),
  );
  if (directUser) return directUser.id;
  const staffMatch = db.staff.find(
    (s) =>
      s.id === trimmed ||
      (s.growLifeUserId && s.growLifeUserId.toUpperCase() === trimmed.toUpperCase()),
  );
  if (staffMatch) {
    const linkedUser = db.users.find((u) => u.staffId === staffMatch.id);
    return linkedUser ? linkedUser.id : staffMatch.id;
  }
  return trimmed;
}

function formatCommunityHandle(name: string, usedHandles: Set<string>): string {
  const cleanedTokens = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((tok) => tok && !['md', 'mbbs', 'mpt', 'bams', 'ms', 'bsc', 'rci'].includes(tok));
  const baseSlug =
    cleanedTokens.slice(0, 2).join('.') || 'growlife.member';
  let candidate = `@${baseSlug}`;
  let suffix = 2;
  while (usedHandles.has(candidate)) {
    candidate = `@${baseSlug}.${suffix}`;
    suffix += 1;
  }
  usedHandles.add(candidate);
  return candidate;
}

function buildCommunityProfiles(callerUserId?: string | null): CommunityProfileSummary[] {
  const callerKey = callerUserId ? resolveCanonicalAccountKey(callerUserId) : '';
  const usedHandles = new Set<string>();
  const profilesMap = new Map<string, CommunityProfileSummary>();

  // 1. Add all verified doctors & care staff first
  for (const staff of db.staff) {
    if (staff.verificationStatus !== 'verified') continue;
    const linkedUser = db.users.find((u) => u.staffId === staff.id);
    const accountKey = linkedUser ? linkedUser.id : staff.id;
    if (profilesMap.has(accountKey)) continue;
    profilesMap.set(accountKey, {
      accountKey,
      userId: linkedUser?.id,
      staffId: staff.id,
      name: staff.name,
      handle: formatCommunityHandle(staff.name, usedHandles),
      role: 'staff',
      title: staff.roleTitle,
      bio: `${staff.qualificationBadge || staff.qualificationDegree} · ${staff.specializations.slice(0, 2).join(' & ')}`,
      avatarUrl: linkedUser?.avatarUrl || staff.avatarUrl,
      verifiedClinician: true,
      specialty: staff.discipline,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      reelsCount: 0,
      isFollowing: false,
      followsYou: false,
    });
  }

  // 2. Add all registered community users (patients, staff, admins)
  for (const u of db.users) {
    const accountKey = u.id;
    if (profilesMap.has(accountKey)) continue;
    const linkedStaff = u.staffId ? db.staff.find((s) => s.id === u.staffId) : undefined;
    profilesMap.set(accountKey, {
      accountKey,
      userId: u.id,
      staffId: u.staffId,
      name: u.name,
      handle: formatCommunityHandle(u.name, usedHandles),
      role: u.role,
      title:
        u.role === 'admin'
          ? 'Clinical Governance Officer'
          : u.role === 'staff'
            ? linkedStaff?.roleTitle || 'Verified Care Clinician'
            : 'Grow-Life Care Member',
      bio:
        u.role === 'staff'
          ? linkedStaff?.qualificationDegree || 'Home healthcare & preventive education creator'
          : u.role === 'admin'
            ? 'Clinical quality, verification & community safety desk'
            : 'Sharing home recovery milestones, fitness & wellness habits',
      avatarUrl: u.avatarUrl || linkedStaff?.avatarUrl,
      verifiedClinician: Boolean(u.role === 'staff' && (!linkedStaff || linkedStaff.verificationStatus === 'verified')),
      specialty: u.specialty || linkedStaff?.discipline,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      reelsCount: 0,
      isFollowing: false,
      followsYou: false,
    });
  }

  // Count posts & reels per canonical author account
  for (const post of db.socialPosts) {
    const key = resolveCanonicalAccountKey(post.authorId || post.staffId);
    const prof = profilesMap.get(key);
    if (prof) prof.postsCount += 1;
  }
  for (const reel of db.reviewReels) {
    const rawAuthor =
      reel.authorId ||
      (reel.contentType === 'educational_video' || reel.contentType === 'fitness_reel'
        ? reel.staffId
        : reel.patientId);
    const key = resolveCanonicalAccountKey(rawAuthor);
    const prof = profilesMap.get(key);
    if (prof) prof.reelsCount += 1;
  }

  // Compute followers / following counts & relationship flags
  const follows = Array.isArray(db.communityFollows) ? db.communityFollows : [];
  const seenEdges = new Set<string>();
  for (const edge of follows) {
    const followerKey = resolveCanonicalAccountKey(edge.followerKey);
    const targetKey = resolveCanonicalAccountKey(edge.targetKey);
    if (!followerKey || !targetKey || followerKey === targetKey) continue;
    const dedup = `${followerKey}->${targetKey}`;
    if (seenEdges.has(dedup)) continue;
    seenEdges.add(dedup);

    const followerProf = profilesMap.get(followerKey);
    const targetProf = profilesMap.get(targetKey);
    if (followerProf) followerProf.followingCount += 1;
    if (targetProf) targetProf.followersCount += 1;
    if (callerKey) {
      if (followerKey === callerKey && targetProf) {
        targetProf.isFollowing = true;
      }
      if (targetKey === callerKey && followerProf) {
        followerProf.followsYou = true;
      }
    }
  }

  return Array.from(profilesMap.values());
}

function decorateReel(reel: ReviewReelItem): ReviewReelItem {
  const rawAuthor =
    reel.authorId ||
    (reel.contentType === 'educational_video' || reel.contentType === 'fitness_reel'
      ? reel.staffId
      : reel.patientId);
  return {
    ...reel,
    authorAccountKey: resolveCanonicalAccountKey(rawAuthor),
  };
}

function decoratePost(post: SocialFeedPost): SocialFeedPost {
  return {
    ...post,
    authorAccountKey: resolveCanonicalAccountKey(post.authorId || post.staffId),
  };
}

export function registerSocialAndVideoRoutes(
  app: express.Express,
  broadcastEvent: BroadcastFn,
): void {
  // Video Hosting & CDN Streaming Infrastructure Routes
  app.get('/api/media/cdn-status', (_req, res) => {
    res.json(getVideoCdnStatus());
  });

  app.post('/api/media/videos/upload-session', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    try {
      const sizeBytes = Number(req.body?.sizeBytes);
      const durationSec =
        typeof req.body?.durationSec === 'number' && Number.isFinite(req.body.durationSec)
          ? Number(req.body.durationSec)
          : undefined;
      const session = await initiateVideoUploadSession({
        ownerId: user.id,
        ownerName: user.name,
        fileName: req.body?.fileName,
        mimeTypeRaw: req.body?.mimeType,
        sizeBytes,
        durationSec,
      });
      res.status(201).json(session);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to initiate video upload session.',
      });
    }
  });

  app.put(
    '/api/media/videos/sessions/:sessionId/chunk',
    requireAuth,
    express.raw({ type: '*/*', limit: '10mb' }),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const sessionId = sanitizeText(req.params.sessionId, 64);
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Binary video chunk body is required.' });
        return;
      }
      const rawOffset = req.header('x-video-offset');
      const offsetBytes =
        typeof rawOffset === 'string' && rawOffset.trim() !== '' ? Number(rawOffset) : undefined;
      try {
        const progress = appendVideoUploadChunk({
          sessionId,
          ownerId: user.id,
          chunk: req.body,
          offsetBytes,
        });
        res.json(progress);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Chunk upload failed.';
        const status = message.includes('Not authorized') ? 403 : 400;
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/media/videos/sessions/:sessionId/complete',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const sessionId = sanitizeText(req.params.sessionId, 64);
      try {
        const asset = finalizeVideoUploadSession({
          sessionId,
          ownerId: user.id,
        });
        appendAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'VIDEO_ASSET_UPLOADED',
          targetId: asset.id,
          outcome: 'allowed',
          detail: `Uploaded hosted video "${asset.fileName}" (${(asset.sizeBytes / (1024 * 1024)).toFixed(2)} MB) via ${asset.provider}.`,
        });
        saveDatabase();
        res.status(201).json({ asset });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to finalize video upload.';
        const status = message.includes('Not authorized') ? 403 : 400;
        res.status(status).json({ error: message });
      }
    },
  );

  app.post(
    '/api/media/videos/upload',
    requireAuth,
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '105mb',
    }),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Video binary payload is required.' });
        return;
      }
      const rawDuration = req.header('x-video-duration');
      const durationSec =
        typeof rawDuration === 'string' && rawDuration.trim() !== '' ? Number(rawDuration) : undefined;
      try {
        const asset = saveDirectBinaryVideoAsset({
          ownerId: user.id,
          ownerName: user.name,
          fileName: req.header('x-video-filename') || 'growlife-reel.mp4',
          mimeTypeRaw: req.header('content-type') || 'video/mp4',
          buffer: req.body,
          durationSec,
        });
        appendAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'VIDEO_ASSET_UPLOADED',
          targetId: asset.id,
          outcome: 'allowed',
          detail: `Uploaded hosted video "${asset.fileName}" (${(asset.sizeBytes / (1024 * 1024)).toFixed(2)} MB) via direct origin binary upload.`,
        });
        saveDatabase();
        res.status(201).json({ asset });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Video upload failed.',
        });
      }
    },
  );

  app.get('/api/media/videos/:assetId/stream', (req, res) => {
    const assetId = sanitizeText(req.params.assetId, 64);
    const asset = findVideoAssetById(assetId);
    if (!asset) {
      res.status(404).json({ error: 'Video stream asset not found.' });
      return;
    }

    if (asset.provider !== 'origin_range_stream' && asset.streamUrl) {
      res.redirect(302, asset.streamUrl);
      return;
    }

    let filePath: string;
    try {
      filePath = resolveSafeVideoFilePath(asset.id, asset.mimeType);
    } catch {
      res.status(400).json({ error: 'Invalid video asset path.' });
      return;
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Video stream file missing from storage.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const rangeParsed = parseHttpByteRange(req.headers.range, totalSize);

    if (rangeParsed.kind === 'invalid') {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      res.status(416).end();
      return;
    }

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (asset.checksumSha256) {
      res.setHeader('ETag', `"${asset.checksumSha256}"`);
    }

    if (rangeParsed.kind === 'range') {
      const { start, end } = rangeParsed;
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkSize));
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(totalSize));
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });

  // Instagram-Style Community Profiles & Mutual Follow Graph
  app.get('/api/community/profiles', (req, res) => {
    const caller = getOptionalAuthUser(req);
    const profiles = buildCommunityProfiles(caller?.id || null);
    res.json({
      profiles,
      myAccountKey: caller ? caller.id : null,
    });
  });

  app.post('/api/community/follow', requireAuth, (req: AuthenticatedRequest, res) => {
    const caller = req.authUser!;
    const rawTarget = sanitizeText(req.body?.targetKey, 64);
    if (!rawTarget) {
      res.status(400).json({ error: 'Target account identifier is required.' });
      return;
    }
    const targetKey = resolveCanonicalAccountKey(rawTarget);
    if (!targetKey) {
      res.status(404).json({ error: 'Community profile not found.' });
      return;
    }
    if (targetKey === caller.id) {
      res.status(400).json({ error: 'You cannot follow your own account.' });
      return;
    }

    const validUser = db.users.find((u) => u.id === targetKey);
    const validStaff = db.staff.find(
      (s) => s.id === targetKey && s.verificationStatus === 'verified',
    );
    if (!validUser && !validStaff) {
      res.status(404).json({ error: 'Community member or verified clinician not found.' });
      return;
    }

    if (!Array.isArray(db.communityFollows)) db.communityFollows = [];
    const existingIdx = db.communityFollows.findIndex(
      (edge) =>
        resolveCanonicalAccountKey(edge.followerKey) === caller.id &&
        resolveCanonicalAccountKey(edge.targetKey) === targetKey,
    );

    let nowFollowing = false;
    if (existingIdx >= 0) {
      db.communityFollows.splice(existingIdx, 1);
      nowFollowing = false;
    } else {
      db.communityFollows.push({
        followerKey: caller.id,
        targetKey,
        createdAt: new Date().toISOString(),
      });
      nowFollowing = true;
    }

    const targetDisplayName = validUser?.name || validStaff?.name || targetKey;
    appendAuditLog({
      actorId: caller.id,
      actorName: caller.name,
      actorRole: caller.role,
      action: 'COMMUNITY_FOLLOW_UPDATED',
      targetId: targetKey,
      outcome: 'allowed',
      detail: `${nowFollowing ? 'Followed' : 'Unfollowed'} ${targetDisplayName}.`,
    });
    saveDatabase();

    const profiles = buildCommunityProfiles(caller.id);
    const targetProfile = profiles.find((p) => p.accountKey === targetKey) || null;
    const callerProfile = profiles.find((p) => p.accountKey === caller.id) || null;
    broadcastEvent({
      type: 'community:follow_updated',
      payload: {
        followerKey: caller.id,
        targetKey,
        following: nowFollowing,
      },
    });

    res.json({
      following: nowFollowing,
      targetProfile,
      callerProfile,
      profiles,
    });
  });

  // Review Reels & Doctor/Staff Educational Video Reels
  app.get('/api/reels', (_req, res) => {
    res.json({ reels: db.reviewReels.map(decorateReel) });
  });

  app.post('/api/reels', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const title = sanitizeText(req.body?.title, 100);
    const caption = sanitizeText(req.body?.caption, 420);
    const clinicalKeyTakeaway = sanitizeText(req.body?.clinicalKeyTakeaway, 180) || undefined;
    const recoveryOutcome = sanitizeText(req.body?.recoveryOutcome, 90) || undefined;
    const requestedStaffId = sanitizeText(req.body?.staffId, 64);
    const visitId = sanitizeText(req.body?.visitId, 64) || undefined;
    const contentTypeRaw = sanitizeText(req.body?.contentType, 32);
    const contentType: ReviewReelItem['contentType'] =
      contentTypeRaw === 'educational_video' || contentTypeRaw === 'fitness_reel'
        ? contentTypeRaw
        : user.role === 'staff'
          ? 'educational_video'
          : 'patient_review';
    const rawTopic = sanitizeText(req.body?.topicTag, 40) as SocialTopicTag;
    const topicTag: SocialTopicTag = VALID_SOCIAL_TOPICS.includes(rawTopic)
      ? rawTopic
      : contentType === 'fitness_reel'
        ? 'Fitness & Mobility'
        : contentType === 'educational_video'
          ? 'Medical Education'
          : 'Patient Story';

    const staffId =
      requestedStaffId === 'none'
        ? ''
        : requestedStaffId || user.staffId || (contentType === 'patient_review' ? 'staff-doc-1' : '');

    const rawRating = Number(req.body?.rating || 5);
    const rating = (Math.max(1, Math.min(5, Math.round(rawRating))) as 1 | 2 | 3 | 4 | 5);

    if (!title || !caption) {
      res.status(400).json({ error: 'Headline and video description are required.' });
      return;
    }

    const conductCheck = screenConductLanguage(
      `${title} ${caption} ${clinicalKeyTakeaway || ''} ${recoveryOutcome || ''}`,
    );
    if (!conductCheck.ok) {
      res.status(400).json({ error: conductCheck.reason || 'Content violated community conduct rules.' });
      return;
    }

    const medicalOnlyCheck = screenMedicalHealthOnlyContent(
      `${title} ${caption} ${clinicalKeyTakeaway || ''} ${recoveryOutcome || ''} ${topicTag}`,
    );
    if (!medicalOnlyCheck.ok) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ENTERTAINMENT_CONTENT_BLOCKED',
        targetId: user.id,
        outcome: 'denied',
        detail: `Blocked non-medical entertainment reel upload (matched "${medicalOnlyCheck.flaggedTerm}").`,
      });
      saveDatabase();
      res.status(400).json({
        error: medicalOnlyCheck.reason,
        code: 'NON_MEDICAL_ENTERTAINMENT_BLOCKED',
      });
      return;
    }

    const staff = staffId ? db.staff.find((s) => s.id === staffId) : undefined;
    if (contentType === 'patient_review' && !staff) {
      res.status(404).json({ error: 'Clinician profile not found.' });
      return;
    }

    const serviceObj = staff
      ? SERVICES_CATALOG.find((svc) => staff.serviceIds.includes(svc.id))
      : undefined;
    const fallbackImg =
      CURATED_SOCIAL_IMAGES[topicTag] ||
      serviceObj?.imageUrl ||
      '/src/assets/images/grow_life_hero_care_1795882004620.jpg';

    const hasHostedVideoRef = Boolean(req.body?.videoAssetId || req.body?.videoUrl);
    const trustedVideoAsset = hasHostedVideoRef
      ? resolveTrustedVideoReference({
          videoAssetId: req.body?.videoAssetId,
          videoUrl: req.body?.videoUrl,
        })
      : null;

    if (hasHostedVideoRef && !trustedVideoAsset) {
      res.status(400).json({
        error: 'Invalid or unregistered video asset reference. Please re-upload your video.',
      });
      return;
    }
    if (
      trustedVideoAsset &&
      trustedVideoAsset.ownerId !== user.id &&
      user.role !== 'admin'
    ) {
      res.status(403).json({
        error: 'You can only attach video streams uploaded by your account.',
      });
      return;
    }

    const posterCheck = validateSocialMediaInput(req.body?.coverImageUrl || req.body?.mediaDataUrl, fallbackImg);
    if (!posterCheck.ok) {
      res.status(400).json({ error: posterCheck.error });
      return;
    }

    const resolvedMediaType: 'image' | 'video' = trustedVideoAsset
      ? 'video'
      : posterCheck.mediaType;
    const resolvedCoverUrl =
      posterCheck.mediaType === 'image'
        ? posterCheck.mediaUrl
        : trustedVideoAsset?.posterUrl || fallbackImg;
    const resolvedVideoUrl = trustedVideoAsset
      ? trustedVideoAsset.streamUrl
      : posterCheck.mediaType === 'video'
        ? posterCheck.mediaUrl
        : undefined;

    if (trustedVideoAsset) {
      markVideoAssetAttached(trustedVideoAsset.id);
    }

    const requestedDuration = Number(req.body?.durationSec || trustedVideoAsset?.durationSec || 0);
    const newReel: ReviewReelItem = {
      id: `reel-${crypto.randomUUID().slice(0, 8)}`,
      visitId,
      patientId: user.id,
      patientName: user.name,
      authorId: user.id,
      authorAccountKey: user.id,
      authorName: user.name,
      authorRole: user.role,
      authorAvatarUrl: user.avatarUrl || (staff && user.staffId === staff.id ? staff.avatarUrl : undefined),
      staffId: staff?.id || '',
      staffName: staff?.name || user.name,
      staffRole: staff
        ? contentType === 'educational_video'
          ? `${staff.roleTitle} · Educational Video`
          : contentType === 'fitness_reel'
            ? `${staff.roleTitle} · Fitness Reel`
            : staff.roleTitle
        : user.role === 'staff'
          ? 'Clinician Educator · Educational Video'
          : 'Community Health Creator',
      serviceName:
        contentType === 'educational_video' || contentType === 'fitness_reel'
          ? topicTag
          : serviceObj?.name || 'Home Healthcare',
      contentType,
      topicTag,
      mediaType: resolvedMediaType,
      coverImageUrl: resolvedCoverUrl,
      videoUrl: resolvedVideoUrl,
      hlsUrl: trustedVideoAsset?.hlsUrl,
      videoAssetId: trustedVideoAsset?.id,
      videoStorageProvider: trustedVideoAsset?.provider,
      videoSizeBytes: trustedVideoAsset?.sizeBytes,
      clinicalKeyTakeaway,
      recoveryOutcome,
      rating,
      title,
      caption,
      durationSec: Math.max(
        5,
        Math.min(600, requestedDuration > 0 ? Math.round(requestedDuration) : 28 + Math.round(caption.length / 8)),
      ),
      likesCount: 1,
      sharesCount: 0,
      likedByUserIds: [user.id],
      bookmarkedByUserIds: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };

    db.reviewReels.unshift(newReel);
    if (contentType === 'patient_review' && staff) {
      applyClinicianRating(staff.id, rating);
    }
    saveDatabase();
    res.status(201).json({ reel: decorateReel(newReel), staff: enrichStaffWithFlow(db.staff) });
  });

  app.post('/api/reels/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const reel = db.reviewReels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Review reel not found.' });
      return;
    }
    const already = reel.likedByUserIds.includes(user.id);
    if (already) {
      reel.likedByUserIds = reel.likedByUserIds.filter((id) => id !== user.id);
      reel.likesCount = Math.max(0, reel.likesCount - 1);
    } else {
      reel.likedByUserIds.push(user.id);
      reel.likesCount += 1;
    }
    saveDatabase();
    res.json({ reel });
  });

  app.post('/api/reels/:id/bookmark', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const reel = db.reviewReels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    if (!Array.isArray(reel.bookmarkedByUserIds)) {
      reel.bookmarkedByUserIds = [];
    }
    const already = reel.bookmarkedByUserIds.includes(user.id);
    if (already) {
      reel.bookmarkedByUserIds = reel.bookmarkedByUserIds.filter((id) => id !== user.id);
    } else {
      reel.bookmarkedByUserIds.push(user.id);
    }
    saveDatabase();
    res.json({ reel });
  });

  app.post('/api/reels/:id/share', (_req, res) => {
    const reel = db.reviewReels.find((r) => r.id === _req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    reel.sharesCount = (reel.sharesCount ?? 0) + 1;
    saveDatabase();
    res.json({ reel: decorateReel(reel) });
  });

  app.post('/api/reels/:id/comment', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const reel = db.reviewReels.find((r) => r.id === req.params.id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 280);
    if (!text) {
      res.status(400).json({ error: 'Comment text is required.' });
      return;
    }
    const conductCheck = screenConductLanguage(text);
    if (!conductCheck.ok) {
      res.status(400).json({ error: conductCheck.reason || 'Comment blocked by conduct filter.' });
      return;
    }
    const medicalOnlyCheck = screenMedicalHealthOnlyContent(text);
    if (!medicalOnlyCheck.ok) {
      res.status(400).json({
        error: medicalOnlyCheck.reason,
        code: 'NON_MEDICAL_ENTERTAINMENT_BLOCKED',
      });
      return;
    }
    const contactCheck = containsContactDetails(text);
    if (contactCheck.blocked) {
      res.status(400).json({
        error: contactCheck.reason || 'Direct contact details cannot be shared in reel comments.',
      });
      return;
    }
    if (!Array.isArray(reel.comments)) reel.comments = [];
    const cmt: SocialPostComment = {
      id: `rcmt-${crypto.randomUUID().slice(0, 8)}`,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      text,
      createdAt: new Date().toISOString(),
    };
    reel.comments.push(cmt);
    saveDatabase();
    res.status(201).json({ reel: decorateReel(reel) });
  });

  app.delete('/api/reels/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const idx = db.reviewReels.findIndex((r) => r.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    const target = db.reviewReels[idx];
    const ownerKey = resolveCanonicalAccountKey(target.authorId || target.patientId || target.staffId);
    if (ownerKey !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'You can only delete reels created by your account.' });
      return;
    }
    db.reviewReels.splice(idx, 1);
    deleteStoredVideoAssetIfUnused(target.videoAssetId);
    saveDatabase();
    res.json({ deletedId: target.id });
  });

  // Instagram-Style Medical, Fitness & Healing Community Feed
  app.get('/api/social-posts', (_req, res) => {
    res.json({ posts: db.socialPosts.map(decoratePost) });
  });

  app.post('/api/social-posts', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const title = sanitizeText(req.body?.title, 110);
    const caption = sanitizeText(req.body?.caption, 600);
    const clinicalTip = sanitizeText(req.body?.clinicalTip, 200) || undefined;
    const recoveryOutcome = sanitizeText(req.body?.recoveryOutcome, 90) || undefined;
    const locationLabel = sanitizeText(req.body?.locationLabel, 80) || user.address || undefined;
    const rawTopic = sanitizeText(req.body?.topic, 40) as SocialTopicTag;
    const topic: SocialTopicTag = VALID_SOCIAL_TOPICS.includes(rawTopic)
      ? rawTopic
      : 'Healing & Recovery';
    const rawPostType = sanitizeText(req.body?.postType, 32);
    const postType: SocialFeedPost['postType'] =
      rawPostType === 'educational_video' || rawPostType === 'fitness_healing_reel'
        ? rawPostType
        : 'photo_post';

    if (!title || !caption) {
      res.status(400).json({ error: 'Post headline and healing/fitness caption are required.' });
      return;
    }

    const conductCheck = screenConductLanguage(
      `${title} ${caption} ${clinicalTip || ''} ${recoveryOutcome || ''}`,
    );
    if (!conductCheck.ok) {
      res.status(400).json({ error: conductCheck.reason || 'Post content did not pass conduct screening.' });
      return;
    }

    const rawTagsStr = Array.isArray(req.body?.tags) ? req.body.tags.join(' ') : '';
    const medicalOnlyCheck = screenMedicalHealthOnlyContent(
      `${title} ${caption} ${clinicalTip || ''} ${recoveryOutcome || ''} ${rawTagsStr}`,
    );
    if (!medicalOnlyCheck.ok) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ENTERTAINMENT_CONTENT_BLOCKED',
        targetId: user.id,
        outcome: 'denied',
        detail: `Blocked non-medical entertainment community post (matched "${medicalOnlyCheck.flaggedTerm}").`,
      });
      saveDatabase();
      res.status(400).json({
        error: medicalOnlyCheck.reason,
        code: 'NON_MEDICAL_ENTERTAINMENT_BLOCKED',
      });
      return;
    }

    const contactCheck = containsContactDetails(
      `${title} ${caption} ${clinicalTip || ''} ${recoveryOutcome || ''}`,
    );
    if (contactCheck.blocked) {
      res.status(400).json({
        error: contactCheck.reason || 'Direct phone numbers, emails, or UPI IDs cannot be posted publicly.',
      });
      return;
    }

    const requestedStaffId = sanitizeText(req.body?.staffId, 64);
    const staff = user.staffId
      ? db.staff.find((s) => s.id === user.staffId)
      : requestedStaffId
        ? db.staff.find((s) => s.id === requestedStaffId && s.verificationStatus === 'verified')
        : undefined;
    const fallbackImg = CURATED_SOCIAL_IMAGES[topic] || '/src/assets/images/healing_breathing_wellness_1796134548784.jpg';
    const hasHostedVideoRef = Boolean(req.body?.videoAssetId || req.body?.videoUrl);
    const trustedVideoAsset = hasHostedVideoRef
      ? resolveTrustedVideoReference({
          videoAssetId: req.body?.videoAssetId,
          videoUrl: req.body?.videoUrl,
        })
      : null;

    if (hasHostedVideoRef && !trustedVideoAsset) {
      res.status(400).json({
        error: 'Invalid or unregistered video asset reference. Please re-upload your video.',
      });
      return;
    }
    if (
      trustedVideoAsset &&
      trustedVideoAsset.ownerId !== user.id &&
      user.role !== 'admin'
    ) {
      res.status(403).json({
        error: 'You can only attach video streams uploaded by your account.',
      });
      return;
    }

    const mediaCheck = validateSocialMediaInput(req.body?.mediaDataUrl, fallbackImg);
    if (!mediaCheck.ok) {
      res.status(400).json({ error: mediaCheck.error });
      return;
    }

    if (trustedVideoAsset) {
      markVideoAssetAttached(trustedVideoAsset.id);
    }

    const rawTags = Array.isArray(req.body?.tags) ? req.body.tags : [];
    const cleanTags = rawTags
      .map((t: unknown) => sanitizeText(t, 28).replace(/^#/, '').replace(/\s+/g, ''))
      .filter(Boolean)
      .slice(0, 5);

    const resolvedMediaType: 'image' | 'video' = trustedVideoAsset
      ? 'video'
      : mediaCheck.mediaType;
    const resolvedMediaUrl = trustedVideoAsset ? trustedVideoAsset.streamUrl : mediaCheck.mediaUrl;
    const requestedDuration = Number(req.body?.durationSec || trustedVideoAsset?.durationSec || 0);

    const newPost: SocialFeedPost = {
      id: `post-${crypto.randomUUID().slice(0, 8)}`,
      authorId: user.id,
      authorAccountKey: user.id,
      authorName: user.name,
      authorRole: user.role,
      authorTitle:
        user.role === 'staff' && staff
          ? staff.roleTitle
          : user.role === 'staff'
            ? 'Verified Grow-Life Clinician'
            : user.role === 'admin'
              ? 'Clinical Governance Officer'
              : recoveryOutcome
                ? 'Grow-Life Patient Recovery Story'
                : 'Grow-Life Community Member',
      authorAvatarUrl: user.avatarUrl || (user.role === 'staff' ? staff?.avatarUrl : undefined),
      staffId: staff?.id,
      verifiedClinician: Boolean(user.role === 'staff' && staff && staff.verificationStatus === 'verified'),
      postType,
      topic,
      locationLabel,
      title,
      caption,
      clinicalTip,
      recoveryOutcome,
      mediaType: resolvedMediaType,
      mediaUrl: resolvedMediaUrl,
      hlsUrl: trustedVideoAsset?.hlsUrl,
      videoAssetId: trustedVideoAsset?.id,
      videoStorageProvider: trustedVideoAsset?.provider,
      videoSizeBytes: trustedVideoAsset?.sizeBytes,
      durationSec:
        resolvedMediaType === 'video' || postType !== 'photo_post'
          ? Math.max(5, Math.min(600, requestedDuration > 0 ? Math.round(requestedDuration) : 45))
          : undefined,
      tags: cleanTags.length > 0 ? cleanTags : [topic.replace(/[^a-zA-Z]/g, ''), 'GrowLifeHealing'],
      likesCount: 1,
      sharesCount: 0,
      likedByUserIds: [user.id],
      bookmarkedByUserIds: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };

    db.socialPosts.unshift(newPost);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'SOCIAL_POST_CREATED',
      targetId: newPost.id,
      outcome: 'allowed',
      detail: `Published ${postType} under ${topic}: "${title}".`,
    });
    saveDatabase();
    const decorated = decoratePost(newPost);
    broadcastEvent({ type: 'social:post_created', payload: decorated });
    res.status(201).json({ post: decorated });
  });

  app.delete('/api/social-posts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const idx = db.socialPosts.findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const target = db.socialPosts[idx];
    const ownerKey = resolveCanonicalAccountKey(target.authorId || target.staffId);
    if (ownerKey !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'You can only delete posts published by your account.' });
      return;
    }
    db.socialPosts.splice(idx, 1);
    deleteStoredVideoAssetIfUnused(target.videoAssetId);
    saveDatabase();
    res.json({ deletedId: target.id });
  });

  app.post('/api/social-posts/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const post = db.socialPosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const already = post.likedByUserIds.includes(user.id);
    if (already) {
      post.likedByUserIds = post.likedByUserIds.filter((id) => id !== user.id);
      post.likesCount = Math.max(0, post.likesCount - 1);
    } else {
      post.likedByUserIds.push(user.id);
      post.likesCount += 1;
    }
    saveDatabase();
    res.json({ post });
  });

  app.post('/api/social-posts/:id/share', (_req, res) => {
    const post = db.socialPosts.find((p) => p.id === _req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    post.sharesCount = (post.sharesCount ?? 0) + 1;
    saveDatabase();
    res.json({ post });
  });

  app.post('/api/social-posts/:id/bookmark', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const post = db.socialPosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const already = post.bookmarkedByUserIds.includes(user.id);
    if (already) {
      post.bookmarkedByUserIds = post.bookmarkedByUserIds.filter((id) => id !== user.id);
    } else {
      post.bookmarkedByUserIds.push(user.id);
    }
    saveDatabase();
    res.json({ post });
  });

  app.post('/api/social-posts/:id/comment', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const post = db.socialPosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 280);
    if (!text) {
      res.status(400).json({ error: 'Comment text is required.' });
      return;
    }
    const conductCheck = screenConductLanguage(text);
    if (!conductCheck.ok) {
      res.status(400).json({ error: conductCheck.reason || 'Comment blocked by conduct filter.' });
      return;
    }
    const medicalOnlyCheck = screenMedicalHealthOnlyContent(text);
    if (!medicalOnlyCheck.ok) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ENTERTAINMENT_CONTENT_BLOCKED',
        targetId: post.id,
        outcome: 'denied',
        detail: `Blocked off-topic entertainment comment (matched "${medicalOnlyCheck.flaggedTerm}").`,
      });
      saveDatabase();
      res.status(400).json({
        error: medicalOnlyCheck.reason,
        code: 'NON_MEDICAL_ENTERTAINMENT_BLOCKED',
      });
      return;
    }
    const contactCheck = containsContactDetails(text);
    if (contactCheck.blocked) {
      res.status(400).json({
        error: contactCheck.reason || 'Direct contact details cannot be shared in community comments.',
      });
      return;
    }

    post.comments.push({
      id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      text,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.status(201).json({ post });
  });

  // Qualification-Tiered Per-Minute Video Call Consultations
  app.get('/api/video-calls', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const sessions =
      user.role === 'admin'
        ? db.videoConsults
        : user.role === 'staff'
          ? db.videoConsults.filter((c) => c.staffId === user.staffId || c.patientId === user.id)
          : db.videoConsults.filter((c) => c.patientId === user.id);
    res.json({ sessions });
  });

  app.post('/api/video-calls/start', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!requireActiveMonthlyRecharge(user, res)) return;

    if (user.walletLocked) {
      const providedPin = sanitizeText(req.body?.safetyPin, 8);
      if (!providedPin || providedPin !== (user.walletSafetyPin || '4829')) {
        res.status(423).json({
          error: 'Wallet is locked. Enter your 4-digit Verification Safety Lock Code to start a video call.',
          code: 'WALLET_LOCKED',
        });
        return;
      }
    }

    const staffId = sanitizeText(req.body?.staffId, 64);
    const staff = db.staff.find((s) => s.id === staffId);
    if (!staff || staff.verificationStatus !== 'verified') {
      res.status(400).json({ error: 'Select a verified medical doctor for video consultation.' });
      return;
    }
    if (user.staffId && staff.id === user.staffId) {
      res.status(400).json({ error: 'Select another verified medical doctor or psychologist for video consultation.' });
      return;
    }

    if (!isMedicalDoctorDiscipline(staff.discipline) || staff.isDoctor === false) {
      res.status(403).json({
        error:
          'Video consultation is reserved for verified medical doctors and licensed clinical psychologists. Nurses, physiotherapists, Panchakarma therapists, and lab staff are available for doorstep visits.',
      });
      return;
    }

    const ratePerMin = staff.videoRatePerMinInr ?? (staff.qualificationLevel === 'postgraduate' ? 22 : 16);
    if ((user.walletBalanceInr ?? 0) < ratePerMin + SERVICE_DEBIT_INR) {
      res.status(402).json({
        error: `Minimum ₹${ratePerMin + SERVICE_DEBIT_INR} wallet balance required (1 min at ₹${ratePerMin}/min + ₹${SERVICE_DEBIT_INR} patient platform fee; provider also pays ₹${SERVICE_DEBIT_INR}).`,
        code: 'WALLET_LOW',
      });
      return;
    }
    if ((staff.walletBalanceInr ?? 200) < SERVICE_DEBIT_INR) {
      res.status(409).json({
        error: `${staff.name}'s provider wallet has insufficient ₹${SERVICE_DEBIT_INR} platform fee balance for this consultation.`,
        code: 'PROVIDER_WALLET_LOW',
      });
      return;
    }

    const session: VideoConsultSession = {
      id: `vc-${crypto.randomUUID().slice(0, 8)}`,
      patientId: user.id,
      patientName: user.name,
      staffId: staff.id,
      staffName: staff.name,
      qualificationBadge: staff.qualificationBadge || staff.roleTitle,
      ratePerMinInr: ratePerMin,
      status: 'active',
      startedAt: new Date().toISOString(),
      endedAt: null,
      durationMinutes: 0,
      totalChargeInr: 0,
    };

    db.videoConsults.unshift(session);
    saveDatabase();
    res.status(201).json({ session });
  });

  app.post('/api/video-calls/:id/end', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const session = db.videoConsults.find((c) => c.id === req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Video consultation session not found.' });
      return;
    }
    if (session.patientId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to end this video session.' });
      return;
    }
    if (session.status === 'completed') {
      res.json({ session });
      return;
    }

    const elapsedSeconds = Math.max(15, Math.min(3600, Number(req.body?.elapsedSeconds || 60)));
    const durationMinutes = Math.max(1, Math.ceil(elapsedSeconds / 60));
    const perMinCharge = durationMinutes * session.ratePerMinInr;

    const patientUser = db.users.find((u) => u.id === session.patientId) || user;
    const staff = db.staff.find((s) => s.id === session.staffId);
    const staffUser = db.users.find((u) => u.staffId === session.staffId);

    const patientTotalDebit = perMinCharge + SERVICE_DEBIT_INR;
    patientUser.walletBalanceInr = Math.max(
      0,
      Number(((patientUser.walletBalanceInr ?? 0) - patientTotalDebit).toFixed(2)),
    );
    if (patientUser.staffId) {
      const patientStaffProfile = db.staff.find((s) => s.id === patientUser.staffId);
      if (patientStaffProfile) {
        patientStaffProfile.walletBalanceInr = patientUser.walletBalanceInr;
      }
    }

    if (staff) {
      const staffBalBefore = staff.walletBalanceInr ?? 200;
      staff.walletBalanceInr = Math.max(
        0,
        Number((staffBalBefore + perMinCharge - SERVICE_DEBIT_INR).toFixed(2)),
      );
      staff.settledPayoutsInr = Number(((staff.settledPayoutsInr || 0) + perMinCharge).toFixed(2));
      if (staffUser && staffUser.id !== patientUser.id) {
        staffUser.walletBalanceInr = staff.walletBalanceInr;
      }
    }

    recordWalletTx({
      userId: patientUser.id,
      actorName: patientUser.name,
      actorRole: patientUser.role,
      type: 'debit',
      amountInr: perMinCharge,
      category: 'video_consult_debit',
      description: `Video Consult (${durationMinutes} min × ₹${session.ratePerMinInr}/min) — ${session.staffName}`,
    });

    recordWalletTx({
      userId: patientUser.id,
      actorName: patientUser.name,
      actorRole: patientUser.role,
      type: 'debit',
      amountInr: SERVICE_DEBIT_INR,
      category: 'service_debit_patient',
      description: `₹${SERVICE_DEBIT_INR} Patient platform fee (₹${SERVICE_DEBIT_INR} each side) — Video Consult (${session.id})`,
    });

    if (staff) {
      recordWalletTx({
        userId: staffUser?.id,
        staffId: staff.id,
        actorName: staff.name,
        actorRole: 'staff',
        type: 'debit',
        amountInr: SERVICE_DEBIT_INR,
        category: 'service_debit_staff',
        description: `₹${SERVICE_DEBIT_INR} Provider platform fee (₹${SERVICE_DEBIT_INR} each side) — Video Consult (${session.id})`,
      });
      recordWalletTx({
        userId: staffUser?.id,
        staffId: staff.id,
        actorName: staff.name,
        actorRole: 'staff',
        type: 'credit',
        amountInr: perMinCharge,
        category: 'video_consult_payout',
        description: `100% Video Consult fee (${durationMinutes} min, 0% commission) — ${patientUser.name}`,
      });
    }

    session.status = 'completed';
    session.endedAt = new Date().toISOString();
    session.durationMinutes = durationMinutes;
    session.totalChargeInr = perMinCharge;
    saveDatabase();

    res.json({
      session,
      patientWalletBalanceInr: patientUser.walletBalanceInr,
    });
  });

  app.post('/api/video-calls/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const session = db.videoConsults.find((c) => c.id === req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Video consultation session not found.' });
      return;
    }
    const isPatientOwner = session.patientId === user.id;
    const isAssignedDoctor = user.role === 'staff' && user.staffId === session.staffId;
    const isAdmin = user.role === 'admin';
    if (!isPatientOwner && !isAssignedDoctor && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to message in this video consultation.' });
      return;
    }

    const text = sanitizeText(req.body?.text, 500);
    if (!text) {
      res.status(400).json({ error: 'Message text cannot be empty.' });
      return;
    }

    const contactCheck = containsContactDetails(text);
    if (contactCheck.blocked) {
      session.blockedShareAttempts = (session.blockedShareAttempts || 0) + 1;
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'VIDEO_CONTACT_SHARE_BLOCKED',
        targetId: session.id,
        outcome: 'denied',
        detail: `Blocked ${contactCheck.category} contact-sharing attempt during video call (${session.id}).`,
      });
      res.status(422).json({
        error:
          contactCheck.reason ||
          'Patient and Doctor are not allowed to share personal contact details during a video call.',
        code: 'CONTACT_SHARING_PROHIBITED',
      });
      return;
    }

    const conductCheck = screenConductLanguage(text);
    if (!conductCheck.ok) {
      res.status(422).json({
        error: conductCheck.reason || 'Message blocked by Conduct & Respectful Language Policy.',
        code: 'CONDUCT_VIOLATION',
      });
      return;
    }

    const msg: VideoConsultMessage = {
      id: `vcmsg-${crypto.randomUUID().slice(0, 8)}`,
      senderId: user.role === 'staff' && user.staffId ? user.staffId : user.id,
      senderName: user.name,
      senderRole: user.role,
      text,
      createdAt: new Date().toISOString(),
    };
    session.messages = session.messages || [];
    session.messages.push(msg);
    saveDatabase();
    res.status(201).json({ message: msg, session });
  });

  app.post('/api/video-calls/:id/rate', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const session = db.videoConsults.find((c) => c.id === req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Video session not found.' });
      return;
    }
    if (session.patientId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to rate this consultation.' });
      return;
    }
    const rawRating = Number(req.body?.rating);
    if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }
    const commentText = sanitizeText(req.body?.comment, 260);
    if (commentText && containsContactDetails(commentText).blocked) {
      res.status(422).json({
        error: 'Contact details cannot be included in video consultation reviews.',
        code: 'CONTACT_SHARING_PROHIBITED',
      });
      return;
    }
    session.rating = rawRating as 1 | 2 | 3 | 4 | 5;
    session.reviewComment = commentText || undefined;
    applyClinicianRating(session.staffId, rawRating);
    saveDatabase();
    res.json({ session, staff: enrichStaffWithFlow(db.staff) });
  });
}
