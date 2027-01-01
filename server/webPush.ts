import { createRequire } from 'node:module';
import type WebPushLib from 'web-push';
import type { AppNotification, PushSubscriptionRecord } from '../src/types/grow-life.ts';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPushLib;

let initializedKeys: {
  publicKey: string;
  privateKey: string;
  subject: string;
  configuredFromEnv: boolean;
  envKeyIssue?: string;
} | null = null;

const DEFAULT_VAPID_SUBJECT = 'mailto:care@growlife.health';

export function normalizeVapidKey(rawValue: string | undefined, expectedEnvName?: string): string {
  if (!rawValue) return '';
  let value = rawValue.trim().replace(/^["'`]+|["'`]+$/g, '');
  // Strip accidentally pasted KEY= prefix
  if (expectedEnvName && value.startsWith(`${expectedEnvName}=`)) {
    value = value.slice(expectedEnvName.length + 1).trim();
  }
  // Strip matching or stray outer quotes
  value = value.replace(/^["'`]+|["'`]+$/g, '');
  // Strip embedded whitespace and literal escaped newlines
  value = value.replace(/\\n|\\r|\s+/g, '');
  // Convert standard Base64 to URL-safe Base64URL and remove trailing '=' padding
  value = value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return value;
}

function decodedBase64UrlByteLength(key: string): number {
  if (!key || !/^[A-Za-z0-9\-_]+$/.test(key)) return -1;
  try {
    return Buffer.from(key, 'base64url').length;
  } catch {
    return -1;
  }
}

function resolveVapidSubject(rawSubject?: string): string {
  const trimmed = rawSubject?.trim().replace(/^["'`]+|["'`]+$/g, '');
  if (!trimmed) return DEFAULT_VAPID_SUBJECT;

  // Allow bare email addresses by normalizing them to mailto:
  const candidate =
    !trimmed.includes('://') && !trimmed.toLowerCase().startsWith('mailto:') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
      ? `mailto:${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'mailto:' && parsed.pathname.includes('@')) {
      return candidate;
    }
    if (parsed.protocol === 'https:' && parsed.hostname.length > 0) {
      return candidate;
    }
  } catch {
    // Fall through to safe default
  }

  return DEFAULT_VAPID_SUBJECT;
}

export function resetVapidKeysCacheForTests(): void {
  initializedKeys = null;
}

function ensureVapidKeys() {
  if (initializedKeys) return initializedKeys;

  const rawEnvPub = normalizeVapidKey(process.env.VAPID_PUBLIC_KEY, 'VAPID_PUBLIC_KEY');
  const rawEnvPriv = normalizeVapidKey(process.env.VAPID_PRIVATE_KEY, 'VAPID_PRIVATE_KEY');
  const subject = resolveVapidSubject(process.env.VAPID_SUBJECT);
  let envKeyIssue: string | undefined;

  if (rawEnvPub && rawEnvPriv) {
    let pub = rawEnvPub;
    let priv = rawEnvPriv;
    let pubBytes = decodedBase64UrlByteLength(pub);
    let privBytes = decodedBase64UrlByteLength(priv);

    // Automatically recover if VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY were swapped
    if (pubBytes === 32 && privBytes === 65) {
      pub = rawEnvPriv;
      priv = rawEnvPub;
      pubBytes = 65;
      privBytes = 32;
    }

    if (pubBytes === 65 && privBytes === 32) {
      try {
        webpush.setVapidDetails(subject, pub, priv);
        initializedKeys = {
          publicKey: pub,
          privateKey: priv,
          subject,
          configuredFromEnv: true,
        };
        return initializedKeys;
      } catch (err) {
        envKeyIssue = err instanceof Error ? err.message : 'Invalid VAPID key pair';
      }
    } else if (pubBytes !== 65) {
      envKeyIssue = `VAPID_PUBLIC_KEY decoded to ${pubBytes < 0 ? 'invalid base64url' : `${pubBytes} bytes`} (expected 65 bytes). Using temporary keys until fixed.`;
    } else {
      envKeyIssue = `VAPID_PRIVATE_KEY decoded to ${privBytes < 0 ? 'invalid base64url' : `${privBytes} bytes`} (expected 32 bytes). Using temporary keys until fixed.`;
    }
  } else if (rawEnvPub || rawEnvPriv) {
    envKeyIssue = 'Both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are required. Using temporary keys until both are set.';
  }

  // Generate in-memory ECDSA P-256 VAPID keys when env secrets are unset or invalid
  const generated = webpush.generateVAPIDKeys();
  webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
  initializedKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
    configuredFromEnv: false,
    ...(envKeyIssue ? { envKeyIssue } : {}),
  };
  return initializedKeys;
}

export const WEB_PUSH_MAX_PAYLOAD_BYTES = 4096;

export function getPublicVapidConfig(): { publicKey: string; configuredFromEnv: boolean } {
  const keys = ensureVapidKeys();
  return {
    publicKey: keys.publicKey,
    configuredFromEnv: keys.configuredFromEnv,
  };
}

export function getVapidDiagnosticInfo(): {
  configuredFromEnv: boolean;
  subject: string;
  publicKeyPreview: string;
  publicKeyLength: number;
  maxPayloadBytes: number;
  envKeyIssue?: string;
} {
  const keys = ensureVapidKeys();
  const pub = keys.publicKey;
  return {
    configuredFromEnv: keys.configuredFromEnv,
    subject: keys.subject,
    publicKeyPreview: pub.length > 18 ? `${pub.slice(0, 10)}…${pub.slice(-6)}` : pub,
    publicKeyLength: pub.length,
    maxPayloadBytes: WEB_PUSH_MAX_PAYLOAD_BYTES,
    ...(keys.envKeyIssue ? { envKeyIssue: keys.envKeyIssue } : {}),
  };
}

export function buildPushDeepLink(notif: AppNotification): string {
  if (notif.category === 'medication') return '/?tab=medications';
  if (notif.category === 'chat' || notif.roomId) {
    const params = new URLSearchParams({ tab: 'chat' });
    if (notif.staffId) params.set('staffId', notif.staffId);
    if (notif.visitId) params.set('visitId', notif.visitId);
    if (notif.roomId) params.set('roomId', notif.roomId);
    return `/?${params.toString()}`;
  }
  if (notif.category === 'tracking') return '/?tab=track';
  if (notif.category === 'support' || notif.category === 'refund') return '/?tab=support';
  return '/?tab=overview';
}

export function buildWebPushPayload(notif: AppNotification): {
  json: string;
  bytes: number;
  urgency: 'high' | 'normal';
  deepLink: string;
} {
  const deepLink = buildPushDeepLink(notif);
  const urgency: 'high' | 'normal' =
    notif.category === 'tracking' ||
    notif.category === 'medication' ||
    notif.category === 'chat'
      ? 'high'
      : 'normal';

  const json = JSON.stringify({
    title: notif.title,
    body: notif.body,
    category: notif.category,
    url: deepLink,
    tag: `grow-life-${notif.category}-${notif.visitId || notif.roomId || notif.id}`,
    requireInteraction: urgency === 'high',
    vibrate:
      notif.category === 'tracking'
        ? [260, 120, 260, 120, 320]
        : notif.category === 'medication'
          ? [200, 100, 200]
          : [160, 80, 160],
    notificationId: notif.id,
    visitId: notif.visitId || null,
    staffId: notif.staffId || null,
    roomId: notif.roomId || null,
  });

  return {
    json,
    bytes: Buffer.byteLength(json, 'utf8'),
    urgency,
    deepLink,
  };
}

export interface WebPushDeviceResult {
  subscription: PushSubscriptionRecord;
  ok: boolean;
  expired: boolean;
  httpStatus: number | null;
  latencyMs: number;
  payloadBytes: number;
  errorCode?: string;
  errorMessage?: string;
}

export async function sendWebPushNotificationDetailed(
  subscriptions: PushSubscriptionRecord[],
  notif: AppNotification,
): Promise<{
  sentCount: number;
  failedCount: number;
  expiredIds: string[];
  deviceResults: WebPushDeviceResult[];
}> {
  if (!subscriptions || subscriptions.length === 0) {
    return { sentCount: 0, failedCount: 0, expiredIds: [], deviceResults: [] };
  }

  ensureVapidKeys();
  const built = buildWebPushPayload(notif);

  let sentCount = 0;
  let failedCount = 0;
  const expiredIds: string[] = [];

  const deviceResults = await Promise.all(
    subscriptions.map(async (sub): Promise<WebPushDeviceResult> => {
      const startedAt = Date.now();
      try {
        const res = await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          built.json,
          {
            TTL: 60 * 60 * 12,
            urgency: built.urgency,
          },
        );
        const latencyMs = Math.max(1, Date.now() - startedAt);
        sub.lastDeliveredAt = new Date().toISOString();
        sentCount += 1;
        return {
          subscription: sub,
          ok: true,
          expired: false,
          httpStatus: typeof res?.statusCode === 'number' ? res.statusCode : 201,
          latencyMs,
          payloadBytes: built.bytes,
        };
      } catch (err: unknown) {
        const latencyMs = Math.max(1, Date.now() - startedAt);
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        const expired = statusCode === 404 || statusCode === 410;
        if (expired) {
          expiredIds.push(sub.id);
        }
        failedCount += 1;
        const rawMessage =
          err instanceof Error
            ? err.message
            : typeof err === 'object' && err !== null && 'body' in err
              ? String((err as { body?: unknown }).body || '')
              : 'Web Push delivery failed';
        return {
          subscription: sub,
          ok: false,
          expired,
          httpStatus: statusCode > 0 ? statusCode : null,
          latencyMs,
          payloadBytes: built.bytes,
          errorCode: expired ? 'SUBSCRIPTION_EXPIRED' : statusCode > 0 ? `HTTP_${statusCode}` : 'NETWORK_ERROR',
          errorMessage: rawMessage.slice(0, 180) || 'Push endpoint rejected request',
        };
      }
    }),
  );

  return { sentCount, failedCount, expiredIds, deviceResults };
}

export async function sendWebPushNotification(
  subscriptions: PushSubscriptionRecord[],
  notif: AppNotification,
): Promise<{
  sentCount: number;
  failedCount: number;
  expiredIds: string[];
}> {
  const result = await sendWebPushNotificationDetailed(subscriptions, notif);
  return {
    sentCount: result.sentCount,
    failedCount: result.failedCount,
    expiredIds: result.expiredIds,
  };
}
