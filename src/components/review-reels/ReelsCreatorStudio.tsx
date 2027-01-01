import React from 'react';
import { ImagePlus, Star, Upload } from 'lucide-react';
import {
  CREATOR_STARTER_TEMPLATES,
  CURATED_PRESET_MEDIA,
  TOPIC_OPTIONS,
} from './reelConstants.ts';
import {
  formatVideoSizeMb,
  type UploadedVideoAssetResult,
} from '../../utils/videoUploadClient.ts';
import type {
  ReviewReelItem,
  SocialFeedPost,
  SocialTopicTag,
  StaffMember,
  UserProfile,
  VideoCdnStatusPayload,
} from '../../types/grow-life.ts';

export interface ReelsCreatorStudioProps {
  currentUser: UserProfile | null;
  verifiedStaff: StaffMember[];
  cdnStatus: VideoCdnStatusPayload | null;
  publishTarget: 'post' | 'reel';
  setPublishTarget: React.Dispatch<React.SetStateAction<'post' | 'reel'>>;
  topic: SocialTopicTag;
  setTopic: React.Dispatch<React.SetStateAction<SocialTopicTag>>;
  postType: SocialFeedPost['postType'];
  setPostType: React.Dispatch<React.SetStateAction<SocialFeedPost['postType']>>;
  reelContentType: NonNullable<ReviewReelItem['contentType']>;
  setReelContentType: React.Dispatch<React.SetStateAction<NonNullable<ReviewReelItem['contentType']>>>;
  staffId: string;
  setStaffId: React.Dispatch<React.SetStateAction<string>>;
  rating: number;
  setRating: React.Dispatch<React.SetStateAction<number>>;
  title: string;
  setTitle: React.Dispatch<React.SetStateAction<string>>;
  caption: string;
  setCaption: React.Dispatch<React.SetStateAction<string>>;
  clinicalTip: string;
  setClinicalTip: React.Dispatch<React.SetStateAction<string>>;
  recoveryOutcome: string;
  setRecoveryOutcome: React.Dispatch<React.SetStateAction<string>>;
  tagsInput: string;
  setTagsInput: React.Dispatch<React.SetStateAction<string>>;
  uploadedVideoAsset: (UploadedVideoAssetResult & { fileName: string; posterDataUrl?: string }) | null;
  setUploadedVideoAsset: React.Dispatch<
    React.SetStateAction<(UploadedVideoAssetResult & { fileName: string; posterDataUrl?: string }) | null>
  >;
  uploadedMediaDataUrl: string;
  setUploadedMediaDataUrl: React.Dispatch<React.SetStateAction<string>>;
  uploadedMediaKind: 'image' | 'video';
  setUploadedMediaKind: React.Dispatch<React.SetStateAction<'image' | 'video'>>;
  videoUploading: boolean;
  videoUploadProgress: number;
  setVideoUploadProgress: React.Dispatch<React.SetStateAction<number>>;
  videoUploadStatusLabel: string;
  setVideoUploadStatusLabel: React.Dispatch<React.SetStateAction<string>>;
  submitting: boolean;
  error: string | null;
  onMediaFileChange: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onSubmit: (e: React.FormEvent) => void;
}

export const ReelsCreatorStudio: React.FC<ReelsCreatorStudioProps> = ({
  currentUser,
  verifiedStaff,
  cdnStatus,
  publishTarget,
  setPublishTarget,
  topic,
  setTopic,
  postType,
  setPostType,
  reelContentType,
  setReelContentType,
  staffId,
  setStaffId,
  rating,
  setRating,
  title,
  setTitle,
  caption,
  setCaption,
  clinicalTip,
  setClinicalTip,
  recoveryOutcome,
  setRecoveryOutcome,
  tagsInput,
  setTagsInput,
  uploadedVideoAsset,
  setUploadedVideoAsset,
  uploadedMediaDataUrl,
  setUploadedMediaDataUrl,
  uploadedMediaKind,
  setUploadedMediaKind,
  videoUploading,
  videoUploadProgress,
  setVideoUploadProgress,
  videoUploadStatusLabel,
  setVideoUploadStatusLabel,
  submitting,
  error,
  onMediaFileChange,
  onSubmit,
}) => {
  return (
    <form
      data-testid="reels-creator-studio-form"
      onSubmit={onSubmit}
      className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Creator Studio · Posting as {currentUser?.name || 'Member'} (
            {currentUser?.role === 'staff'
              ? 'Doctor & Staff Educator'
              : currentUser?.role === 'admin'
                ? 'Clinical Governance Admin'
                : 'Community Creator'}
            )
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
            Every logged-in user, doctor, and staff member can publish Photos, 9:16 Reels &amp; Educational Health Videos.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-0.5">
          <button
            type="button"
            onClick={() => setPublishTarget('post')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[34px] ${
              publishTarget === 'post' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Photo / Feed Post
          </button>
          <button
            type="button"
            onClick={() => setPublishTarget('reel')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[34px] ${
              publishTarget === 'reel' ? 'bg-rose-500 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Reel / Edu Video
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
          1-Tap Starter Templates (Pre-fills title, clinical tip &amp; cover)
        </span>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {CREATOR_STARTER_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => {
                setPublishTarget(tpl.target);
                setTopic(tpl.topic);
                setTitle(tpl.title);
                setCaption(tpl.caption);
                setClinicalTip(tpl.tip);
                setUploadedVideoAsset(null);
                setVideoUploadProgress(0);
                setVideoUploadStatusLabel('');
                setUploadedMediaDataUrl(tpl.coverUrl);
                setUploadedMediaKind('image');
              }}
              className="shrink-0 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-[#F2F7F4] dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-colors min-h-[36px]"
            >
              + {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Content Category</span>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value as SocialTopicTag)}
            className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          >
            {TOPIC_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>

        {publishTarget === 'post' ? (
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Post Style</span>
            <select
              value={postType}
              onChange={(e) => setPostType(e.target.value as SocialFeedPost['postType'])}
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            >
              <option value="photo_post">Healing &amp; Wellness Photo Post</option>
              <option value="educational_video">Educational Health Video</option>
              <option value="fitness_healing_reel">Fitness &amp; Healing Routine</option>
            </select>
          </label>
        ) : (
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Reel Format</span>
            <select
              value={reelContentType}
              onChange={(e) =>
                setReelContentType(e.target.value as NonNullable<ReviewReelItem['contentType']>)
              }
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            >
              <option value="educational_video">Educational Video Reel</option>
              <option value="fitness_reel">Fitness &amp; Mobility Reel</option>
              <option value="patient_review">Patient Care Review Reel</option>
            </select>
          </label>
        )}

        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {topic === 'Patient Story' ? 'Clinician / Staff Tag (Optional)' : 'Tag Clinician / Staff (Optional)'}
          </span>
          <select
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          >
            <option value="none">Personal Post (Under {currentUser?.name || 'My Name'})</option>
            {verifiedStaff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.rating.toFixed(1)}★)
              </option>
            ))}
          </select>
        </label>
      </div>

      {publishTarget === 'reel' && reelContentType === 'patient_review' && (
        <div>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block mb-1.5">
            Star Rating (Updates Clinician Flow)
          </span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                  rating >= star
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-500'
                    : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-300 dark:text-slate-600'
                }`}
              >
                <Star className="w-4 h-4 fill-current" />
              </button>
            ))}
            <span className="ml-2 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              {rating}/5
            </span>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ImagePlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Upload Video (MP4/WebM/MOV up to {cdnStatus?.maxUploadMb || 100} MB) or Photo
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {cdnStatus?.providerLabel || 'Chunked Video Host · HTTP 206 Byte-Range Streaming'}
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE5DF] dark:border-slate-700/80 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[40px]">
            <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{videoUploading ? 'Uploading…' : 'Upload File'}</span>
            <input
              data-testid="reels-media-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
              disabled={videoUploading}
              onChange={(e) => void onMediaFileChange(e)}
              className="hidden"
            />
          </label>
        </div>

        {videoUploading && (
          <div
            data-testid="video-upload-progress-panel"
            className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-emerald-900 dark:text-emerald-300 truncate">
                {videoUploadStatusLabel || 'Uploading stream…'}
              </span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {videoUploadProgress}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-emerald-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(2, videoUploadProgress))}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {CURATED_PRESET_MEDIA.map((preset) => {
            const chosen = !uploadedVideoAsset && uploadedMediaDataUrl === preset.url;
            return (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  setUploadedVideoAsset(null);
                  setVideoUploadProgress(0);
                  setVideoUploadStatusLabel('');
                  setUploadedMediaDataUrl(preset.url);
                  setUploadedMediaKind('image');
                  setTopic(preset.topic);
                }}
                className={`shrink-0 rounded-xl border p-1.5 text-left transition-colors ${
                  chosen
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                    : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-500'
                }`}
              >
                <img
                  src={preset.url}
                  alt={preset.label}
                  referrerPolicy="no-referrer"
                  className="h-14 w-20 rounded-lg object-cover"
                />
                <span className="block mt-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 text-center">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>

        {(uploadedVideoAsset || uploadedMediaDataUrl) && !videoUploading && (
          <div
            data-testid="uploaded-media-ready-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <span className="font-semibold text-emerald-900 dark:text-emerald-300 block truncate">
                {uploadedVideoAsset
                  ? `Hosted stream ready: ${uploadedVideoAsset.fileName} (${formatVideoSizeMb(uploadedVideoAsset.sizeBytes)})`
                  : uploadedMediaKind === 'video'
                    ? 'Video clip attached & ready to publish'
                    : 'Cover photo selected'}
              </span>
              {uploadedVideoAsset && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {uploadedVideoAsset.provider === 'cloudflare_stream'
                    ? 'Cloudflare Stream HLS'
                    : uploadedVideoAsset.provider === 's3_r2_cdn'
                      ? 'S3/R2 Edge CDN'
                      : 'Origin HTTP 206 Byte-Range'}{' '}
                  {uploadedVideoAsset.durationSec ? `· ${uploadedVideoAsset.durationSec}s` : ''}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setUploadedVideoAsset(null);
                setVideoUploadProgress(0);
                setVideoUploadStatusLabel('');
                setUploadedMediaDataUrl('');
                setUploadedMediaKind('image');
              }}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold shrink-0"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {(topic === 'Patient Story' || topic === 'Healing & Recovery') && (
        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Illness Recovered From &amp; Recovery Timeframe
          </span>
          <input
            type="text"
            maxLength={90}
            value={recoveryOutcome}
            onChange={(e) => setRecoveryOutcome(e.target.value)}
            placeholder="e.g., Recovered from Dengue / Insomnia & Anxiety in 14 days"
            className="mt-1 w-full rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          />
        </label>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Headline / Hook</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              topic === 'Patient Story'
                ? 'e.g., How home nursing and CBT therapy helped me recover'
                : 'e.g., 3 evening stretches to decompress lumbar joints'
            }
            className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            required
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {topic === 'Patient Story'
              ? 'What Helped Most (Optional)'
              : 'Clinical / Fitness Key Tip (Optional)'}
          </span>
          <input
            type="text"
            value={clinicalTip}
            onChange={(e) => setClinicalTip(e.target.value)}
            placeholder={
              topic === 'Patient Story'
                ? 'e.g., Daily vitals monitoring & structured breathing practice'
                : 'e.g., Hold each breath cycle smoothly without straining'
            }
            className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          />
        </label>
      </div>

      <label className="block">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {topic === 'Patient Story' ? 'Your Recovery Journey' : 'Caption & Guided Instructions'}
        </span>
        <textarea
          rows={3}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={
            topic === 'Patient Story'
              ? 'Share what illness or condition you faced, how doctors/nurses/therapists helped you recover, and words of encouragement for other patients...'
              : 'Explain steps clearly for patients recovering at home, fitness mobility guidance, or medical tips...'
          }
          className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          required
        />
      </label>

      {publishTarget === 'post' && (
        <label className="block">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Hashtags (comma separated)
          </span>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="HomeVitals, PhysioFitness, HolisticHealing"
            className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          />
        </label>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || videoUploading}
          className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 min-h-[44px]"
        >
          {videoUploading
            ? `Uploading Video (${videoUploadProgress}%)…`
            : submitting
              ? 'Publishing…'
              : publishTarget === 'post'
                ? 'Publish to Healing Feed'
                : 'Publish Video Reel'}
        </button>
      </div>
    </form>
  );
};
