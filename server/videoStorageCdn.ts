import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  VideoCdnStatusPayload,
  VideoMediaAssetRecord,
  VideoStorageProvider,
} from '../src/types/grow-life.ts';
import { db, getVideoStorageRootDir, saveDatabase } from './store.ts';

export const ALLOWED_VIDEO_MIMES = new Set<VideoMediaAssetRecord['mimeType']>([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const DEFAULT_CHUNK_SIZE_BYTES = 1024 * 1024 * 2; // 2 MB binary chunks

const ASSET_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

interface PendingUploadSession {
  sessionId: string;
  assetId: string;
  ownerId: string;
  ownerName: string;
  fileName: string;
  mimeType: VideoMediaAssetRecord['mimeType'];
  expectedBytes: number;
  receivedBytes: number;
  durationSec?: number;
  stagingPath: string;
  mode: 'origin_chunked' | 's3_r2_presigned' | 'cloudflare_stream';
  storageKey?: string;
  externalUid?: string;
  streamUrl: string;
  hlsUrl?: string;
  posterUrl?: string;
  createdAtMs: number;
}

const activeUploadSessions = new Map<string, PendingUploadSession>();

export function getMaxVideoUploadBytes(): number {
  const rawMb = Number(process.env.VIDEO_MAX_UPLOAD_MB || 100);
  const clampedMb = Number.isFinite(rawMb) ? Math.max(10, Math.min(500, Math.round(rawMb))) : 100;
  return clampedMb * 1024 * 1024;
}

export function normalizeVideoMime(rawMime: unknown): VideoMediaAssetRecord['mimeType'] | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (base === 'video/mp4' || base === 'video/webm' || base === 'video/quicktime') {
    return base;
  }
  return null;
}

export function getExtensionForMime(mimeType: VideoMediaAssetRecord['mimeType']): string {
  if (mimeType === 'video/webm') return 'webm';
  if (mimeType === 'video/quicktime') return 'mov';
  return 'mp4';
}

export function sanitizeMediaFilename(raw: unknown): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = path.basename(trimmed).replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.slice(0, 80) || 'growlife-reel.mp4';
}

/**
 * Verifies leading container magic bytes so HTML/script/executable payloads
 * cannot masquerade as MP4/MOV/WebM video uploads.
 */
export function inspectVideoMagicBytes(
  header: Buffer,
  mimeType: VideoMediaAssetRecord['mimeType'],
): boolean {
  if (header.length < 12) return false;
  if (mimeType === 'video/webm') {
    // EBML header: 0x1A 0x45 0xDF 0xA3
    return header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3;
  }
  // ISO BMFF (MP4 / QuickTime MOV): bytes 4..8 are typically 'ftyp', 'moov', 'mdat', 'wide', or 'free'
  const boxTag = header.subarray(4, 8).toString('ascii');
  return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(boxTag);
}

export function getCleanCdnBaseUrl(): string | null {
  const raw = (process.env.VIDEO_CDN_BASE_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function hasCloudflareStreamConfig(): boolean {
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() &&
      process.env.CLOUDFLARE_STREAM_API_TOKEN?.trim(),
  );
}

function hasS3R2Config(): boolean {
  return Boolean(
    process.env.VIDEO_S3_BUCKET?.trim() &&
      process.env.VIDEO_S3_ENDPOINT?.trim() &&
      process.env.VIDEO_S3_ACCESS_KEY_ID?.trim() &&
      process.env.VIDEO_S3_SECRET_ACCESS_KEY?.trim(),
  );
}

export function getVideoCdnStatus(): VideoCdnStatusPayload {
  const maxUploadMb = Math.round(getMaxVideoUploadBytes() / (1024 * 1024));
  const cdnBaseUrl = getCleanCdnBaseUrl();

  if (hasCloudflareStreamConfig()) {
    return {
      provider: 'cloudflare_stream',
      providerLabel: 'Cloudflare Stream (Adaptive HLS + Global Edge CDN)',
      cdnConfigured: true,
      cdnBaseUrl,
      maxUploadMb,
      chunkSizeBytes: DEFAULT_CHUNK_SIZE_BYTES,
      supportsByteRangeStreaming: true,
      supportsAdaptiveHls: true,
    };
  }

  if (hasS3R2Config()) {
    return {
      provider: 's3_r2_cdn',
      providerLabel: 'S3 / R2 Object Storage + Edge CDN',
      cdnConfigured: true,
      cdnBaseUrl: cdnBaseUrl || process.env.VIDEO_S3_ENDPOINT?.trim() || null,
      maxUploadMb,
      chunkSizeBytes: DEFAULT_CHUNK_SIZE_BYTES,
      supportsByteRangeStreaming: true,
      supportsAdaptiveHls: false,
    };
  }

  return {
    provider: 'origin_range_stream',
    providerLabel: cdnBaseUrl
      ? 'Origin Video Vault + Edge CDN Proxy (HTTP 206 Byte-Range)'
      : 'Managed Origin Video Vault (HTTP 206 Byte-Range Streaming)',
    cdnConfigured: Boolean(cdnBaseUrl),
    cdnBaseUrl,
    maxUploadMb,
    chunkSizeBytes: DEFAULT_CHUNK_SIZE_BYTES,
    supportsByteRangeStreaming: true,
    supportsAdaptiveHls: false,
  };
}

export function buildOriginOrCdnStreamUrl(assetId: string): string {
  const relPath = `/api/media/videos/${encodeURIComponent(assetId)}/stream`;
  const cdnBase = getCleanCdnBaseUrl();
  return cdnBase ? `${cdnBase}${relPath}` : relPath;
}

export function resolveSafeVideoFilePath(assetId: string, mimeType: VideoMediaAssetRecord['mimeType']): string {
  if (!ASSET_ID_REGEX.test(assetId)) {
    throw new Error('Invalid video asset identifier.');
  }
  const rootDir = getVideoStorageRootDir();
  fs.mkdirSync(rootDir, { recursive: true });
  const ext = getExtensionForMime(mimeType);
  const candidate = path.resolve(rootDir, `${assetId}.${ext}`);
  if (!candidate.startsWith(rootDir + path.sep)) {
    throw new Error('Unsafe video file path.');
  }
  return candidate;
}

function resolveSafeStagingPath(sessionId: string): string {
  if (!ASSET_ID_REGEX.test(sessionId)) {
    throw new Error('Invalid upload session identifier.');
  }
  const stagingDir = path.resolve(getVideoStorageRootDir(), '_staging');
  fs.mkdirSync(stagingDir, { recursive: true });
  const candidate = path.resolve(stagingDir, `${sessionId}.part`);
  if (!candidate.startsWith(stagingDir + path.sep)) {
    throw new Error('Unsafe staging file path.');
  }
  return candidate;
}

/**
 * Generates an AWS SigV4 pre-signed PUT URL for Cloudflare R2 or AWS S3
 * without requiring heavy third-party AWS SDK packages.
 */
function createSigV4PresignedPutUrl(params: {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  objectKey: string;
  contentType: string;
  expiresSec?: number;
}): string {
  const parsedEndpoint = new URL(params.endpoint);
  const cleanHost = parsedEndpoint.host;
  const normalizedKey = params.objectKey.replace(/^\/+/, '');
  const basePath = parsedEndpoint.pathname.replace(/\/+$/, '');
  const canonicalUri = `${basePath}/${encodeURIComponent(params.bucket)}/${normalizedKey
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const expiresSec = Math.max(60, Math.min(3600, params.expiresSec || 900));
  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;

  const queryParams = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${params.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresSec),
    'X-Amz-SignedHeaders': 'content-type;host',
  });
  // Sort query params by key as required by AWS SigV4 canonical query string
  const sortedKeys = Array.from(queryParams.keys()).sort();
  const canonicalQueryString = sortedKeys
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams.get(k) || '')}`)
    .join('&');

  const canonicalHeaders = `content-type:${params.contentType}\nhost:${cleanHost}\n`;
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    'content-type;host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const hashHex = (input: string) => crypto.createHash('sha256').update(input, 'utf8').digest('hex');
  const hmac = (key: Buffer | string, data: string) =>
    crypto.createHmac('sha256', key).update(data, 'utf8').digest();

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    hashHex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, params.region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = hmac(kSigning, stringToSign).toString('hex');

  return `${parsedEndpoint.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

export async function initiateVideoUploadSession(input: {
  ownerId: string;
  ownerName: string;
  fileName: unknown;
  mimeTypeRaw: unknown;
  sizeBytes: number;
  durationSec?: number;
}): Promise<{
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
}> {
  const mimeType = normalizeVideoMime(input.mimeTypeRaw);
  if (!mimeType) {
    throw new Error('Unsupported video format. Upload MP4, WebM, or QuickTime MOV.');
  }
  const maxBytes = getMaxVideoUploadBytes();
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    throw new Error('Video file appears empty.');
  }
  if (input.sizeBytes > maxBytes) {
    throw new Error(
      `Video exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit. Compress or trim clip cleanly.`,
    );
  }

  const assetId = `vid_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const sessionId = `up_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const fileName = sanitizeMediaFilename(input.fileName);
  const ext = getExtensionForMime(mimeType);
  const durationSec =
    typeof input.durationSec === 'number' && Number.isFinite(input.durationSec)
      ? Math.max(1, Math.min(600, Math.round(input.durationSec)))
      : undefined;

  // 1. Cloudflare Stream direct creator upload if configured
  if (hasCloudflareStreamConfig()) {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID!.trim();
    const token = process.env.CLOUDFLARE_STREAM_API_TOKEN!.trim();
    const cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/stream/direct_upload`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          maxDurationSeconds: 180,
          creator: input.ownerId,
          meta: { name: fileName, assetId },
        }),
      },
    );
    const cfJson = (await cfRes.json().catch(() => ({}))) as {
      success?: boolean;
      result?: { uploadURL?: string; uid?: string };
      errors?: Array<{ message?: string }>;
    };
    if (!cfRes.ok || !cfJson.success || !cfJson.result?.uploadURL || !cfJson.result?.uid) {
      throw new Error(
        cfJson.errors?.[0]?.message || 'Cloudflare Stream direct upload initialization failed.',
      );
    }

    const uid = cfJson.result.uid;
    const customerHost =
      process.env.CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN?.trim() || 'videodelivery.net';
    const baseHost = customerHost.includes('.')
      ? customerHost
      : `customer-${customerHost}.cloudflarestream.com`;
    const hlsUrl = `https://${baseHost}/${uid}/manifest/video.m3u8`;
    const streamUrl = `https://${baseHost}/${uid}/downloads/default.mp4`;
    const posterUrl = `https://${baseHost}/${uid}/thumbnails/thumbnail.jpg`;

    activeUploadSessions.set(sessionId, {
      sessionId,
      assetId,
      ownerId: input.ownerId,
      ownerName: input.ownerName,
      fileName,
      mimeType,
      expectedBytes: input.sizeBytes,
      receivedBytes: 0,
      durationSec,
      stagingPath: '',
      mode: 'cloudflare_stream',
      externalUid: uid,
      streamUrl,
      hlsUrl,
      posterUrl,
      createdAtMs: Date.now(),
    });

    return {
      sessionId,
      assetId,
      uploadMode: 'cloudflare_stream',
      uploadUrl: cfJson.result.uploadURL,
      uploadMethod: 'POST',
      chunkSizeBytes: input.sizeBytes,
      streamUrl,
      hlsUrl,
      posterUrl,
      provider: 'cloudflare_stream',
    };
  }

  // 2. S3 / Cloudflare R2 SigV4 direct PUT upload + CDN playback URL if configured
  if (hasS3R2Config()) {
    const endpoint = process.env.VIDEO_S3_ENDPOINT!.trim();
    const bucket = process.env.VIDEO_S3_BUCKET!.trim();
    const region = (process.env.VIDEO_S3_REGION || 'auto').trim();
    const accessKeyId = process.env.VIDEO_S3_ACCESS_KEY_ID!.trim();
    const secretAccessKey = process.env.VIDEO_S3_SECRET_ACCESS_KEY!.trim();
    const objectKey = `reels/${assetId}.${ext}`;

    const presignedPutUrl = createSigV4PresignedPutUrl({
      endpoint,
      bucket,
      region,
      accessKeyId,
      secretAccessKey,
      objectKey,
      contentType: mimeType,
    });

    const cdnBase = getCleanCdnBaseUrl();
    const streamUrl = cdnBase
      ? `${cdnBase}/${objectKey}`
      : `${endpoint.replace(/\/+$/, '')}/${bucket}/${objectKey}`;

    activeUploadSessions.set(sessionId, {
      sessionId,
      assetId,
      ownerId: input.ownerId,
      ownerName: input.ownerName,
      fileName,
      mimeType,
      expectedBytes: input.sizeBytes,
      receivedBytes: 0,
      durationSec,
      stagingPath: '',
      mode: 's3_r2_presigned',
      storageKey: objectKey,
      streamUrl,
      createdAtMs: Date.now(),
    });

    return {
      sessionId,
      assetId,
      uploadMode: 's3_r2_presigned',
      uploadUrl: presignedPutUrl,
      uploadMethod: 'PUT',
      chunkSizeBytes: input.sizeBytes,
      streamUrl,
      provider: 's3_r2_cdn',
    };
  }

  // 3. Default zero-config Managed Origin Chunked Upload + HTTP 206 Byte-Range Streaming
  const stagingPath = resolveSafeStagingPath(sessionId);
  fs.writeFileSync(stagingPath, Buffer.alloc(0));
  const streamUrl = buildOriginOrCdnStreamUrl(assetId);

  activeUploadSessions.set(sessionId, {
    sessionId,
    assetId,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    fileName,
    mimeType,
    expectedBytes: input.sizeBytes,
    receivedBytes: 0,
    durationSec,
    stagingPath,
    mode: 'origin_chunked',
    storageKey: `${assetId}.${ext}`,
    streamUrl,
    createdAtMs: Date.now(),
  });

  return {
    sessionId,
    assetId,
    uploadMode: 'origin_chunked',
    uploadUrl: `/api/media/videos/sessions/${encodeURIComponent(sessionId)}/chunk`,
    uploadMethod: 'PUT',
    chunkSizeBytes: DEFAULT_CHUNK_SIZE_BYTES,
    streamUrl,
    provider: 'origin_range_stream',
  };
}

export function appendVideoUploadChunk(input: {
  sessionId: string;
  ownerId: string;
  chunk: Buffer;
  offsetBytes?: number;
}): { receivedBytes: number; expectedBytes: number } {
  const session = activeUploadSessions.get(input.sessionId);
  if (!session) {
    throw new Error('Upload session expired or not found.');
  }
  if (session.ownerId !== input.ownerId) {
    throw new Error('Not authorized to write to this video upload session.');
  }
  if (session.mode !== 'origin_chunked') {
    throw new Error('This upload session targets external CDN direct upload.');
  }
  if (!Buffer.isBuffer(input.chunk) || input.chunk.length === 0) {
    throw new Error('Empty upload chunk.');
  }

  const maxBytes = getMaxVideoUploadBytes();
  if (session.receivedBytes + input.chunk.length > maxBytes) {
    throw new Error('Uploaded stream exceeds maximum allowed video size.');
  }

  if (
    typeof input.offsetBytes === 'number' &&
    Number.isFinite(input.offsetBytes) &&
    input.offsetBytes !== session.receivedBytes
  ) {
    throw new Error(
      `Chunk offset mismatch (expected byte ${session.receivedBytes}, received ${input.offsetBytes}).`,
    );
  }

  fs.appendFileSync(session.stagingPath, input.chunk);
  session.receivedBytes += input.chunk.length;
  return {
    receivedBytes: session.receivedBytes,
    expectedBytes: session.expectedBytes,
  };
}

export function finalizeVideoUploadSession(input: {
  sessionId: string;
  ownerId: string;
}): VideoMediaAssetRecord {
  const session = activeUploadSessions.get(input.sessionId);
  if (!session) {
    throw new Error('Upload session expired or not found.');
  }
  if (session.ownerId !== input.ownerId) {
    throw new Error('Not authorized to finalize this video upload session.');
  }

  let checksumSha256: string | undefined;
  let finalSizeBytes = session.expectedBytes;

  if (session.mode === 'origin_chunked') {
    if (!fs.existsSync(session.stagingPath)) {
      throw new Error('Uploaded video staging file missing.');
    }
    const stat = fs.statSync(session.stagingPath);
    if (stat.size < 12) {
      fs.rmSync(session.stagingPath, { force: true });
      activeUploadSessions.delete(session.sessionId);
      throw new Error('Uploaded video file is too small or incomplete.');
    }

    const fd = fs.openSync(session.stagingPath, 'r');
    const head = Buffer.alloc(16);
    try {
      fs.readSync(fd, head, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }

    if (!inspectVideoMagicBytes(head, session.mimeType)) {
      fs.rmSync(session.stagingPath, { force: true });
      activeUploadSessions.delete(session.sessionId);
      throw new Error('Uploaded file signature does not match a valid MP4, WebM, or MOV video.');
    }

    const targetPath = resolveSafeVideoFilePath(session.assetId, session.mimeType);
    fs.renameSync(session.stagingPath, targetPath);
    finalSizeBytes = stat.size;
    checksumSha256 = crypto
      .createHash('sha256')
      .update(head)
      .update(`${finalSizeBytes}`)
      .digest('hex')
      .slice(0, 24);
  }

  const record: VideoMediaAssetRecord = {
    id: session.assetId,
    ownerId: session.ownerId,
    ownerName: session.ownerName,
    fileName: session.fileName,
    mimeType: session.mimeType,
    sizeBytes: finalSizeBytes,
    durationSec: session.durationSec,
    provider:
      session.mode === 'cloudflare_stream'
        ? 'cloudflare_stream'
        : session.mode === 's3_r2_presigned'
          ? 's3_r2_cdn'
          : 'origin_range_stream',
    storageKey: session.storageKey,
    externalUid: session.externalUid,
    streamUrl: session.streamUrl,
    hlsUrl: session.hlsUrl,
    posterUrl: session.posterUrl,
    checksumSha256,
    status: 'ready',
    createdAt: new Date().toISOString(),
  };

  if (!Array.isArray(db.videoAssets)) db.videoAssets = [];
  db.videoAssets.unshift(record);
  saveDatabase();
  activeUploadSessions.delete(session.sessionId);

  return record;
}

export function saveDirectBinaryVideoAsset(input: {
  ownerId: string;
  ownerName: string;
  fileName: unknown;
  mimeTypeRaw: unknown;
  buffer: Buffer;
  durationSec?: number;
}): VideoMediaAssetRecord {
  const mimeType = normalizeVideoMime(input.mimeTypeRaw);
  if (!mimeType) {
    throw new Error('Unsupported video format. Upload MP4, WebM, or QuickTime MOV.');
  }
  const maxBytes = getMaxVideoUploadBytes();
  if (!Buffer.isBuffer(input.buffer) || input.buffer.length < 12) {
    throw new Error('Uploaded video payload is empty or too short.');
  }
  if (input.buffer.length > maxBytes) {
    throw new Error(`Video exceeds ${Math.round(maxBytes / (1024 * 1024))} MB upload limit.`);
  }
  if (!inspectVideoMagicBytes(input.buffer.subarray(0, 16), mimeType)) {
    throw new Error('Uploaded file signature does not match a valid MP4, WebM, or MOV video.');
  }

  const assetId = `vid_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const targetPath = resolveSafeVideoFilePath(assetId, mimeType);
  fs.writeFileSync(targetPath, input.buffer);

  const record: VideoMediaAssetRecord = {
    id: assetId,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    fileName: sanitizeMediaFilename(input.fileName),
    mimeType,
    sizeBytes: input.buffer.length,
    durationSec:
      typeof input.durationSec === 'number' && Number.isFinite(input.durationSec)
        ? Math.max(1, Math.min(600, Math.round(input.durationSec)))
        : undefined,
    provider: 'origin_range_stream',
    storageKey: path.basename(targetPath),
    streamUrl: buildOriginOrCdnStreamUrl(assetId),
    checksumSha256: crypto
      .createHash('sha256')
      .update(input.buffer.subarray(0, Math.min(4096, input.buffer.length)))
      .digest('hex')
      .slice(0, 24),
    status: 'ready',
    createdAt: new Date().toISOString(),
  };

  if (!Array.isArray(db.videoAssets)) db.videoAssets = [];
  db.videoAssets.unshift(record);
  saveDatabase();
  return record;
}

export function findVideoAssetById(assetId: string): VideoMediaAssetRecord | null {
  if (!ASSET_ID_REGEX.test(assetId)) return null;
  if (!Array.isArray(db.videoAssets)) return null;
  return db.videoAssets.find((a) => a.id === assetId) || null;
}

export function resolveTrustedVideoReference(input: {
  videoAssetId?: unknown;
  videoUrl?: unknown;
}): VideoMediaAssetRecord | null {
  if (!Array.isArray(db.videoAssets)) return null;
  const rawId = typeof input.videoAssetId === 'string' ? input.videoAssetId.trim() : '';
  if (rawId && ASSET_ID_REGEX.test(rawId)) {
    const byId = db.videoAssets.find((a) => a.id === rawId);
    if (byId) return byId;
  }

  const rawUrl = typeof input.videoUrl === 'string' ? input.videoUrl.trim() : '';
  if (!rawUrl) return null;

  // Match registered CDN or origin stream URL safely without trusting arbitrary external domains
  const directMatch = db.videoAssets.find(
    (a) => a.streamUrl === rawUrl || (a.hlsUrl && a.hlsUrl === rawUrl),
  );
  if (directMatch) return directMatch;

  const streamMatch = rawUrl.match(/\/api\/media\/videos\/([a-zA-Z0-9_-]{8,64})\/stream$/);
  if (streamMatch) {
    return db.videoAssets.find((a) => a.id === streamMatch[1]) || null;
  }
  return null;
}

export function markVideoAssetAttached(assetId: string): void {
  const asset = findVideoAssetById(assetId);
  if (asset && asset.status !== 'attached') {
    asset.status = 'attached';
  }
}

export function parseHttpByteRange(
  rangeHeader: string | undefined,
  totalBytes: number,
): { kind: 'none' } | { kind: 'invalid' } | { kind: 'range'; start: number; end: number } {
  if (!rangeHeader || !rangeHeader.trim()) {
    return { kind: 'none' };
  }
  const match = rangeHeader.trim().match(/^bytes=(\d*)-(\d*)$/i);
  if (!match) {
    return { kind: 'invalid' };
  }
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) {
    return { kind: 'invalid' };
  }

  let start = 0;
  let end = totalBytes - 1;

  if (!rawStart && rawEnd) {
    const suffixLen = Number(rawEnd);
    if (!Number.isInteger(suffixLen) || suffixLen <= 0) return { kind: 'invalid' };
    start = Math.max(0, totalBytes - suffixLen);
    end = totalBytes - 1;
  } else if (rawStart && !rawEnd) {
    start = Number(rawStart);
    end = totalBytes - 1;
  } else {
    start = Number(rawStart);
    end = Number(rawEnd);
  }

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end >= totalBytes ||
    start > end
  ) {
    return { kind: 'invalid' };
  }

  return { kind: 'range', start, end };
}

export function deleteStoredVideoAssetIfUnused(assetId?: string): void {
  if (!assetId || !ASSET_ID_REGEX.test(assetId)) return;
  const stillUsedByReel = db.reviewReels.some((r) => r.videoAssetId === assetId);
  const stillUsedByPost = db.socialPosts.some((p) => p.videoAssetId === assetId);
  if (stillUsedByReel || stillUsedByPost) return;

  if (!Array.isArray(db.videoAssets)) return;
  const idx = db.videoAssets.findIndex((a) => a.id === assetId);
  if (idx < 0) return;

  const asset = db.videoAssets[idx];
  db.videoAssets.splice(idx, 1);

  if (asset.provider === 'origin_range_stream') {
    try {
      const filePath = resolveSafeVideoFilePath(asset.id, asset.mimeType);
      if (fs.existsSync(filePath)) {
        fs.rmSync(filePath, { force: true });
      }
    } catch {
      // Ignore cleanup errors on already-removed files
    }
  }
}
