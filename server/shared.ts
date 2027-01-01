import crypto from 'node:crypto';
import type http from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

import type {
  AppNotification,
  ClinicianDiscipline,
  FamilyMemberProfile,
  HipaaAuditEntry,
  QualificationLevel,
  ServiceCategoryId,
  StaffMember,
  UserProfile,
  WalletTransaction,
} from '../src/types/grow-life.ts';
import { verifySessionToken } from './crypto.ts';
import { sendFcmPushNotificationDetailed } from './fcmPush.ts';
import {
  maskFcmToken,
  maskPushEndpoint,
  recordPushDeliveryLog,
} from './pushDiagnostics.ts';
import { db, saveDatabase, type StoredMedicalRecord } from './store.ts';
import { sendWebPushNotificationDetailed } from './webPush.ts';

export const SERVICE_DEBIT_INR = 5;
export const MONTHLY_RECHARGE_INR = 49;

export const SPECIALTY_TITLES: Record<ServiceCategoryId, string> = {
  'doctor-visit': 'General Physician',
  'dental-health': 'Dental & Oral Specialist',
  'nursing-care': 'Home-Care Nurse',
  physiotherapy: 'Physiotherapist',
  'lab-test': 'Certified Phlebotomist',
  panchakarma: 'Panchakarma Specialist',
  'psychology-therapy': 'Mental Health & Psychology Specialist',
  'ambulance-service': '24×7 Ambulance & EMT Partner',
};

export interface AuthenticatedRequest extends Request {
  authUser?: UserProfile;
}

export interface PendingOtp {
  phone: string;
  otpHash: string;
  expiresAt: number;
  attempts: number;
  preferredRole?: 'patient' | 'staff' | 'admin';
  name?: string;
  specialty?: ServiceCategoryId;
  discipline?: ClinicianDiscipline;
  qualificationLevel?: QualificationLevel;
  qualificationDegree?: string;
  registrationNumber?: string;
  address?: string;
}

export const pendingOtps: Record<string, PendingOtp> = {};

export interface WsClientMeta {
  ws: WebSocket;
  userId: string;
  role: 'patient' | 'staff' | 'admin';
  rooms: string[];
}

export type BroadcastFn = (
  event: { type: string; payload: unknown },
  targetUserIds?: string[],
  roomId?: string,
) => void;

export function normalizePhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const cleaned = input.replace(/[\s()-]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned;
  if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`;
  return null;
}

export function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

export function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }
  const user = db.users.find((u) => u.id === verified.uid);
  if (!user) {
    res.status(401).json({ error: 'Account not found' });
    return;
  }
  req.authUser = user;
  next();
}

export function appendAuditLog(entry: Omit<HipaaAuditEntry, 'id' | 'timestamp'>): void {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (db.auditLogs.length > 200) {
    db.auditLogs.length = 200;
  }
  saveDatabase();
}

export function isValidWebPushEndpoint(rawEndpoint: unknown): rawEndpoint is string {
  if (typeof rawEndpoint !== 'string') return false;
  const trimmed = rawEndpoint.trim();
  if (trimmed.length < 16 || trimmed.length > 1024) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host === '::1' ||
      host === '[::1]' ||
      host === '0.0.0.0' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('169.254.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function dispatchWebPushForNotification(item: AppNotification): Promise<{
  sentCount: number;
  failedCount: number;
  webPushSentCount: number;
  fcmSentCount: number;
}> {
  const userSubs = db.pushSubscriptions.filter((s) => s.userId === item.userId);
  const userFcmTokens = db.fcmTokens.filter((t) => t.userId === item.userId);
  if (userSubs.length === 0 && userFcmTokens.length === 0) {
    return { sentCount: 0, failedCount: 0, webPushSentCount: 0, fcmSentCount: 0 };
  }

  let webPushSentCount = 0;
  let webPushFailedCount = 0;
  let fcmSentCount = 0;
  let fcmFailedCount = 0;
  let dbDirty = false;

  const targetUser = db.users.find((u) => u.id === item.userId);
  const userName = targetUser?.name || item.userId;
  const userRole = targetUser?.role || 'unknown';

  if (userSubs.length > 0) {
    try {
      const result = await sendWebPushNotificationDetailed(userSubs, item);
      webPushSentCount = result.sentCount;
      webPushFailedCount = result.failedCount;
      for (const dr of result.deviceResults) {
        const masked = maskPushEndpoint(dr.subscription.endpoint);
        recordPushDeliveryLog({
          source: 'live',
          channel: 'webpush',
          userId: item.userId,
          userName,
          userRole,
          deviceId: dr.subscription.id,
          deviceLabel: dr.subscription.deviceLabel || 'Browser Push',
          targetPreview: masked.preview,
          category: item.category,
          title: item.title,
          payloadBytes: dr.payloadBytes,
          httpStatus: dr.httpStatus,
          latencyMs: dr.latencyMs,
          outcome: dr.ok ? 'delivered' : dr.expired ? 'expired' : 'failed',
          errorCode: dr.errorCode,
          errorMessage: dr.errorMessage,
        });
      }
      if (result.expiredIds.length > 0) {
        const expiredSet = new Set(result.expiredIds);
        db.pushSubscriptions = db.pushSubscriptions.filter((s) => !expiredSet.has(s.id));
        dbDirty = true;
      }
      if (result.sentCount > 0) {
        dbDirty = true;
      }
    } catch {
      webPushFailedCount = userSubs.length;
    }
  }

  if (userFcmTokens.length > 0) {
    try {
      const fcmResult = await sendFcmPushNotificationDetailed(userFcmTokens, item);
      fcmSentCount = fcmResult.sentCount;
      fcmFailedCount = fcmResult.failedCount;
      for (const dr of fcmResult.deviceResults) {
        recordPushDeliveryLog({
          source: 'live',
          channel: 'fcm',
          userId: item.userId,
          userName,
          userRole,
          deviceId: dr.record.id,
          deviceLabel: dr.record.deviceLabel || 'Android Native APK',
          targetPreview: maskFcmToken(dr.record.token),
          category: item.category,
          title: item.title,
          payloadBytes: dr.payloadBytes,
          httpStatus: dr.httpStatus,
          latencyMs: dr.latencyMs,
          outcome: dr.ok ? 'delivered' : dr.expired ? 'expired' : 'failed',
          errorCode: dr.errorCode,
          errorMessage: dr.errorMessage,
        });
      }
      if (fcmResult.expiredIds.length > 0) {
        const expiredSet = new Set(fcmResult.expiredIds);
        db.fcmTokens = db.fcmTokens.filter((t) => !expiredSet.has(t.id));
        dbDirty = true;
      }
      if (fcmResult.sentCount > 0) {
        dbDirty = true;
      }
    } catch {
      fcmFailedCount = userFcmTokens.length;
    }
  }

  if (dbDirty) {
    saveDatabase();
  }

  return {
    sentCount: webPushSentCount + fcmSentCount,
    failedCount: webPushFailedCount + fcmFailedCount,
    webPushSentCount,
    fcmSentCount,
  };
}

export function createNotification(
  notif: Omit<AppNotification, 'id' | 'createdAt' | 'read'>,
): AppNotification {
  const item: AppNotification = {
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    read: false,
    ...notif,
  };
  db.notifications.unshift(item);
  if (db.notifications.length > 100) {
    db.notifications.length = 100;
  }
  saveDatabase();
  void dispatchWebPushForNotification(item);
  return item;
}

export function recordWalletTx(tx: Omit<WalletTransaction, 'id' | 'createdAt'>): WalletTransaction {
  const entry: WalletTransaction = {
    id: `wtx-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
    ...tx,
  };
  db.walletTransactions.unshift(entry);
  if (db.walletTransactions.length > 300) {
    db.walletTransactions.length = 300;
  }
  return entry;
}

export function isMonthlyRechargeActive(user: UserProfile): boolean {
  if (user.subscription.status !== 'active') return false;
  if (user.subscription.renewsAt) {
    return new Date(user.subscription.renewsAt).getTime() > Date.now();
  }
  return true;
}

export function requireActiveMonthlyRecharge(user: UserProfile, res: Response): boolean {
  if (!isMonthlyRechargeActive(user)) {
    res.status(402).json({
      error: `Monthly ₹${MONTHLY_RECHARGE_INR} recharge required to continue using Grow-Life APK functions.`,
      code: 'MONTHLY_RECHARGE_REQUIRED',
    });
    return false;
  }
  return true;
}

export function toRecordMeta(rec: StoredMedicalRecord) {
  return {
    id: rec.id,
    patientId: rec.patientId,
    familyMemberId: rec.familyMemberId,
    familyMemberName: rec.familyMemberName,
    familyRelationship: rec.familyRelationship,
    recordType: rec.recordType,
    title: rec.title,
    clinicianName: rec.clinicianName,
    createdAt: rec.createdAt,
    algorithm: rec.algorithm,
    ivHex: rec.ivHex,
    authTagHex: rec.authTagHex,
    keyFingerprint: rec.keyFingerprint,
    ciphertextPreview: rec.ciphertextPreview,
  };
}

export function resolveOwnedFamilyMember(
  ownerUser: UserProfile,
  rawMemberId: unknown,
): { ok: true; member?: FamilyMemberProfile } | { ok: false; status: number; error: string } {
  const memberId = sanitizeText(rawMemberId, 64);
  if (!memberId || memberId === 'self') {
    return { ok: true, member: undefined };
  }
  const found = (ownerUser.familyMembers || []).find((m) => m.id === memberId);
  if (!found) {
    return {
      ok: false,
      status: 404,
      error: 'Family care profile was not found under this account.',
    };
  }
  return { ok: true, member: found };
}

export function getStaffAuthorizedPatientIds(staffId?: string): Set<string> {
  if (!staffId) return new Set();
  const ids = new Set<string>();
  for (const v of db.visits) {
    if (v.staffId === staffId) ids.add(v.patientId);
  }
  for (const vc of db.videoConsults) {
    if (vc.staffId === staffId) ids.add(vc.patientId);
  }
  return ids;
}

export function enrichStaffWithFlow(staffList: StaffMember[]): StaffMember[] {
  const verified = staffList.filter((s) => s.verificationStatus === 'verified');
  const weightMap = new Map<string, number>();
  let totalWeight = 0;
  for (const s of verified) {
    const weight = s.rating < 4.0 ? 0.15 : Math.pow(Math.max(0.5, s.rating - 3.2), 2);
    weightMap.set(s.id, weight);
    totalWeight += weight;
  }

  const enriched = staffList.map((s) => {
    const tier: StaffMember['patientFlowTier'] =
      s.verificationStatus !== 'verified'
        ? 'Quality Review'
        : s.rating >= 4.85
          ? 'Priority Flow'
          : s.rating >= 4.5
            ? 'High Flow'
            : s.rating >= 4.0
              ? 'Standard Flow'
              : 'Quality Review';
    const weight = weightMap.get(s.id) || 0;
    const flowPct =
      s.verificationStatus === 'verified' && totalWeight > 0
        ? Number(((weight / totalWeight) * 100).toFixed(1))
        : 0;
    return {
      ...s,
      patientFlowSharePct: flowPct,
      patientFlowTier: tier,
    };
  });

  return enriched.sort((a, b) => {
    if (a.verificationStatus === 'verified' && b.verificationStatus !== 'verified') return -1;
    if (a.verificationStatus !== 'verified' && b.verificationStatus === 'verified') return 1;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return b.completedVisits - a.completedVisits;
  });
}

export function applyClinicianRating(staffId: string, newRating: number): StaffMember | undefined {
  const staff = db.staff.find((s) => s.id === staffId);
  if (!staff) return undefined;
  const prevCount = staff.ratingCount ?? Math.max(10, Math.round(staff.completedVisits * 0.35));
  const updatedAvg = (staff.rating * prevCount + newRating) / (prevCount + 1);
  staff.rating = Number(updatedAvg.toFixed(2));
  staff.ratingCount = prevCount + 1;
  return staff;
}

export function setupWebSocketHub(server: http.Server): {
  wss: WebSocketServer;
  wsClients: Set<WsClientMeta>;
  broadcastEvent: BroadcastFn;
} {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', 'http://localhost:3000').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  const wsClients = new Set<WsClientMeta>();

  const broadcastEvent: BroadcastFn = (event, targetUserIds, roomId) => {
    const serialized = JSON.stringify(event);
    for (const client of wsClients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (targetUserIds && !targetUserIds.includes(client.userId)) continue;
      if (roomId && !client.rooms.includes(roomId)) continue;
      client.ws.send(serialized);
    }
  };

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/', 'http://localhost:3000');
    const token = url.searchParams.get('token') || '';
    const session = verifySessionToken(token);
    if (!session) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    const meta: WsClientMeta = {
      ws,
      userId: session.uid,
      role: session.role,
      rooms: [],
    };
    wsClients.add(meta);

    ws.send(
      JSON.stringify({
        type: 'ws:connected',
        payload: { userId: session.uid, role: session.role },
      }),
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'chat:join' && typeof msg.payload?.roomId === 'string') {
          const roomId = msg.payload.roomId.slice(0, 128);
          if (!meta.rooms.includes(roomId)) {
            meta.rooms.push(roomId);
          }
          return;
        }

        if (msg.type === 'staff:location' && (meta.role === 'staff' || meta.role === 'admin')) {
          const staffId = sanitizeText(msg.payload?.staffId, 64);
          if (meta.role === 'staff') {
            const caller = db.users.find((u) => u.id === meta.userId);
            if (!caller || caller.staffId !== staffId) return;
          }
          const lat = Number(msg.payload?.lat);
          const lng = Number(msg.payload?.lng);
          const etaMinutes = Math.max(1, Math.min(180, Math.round(Number(msg.payload?.etaMinutes || 8))));
          const statusLabel = sanitizeText(msg.payload?.statusLabel, 120) || 'En route to patient doorstep';
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
          const staff = db.staff.find((s) => s.id === staffId);
          if (!staff) return;
          staff.currentLocation = {
            lat,
            lng,
            headingDeg: Number(msg.payload?.headingDeg) || staff.currentLocation.headingDeg,
            speedKmh: Number(msg.payload?.speedKmh) || 22,
            etaMinutes,
            statusLabel,
            updatedAt: new Date().toISOString(),
          };
          saveDatabase();
          broadcastEvent({
            type: 'staff:location',
            payload: { staffId: staff.id, location: staff.currentLocation },
          });
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(meta);
    });
  });

  return { wss, wsClients, broadcastEvent };
}
