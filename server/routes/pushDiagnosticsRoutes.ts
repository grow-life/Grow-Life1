import crypto from 'node:crypto';
import type express from 'express';

import type {
  AdminPermissionKey,
  AppNotification,
} from '../../src/types/grow-life.ts';
import type {
  PushDeliveryLogEntry,
  PushDiagnosticsSnapshot,
  PushDiagnosticTestResponse,
  PushRegisteredDevice,
  PushTargetChannel,
} from '../../src/types/pushDiagnostics.ts';
import {
  buildFcmPayloadPreview,
  FCM_MAX_PAYLOAD_BYTES,
  getFcmDiagnosticInfo,
  sendFcmPushNotificationDetailed,
  verifyFcmOAuthHandshake,
} from '../fcmPush.ts';
import {
  clearPushDeliveryLogs,
  getPushDeliveryLogs,
  maskEmailAddress,
  maskFcmToken,
  maskPushEndpoint,
  recordPushDeliveryLog,
  summarizePushDeliveryLogs,
} from '../pushDiagnostics.ts';
import {
  appendAuditLog,
  requireAuth,
  sanitizeText,
  type AuthenticatedRequest,
} from '../shared.ts';
import { db, saveDatabase } from '../store.ts';
import {
  buildWebPushPayload,
  getVapidDiagnosticInfo,
  sendWebPushNotificationDetailed,
  WEB_PUSH_MAX_PAYLOAD_BYTES,
} from '../webPush.ts';

const ALLOWED_CATEGORIES = new Set<AppNotification['category']>([
  'tracking',
  'medication',
  'chat',
  'support',
  'reminder',
  'payment',
  'verification',
  'refund',
]);

const ALLOWED_CHANNELS = new Set<PushTargetChannel>(['both', 'webpush', 'fcm']);

function buildDiagnosticsSnapshot(): PushDiagnosticsSnapshot {
  const userById = new Map(db.users.map((u) => [u.id, u]));
  const vapid = getVapidDiagnosticInfo();
  const fcmInfo = getFcmDiagnosticInfo();

  const webDevices: PushRegisteredDevice[] = db.pushSubscriptions.map((sub) => {
    const owner = userById.get(sub.userId);
    const masked = maskPushEndpoint(sub.endpoint);
    return {
      id: sub.id,
      channel: 'webpush',
      userId: sub.userId,
      userName: owner?.name || sub.userId,
      userRole: owner?.role || 'unknown',
      deviceLabel: sub.deviceLabel || 'Browser Push Device',
      targetPreview: masked.preview,
      endpointHost: masked.host,
      hasEncryptionKeys: Boolean(sub.keys?.p256dh && sub.keys?.auth),
      createdAt: sub.createdAt,
      lastDeliveredAt: sub.lastDeliveredAt,
    };
  });

  const fcmDevices: PushRegisteredDevice[] = db.fcmTokens.map((rec) => {
    const owner = userById.get(rec.userId);
    return {
      id: rec.id,
      channel: 'fcm',
      userId: rec.userId,
      userName: owner?.name || rec.userId,
      userRole: owner?.role || 'unknown',
      deviceLabel: rec.deviceLabel || 'Android Native APK (FCM)',
      targetPreview: maskFcmToken(rec.token),
      createdAt: rec.createdAt,
      lastDeliveredAt: rec.lastDeliveredAt,
    };
  });

  const devices = [...fcmDevices, ...webDevices].sort((a, b) =>
    (b.lastDeliveredAt || b.createdAt).localeCompare(a.lastDeliveredAt || a.createdAt),
  );

  const webCountByUser = new Map<string, number>();
  const fcmCountByUser = new Map<string, number>();
  for (const s of db.pushSubscriptions) {
    webCountByUser.set(s.userId, (webCountByUser.get(s.userId) || 0) + 1);
  }
  for (const t of db.fcmTokens) {
    fcmCountByUser.set(t.userId, (fcmCountByUser.get(t.userId) || 0) + 1);
  }

  const targetUsers = db.users
    .map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      growLifeUserId: u.growLifeUserId,
      webPushCount: webCountByUser.get(u.id) || 0,
      fcmCount: fcmCountByUser.get(u.id) || 0,
    }))
    .sort(
      (a, b) =>
        b.webPushCount + b.fcmCount - (a.webPushCount + a.fcmCount) ||
        a.name.localeCompare(b.name),
    );

  const logs = getPushDeliveryLogs();

  return {
    generatedAt: new Date().toISOString(),
    vapid: {
      ...vapid,
      activeSubscriptions: db.pushSubscriptions.length,
    },
    fcm: {
      configured: fcmInfo.configured,
      projectId: fcmInfo.projectId,
      clientEmailMasked: maskEmailAddress(fcmInfo.clientEmail),
      tokenCached: fcmInfo.tokenCached,
      tokenExpiresAt: fcmInfo.tokenExpiresAt,
      googleServicesJsonPresent: fcmInfo.googleServicesJsonPresent,
      googleServicesPackageMatch: fcmInfo.googleServicesPackageMatch,
      expectedPackage: fcmInfo.expectedPackage,
      activeTokens: db.fcmTokens.length,
      missingRequirements: fcmInfo.missingRequirements,
    },
    summary: summarizePushDeliveryLogs(logs),
    devices,
    targetUsers,
    logs,
  };
}

export function registerPushDiagnosticsRoutes(
  app: express.Express,
  requireAdminPermission: (
    ...requiredAny: AdminPermissionKey[]
  ) => (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => void,
): void {
  app.get(
    '/api/admin/push-diagnostics',
    requireAuth,
    requireAdminPermission('readiness', 'overview'),
    (_req: AuthenticatedRequest, res) => {
      res.json(buildDiagnosticsSnapshot());
    },
  );

  app.post(
    '/api/admin/push-diagnostics/verify-fcm-auth',
    requireAuth,
    requireAdminPermission('readiness'),
    async (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const result = await verifyFcmOAuthHandshake();
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'PUSH_DIAGNOSTIC_FCM_AUTH',
        targetId: result.projectId || 'fcm',
        outcome: result.ok ? 'allowed' : 'denied',
        detail: result.message,
      });
      res.json(result);
    },
  );

  app.post(
    '/api/admin/push-diagnostics/test',
    requireAuth,
    requireAdminPermission('readiness'),
    async (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const rawChannel = typeof req.body?.channel === 'string' ? req.body.channel.trim() : 'both';
      if (!ALLOWED_CHANNELS.has(rawChannel as PushTargetChannel)) {
        res.status(400).json({ error: 'Channel must be "both", "webpush", or "fcm".' });
        return;
      }
      const channel = rawChannel as PushTargetChannel;

      const rawCategory =
        typeof req.body?.category === 'string' ? req.body.category.trim() : 'reminder';
      if (!ALLOWED_CATEGORIES.has(rawCategory as AppNotification['category'])) {
        res.status(400).json({ error: 'Unsupported notification category.' });
        return;
      }
      const category = rawCategory as AppNotification['category'];

      const title = sanitizeText(req.body?.title, 80);
      const body = sanitizeText(req.body?.body, 220);
      if (!title || !body) {
        res.status(400).json({ error: 'Both notification title and message body are required.' });
        return;
      }

      const dryRun = Boolean(req.body?.dryRun);
      const requestedUserId =
        typeof req.body?.targetUserId === 'string' ? sanitizeText(req.body.targetUserId, 80) : '';
      const deviceId =
        typeof req.body?.deviceId === 'string' ? sanitizeText(req.body.deviceId, 80) : '';

      const targetUser =
        (requestedUserId ? db.users.find((u) => u.id === requestedUserId) : null) || adminUser;
      if (requestedUserId && !db.users.some((u) => u.id === requestedUserId)) {
        res.status(404).json({ error: 'Selected target user was not found.' });
        return;
      }

      const notifId = `diag-${crypto.randomUUID().slice(0, 8)}`;
      const mockNotif: AppNotification = {
        id: notifId,
        userId: targetUser.id,
        category,
        title,
        body,
        createdAt: new Date().toISOString(),
        read: false,
      };

      const wantWeb = channel === 'both' || channel === 'webpush';
      const wantFcm = channel === 'both' || channel === 'fcm';

      const payloadPreviews: PushDiagnosticTestResponse['payloadPreviews'] = {};
      if (wantWeb) {
        const built = buildWebPushPayload(mockNotif);
        payloadPreviews.webpush = {
          json: built.json,
          bytes: built.bytes,
          maxBytes: WEB_PUSH_MAX_PAYLOAD_BYTES,
          urgency: built.urgency,
          deepLink: built.deepLink,
        };
      }
      if (wantFcm) {
        const built = buildFcmPayloadPreview(mockNotif);
        payloadPreviews.fcm = {
          json: built.json,
          bytes: built.bytes,
          maxBytes: FCM_MAX_PAYLOAD_BYTES,
          priority: built.priority,
          channelId: built.channelId,
          deepLink: built.deepLink,
        };
      }

      const results: PushDeliveryLogEntry[] = [];
      let warning: string | undefined;

      if (dryRun) {
        if (wantWeb && payloadPreviews.webpush) {
          results.push(
            recordPushDeliveryLog({
              source: 'dry_run',
              channel: 'webpush',
              userId: targetUser.id,
              userName: targetUser.name,
              userRole: targetUser.role,
              deviceLabel: 'Payload Dry-Run Preview',
              targetPreview: `${payloadPreviews.webpush.deepLink} (${payloadPreviews.webpush.urgency})`,
              category,
              title,
              payloadBytes: payloadPreviews.webpush.bytes,
              httpStatus: null,
              latencyMs: 1,
              outcome: 'dry_run',
            }),
          );
        }
        if (wantFcm && payloadPreviews.fcm) {
          results.push(
            recordPushDeliveryLog({
              source: 'dry_run',
              channel: 'fcm',
              userId: targetUser.id,
              userName: targetUser.name,
              userRole: targetUser.role,
              deviceLabel: 'Payload Dry-Run Preview',
              targetPreview: `${payloadPreviews.fcm.channelId} (${payloadPreviews.fcm.priority})`,
              category,
              title,
              payloadBytes: payloadPreviews.fcm.bytes,
              httpStatus: null,
              latencyMs: 1,
              outcome: 'dry_run',
            }),
          );
        }
      } else {
        let userSubs = wantWeb
          ? db.pushSubscriptions.filter((s) => s.userId === targetUser.id)
          : [];
        let userFcm = wantFcm ? db.fcmTokens.filter((t) => t.userId === targetUser.id) : [];

        if (deviceId) {
          userSubs = userSubs.filter((s) => s.id === deviceId);
          userFcm = userFcm.filter((t) => t.id === deviceId);
        }

        let dbDirty = false;

        if (wantWeb && userSubs.length > 0) {
          const webResult = await sendWebPushNotificationDetailed(userSubs, mockNotif);
          for (const dr of webResult.deviceResults) {
            const masked = maskPushEndpoint(dr.subscription.endpoint);
            results.push(
              recordPushDeliveryLog({
                source: 'diagnostic',
                channel: 'webpush',
                userId: targetUser.id,
                userName: targetUser.name,
                userRole: targetUser.role,
                deviceId: dr.subscription.id,
                deviceLabel: dr.subscription.deviceLabel || 'Browser Push Device',
                targetPreview: masked.preview,
                category,
                title,
                payloadBytes: dr.payloadBytes,
                httpStatus: dr.httpStatus,
                latencyMs: dr.latencyMs,
                outcome: dr.ok ? 'delivered' : dr.expired ? 'expired' : 'failed',
                errorCode: dr.errorCode,
                errorMessage: dr.errorMessage,
              }),
            );
          }
          if (webResult.expiredIds.length > 0) {
            const expiredSet = new Set(webResult.expiredIds);
            db.pushSubscriptions = db.pushSubscriptions.filter((s) => !expiredSet.has(s.id));
            dbDirty = true;
          }
          if (webResult.sentCount > 0) dbDirty = true;
        }

        if (wantFcm && userFcm.length > 0) {
          const fcmResult = await sendFcmPushNotificationDetailed(userFcm, mockNotif);
          for (const dr of fcmResult.deviceResults) {
            results.push(
              recordPushDeliveryLog({
                source: 'diagnostic',
                channel: 'fcm',
                userId: targetUser.id,
                userName: targetUser.name,
                userRole: targetUser.role,
                deviceId: dr.record.id,
                deviceLabel: dr.record.deviceLabel || 'Android Native APK',
                targetPreview: maskFcmToken(dr.record.token),
                category,
                title,
                payloadBytes: dr.payloadBytes,
                httpStatus: dr.httpStatus,
                latencyMs: dr.latencyMs,
                outcome: dr.ok ? 'delivered' : dr.expired ? 'expired' : 'failed',
                errorCode: dr.errorCode,
                errorMessage: dr.errorMessage,
              }),
            );
          }
          if (fcmResult.expiredIds.length > 0) {
            const expiredSet = new Set(fcmResult.expiredIds);
            db.fcmTokens = db.fcmTokens.filter((t) => !expiredSet.has(t.id));
            dbDirty = true;
          }
          if (fcmResult.sentCount > 0) dbDirty = true;
        }

        if (dbDirty) {
          saveDatabase();
        }

        if (results.length === 0) {
          warning = deviceId
            ? 'Selected device token was not found for this user or channel.'
            : `No active ${channel === 'both' ? 'Web Push or FCM' : channel.toUpperCase()} devices registered for ${targetUser.name}. Enable notifications on a device or use Dry-Run Preview.`;
        }
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: dryRun ? 'PUSH_DIAGNOSTIC_DRY_RUN' : 'PUSH_DIAGNOSTIC_SEND',
        targetId: targetUser.id,
        outcome: 'allowed',
        detail: `${dryRun ? 'Previewed' : 'Tested'} ${channel.toUpperCase()} payload (${category}) for ${targetUser.name} — ${results.length} result(s).`,
      });

      const delivered = results.filter((r) => r.outcome === 'delivered').length;
      const failed = results.filter((r) => r.outcome === 'failed').length;
      const expiredPruned = results.filter((r) => r.outcome === 'expired').length;
      const dryRunCount = results.filter((r) => r.outcome === 'dry_run').length;

      const response: PushDiagnosticTestResponse = {
        ok: dryRun || failed === 0,
        dryRun,
        notificationId: notifId,
        channel,
        targetUserName: targetUser.name,
        summary: {
          attempted: results.length,
          delivered,
          failed,
          expiredPruned,
          dryRunCount,
        },
        payloadPreviews,
        results,
        warning,
      };
      res.json(response);
    },
  );

  app.delete(
    '/api/admin/push-diagnostics/device/:channel/:deviceId',
    requireAuth,
    requireAdminPermission('readiness'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const channel = sanitizeText(req.params.channel, 16);
      const deviceId = sanitizeText(req.params.deviceId, 80);

      if (channel !== 'webpush' && channel !== 'fcm') {
        res.status(400).json({ error: 'Channel must be "webpush" or "fcm".' });
        return;
      }

      let removed = false;
      if (channel === 'webpush') {
        const before = db.pushSubscriptions.length;
        db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.id !== deviceId);
        removed = db.pushSubscriptions.length < before;
      } else {
        const before = db.fcmTokens.length;
        db.fcmTokens = db.fcmTokens.filter((t) => t.id !== deviceId);
        removed = db.fcmTokens.length < before;
      }

      if (!removed) {
        res.status(404).json({ error: 'Registered push device not found.' });
        return;
      }

      saveDatabase();
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'PUSH_DEVICE_PRUNED',
        targetId: deviceId,
        outcome: 'allowed',
        detail: `Pruned ${channel.toUpperCase()} device ${deviceId}.`,
      });
      res.json({ ok: true, snapshot: buildDiagnosticsSnapshot() });
    },
  );

  app.delete(
    '/api/admin/push-diagnostics/logs',
    requireAuth,
    requireAdminPermission('readiness'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const cleared = clearPushDeliveryLogs();
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'PUSH_DIAGNOSTIC_LOGS_CLEARED',
        targetId: 'push-logs',
        outcome: 'allowed',
        detail: `Cleared ${cleared} push delivery diagnostic log entry(ies).`,
      });
      res.json({ ok: true, cleared, snapshot: buildDiagnosticsSnapshot() });
    },
  );
}
