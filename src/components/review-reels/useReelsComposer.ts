import React, { useEffect, useState } from 'react';
import { resolveApiUrl } from '../../utils/apiUrl.ts';
import {
  captureVideoThumbnailAndDuration,
  uploadVideoToHostOrCdn,
  type UploadedVideoAssetResult,
} from '../../utils/videoUploadClient.ts';
import type {
  ReviewReelItem,
  SocialFeedPost,
  SocialTopicTag,
  StaffMember,
  UserProfile,
  VideoCdnStatusPayload,
  VisitRecord,
} from '../../types/grow-life.ts';
import {
  CLIENT_ENTERTAINMENT_BLOCK_REGEX,
  compressImageToDataUrl,
  type ReelsViewMode,
} from './reelConstants.ts';

interface UseReelsComposerOptions {
  currentUser: UserProfile | null;
  authToken: string | null;
  verifiedStaff: StaffMember[];
  visits: VisitRecord[];
  onRequireAuth: (portal?: 'patient' | 'staff') => void;
  onRefreshReels: () => Promise<void>;
  onRefreshSocialPosts: () => Promise<void>;
  onRefreshCommunityProfiles?: () => Promise<void>;
  setViewMode: (mode: ReelsViewMode) => void;
  setActiveIndex: (idx: number) => void;
  setProgressPct: (pct: number) => void;
  showQuickFeedback: (msg: string) => void;
}

export function useReelsComposer({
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
}: UseReelsComposerOptions) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [publishTarget, setPublishTarget] = useState<'post' | 'reel'>('post');
  const [postType, setPostType] = useState<SocialFeedPost['postType']>('educational_video');
  const [reelContentType, setReelContentType] =
    useState<NonNullable<ReviewReelItem['contentType']>>('educational_video');
  const [topic, setTopic] = useState<SocialTopicTag>('Medical Education');
  const [staffId, setStaffId] = useState(currentUser?.staffId || 'none');
  const [rating, setRating] = useState<number>(5);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [recoveryOutcome, setRecoveryOutcome] = useState('');
  const [clinicalTip, setClinicalTip] = useState('');
  const [tagsInput, setTagsInput] = useState('Healing, Fitness, PreventiveCare');
  const [uploadedMediaDataUrl, setUploadedMediaDataUrl] = useState<string>('');
  const [uploadedMediaKind, setUploadedMediaKind] = useState<'image' | 'video'>('image');
  const [uploadedVideoAsset, setUploadedVideoAsset] = useState<
    (UploadedVideoAssetResult & { fileName: string; posterDataUrl?: string }) | null
  >(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [videoUploadStatusLabel, setVideoUploadStatusLabel] = useState('');
  const [cdnStatus, setCdnStatus] = useState<VideoCdnStatusPayload | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.staffId) {
      setStaffId(currentUser.staffId);
    } else if (currentUser?.role === 'patient') {
      setStaffId('none');
    }
    if (currentUser?.role === 'patient') {
      setPostType('photo_post');
      setReelContentType('fitness_reel');
    } else if (currentUser?.role === 'staff' || currentUser?.role === 'admin') {
      setPostType('educational_video');
      setReelContentType('educational_video');
    }
  }, [currentUser?.role, currentUser?.staffId]);

  useEffect(() => {
    if (!composerOpen) return;
    let cancelled = false;
    fetch(resolveApiUrl('/api/media/cdn-status'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: VideoCdnStatusPayload | null) => {
        if (!cancelled && data && typeof data.maxUploadMb === 'number') {
          setCdnStatus(data);
        }
      })
      .catch(() => {
        // Keep resilient client default when offline
      });
    return () => {
      cancelled = true;
    };
  }, [composerOpen]);

  const openPatientStoryComposer = (visit?: VisitRecord) => {
    if (!currentUser) {
      onRequireAuth('patient');
      return;
    }
    setError(null);
    setComposerOpen(true);
    setPublishTarget('post');
    setTopic('Patient Story');
    setPostType('photo_post');
    setReelContentType('patient_review');
    if (visit) {
      setStaffId(visit.staffId);
      setTitle((prev) =>
        prev.trim()
          ? prev
          : `How ${visit.staffName} helped my ${visit.serviceName.toLowerCase()} recovery`,
      );
      setRecoveryOutcome((prev) =>
        prev.trim() ? prev : `Recovered with ${visit.serviceName} at home`,
      );
      setClinicalTip((prev) =>
        prev.trim() ? prev : `Structured home follow-ups with ${visit.staffName}`,
      );
      setTagsInput('PatientStory, IllnessRecovery, GrowLifeCare');
    } else {
      setTagsInput('PatientStory, IllnessRecovery, HealingJourney');
    }
  };

  const handleMediaFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (file.type.startsWith('video/')) {
      const maxUploadMb = cdnStatus?.maxUploadMb || 100;
      const maxBytes = maxUploadMb * 1024 * 1024;
      if (file.size > maxBytes) {
        setError(`Please choose an MP4, WebM, or MOV video under ${maxUploadMb} MB.`);
        return;
      }
      if (!authToken) {
        onRequireAuth(topic === 'Patient Story' ? 'patient' : 'staff');
        return;
      }

      setVideoUploading(true);
      setVideoUploadProgress(2);
      setVideoUploadStatusLabel('Analyzing clip & preparing CDN upload…');
      setUploadedVideoAsset(null);
      try {
        const meta = await captureVideoThumbnailAndDuration(file);
        const hosted = await uploadVideoToHostOrCdn(
          file,
          authToken,
          meta.durationSec,
          (pct, label) => {
            setVideoUploadProgress(pct);
            setVideoUploadStatusLabel(label);
          },
        );
        const resolvedPoster = meta.posterDataUrl || hosted.posterUrl || '';
        setUploadedVideoAsset({
          ...hosted,
          fileName: file.name,
          posterDataUrl: resolvedPoster || undefined,
        });
        setUploadedMediaDataUrl(resolvedPoster);
        setUploadedMediaKind('video');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not upload video to streaming host.');
        setUploadedVideoAsset(null);
        setUploadedMediaKind('image');
        setVideoUploadProgress(0);
        setVideoUploadStatusLabel('');
      } finally {
        setVideoUploading(false);
      }
      return;
    }

    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageToDataUrl(file);
        setUploadedVideoAsset(null);
        setVideoUploadProgress(0);
        setVideoUploadStatusLabel('');
        setUploadedMediaDataUrl(compressed);
        setUploadedMediaKind('image');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to process photo.');
      }
      return;
    }

    setError('Select a JPEG/PNG/WebP photo or MP4/WebM/MOV video.');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth(topic === 'Patient Story' ? 'patient' : 'staff');
      return;
    }
    if (videoUploading) {
      setError('Please wait for your video upload to finish before publishing.');
      return;
    }
    const combinedModerationText = `${title} ${caption} ${recoveryOutcome} ${clinicalTip} ${tagsInput}`;
    if (CLIENT_ENTERTAINMENT_BLOCK_REGEX.test(combinedModerationText)) {
      setError(
        'Grow-Life Community allows only medical education, fitness, nutrition & healing recovery content — entertainment posts or reels are not permitted.',
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const posterOrPhotoDataUrl = uploadedVideoAsset
        ? uploadedVideoAsset.posterDataUrl || undefined
        : uploadedMediaDataUrl || undefined;

      if (publishTarget === 'post') {
        const parsedTags = tagsInput
          .split(',')
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean);
        const res = await fetch('/api/social-posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            postType:
              uploadedVideoAsset || uploadedMediaKind === 'video' ? 'educational_video' : postType,
            topic,
            staffId: staffId && staffId !== 'none' ? staffId : undefined,
            title: title.trim(),
            caption: caption.trim(),
            recoveryOutcome: recoveryOutcome.trim() || undefined,
            clinicalTip: clinicalTip.trim() || undefined,
            tags: parsedTags,
            mediaDataUrl: posterOrPhotoDataUrl,
            videoAssetId: uploadedVideoAsset?.assetId,
            videoUrl: uploadedVideoAsset?.streamUrl,
            durationSec: uploadedVideoAsset?.durationSec,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not publish community post.');
        await onRefreshSocialPosts();
        await onRefreshCommunityProfiles?.();
        setViewMode('feed');
        showQuickFeedback(
          topic === 'Patient Story'
            ? 'Your recovery story is now live in the Healing Feed!'
            : 'Published to Healing & Fitness Feed!',
        );
      } else {
        const completedMatch = visits.find(
          (v) => v.status === 'completed' && v.staffId === staffId,
        );
        const res = await fetch('/api/reels', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            staffId:
              reelContentType === 'patient_review' && (!staffId || staffId === 'none')
                ? verifiedStaff[0]?.id || 'staff-doc-1'
                : staffId || 'none',
            visitId: completedMatch?.id,
            contentType:
              (uploadedVideoAsset || uploadedMediaKind === 'video') && currentUser?.role === 'staff'
                ? 'educational_video'
                : reelContentType,
            topicTag: topic,
            rating,
            title: title.trim(),
            caption: caption.trim(),
            recoveryOutcome: recoveryOutcome.trim() || undefined,
            clinicalKeyTakeaway: clinicalTip.trim() || undefined,
            mediaDataUrl: posterOrPhotoDataUrl,
            videoAssetId: uploadedVideoAsset?.assetId,
            videoUrl: uploadedVideoAsset?.streamUrl,
            durationSec: uploadedVideoAsset?.durationSec,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not publish reel.');
        await onRefreshReels();
        await onRefreshCommunityProfiles?.();
        setViewMode('reels');
        setActiveIndex(0);
        setProgressPct(0);
        showQuickFeedback('Published to Reels & Educational Videos!');
      }
      setTitle('');
      setCaption('');
      setRecoveryOutcome('');
      setClinicalTip('');
      setUploadedMediaDataUrl('');
      setUploadedMediaKind('image');
      setUploadedVideoAsset(null);
      setVideoUploadProgress(0);
      setVideoUploadStatusLabel('');
      setComposerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish content.');
    } finally {
      setSubmitting(false);
    }
  };

  return {
    composerOpen,
    setComposerOpen,
    publishTarget,
    setPublishTarget,
    postType,
    setPostType,
    reelContentType,
    setReelContentType,
    topic,
    setTopic,
    staffId,
    setStaffId,
    rating,
    setRating,
    title,
    setTitle,
    caption,
    setCaption,
    recoveryOutcome,
    setRecoveryOutcome,
    clinicalTip,
    setClinicalTip,
    tagsInput,
    setTagsInput,
    uploadedMediaDataUrl,
    setUploadedMediaDataUrl,
    uploadedMediaKind,
    setUploadedMediaKind,
    uploadedVideoAsset,
    setUploadedVideoAsset,
    videoUploading,
    videoUploadProgress,
    setVideoUploadProgress,
    videoUploadStatusLabel,
    setVideoUploadStatusLabel,
    cdnStatus,
    submitting,
    error,
    openPatientStoryComposer,
    handleMediaFileChange,
    handlePublish,
  };
}
