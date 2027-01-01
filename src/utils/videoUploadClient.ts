import type { VideoStorageProvider } from '../types/grow-life.ts';
import { resolveApiUrl } from './apiUrl.ts';

export interface UploadedVideoAssetResult {
  assetId: string;
  streamUrl: string;
  hlsUrl?: string;
  posterUrl?: string;
  provider: VideoStorageProvider;
  sizeBytes: number;
  durationSec?: number;
}

interface UploadSessionInitResponse {
  sessionId: string;
  assetId: string;
  uploadMode: 'origin_chunked' | 's3_r2_presigned' | 'cloudflare_stream';
  uploadUrl: string;
  uploadMethod: 'POST' | 'PUT';
  chunkSizeBytes: number;
  streamUrl: string;
  hlsUrl?: string;
  posterUrl?: string;
  provider: VideoStorageProvider;
}

export function formatVideoSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Extracts video duration and a compact JPEG poster thumbnail directly
 * from a local File in browser/Capacitor WebView, falling back safely
 * when running in headless environments without media decoders.
 */
export async function captureVideoThumbnailAndDuration(
  file: File,
): Promise<{ durationSec?: number; posterDataUrl?: string }> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    (typeof navigator !== 'undefined' && /jsdom|happy-dom/i.test(navigator.userAgent))
  ) {
    return {};
  }

  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
  } catch {
    return {};
  }

  try {
    const videoEl = document.createElement('video');
    videoEl.preload = 'metadata';
    videoEl.muted = true;
    videoEl.playsInline = true;

    const metaReady = await new Promise<boolean>((resolve) => {
      const timeoutId = window.setTimeout(() => resolve(false), 900);
      videoEl.onloadedmetadata = () => {
        window.clearTimeout(timeoutId);
        resolve(true);
      };
      videoEl.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(false);
      };
      videoEl.src = objectUrl;
    });

    if (!metaReady) {
      return {};
    }

    const rawDuration = Number(videoEl.duration);
    const durationSec =
      Number.isFinite(rawDuration) && rawDuration > 0
        ? Math.max(1, Math.min(600, Math.round(rawDuration)))
        : undefined;

    if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      const seekReady = await new Promise<boolean>((resolve) => {
        const seekTimeout = window.setTimeout(() => resolve(false), 800);
        videoEl.onseeked = () => {
          window.clearTimeout(seekTimeout);
          resolve(true);
        };
        try {
          videoEl.currentTime = Math.min(0.25, Math.max(0, (rawDuration || 1) * 0.1));
        } catch {
          window.clearTimeout(seekTimeout);
          resolve(false);
        }
      });

      if (seekReady) {
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(videoEl.videoWidth, videoEl.videoHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(videoEl.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(videoEl.videoHeight * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          const posterDataUrl = canvas.toDataURL('image/jpeg', 0.78);
          if (posterDataUrl.startsWith('data:image/jpeg')) {
            return { durationSec, posterDataUrl };
          }
        }
      }
    }

    return { durationSec };
  } finally {
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export async function uploadVideoToHostOrCdn(
  file: File,
  authToken: string,
  durationSec?: number,
  onProgress?: (percent: number, stageLabel: string) => void,
): Promise<UploadedVideoAssetResult> {
  onProgress?.(3, 'Initializing video CDN upload session…');

  const initRes = await fetch(resolveApiUrl('/api/media/videos/upload-session'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      fileName: file.name || 'growlife-reel.mp4',
      mimeType: file.type || 'video/mp4',
      sizeBytes: file.size,
      durationSec,
    }),
  });

  const initPayload = (await initRes.json().catch(() => ({}))) as Partial<UploadSessionInitResponse> & {
    error?: string;
  };
  if (!initRes.ok || !initPayload.sessionId || !initPayload.uploadUrl) {
    throw new Error(initPayload.error || 'Could not start video hosting upload.');
  }

  const chunkSize = Math.max(256 * 1024, initPayload.chunkSizeBytes || 2 * 1024 * 1024);

  if (initPayload.uploadMode === 'origin_chunked') {
    let offset = 0;
    while (offset < file.size) {
      const nextEnd = Math.min(file.size, offset + chunkSize);
      const slice = file.slice(offset, nextEnd);
      const buffer = await slice.arrayBuffer();

      const chunkRes = await fetch(resolveApiUrl(initPayload.uploadUrl), {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/octet-stream',
          'X-Video-Offset': String(offset),
        },
        body: buffer,
      });

      if (!chunkRes.ok) {
        const chunkErr = (await chunkRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(chunkErr.error || 'Failed uploading video stream chunk.');
      }

      offset = nextEnd;
      const pct = Math.min(92, Math.max(6, Math.round((offset / file.size) * 90) + 4));
      onProgress?.(
        pct,
        `Uploading stream (${formatVideoSizeMb(offset)} / ${formatVideoSizeMb(file.size)})…`,
      );
    }
  } else if (initPayload.uploadMode === 's3_r2_presigned') {
    onProgress?.(25, 'Uploading directly to Edge Object Storage (S3/R2)…');
    const s3Res = await fetch(initPayload.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'video/mp4',
      },
      body: file,
    });
    if (!s3Res.ok) {
      throw new Error('Direct CDN bucket upload failed. Check S3/R2 CORS and credentials.');
    }
    onProgress?.(92, 'Finalizing CDN asset record…');
  } else {
    onProgress?.(25, 'Uploading directly to Cloudflare Stream CDN…');
    const formData = new FormData();
    formData.append('file', file);
    const cfRes = await fetch(initPayload.uploadUrl, {
      method: 'POST',
      body: formData,
    });
    if (!cfRes.ok) {
      throw new Error('Cloudflare Stream direct upload failed.');
    }
    onProgress?.(92, 'Registering adaptive HLS manifest…');
  }

  onProgress?.(96, 'Verifying video container signature & preparing stream…');
  const completeRes = await fetch(
    resolveApiUrl(`/api/media/videos/sessions/${encodeURIComponent(initPayload.sessionId)}/complete`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    },
  );
  const completeData = (await completeRes.json().catch(() => ({}))) as {
    asset?: {
      id: string;
      streamUrl: string;
      hlsUrl?: string;
      posterUrl?: string;
      provider: VideoStorageProvider;
      sizeBytes: number;
      durationSec?: number;
    };
    error?: string;
  };
  if (!completeRes.ok || !completeData.asset) {
    throw new Error(completeData.error || 'Could not finalize hosted video stream.');
  }

  onProgress?.(100, 'Video hosted & ready for byte-range streaming');
  return {
    assetId: completeData.asset.id,
    streamUrl: completeData.asset.streamUrl,
    hlsUrl: completeData.asset.hlsUrl,
    posterUrl: completeData.asset.posterUrl,
    provider: completeData.asset.provider,
    sizeBytes: completeData.asset.sizeBytes,
    durationSec: completeData.asset.durationSec,
  };
}
