import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AppNotification, FcmDeviceTokenRecord } from '../src/types/grow-life.ts';
import { buildPushDeepLink } from './webPush.ts';

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ANDROID_NOTIFICATION_CHANNEL_ID = 'growlife_care_alerts';

interface FcmServiceAccountCreds {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

let cachedAccessToken: { token: string; expiresAtMs: number; cacheKey: string } | null = null;

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function resolveFcmServiceAccountCreds(): FcmServiceAccountCreds | null {
  const rawJson = (
    process.env.FCM_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    ''
  ).trim();

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const projectId =
        typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
      const clientEmail =
        typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
      const privateKey =
        typeof parsed.private_key === 'string'
          ? parsed.private_key.replace(/\\n/g, '\n').trim()
          : '';
      const tokenUri =
        typeof parsed.token_uri === 'string' && parsed.token_uri.trim()
          ? parsed.token_uri.trim()
          : GOOGLE_OAUTH_TOKEN_URL;

      if (projectId && clientEmail && privateKey.includes('BEGIN')) {
        return { projectId, clientEmail, privateKey, tokenUri };
      }
    } catch {
      // Fall through to individual env vars
    }
  }

  const projectId = (process.env.FCM_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FCM_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const rawPrivateKey = (process.env.FCM_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY || '').trim();
  const privateKey = rawPrivateKey.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey.includes('BEGIN')) {
    return {
      projectId,
      clientEmail,
      privateKey,
      tokenUri: GOOGLE_OAUTH_TOKEN_URL,
    };
  }

  return null;
}

export function getGoogleServicesAndroidStatus(): {
  present: boolean;
  packageNameMatches: boolean;
  projectId: string | null;
  expectedPackage: string;
} {
  const expectedPackage = (process.env.ANDROID_PACKAGE_NAME || '').trim() || 'health.growlife.app';
  const googleServicesPath = path.resolve('android/app/google-services.json');
  if (!fs.existsSync(googleServicesPath)) {
    return {
      present: false,
      packageNameMatches: false,
      projectId: null,
      expectedPackage,
    };
  }

  try {
    const rawText = fs.readFileSync(googleServicesPath, 'utf8');
    if (rawText.includes('REPLACE_WITH_')) {
      return {
        present: true,
        packageNameMatches: false,
        projectId: null,
        expectedPackage,
      };
    }
    const raw = JSON.parse(rawText) as {
      project_info?: { project_id?: string };
      client?: Array<{
        client_info?: { android_client_info?: { package_name?: string } };
      }>;
    };
    const projectId =
      typeof raw.project_info?.project_id === 'string'
        ? raw.project_info.project_id.trim() || null
        : null;
    const clients = Array.isArray(raw.client) ? raw.client : [];
    const packageNameMatches = clients.some(
      (c) => c.client_info?.android_client_info?.package_name?.trim() === expectedPackage,
    );
    return {
      present: true,
      packageNameMatches,
      projectId,
      expectedPackage,
    };
  } catch {
    return {
      present: true,
      packageNameMatches: false,
      projectId: null,
      expectedPackage,
    };
  }
}

export const FCM_MAX_PAYLOAD_BYTES = 4096;

export function getFcmPushConfigStatus(): {
  fcmConfigured: boolean;
  projectId: string | null;
  googleServicesJsonPresent: boolean;
  googleServicesPackageMatch: boolean;
} {
  const creds = resolveFcmServiceAccountCreds();
  const gs = getGoogleServicesAndroidStatus();
  return {
    fcmConfigured: Boolean(creds),
    projectId: creds?.projectId ?? gs.projectId ?? null,
    googleServicesJsonPresent: gs.present,
    googleServicesPackageMatch: gs.packageNameMatches,
  };
}

export function getFcmDiagnosticInfo(): {
  configured: boolean;
  projectId: string | null;
  clientEmail: string | null;
  tokenCached: boolean;
  tokenExpiresAt: string | null;
  googleServicesJsonPresent: boolean;
  googleServicesPackageMatch: boolean;
  expectedPackage: string;
  missingRequirements: string[];
} {
  const creds = resolveFcmServiceAccountCreds();
  const gs = getGoogleServicesAndroidStatus();
  const missingRequirements: string[] = [];
  if (!creds) {
    missingRequirements.push(
      'FCM_SERVICE_ACCOUNT_JSON (or FCM_PROJECT_ID + FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY)',
    );
  }
  if (!gs.present) {
    missingRequirements.push('android/app/google-services.json');
  } else if (!gs.packageNameMatches) {
    missingRequirements.push(`matching ${gs.expectedPackage} package inside google-services.json`);
  }

  const tokenCached = Boolean(
    cachedAccessToken && cachedAccessToken.expiresAtMs - 60_000 > Date.now(),
  );

  return {
    configured: Boolean(creds),
    projectId: creds?.projectId ?? gs.projectId ?? null,
    clientEmail: creds?.clientEmail ?? null,
    tokenCached,
    tokenExpiresAt: tokenCached && cachedAccessToken
      ? new Date(cachedAccessToken.expiresAtMs).toISOString()
      : null,
    googleServicesJsonPresent: gs.present,
    googleServicesPackageMatch: gs.packageNameMatches,
    expectedPackage: gs.expectedPackage,
    missingRequirements,
  };
}

export async function verifyFcmOAuthHandshake(): Promise<{
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  projectId: string | null;
  tokenExpiresAt: string | null;
  message: string;
  errorCode?: string;
}> {
  const creds = resolveFcmServiceAccountCreds();
  if (!creds) {
    return {
      ok: false,
      configured: false,
      latencyMs: 0,
      projectId: null,
      tokenExpiresAt: null,
      message: 'FCM service account credentials are not configured on the server.',
      errorCode: 'MISSING_CREDS',
    };
  }

  const startedAt = Date.now();
  try {
    await getFcmAccessToken(creds);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    return {
      ok: true,
      configured: true,
      latencyMs,
      projectId: creds.projectId,
      tokenExpiresAt: cachedAccessToken
        ? new Date(cachedAccessToken.expiresAtMs).toISOString()
        : null,
      message: `OAuth2 JWT assertion accepted by Google for project ${creds.projectId}.`,
    };
  } catch (err: unknown) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    return {
      ok: false,
      configured: true,
      latencyMs,
      projectId: creds.projectId,
      tokenExpiresAt: null,
      message: err instanceof Error ? err.message.slice(0, 180) : 'OAuth2 token exchange failed.',
      errorCode: 'OAUTH_ERROR',
    };
  }
}

export function resetFcmTokenCacheForTests(): void {
  cachedAccessToken = null;
}

async function getFcmAccessToken(creds: FcmServiceAccountCreds): Promise<string> {
  const cacheKey = `${creds.projectId}|${creds.clientEmail}`;
  if (
    cachedAccessToken &&
    cachedAccessToken.cacheKey === cacheKey &&
    cachedAccessToken.expiresAtMs - 60_000 > Date.now()
  ) {
    return cachedAccessToken.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: FCM_SCOPE,
      aud: creds.tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  const assertion = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch(creds.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(
      tokenJson.error_description || tokenJson.error || `OAuth2 token error (${tokenRes.status})`,
    );
  }

  const expiresInMs = Math.max(60, Number(tokenJson.expires_in || 3600)) * 1000;
  cachedAccessToken = {
    token: tokenJson.access_token,
    expiresAtMs: Date.now() + expiresInMs,
    cacheKey,
  };
  return tokenJson.access_token;
}

function buildFcmDataPayload(notif: AppNotification): Record<string, string> {
  const url = buildPushDeepLink(notif);
  let tab = 'overview';
  try {
    const parsed = new URL(url, 'https://growlifecare.in');
    tab = parsed.searchParams.get('tab') || 'overview';
  } catch {
    tab = 'overview';
  }

  const data: Record<string, string> = {
    notificationId: notif.id,
    category: notif.category,
    url,
    tab,
  };
  if (notif.visitId) data.visitId = notif.visitId;
  if (notif.staffId) data.staffId = notif.staffId;
  if (notif.roomId) data.roomId = notif.roomId;
  return data;
}

function isUnregisteredFcmError(status: number, body: unknown): boolean {
  if (status === 404 || status === 410) return true;
  if (!body || typeof body !== 'object') return false;
  const errObj = (body as { error?: { status?: string; details?: Array<{ errorCode?: string }> } }).error;
  if (!errObj) return false;
  if (errObj.status === 'NOT_FOUND') return true;
  const details = Array.isArray(errObj.details) ? errObj.details : [];
  return details.some(
    (d) =>
      d.errorCode === 'UNREGISTERED' ||
      d.errorCode === 'SENDER_ID_MISMATCH',
  );
}

export function buildFcmPayloadPreview(
  notif: AppNotification,
  maskedToken = '<DEVICE_FCM_TOKEN>',
): {
  json: string;
  bytes: number;
  priority: 'HIGH' | 'NORMAL';
  channelId: string;
  deepLink: string;
} {
  const dataPayload = buildFcmDataPayload(notif);
  const tag = `grow-life-${notif.category}-${notif.visitId || notif.roomId || notif.id}`;
  const isUrgent =
    notif.category === 'tracking' ||
    notif.category === 'medication' ||
    notif.category === 'chat';
  const priority: 'HIGH' | 'NORMAL' = isUrgent ? 'HIGH' : 'NORMAL';
  const bodyObj = {
    message: {
      token: maskedToken,
      notification: {
        title: notif.title,
        body: notif.body,
      },
      android: {
        priority,
        ttl: '43200s',
        notification: {
          channel_id: ANDROID_NOTIFICATION_CHANNEL_ID,
          sound: 'default',
          tag,
        },
      },
      data: dataPayload,
    },
  };
  const json = JSON.stringify(bodyObj);
  return {
    json,
    bytes: Buffer.byteLength(json, 'utf8'),
    priority,
    channelId: ANDROID_NOTIFICATION_CHANNEL_ID,
    deepLink: dataPayload.url || '/?tab=overview',
  };
}

export interface FcmDeviceResult {
  record: FcmDeviceTokenRecord;
  ok: boolean;
  expired: boolean;
  httpStatus: number | null;
  latencyMs: number;
  payloadBytes: number;
  errorCode?: string;
  errorMessage?: string;
}

export async function sendFcmPushNotificationDetailed(
  tokens: FcmDeviceTokenRecord[],
  notif: AppNotification,
): Promise<{
  sentCount: number;
  failedCount: number;
  expiredIds: string[];
  configured: boolean;
  deviceResults: FcmDeviceResult[];
}> {
  if (!tokens || tokens.length === 0) {
    return {
      sentCount: 0,
      failedCount: 0,
      expiredIds: [],
      configured: Boolean(resolveFcmServiceAccountCreds()),
      deviceResults: [],
    };
  }

  const preview = buildFcmPayloadPreview(notif);
  const creds = resolveFcmServiceAccountCreds();
  if (!creds) {
    return {
      sentCount: 0,
      failedCount: tokens.length,
      expiredIds: [],
      configured: false,
      deviceResults: tokens.map((record) => ({
        record,
        ok: false,
        expired: false,
        httpStatus: null,
        latencyMs: 0,
        payloadBytes: preview.bytes,
        errorCode: 'MISSING_CREDS',
        errorMessage: 'FCM service account credentials are not configured on the server.',
      })),
    };
  }

  let accessToken: string;
  const authStart = Date.now();
  try {
    accessToken = await getFcmAccessToken(creds);
  } catch (err: unknown) {
    const authLatency = Math.max(1, Date.now() - authStart);
    const msg = err instanceof Error ? err.message.slice(0, 180) : 'FCM OAuth2 token exchange failed.';
    return {
      sentCount: 0,
      failedCount: tokens.length,
      expiredIds: [],
      configured: true,
      deviceResults: tokens.map((record) => ({
        record,
        ok: false,
        expired: false,
        httpStatus: null,
        latencyMs: authLatency,
        payloadBytes: preview.bytes,
        errorCode: 'OAUTH_ERROR',
        errorMessage: msg,
      })),
    };
  }

  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.projectId)}/messages:send`;
  const dataPayload = buildFcmDataPayload(notif);
  const tag = `grow-life-${notif.category}-${notif.visitId || notif.roomId || notif.id}`;

  let sentCount = 0;
  let failedCount = 0;
  const expiredIds: string[] = [];

  const deviceResults = await Promise.all(
    tokens.map(async (record): Promise<FcmDeviceResult> => {
      const startedAt = Date.now();
      const bodyStr = JSON.stringify({
        message: {
          token: record.token,
          notification: {
            title: notif.title,
            body: notif.body,
          },
          android: {
            priority: preview.priority,
            ttl: '43200s',
            notification: {
              channel_id: ANDROID_NOTIFICATION_CHANNEL_ID,
              sound: 'default',
              tag,
            },
          },
          data: dataPayload,
        },
      });
      const payloadBytes = Buffer.byteLength(bodyStr, 'utf8');

      try {
        const res = await fetch(fcmUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: bodyStr,
        });
        const latencyMs = Math.max(1, Date.now() - startedAt);

        if (res.ok) {
          record.lastDeliveredAt = new Date().toISOString();
          sentCount += 1;
          return {
            record,
            ok: true,
            expired: false,
            httpStatus: res.status,
            latencyMs,
            payloadBytes,
          };
        }

        const errBody = (await res.json().catch(() => null)) as {
          error?: {
            status?: string;
            message?: string;
            details?: Array<{ errorCode?: string }>;
          };
        } | null;
        const expired = isUnregisteredFcmError(res.status, errBody);
        if (expired) {
          expiredIds.push(record.id);
        }
        failedCount += 1;
        const fcmCode =
          errBody?.error?.details?.find((d) => d.errorCode)?.errorCode ||
          errBody?.error?.status ||
          `HTTP_${res.status}`;
        return {
          record,
          ok: false,
          expired,
          httpStatus: res.status,
          latencyMs,
          payloadBytes,
          errorCode: fcmCode,
          errorMessage: (errBody?.error?.message || `FCM HTTP ${res.status}`).slice(0, 180),
        };
      } catch (err: unknown) {
        const latencyMs = Math.max(1, Date.now() - startedAt);
        failedCount += 1;
        return {
          record,
          ok: false,
          expired: false,
          httpStatus: null,
          latencyMs,
          payloadBytes,
          errorCode: 'NETWORK_ERROR',
          errorMessage: err instanceof Error ? err.message.slice(0, 180) : 'FCM network error',
        };
      }
    }),
  );

  return {
    sentCount,
    failedCount,
    expiredIds,
    configured: true,
    deviceResults,
  };
}

export async function sendFcmPushNotification(
  tokens: FcmDeviceTokenRecord[],
  notif: AppNotification,
): Promise<{
  sentCount: number;
  failedCount: number;
  expiredIds: string[];
  configured: boolean;
}> {
  const result = await sendFcmPushNotificationDetailed(tokens, notif);
  return {
    sentCount: result.sentCount,
    failedCount: result.failedCount,
    expiredIds: result.expiredIds,
    configured: result.configured,
  };
}
