import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';

import type {
  AdminAccessPresetId,
  AdminGrowthOverviewPayload,
  AdminLaunchReadiness,
  AdminOverviewPayload,
  AdminPermissionKey,
  AdminReadinessCheckItem,
  AdminSanitizedUser,
  ClinicianDutyStatus,
  PortalFeatureKey,
  ReferralBurstAlert,
  SupportTicketStatus,
  UserProfile,
  UserRole,
  VerificationStatus,
  VisitStatus,
} from '../../src/types/grow-life.ts';
import {
  ADMIN_ACCESS_PRESETS,
  canAccessAdminConsole,
  getPresetLabel,
  getUserEffectiveAdminPermissions,
  hasAdminPermission,
  isStaffRestrictedFrom,
  normalizeDelegablePermissions,
  normalizeStaffRestrictions,
  resolvePresetIdFromPermissions,
} from '../../src/utils/adminPermissions.ts';
import { getFcmPushConfigStatus } from '../fcmPush.ts';
import { getPublicVapidConfig } from '../webPush.ts';
import { getPaymentGatewayCapabilities } from '../paymentGateway.ts';
import { registerAutomationEngineRoutes } from './automationEngineRoutes.ts';
import { registerFraudRiskRoutes } from './fraudRiskRoutes.ts';
import { registerOperationalIntelligenceRoutes } from './operationalIntelligenceRoutes.ts';
import { registerPushDiagnosticsRoutes } from './pushDiagnosticsRoutes.ts';
import { registerRevenueIntegrityRoutes } from './revenueIntegrityRoutes.ts';
import { getSmsGatewayStatus } from '../smsGateway.ts';
import { deleteStoredVideoAssetIfUnused, getVideoCdnStatus } from '../videoStorageCdn.ts';
import {
  applyFacilityOverridesToCatalog,
  applyServiceOverridesToCatalog,
  CARE_FACILITIES_CATALOG,
  db,
  DEFAULT_PORTAL_CONFIG,
  getActivePortalConfig,
  saveDatabase,
  SERVICES_CATALOG,
} from '../store.ts';
import {
  appendAuditLog,
  createNotification,
  enrichStaffWithFlow,
  recordWalletTx,
  requireAuth,
  sanitizeText,
  SERVICE_DEBIT_INR,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';

function requireAdmin(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction,
): void {
  const user = req.authUser;
  if (!user || user.role !== 'admin') {
    res.status(403).json({ error: 'Full Verification Admin access is required for this action.' });
    return;
  }
  next();
}

function requireAnyAdminConsoleAccess(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction,
): void {
  const user = req.authUser;
  if (!user || !canAccessAdminConsole(user)) {
    res.status(403).json({ error: 'Admin or delegated staff access is required for the Admin Console.' });
    return;
  }
  next();
}

function requireAdminPermission(...requiredAny: AdminPermissionKey[]) {
  return (
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction,
  ): void => {
    const user = req.authUser;
    const allowed =
      Boolean(user) &&
      (user!.role === 'admin' || requiredAny.some((perm) => hasAdminPermission(user, perm)));
    if (!allowed) {
      if (user) {
        appendAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'ACCESS_DENIED',
          targetId: req.originalUrl.slice(0, 100),
          outcome: 'denied',
          detail: `Denied access to ${req.method} ${req.path} (requires ${requiredAny.join(' or ')}).`,
        });
      }
      res.status(403).json({
        error: `This action requires Admin permission: ${requiredAny.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

function toSanitizedAdminUser(user: UserProfile): AdminSanitizedUser {
  const perms =
    user.role === 'staff' && Array.isArray(user.adminPermissions)
      ? normalizeDelegablePermissions(user.adminPermissions)
      : undefined;
  const restrictions =
    user.role === 'staff' && Array.isArray(user.staffRestrictions)
      ? normalizeStaffRestrictions(user.staffRestrictions)
      : undefined;
  return {
    id: user.id,
    growLifeUserId: user.growLifeUserId,
    phone: user.phone,
    name: user.name,
    role: user.role,
    address: user.address,
    staffId: user.staffId,
    specialty: user.specialty,
    registrationNumber: user.registrationNumber,
    walletBalanceInr: Number((user.walletBalanceInr ?? 0).toFixed(2)),
    walletLocked: Boolean(user.walletLocked),
    conductStrikes: user.conductStrikes ?? 0,
    familyMembersCount: user.familyMembers?.length ?? 0,
    adminPermissions: perms && perms.length > 0 ? perms : undefined,
    adminAccessPreset: perms && perms.length > 0 ? user.adminAccessPreset || resolvePresetIdFromPermissions(perms) : undefined,
    adminAccessGrantedBy: perms && perms.length > 0 ? user.adminAccessGrantedBy : undefined,
    adminAccessUpdatedAt: perms && perms.length > 0 ? user.adminAccessUpdatedAt : undefined,
    staffRestrictions: restrictions && restrictions.length > 0 ? restrictions : undefined,
    subscription: user.subscription,
  };
}

function buildLiveLaunchReadiness(): AdminLaunchReadiness {
  const sms = getSmsGatewayStatus();
  const payments = getPaymentGatewayCapabilities();

  const hipaaKeyOk =
    Boolean(process.env.HIPAA_ENCRYPTION_KEY) &&
    process.env.HIPAA_ENCRYPTION_KEY!.trim().length >= 16;

  const mapsKeyOk = Boolean(
    (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim(),
  );

  const vapidOk = getPublicVapidConfig().configuredFromEnv;

  const rawFingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
    .split(',')
    .map((fp) => fp.trim().toUpperCase())
    .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));
  const assetLinksOk = rawFingerprints.length > 0;

  const envKeystorePath = (process.env.GROWLIFE_KEYSTORE_PATH || '').trim();
  const envKeystorePass = (process.env.GROWLIFE_KEYSTORE_PASSWORD || '').trim();
  const envKeystoreOk = Boolean(
    envKeystorePath &&
      fs.existsSync(path.resolve(envKeystorePath)) &&
      envKeystorePass,
  );
  let propsKeystoreOk = false;
  const keystorePropsPath = path.resolve('android/keystore.properties');
  if (!envKeystoreOk && fs.existsSync(keystorePropsPath)) {
    const propsMap = new Map<string, string>();
    for (const rawLine of fs.readFileSync(keystorePropsPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith('!')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      propsMap.set(line.slice(0, eqIdx).trim(), line.slice(eqIdx + 1).trim());
    }
    const storeFile = propsMap.get('storeFile') || '';
    const storePass = propsMap.get('storePassword') || '';
    const keyAlias = propsMap.get('keyAlias') || '';
    const keyPass = propsMap.get('keyPassword') || '';
    propsKeystoreOk = Boolean(
      storeFile &&
        !storeFile.includes('REPLACE_WITH_') &&
        fs.existsSync(path.resolve('android', storeFile)) &&
        storePass &&
        !storePass.includes('REPLACE_WITH_') &&
        keyAlias &&
        !keyAlias.includes('REPLACE_WITH_') &&
        (!keyPass ? true : !keyPass.includes('REPLACE_WITH_')),
    );
  }
  const envKeyPass = (process.env.GROWLIFE_KEY_PASSWORD || '').trim();
  const keystoreOk = (envKeystoreOk && Boolean(envKeyPass || envKeystorePass)) || propsKeystoreOk;

  const appUrl = (process.env.APP_URL || '').trim();
  const appUrlOk = Boolean(appUrl && appUrl !== 'MY_APP_URL' && appUrl.startsWith('https://'));

  const checks: AdminReadinessCheckItem[] = [
    {
      id: 'sms_otp',
      label: 'Live SMS OTP Gateway & Sandbox Preview Off',
      category: 'messaging',
      status: sms.provider !== 'sandbox' && !sms.sandboxPreviewAllowed ? 'ready' : 'action_required',
      currentMode: `${sms.provider.toUpperCase()} · preview=${sms.sandboxPreviewAllowed ? 'ON' : 'OFF'}`,
      detail:
        sms.provider === 'sandbox' || sms.sandboxPreviewAllowed
          ? 'Configure Twilio or MSG91 keys and set OTP_ALLOW_SANDBOX_PREVIEW=false before public launch.'
          : 'Live carrier SMS OTP delivery active with sandbox code preview disabled.',
    },
    {
      id: 'payments_gateway',
      label: 'Live Payment Gateway (Razorpay / Cashfree)',
      category: 'payments',
      status: payments.provider !== 'sandbox' ? 'ready' : 'action_required',
      currentMode: payments.provider.toUpperCase(),
      detail:
        payments.provider === 'sandbox'
          ? 'Currently using Sandbox Checkout. Add live Razorpay or Cashfree keys & webhook secret before charging public users.'
          : `Live ${payments.provider} checkout & webhook verification enabled.`,
    },
    {
      id: 'hipaa_key',
      label: 'HIPAA Vault Master Key (AES-256-GCM)',
      category: 'security',
      status: hipaaKeyOk ? 'ready' : 'action_required',
      currentMode: hipaaKeyOk ? 'Configured' : 'Process Fallback Key',
      detail: hipaaKeyOk
        ? 'Persistent HIPAA_ENCRYPTION_KEY environment secret is set.'
        : 'Set a fixed 32+ char HIPAA_ENCRYPTION_KEY so encrypted medical records survive server restarts.',
    },
    {
      id: 'persistent_database',
      label: 'Managed Database Persistence',
      category: 'infrastructure',
      status: 'action_required',
      currentMode: 'Local JSON File Store (server/store.ts)',
      detail:
        'Single-file JSON storage works cleanly for beta/testing, but must be migrated to managed Cloud SQL / Postgres or Firestore for multi-user public scale.',
    },
    {
      id: 'android_signing',
      label: 'Android Release Keystore & AssetLinks SHA-256',
      category: 'android',
      status: assetLinksOk && keystoreOk ? 'ready' : 'action_required',
      currentMode:
        assetLinksOk && keystoreOk
          ? `Signed + ${rawFingerprints.length} SHA-256 fingerprint(s)`
          : keystoreOk
            ? 'Keystore Ready (SHA-256 pending)'
            : assetLinksOk
              ? `${rawFingerprints.length} SHA-256 set (keystore pending)`
              : 'R8 minifyEnabled ON · Keystore & SHA-256 pending',
      detail: (() => {
        const missing: string[] = [];
        if (!keystoreOk) {
          missing.push('android/keystore.properties (or GROWLIFE_KEYSTORE_PATH + GROWLIFE_KEYSTORE_PASSWORD)');
        }
        if (!assetLinksOk) {
          missing.push('ANDROID_SHA256_FINGERPRINTS (then run npm run android:configure)');
        }
        return missing.length === 0
          ? 'R8 minification, release upload keystore, and Digital Asset Links SHA-256 fingerprint are configured.'
          : `R8 minifyEnabled and shrinkResources are active. Configure ${missing.join(' and ')} — verify with npm run android:check.`;
      })(),
    },
    {
      id: 'web_push_fcm',
      label: 'Background Push Keys (VAPID & Native Android FCM)',
      category: 'messaging',
      status: (() => {
        const fcm = getFcmPushConfigStatus();
        return vapidOk && fcm.fcmConfigured && fcm.googleServicesJsonPresent && fcm.googleServicesPackageMatch
          ? 'ready'
          : 'action_required';
      })(),
      currentMode: (() => {
        const fcm = getFcmPushConfigStatus();
        if (vapidOk && fcm.fcmConfigured && fcm.googleServicesJsonPresent) {
          return 'VAPID + FCM HTTP v1 Active';
        }
        if (vapidOk) return 'VAPID Only (FCM / google-services.json pending)';
        if (fcm.fcmConfigured && fcm.googleServicesJsonPresent) return 'FCM Ready (VAPID pending)';
        return 'Unconfigured';
      })(),
      detail: (() => {
        const fcm = getFcmPushConfigStatus();
        const missing: string[] = [];
        if (!vapidOk) missing.push('VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY');
        if (!fcm.googleServicesJsonPresent) missing.push('android/app/google-services.json');
        else if (!fcm.googleServicesPackageMatch) missing.push('matching health.growlife.app package in google-services.json');
        if (!fcm.fcmConfigured) missing.push('FCM_SERVICE_ACCOUNT_JSON (or FCM_PROJECT_ID + FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY)');
        return missing.length === 0
          ? 'VAPID Web Push and Firebase Cloud Messaging HTTP v1 + google-services.json are configured for native APK & PWA lock-screen alerts.'
          : `Configure ${missing.join(', ')} for background lock-screen alerts across Web PWA and closed Android APK.`;
      })(),
    },
    {
      id: 'maps_key',
      label: 'Google Maps Live Tracking API Key',
      category: 'infrastructure',
      status: mapsKeyOk ? 'ready' : 'action_required',
      currentMode: mapsKeyOk ? 'API Key Set' : 'Leaflet/Vector Fallback Mode',
      detail: mapsKeyOk
        ? 'VITE_GOOGLE_MAPS_API_KEY configured.'
        : 'Set VITE_GOOGLE_MAPS_API_KEY with domain/app restrictions for live Google Maps road routing.',
    },
    {
      id: 'app_url',
      label: 'Production HTTPS Domain (APP_URL)',
      category: 'infrastructure',
      status: appUrlOk ? 'ready' : 'action_required',
      currentMode: appUrl || 'Not set',
      detail: appUrlOk
        ? `Production HTTPS origin configured (${appUrl}).`
        : 'Configure a permanent custom HTTPS APP_URL domain so the Capacitor APK & TWA connect reliably.',
    },
    (() => {
      const cdn = getVideoCdnStatus();
      return {
        id: 'video_cdn',
        label: 'Video Hosting & Global CDN Streaming (Reels)',
        category: 'infrastructure',
        status: cdn.cdnConfigured ? 'ready' : 'action_required',
        currentMode: cdn.providerLabel,
        detail: cdn.cdnConfigured
          ? `External CDN/Object Storage configured (max ${cdn.maxUploadMb} MB, HTTP 206 byte-range & CDN edge delivery active).`
          : `Running Managed Origin Video Vault (HTTP 206 byte-range streaming, max ${cdn.maxUploadMb} MB). Set Cloudflare Stream, S3/R2, or VIDEO_CDN_BASE_URL before scaling user-uploaded Reels.`,
      };
    })(),
  ];

  const readyCount = checks.filter((c) => c.status === 'ready').length;
  const totalChecks = checks.length;
  const isPublicLaunchReady = readyCount === totalChecks;

  return {
    readyCount,
    totalChecks,
    isPublicLaunchReady,
    verdictSummary: isPublicLaunchReady
      ? 'All production security, gateway, database, and Android signing checks are active.'
      : 'Strong clinical & feature prototype for closed beta/pilot testing, NOT yet ready for public Google Play rollout until sandbox gateways, single-file JSON persistence, and Android release signing/FCM are configured.',
    checks,
  };
}

function buildAdminOverview(viewer?: UserProfile): AdminOverviewPayload {
  const viewerIsFullAdmin = !viewer || viewer.role === 'admin';
  const viewerPermissions = viewer
    ? getUserEffectiveAdminPermissions(viewer)
    : getUserEffectiveAdminPermissions({ role: 'admin' });
  const can = (perm: AdminPermissionKey) =>
    viewerIsFullAdmin || viewerPermissions.includes(perm);

  const enrichedStaff = enrichStaffWithFlow(db.staff);
  const billingRestricted = viewer ? isStaffRestrictedFrom(viewer, 'view_billing') : false;
  const canSeeTreasury = can('treasury') && !billingRestricted;
  const canSeeUsers = can('users');
  const canSeeStaff = can('staff') || can('visits') || can('fleet');
  const canSeeVisits = can('visits') || can('fleet');
  const canSeeModeration = can('moderation');
  const canSeeReadiness = can('readiness');

  const totalWalletFloatInr =
    !billingRestricted && (canSeeTreasury || canSeeUsers)
      ? Number(
          (
            db.users.reduce((acc, u) => acc + (u.walletBalanceInr ?? 0), 0) +
            db.staff.reduce((acc, s) => acc + (s.walletBalanceInr ?? 0), 0)
          ).toFixed(2),
        )
      : 0;
  const grossVisitVolumeInr =
    !billingRestricted && (canSeeTreasury || canSeeVisits)
      ? Number(
          db.visits
            .filter((v) => v.status !== 'cancelled')
            .reduce((acc, v) => acc + (v.amountPaidInr ?? 0), 0)
            .toFixed(2),
        )
      : 0;

  return {
    generatedAt: new Date().toISOString(),
    viewerIsFullAdmin,
    viewerPermissions,
    viewerPreset:
      !viewerIsFullAdmin && viewer?.role === 'staff'
        ? viewer.adminAccessPreset || resolvePresetIdFromPermissions(viewerPermissions)
        : undefined,
    stats: {
      totalUsers: db.users.length,
      patientsCount: db.users.filter((u) => u.role === 'patient').length,
      staffAccountsCount: db.users.filter((u) => u.role === 'staff').length,
      adminsCount: db.users.filter((u) => u.role === 'admin').length,
      activeSubscribersCount: db.users.filter((u) => u.subscription?.status === 'active').length,
      totalStaffDirectory: db.staff.length,
      verifiedStaffCount: db.staff.filter((s) => s.verificationStatus === 'verified').length,
      pendingVerificationCount: db.staff.filter((s) => s.verificationStatus === 'pending').length,
      totalVisits: db.visits.length,
      activeVisitsCount: db.visits.filter(
        (v) => v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress',
      ).length,
      completedVisitsCount: db.visits.filter((v) => v.status === 'completed').length,
      cancelledVisitsCount: db.visits.filter((v) => v.status === 'cancelled').length,
      openSupportTicketsCount: db.supportTickets.filter((t) => t.status !== 'resolved').length,
      reviewReelsCount: db.reviewReels.length,
      socialPostsCount: db.socialPosts.length,
      pendingDeletionRequestsCount: db.deletionRequests.filter((d) => d.status !== 'completed').length,
      activeVideoConsultsCount: db.videoConsults.filter((v) => v.status === 'active').length,
      activeSponsorshipsCount: db.familySponsorships.filter((s) => s.status === 'active').length,
      medicationsCount: db.medications.filter((m) => m.active).length,
      wellnessGoalsCount: db.wellnessGoals.length,
      encryptedRecordsCount: db.records.length,
      totalWalletFloatInr,
      grossVisitVolumeInr,
    },
    users: canSeeUsers ? db.users.map(toSanitizedAdminUser) : [],
    staff: canSeeStaff ? enrichedStaff : [],
    visits: canSeeVisits
      ? [...db.visits].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      : [],
    supportTickets: canSeeModeration
      ? [...db.supportTickets].sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        )
      : [],
    reels: canSeeModeration
      ? [...db.reviewReels].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      : [],
    socialPosts: canSeeModeration
      ? [...db.socialPosts].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      : [],
    walletTransactions: canSeeTreasury ? db.walletTransactions.slice(0, 120) : [],
    auditLogs: viewerIsFullAdmin || canSeeReadiness ? db.auditLogs.slice(0, 120) : [],
    deletionRequests: viewerIsFullAdmin || canSeeReadiness
      ? [...db.deletionRequests].sort(
          (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime(),
        )
      : [],
    videoSessions: canSeeVisits
      ? [...db.videoConsults].sort(
          (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
        )
      : [],
    services: canSeeTreasury || canSeeReadiness ? SERVICES_CATALOG : [],
    facilitiesCatalog: viewerIsFullAdmin || canSeeReadiness ? CARE_FACILITIES_CATALOG : [],
    portalConfig: getActivePortalConfig(),
    sponsorships: canSeeTreasury
      ? [...db.familySponsorships].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      : [],
    launchReadiness: viewerIsFullAdmin || canSeeReadiness
      ? buildLiveLaunchReadiness()
      : {
          isPublicLaunchReady: false,
          readyCount: 0,
          totalChecks: 0,
          verdictSummary: 'Launch readiness checks are restricted to Full Admins.',
          checks: [],
        },
  };
}

export function registerAdminRoutes(
  app: express.Express,
  broadcastEvent: BroadcastFn,
): void {
  // Full or delegated-staff platform control snapshot (scoped strictly to caller permissions)
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireAnyAdminConsoleAccess,
    (req: AuthenticatedRequest, res) => {
      res.json(buildAdminOverview(req.authUser));
    },
  );

  // Admin full control over user role, Care Pass subscription, wallet lock, strikes & wallet credit/debit
  app.patch(
    '/api/admin/users/:userId',
    requireAuth,
    requireAdminPermission('users'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const targetUserId = sanitizeText(req.params.userId, 64);
      const target = db.users.find((u) => u.id === targetUserId);
      if (!target) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }

      const changes: string[] = [];

      if (typeof req.body?.role === 'string') {
        const nextRole = req.body.role as UserRole;
        if (!['patient', 'staff', 'admin'].includes(nextRole)) {
          res.status(400).json({ error: 'Role must be patient, staff, or admin.' });
          return;
        }
        // Only full Admins may promote or demote roles to/from Admin
        if (adminUser.role !== 'admin') {
          res.status(403).json({ error: 'Only a full Master Admin can change user roles.' });
          return;
        }
        if (target.id === adminUser.id && nextRole !== 'admin') {
          res.status(400).json({ error: 'Admin cannot demote their own currently signed-in account.' });
          return;
        }
        if (target.role !== nextRole) {
          changes.push(`role:${target.role}->${nextRole}`);
          target.role = nextRole;
          if (nextRole !== 'staff') {
            target.adminPermissions = undefined;
            target.adminAccessPreset = undefined;
            target.adminAccessGrantedBy = undefined;
            target.adminAccessUpdatedAt = undefined;
            target.staffRestrictions = undefined;
          }
        }
      }

      if (req.body?.subscriptionStatus === 'active' || req.body?.subscriptionStatus === 'inactive') {
        const nextSub = req.body.subscriptionStatus as 'active' | 'inactive';
        target.subscription.status = nextSub;
        target.subscription.renewsAt =
          nextSub === 'active'
            ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            : null;
        changes.push(`carePass:${nextSub}`);
      }

      if (typeof req.body?.walletLocked === 'boolean') {
        target.walletLocked = req.body.walletLocked;
        changes.push(`walletLocked:${target.walletLocked}`);
      }

      if (req.body?.conductStrikes !== undefined) {
        const nextStrikes = Math.max(0, Math.min(10, Math.round(Number(req.body.conductStrikes))));
        if (Number.isFinite(nextStrikes)) {
          target.conductStrikes = nextStrikes;
          if (target.staffId) {
            const linkedStaff = db.staff.find((s) => s.id === target.staffId);
            if (linkedStaff) linkedStaff.conductStrikes = nextStrikes;
          }
          changes.push(`strikes:${nextStrikes}`);
        }
      }

      if (req.body?.walletAdjustmentInr !== undefined && Number(req.body.walletAdjustmentInr) !== 0) {
        const delta = Number(Number(req.body.walletAdjustmentInr).toFixed(2));
        if (!Number.isFinite(delta) || Math.abs(delta) > 50000) {
          res.status(400).json({ error: 'Wallet adjustment must be between -₹50,000 and +₹50,000.' });
          return;
        }
        const reason = sanitizeText(req.body?.walletReason, 120) || 'Admin wallet adjustment';
        const nextBalance = Number(Math.max(0, (target.walletBalanceInr ?? 0) + delta).toFixed(2));
        target.walletBalanceInr = nextBalance;

        if (target.staffId) {
          const linkedStaff = db.staff.find((s) => s.id === target.staffId);
          if (linkedStaff) linkedStaff.walletBalanceInr = nextBalance;
        }

        recordWalletTx({
          userId: target.id,
          staffId: target.staffId,
          actorName: target.name,
          actorRole: target.role,
          type: delta >= 0 ? 'credit' : 'debit',
          amountInr: Math.abs(delta),
          category: delta >= 0 ? 'wallet_topup' : 'service_debit_patient',
          description: `[Admin Override · ${adminUser.name}] ${reason}`,
        });
        changes.push(`wallet:${delta >= 0 ? '+' : ''}₹${delta}`);
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'No valid user updates supplied.' });
        return;
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_USER_UPDATED',
        targetId: target.id,
        outcome: 'allowed',
        detail: `Admin updated ${target.name} (${target.growLifeUserId || target.phone}): ${changes.join(', ')}.`,
      });

      const notif = createNotification({
        userId: target.id,
        title: 'Account Updated by Grow-Life Admin',
        body: `Changes applied: ${changes.join(', ')}.`,
        category: 'verification',
      });
      broadcastEvent({ type: 'notification:reminder', payload: notif }, [target.id]);

      saveDatabase();
      res.json({
        user: toSanitizedAdminUser(target),
        overview: buildAdminOverview(adminUser),
      });
    },
  );

  // Admin full clinician directory controls (verification, duty, fees, strikes)
  app.patch(
    '/api/admin/staff/:staffId',
    requireAuth,
    requireAdminPermission('staff'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const staffId = sanitizeText(req.params.staffId, 64);
      const staff = db.staff.find((s) => s.id === staffId);
      if (!staff) {
        res.status(404).json({ error: 'Clinician profile not found.' });
        return;
      }

      const changes: string[] = [];
      const nowIso = new Date().toISOString();

      if (typeof req.body?.verificationStatus === 'string') {
        const status = req.body.verificationStatus as VerificationStatus;
        if (!['verified', 'pending', 'rejected'].includes(status)) {
          res.status(400).json({ error: 'Invalid verification status.' });
          return;
        }
        staff.verificationStatus = status;
        staff.verifiedAt = status === 'verified' ? nowIso : null;
        if (staff.documents) {
          staff.documents = staff.documents.map((doc) => ({
            ...doc,
            status,
            reviewerNotes:
              sanitizeText(req.body?.notes, 180) ||
              (status === 'verified' ? 'Verified via Admin Control Center' : doc.reviewerNotes),
          }));
        }
        changes.push(`verification:${status}`);
        broadcastEvent({
          type: 'staff:verified',
          payload: { staffId: staff.id, verificationStatus: status, verifiedAt: staff.verifiedAt },
        });
      }

      if (typeof req.body?.dutyStatus === 'string') {
        const duty = req.body.dutyStatus as ClinicianDutyStatus;
        if (!['on_duty', 'on_break', 'offline'].includes(duty)) {
          res.status(400).json({ error: 'Invalid duty status.' });
          return;
        }
        staff.dutyStatus = duty;
        staff.dutyUpdatedAt = nowIso;
        staff.presentAvailabilityLabel =
          duty === 'on_duty'
            ? 'On Duty · Accepting Visits'
            : duty === 'on_break'
              ? 'Short Break · Back Soon'
              : 'Offline · Schedule Only';
        changes.push(`duty:${duty}`);
        broadcastEvent({
          type: 'staff:duty_updated',
          payload: {
            staffId: staff.id,
            dutyStatus: duty,
            dutyUpdatedAt: nowIso,
            presentAvailabilityLabel: staff.presentAvailabilityLabel,
          },
        });
      }

      if (req.body?.homeVisitFeeInr !== undefined) {
        const fee = Math.round(Number(req.body.homeVisitFeeInr));
        if (!Number.isFinite(fee) || fee < 199 || fee > 15000) {
          res.status(400).json({ error: 'Home visit fee must be between ₹199 and ₹15,000.' });
          return;
        }
        staff.homeVisitFeeInr = fee;
        changes.push(`homeFee:₹${fee}`);
      }

      if (req.body?.videoRatePerMinInr !== undefined) {
        const rate = Math.round(Number(req.body.videoRatePerMinInr));
        if (!Number.isFinite(rate) || rate < 10 || rate > 1000) {
          res.status(400).json({ error: 'Video consult rate must be between ₹10 and ₹1,000/min.' });
          return;
        }
        staff.videoRatePerMinInr = rate;
        changes.push(`videoRate:₹${rate}/min`);
      }

      if (req.body?.conductStrikes !== undefined) {
        const strikes = Math.max(0, Math.min(10, Math.round(Number(req.body.conductStrikes))));
        if (Number.isFinite(strikes)) {
          staff.conductStrikes = strikes;
          staff.conductVerified = strikes === 0;
          const linkedUser = db.users.find((u) => u.staffId === staff.id);
          if (linkedUser) linkedUser.conductStrikes = strikes;
          changes.push(`strikes:${strikes}`);
        }
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'No valid clinician fields supplied.' });
        return;
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_STAFF_UPDATED',
        targetId: staff.id,
        outcome: 'allowed',
        detail: `Admin updated ${staff.name}: ${changes.join(', ')}.`,
      });

      const linkedStaffUser = db.users.find((u) => u.staffId === staff.id);
      if (linkedStaffUser) {
        const notif = createNotification({
          userId: linkedStaffUser.id,
          staffId: staff.id,
          title: 'Clinician Profile Updated by Admin',
          body: `Admin applied update: ${changes.join(', ')}.`,
          category: 'verification',
        });
        broadcastEvent({ type: 'notification:reminder', payload: notif }, [linkedStaffUser.id]);
      }

      saveDatabase();
      res.json({
        staff: enrichStaffWithFlow(db.staff).find((s) => s.id === staff.id),
        overview: buildAdminOverview(adminUser),
      });
    },
  );

  // Admin full booking / dispatch override (status & clinician reassignment)
  app.patch(
    '/api/admin/visits/:visitId',
    requireAuth,
    requireAdminPermission('visits', 'fleet'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      if (adminUser.role === 'staff' && isStaffRestrictedFrom(adminUser, 'modify_visit_schedules')) {
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'ACCESS_DENIED',
          targetId: sanitizeText(req.params.visitId, 64),
          outcome: 'denied',
          detail: 'Blocked visit schedule override due to modify_visit_schedules restriction.',
        });
        res.status(403).json({
          error: 'Modifying visit schedules is restricted for this staff account by Master Admin.',
          code: 'STAFF_RESTRICTION_DENIED',
        });
        return;
      }
      const visitId = sanitizeText(req.params.visitId, 64);
      const visit = db.visits.find((v) => v.id === visitId);
      if (!visit) {
        res.status(404).json({ error: 'Visit record not found.' });
        return;
      }

      const changes: string[] = [];
      const nowIso = new Date().toISOString();

      if (typeof req.body?.status === 'string') {
        const nextStatus = req.body.status as VisitStatus;
        if (!['scheduled', 'en_route', 'in_progress', 'completed', 'cancelled'].includes(nextStatus)) {
          res.status(400).json({ error: 'Invalid visit status.' });
          return;
        }
        visit.status = nextStatus;
        if (nextStatus === 'completed') {
          visit.fulfillmentStatus = 'delivered';
          if (visit.settlement) {
            visit.settlement.settlementStatus = 'settled';
            visit.settlement.settledAt = visit.settlement.settledAt || nowIso;
          }
        } else if (nextStatus === 'cancelled' && visit.settlement) {
          visit.settlement.settlementStatus = 'refunded';
        }
        changes.push(`status:${nextStatus}`);
      }

      if (typeof req.body?.staffId === 'string' && req.body.staffId.trim() && req.body.staffId !== visit.staffId) {
        const nextStaff = db.staff.find((s) => s.id === sanitizeText(req.body.staffId, 64));
        if (!nextStaff) {
          res.status(404).json({ error: 'Replacement clinician not found.' });
          return;
        }
        const prevName = visit.staffName;
        visit.reassignmentHistory ??= [];
        visit.reassignmentHistory.push({
          fromStaffId: visit.staffId,
          fromStaffName: visit.staffName,
          toStaffId: nextStaff.id,
          toStaffName: nextStaff.name,
          reason: sanitizeText(req.body?.reason, 120) || 'Admin dispatch reassignment',
          at: nowIso,
        });
        visit.staffId = nextStaff.id;
        visit.staffName = nextStaff.name;
        visit.staffRole = nextStaff.roleTitle;
        visit.staffGrowLifeUserId = nextStaff.growLifeUserId;
        visit.dispatchDecision = 'reassigned';
        changes.push(`reassigned:${prevName}->${nextStaff.name}`);
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'No valid visit override fields supplied.' });
        return;
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_VISIT_OVERRIDE',
        targetId: visit.id,
        outcome: 'allowed',
        detail: `Admin modified visit ${visit.id} (${visit.patientName}): ${changes.join(', ')}.`,
      });

      const targetIds = [visit.patientId];
      const staffUser = db.users.find((u) => u.staffId === visit.staffId);
      if (staffUser) targetIds.push(staffUser.id);
      broadcastEvent({ type: 'visit:updated', payload: visit }, targetIds);

      saveDatabase();
      res.json({ visit, overview: buildAdminOverview(adminUser) });
    },
  );

  // Admin full control over any support ticket (status + admin response)
  app.patch(
    '/api/admin/support-tickets/:ticketId',
    requireAuth,
    requireAdminPermission('moderation'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const ticketId = sanitizeText(req.params.ticketId, 64);
      const ticket = db.supportTickets.find((t) => t.id === ticketId);
      if (!ticket) {
        res.status(404).json({ error: 'Support ticket not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const changes: string[] = [];

      if (typeof req.body?.status === 'string') {
        const status = req.body.status as SupportTicketStatus;
        if (!['assigned_to_human', 'in_progress', 'resolved'].includes(status)) {
          res.status(400).json({ error: 'Invalid ticket status.' });
          return;
        }
        ticket.status = status;
        changes.push(`status:${status}`);
      }

      const replyText = sanitizeText(req.body?.replyText, 500);
      if (replyText) {
        ticket.messages.push({
          id: `supmsg-${crypto.randomBytes(4).toString('hex')}`,
          senderId: adminUser.id,
          senderName: `${adminUser.name} (Admin Desk)`,
          senderRole: 'admin',
          text: replyText,
          createdAt: nowIso,
        });
        changes.push('adminReply');
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'Provide a new status or admin reply text.' });
        return;
      }

      ticket.updatedAt = nowIso;

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_SUPPORT_UPDATED',
        targetId: ticket.id,
        outcome: 'allowed',
        detail: `Admin updated support ticket "${ticket.subject}": ${changes.join(', ')}.`,
      });

      const notif = createNotification({
        userId: ticket.userId,
        title: `Support Ticket Updated · ${ticket.status.replace(/_/g, ' ')}`,
        body: replyText || `Your support request "${ticket.subject}" was updated by Admin Desk.`,
        category: 'support',
      });
      broadcastEvent({ type: 'notification:reminder', payload: notif }, [ticket.userId]);

      saveDatabase();
      res.json({ ticket, overview: buildAdminOverview(adminUser) });
    },
  );

  // Admin content moderation (delete inappropriate reel or social post)
  app.delete(
    '/api/admin/moderation/:kind/:itemId',
    requireAuth,
    requireAdminPermission('moderation'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const kind = sanitizeText(req.params.kind, 24);
      const itemId = sanitizeText(req.params.itemId, 64);

      if (kind === 'reel') {
        const idx = db.reviewReels.findIndex((r) => r.id === itemId);
        if (idx === -1) {
          res.status(404).json({ error: 'Review reel not found.' });
          return;
        }
        const [removed] = db.reviewReels.splice(idx, 1);
        deleteStoredVideoAssetIfUnused(removed.videoAssetId);
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: 'admin',
          action: 'ADMIN_CONTENT_MODERATED',
          targetId: itemId,
          outcome: 'allowed',
          detail: `Removed review reel "${removed.title}" by ${removed.patientName}.`,
        });
        saveDatabase();
        res.json({ removedId: itemId, overview: buildAdminOverview(adminUser) });
        return;
      }

      if (kind === 'social_post') {
        const idx = db.socialPosts.findIndex((p) => p.id === itemId);
        if (idx === -1) {
          res.status(404).json({ error: 'Community post not found.' });
          return;
        }
        const [removed] = db.socialPosts.splice(idx, 1);
        deleteStoredVideoAssetIfUnused(removed.videoAssetId);
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: 'admin',
          action: 'ADMIN_CONTENT_MODERATED',
          targetId: itemId,
          outcome: 'allowed',
          detail: `Removed community post "${removed.title}" by ${removed.authorName}.`,
        });
        saveDatabase();
        res.json({ removedId: itemId, overview: buildAdminOverview(adminUser) });
        return;
      }

      res.status(400).json({ error: 'Moderation kind must be reel or social_post.' });
    },
  );

  // Admin DPDP deletion request completion
  app.patch(
    '/api/admin/deletion-requests/:requestId',
    requireAuth,
    requireAdminPermission('readiness'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const requestId = sanitizeText(req.params.requestId, 64);
      const record = db.deletionRequests.find((d) => d.id === requestId);
      if (!record) {
        res.status(404).json({ error: 'Deletion request not found.' });
        return;
      }
      record.status = req.body?.status === 'received' ? 'received' : 'completed';
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_DELETION_UPDATED',
        targetId: record.id,
        outcome: 'allowed',
        detail: `Marked DPDP deletion request ${record.referenceId} (${record.contactIdentifier}) as ${record.status}.`,
      });
      saveDatabase();
      res.json({ deletionRequest: record, overview: buildAdminOverview(adminUser) });
    },
  );

  // Admin Service Catalog Pricing & Duration Override
  app.patch(
    '/api/admin/services/:serviceId',
    requireAuth,
    requireAdminPermission('treasury'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const serviceId = sanitizeText(req.params.serviceId, 64);
      const service = SERVICES_CATALOG.find((s) => s.id === serviceId);
      if (!service) {
        res.status(404).json({ error: 'Healthcare service not found.' });
        return;
      }

      const changes: string[] = [];
      db.serviceOverrides ??= {};
      const nextPatch = { ...(db.serviceOverrides[service.id] || {}) };

      if (typeof req.body?.standardPriceInr === 'number' && Number.isFinite(req.body.standardPriceInr)) {
        const val = Math.round(Math.max(99, Math.min(25000, req.body.standardPriceInr)));
        nextPatch.standardPriceInr = val;
        changes.push(`standardPriceInr:${val}`);
      }
      if (typeof req.body?.memberPriceInr === 'number' && Number.isFinite(req.body.memberPriceInr)) {
        const val = Math.round(Math.max(99, Math.min(25000, req.body.memberPriceInr)));
        nextPatch.memberPriceInr = val;
        changes.push(`memberPriceInr:${val}`);
      }
      if (typeof req.body?.durationMinutes === 'number' && Number.isFinite(req.body.durationMinutes)) {
        const val = Math.round(Math.max(10, Math.min(240, req.body.durationMinutes)));
        nextPatch.durationMinutes = val;
        changes.push(`durationMinutes:${val}`);
      }
      if (typeof req.body?.tagline === 'string') {
        const clean = sanitizeText(req.body.tagline, 240);
        if (clean) {
          nextPatch.tagline = clean;
          changes.push('taglineUpdated');
        }
      }
      if (adminUser.role === 'admin') {
        if (typeof req.body?.name === 'string') {
          const clean = sanitizeText(req.body.name, 90);
          if (clean) {
            nextPatch.name = clean;
            changes.push('nameUpdated');
          }
        }
        if (typeof req.body?.shortName === 'string') {
          const clean = sanitizeText(req.body.shortName, 40);
          if (clean) {
            nextPatch.shortName = clean;
            changes.push('shortNameUpdated');
          }
        }
        if (Array.isArray(req.body?.includes)) {
          const cleanLines = req.body.includes
            .map((item: unknown) => sanitizeText(typeof item === 'string' ? item : '', 140))
            .filter(Boolean)
            .slice(0, 8);
          if (cleanLines.length > 0) {
            nextPatch.includes = cleanLines;
            changes.push(`includes:${cleanLines.length}`);
          }
        }
        if (typeof req.body?.available === 'boolean') {
          nextPatch.available = req.body.available;
          changes.push(`available:${req.body.available}`);
        }
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'Provide at least one valid service field to update.' });
        return;
      }

      db.serviceOverrides[service.id] = nextPatch;
      applyServiceOverridesToCatalog(db.serviceOverrides);

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'ADMIN_SERVICE_UPDATED',
        targetId: service.id,
        outcome: 'allowed',
        detail: `Admin updated ${service.name}: ${changes.join(', ')}.`,
      });

      saveDatabase();
      broadcastEvent({
        type: 'catalog:updated',
        payload: {
          services: SERVICES_CATALOG,
          facilitiesCatalog: CARE_FACILITIES_CATALOG,
          portalConfig: getActivePortalConfig(),
        },
      });
      res.json({ service, overview: buildAdminOverview(adminUser) });
    },
  );

  // Master Admin Care Facility Add-on Editor
  app.patch(
    '/api/admin/facilities/:facilityId',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const facilityId = sanitizeText(req.params.facilityId, 64);
      const facility = CARE_FACILITIES_CATALOG.find((f) => f.id === facilityId);
      if (!facility) {
        res.status(404).json({ error: 'Care facility add-on not found.' });
        return;
      }

      db.facilityOverrides ??= {};
      const nextPatch = { ...(db.facilityOverrides[facility.id] || {}) };
      const changes: string[] = [];

      if (typeof req.body?.label === 'string') {
        const clean = sanitizeText(req.body.label, 120);
        if (clean) {
          nextPatch.label = clean;
          changes.push('labelUpdated');
        }
      }
      if (typeof req.body?.description === 'string') {
        const clean = sanitizeText(req.body.description, 260);
        if (clean) {
          nextPatch.description = clean;
          changes.push('descriptionUpdated');
        }
      }
      if (typeof req.body?.priceInr === 'number' && Number.isFinite(req.body.priceInr)) {
        const val = Math.round(Math.max(0, Math.min(10000, req.body.priceInr)));
        nextPatch.priceInr = val;
        changes.push(`priceInr:${val}`);
      }
      if (typeof req.body?.available === 'boolean') {
        nextPatch.available = req.body.available;
        changes.push(`available:${req.body.available}`);
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'Provide at least one valid facility field to update.' });
        return;
      }

      db.facilityOverrides[facility.id] = nextPatch;
      applyFacilityOverridesToCatalog(db.facilityOverrides);

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_FACILITY_UPDATED',
        targetId: facility.id,
        outcome: 'allowed',
        detail: `Master Admin updated facility add-on ${facility.label}: ${changes.join(', ')}.`,
      });

      saveDatabase();
      broadcastEvent({
        type: 'catalog:updated',
        payload: {
          services: SERVICES_CATALOG,
          facilitiesCatalog: CARE_FACILITIES_CATALOG,
          portalConfig: getActivePortalConfig(),
        },
      });
      res.json({ facility, overview: buildAdminOverview(adminUser) });
    },
  );

  // Master Admin Global Portal Configuration, Feature Switches & Live Announcement Banner
  app.patch(
    '/api/admin/portal-config',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const current = getActivePortalConfig();
      const nowIso = new Date().toISOString();
      const next = {
        ...current,
        announcement: { ...current.announcement },
        features: { ...current.features },
        updatedAt: nowIso,
        updatedBy: adminUser.name,
      };
      const changes: string[] = [];

      if (req.body?.announcement && typeof req.body.announcement === 'object') {
        const a = req.body.announcement as Record<string, unknown>;
        if (typeof a.enabled === 'boolean') {
          next.announcement.enabled = a.enabled;
          changes.push(`announcementEnabled:${a.enabled}`);
        }
        if (a.targetPortals === 'all' || a.targetPortals === 'patient' || a.targetPortals === 'staff') {
          next.announcement.targetPortals = a.targetPortals;
          changes.push(`announcementTarget:${a.targetPortals}`);
        }
        if (a.tone === 'emerald' || a.tone === 'amber' || a.tone === 'sky' || a.tone === 'rose') {
          next.announcement.tone = a.tone;
        }
        if (typeof a.badge === 'string') {
          const clean = sanitizeText(a.badge, 40);
          if (clean) next.announcement.badge = clean;
        }
        if (typeof a.title === 'string') {
          const clean = sanitizeText(a.title, 120);
          if (clean) next.announcement.title = clean;
        }
        if (typeof a.message === 'string') {
          const clean = sanitizeText(a.message, 320);
          if (clean) next.announcement.message = clean;
        }
        if (typeof a.ctaLabel === 'string') {
          next.announcement.ctaLabel = sanitizeText(a.ctaLabel, 40);
        }
        if (typeof a.ctaTab === 'string') {
          const allowedTabs = new Set([
            'overview',
            'track',
            'facilities',
            'video',
            'reels',
            'chat',
            'support',
            'vault',
            'medications',
            'verify',
            'policies',
          ]);
          const tab = a.ctaTab.trim();
          if (allowedTabs.has(tab)) {
            next.announcement.ctaTab = tab;
          }
        }
        next.announcement.updatedAt = nowIso;
        next.announcement.updatedBy = adminUser.name;
        if (!changes.some((c) => c.startsWith('announcement'))) {
          changes.push('announcementUpdated');
        }
      }

      if (req.body?.features && typeof req.body.features === 'object') {
        const validKeys = Object.keys(DEFAULT_PORTAL_CONFIG.features) as PortalFeatureKey[];
        for (const key of validKeys) {
          const val = (req.body.features as Record<string, unknown>)[key];
          if (typeof val === 'boolean' && val !== next.features[key]) {
            next.features[key] = val;
            changes.push(`${key}:${val}`);
          }
        }
      }

      if (typeof req.body?.supportDeskEnabled === 'boolean') {
        next.supportDeskEnabled = req.body.supportDeskEnabled;
        changes.push(`supportDesk:${req.body.supportDeskEnabled}`);
      }
      if (typeof req.body?.referralBonusInr === 'number' && Number.isFinite(req.body.referralBonusInr)) {
        const val = Math.round(Math.max(0, Math.min(2000, req.body.referralBonusInr)));
        next.referralBonusInr = val;
        changes.push(`referralBonusInr:${val}`);
      }
      if (typeof req.body?.ambulanceEtaLabel === 'string') {
        const clean = sanitizeText(req.body.ambulanceEtaLabel, 32);
        if (clean) {
          next.ambulanceEtaLabel = clean;
          changes.push(`ambulanceEta:${clean}`);
        }
      }
      if (typeof req.body?.emergencyHelpline === 'string') {
        const clean = sanitizeText(req.body.emergencyHelpline, 48);
        if (clean) {
          next.emergencyHelpline = clean;
          changes.push('helplineUpdated');
        }
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'No portal configuration updates provided.' });
        return;
      }

      db.portalConfig = next;

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_PORTAL_CONFIG_UPDATED',
        targetId: 'portal-config',
        outcome: 'allowed',
        detail: `Master Admin updated APK portal config: ${changes.join(', ')}.`,
      });

      saveDatabase();
      broadcastEvent({
        type: 'catalog:updated',
        payload: {
          services: SERVICES_CATALOG,
          facilitiesCatalog: CARE_FACILITIES_CATALOG,
          portalConfig: next,
        },
      });
      res.json({ portalConfig: next, overview: buildAdminOverview(adminUser) });
    },
  );

  // Admin inline edit for community reels and posts
  app.patch(
    '/api/admin/moderation/:kind/:itemId',
    requireAuth,
    requireAdminPermission('moderation'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const kind = sanitizeText(req.params.kind, 24);
      const itemId = sanitizeText(req.params.itemId, 64);

      if (kind === 'reel') {
        const reel = db.reviewReels.find((r) => r.id === itemId);
        if (!reel) {
          res.status(404).json({ error: 'Review reel not found.' });
          return;
        }
        if (typeof req.body?.title === 'string') {
          const clean = sanitizeText(req.body.title, 120);
          if (clean) reel.title = clean;
        }
        if (typeof req.body?.caption === 'string') {
          const clean = sanitizeText(req.body.caption, 420);
          if (clean) reel.caption = clean;
        }
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'ADMIN_CONTENT_UPDATED',
          targetId: itemId,
          outcome: 'allowed',
          detail: `Updated review reel "${reel.title}".`,
        });
        saveDatabase();
        res.json({ item: reel, overview: buildAdminOverview(adminUser) });
        return;
      }

      if (kind === 'social_post') {
        const post = db.socialPosts.find((p) => p.id === itemId);
        if (!post) {
          res.status(404).json({ error: 'Community post not found.' });
          return;
        }
        if (typeof req.body?.title === 'string') {
          const clean = sanitizeText(req.body.title, 120);
          if (clean) post.title = clean;
        }
        if (typeof req.body?.caption === 'string') {
          const clean = sanitizeText(req.body.caption, 420);
          if (clean) post.caption = clean;
        }
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'ADMIN_CONTENT_UPDATED',
          targetId: itemId,
          outcome: 'allowed',
          detail: `Updated community post "${post.title}".`,
        });
        saveDatabase();
        res.json({ item: post, overview: buildAdminOverview(adminUser) });
        return;
      }

      res.status(400).json({ error: 'Moderation kind must be reel or social_post.' });
    },
  );

  // Admin Video Consultation Session Override / Force Complete
  app.patch(
    '/api/admin/video-consults/:sessionId',
    requireAuth,
    requireAdminPermission('visits'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const sessionId = sanitizeText(req.params.sessionId, 64);
      const session = db.videoConsults.find((s) => s.id === sessionId);
      if (!session) {
        res.status(404).json({ error: 'Video consultation session not found.' });
        return;
      }

      const nextStatus = sanitizeText(req.body?.status, 32);
      if (nextStatus !== 'completed') {
        res.status(400).json({ error: 'Admin override currently supports status "completed".' });
        return;
      }

      if (session.status !== 'completed') {
        const elapsedMin = Math.max(
          1,
          Math.ceil((Date.now() - new Date(session.startedAt).getTime()) / 60000),
        );
        const durationMinutes = Number.isFinite(Number(req.body?.durationMinutes))
          ? Math.max(1, Math.min(180, Math.round(Number(req.body.durationMinutes))))
          : Math.min(60, elapsedMin);
        const totalChargeInr = Number((durationMinutes * session.ratePerMinInr).toFixed(2));
        const patientUser = db.users.find((u) => u.id === session.patientId);
        const staffMember = db.staff.find((s) => s.id === session.staffId);
        const staffUser = db.users.find((u) => u.staffId === session.staffId);

        if (patientUser) {
          const debit = totalChargeInr + SERVICE_DEBIT_INR;
          patientUser.walletBalanceInr = Math.max(
            0,
            Number(((patientUser.walletBalanceInr ?? 0) - debit).toFixed(2)),
          );
          if (patientUser.staffId) {
            const patientStaffProfile = db.staff.find((s) => s.id === patientUser.staffId);
            if (patientStaffProfile) {
              patientStaffProfile.walletBalanceInr = patientUser.walletBalanceInr;
            }
          }
          recordWalletTx({
            userId: patientUser.id,
            actorName: patientUser.name,
            actorRole: patientUser.role,
            type: 'debit',
            amountInr: totalChargeInr,
            category: 'video_consult_debit',
            description: `Admin-closed Video Consult (${durationMinutes} min × ₹${session.ratePerMinInr}/min) — ${session.staffName}`,
          });
          recordWalletTx({
            userId: patientUser.id,
            actorName: patientUser.name,
            actorRole: patientUser.role,
            type: 'debit',
            amountInr: SERVICE_DEBIT_INR,
            category: 'service_debit_patient',
            description: `₹${SERVICE_DEBIT_INR} Patient platform fee (₹${SERVICE_DEBIT_INR} each side) — Admin-closed Video Consult (${session.id})`,
          });
        }
        if (staffMember) {
          staffMember.walletBalanceInr = Math.max(
            0,
            Number(((staffMember.walletBalanceInr ?? 200) + totalChargeInr - SERVICE_DEBIT_INR).toFixed(2)),
          );
          staffMember.settledPayoutsInr = Number(
            ((staffMember.settledPayoutsInr || 0) + totalChargeInr).toFixed(2),
          );
          if (staffUser && staffUser.id !== patientUser?.id) {
            staffUser.walletBalanceInr = staffMember.walletBalanceInr;
          }
          recordWalletTx({
            userId: staffUser?.id,
            staffId: staffMember.id,
            actorName: staffMember.name,
            actorRole: 'staff',
            type: 'debit',
            amountInr: SERVICE_DEBIT_INR,
            category: 'service_debit_staff',
            description: `₹${SERVICE_DEBIT_INR} Provider platform fee (₹${SERVICE_DEBIT_INR} each side) — Admin-closed Video Consult (${session.id})`,
          });
          recordWalletTx({
            userId: staffUser?.id,
            staffId: staffMember.id,
            actorName: staffMember.name,
            actorRole: 'staff',
            type: 'credit',
            amountInr: totalChargeInr,
            category: 'video_consult_payout',
            description: `Admin-closed Video Consult payout (${durationMinutes} min, 0% commission) — ${session.patientName}`,
          });
        }

        session.status = 'completed';
        session.endedAt = new Date().toISOString();
        session.durationMinutes = durationMinutes;
        session.totalChargeInr = totalChargeInr;
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_VIDEO_CONSULT_UPDATED',
        targetId: session.id,
        outcome: 'allowed',
        detail: `Admin completed video consult ${session.id} (${session.patientName} with ${session.staffName}).`,
      });

      saveDatabase();
      res.json({ session, overview: buildAdminOverview(adminUser) });
    },
  );

  // Admin Family Care Sponsorship Oversight
  app.patch(
    '/api/admin/sponsorships/:sponsorshipId',
    requireAuth,
    requireAdminPermission('treasury'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const sponsorshipId = sanitizeText(req.params.sponsorshipId, 64);
      const item = db.familySponsorships.find((s) => s.id === sponsorshipId);
      if (!item) {
        res.status(404).json({ error: 'Family care sponsorship not found.' });
        return;
      }

      const changes: string[] = [];
      if (typeof req.body?.sessionsCompleted === 'number' && Number.isFinite(req.body.sessionsCompleted)) {
        const nextCompleted = Math.max(0, Math.min(item.sessionsTotal, Math.round(req.body.sessionsCompleted)));
        item.sessionsCompleted = nextCompleted;
        if (nextCompleted >= item.sessionsTotal) {
          item.status = 'completed';
        }
        changes.push(`sessions:${nextCompleted}/${item.sessionsTotal}`);
      }
      if (req.body?.status === 'active' || req.body?.status === 'completed') {
        item.status = req.body.status;
        if (item.status === 'completed' && item.sessionsCompleted < item.sessionsTotal) {
          item.sessionsCompleted = item.sessionsTotal;
        }
        changes.push(`status:${item.status}`);
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'Provide status or sessionsCompleted to update.' });
        return;
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_SPONSORSHIP_UPDATED',
        targetId: item.id,
        outcome: 'allowed',
        detail: `Admin updated sponsorship ${item.id} (${item.parentName}): ${changes.join(', ')}.`,
      });

      saveDatabase();
      res.json({ sponsorship: item, overview: buildAdminOverview(adminUser) });
    },
  );

  // Admin Platform-Wide Notification Broadcast
  app.post(
    '/api/admin/notifications/broadcast',
    requireAuth,
    requireAdminPermission('broadcast'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const title = sanitizeText(req.body?.title, 120);
      const body = sanitizeText(req.body?.body, 400);
      const targetRole =
        req.body?.targetRole === 'patient' || req.body?.targetRole === 'staff'
          ? req.body.targetRole
          : 'all';
      const category =
        req.body?.category === 'tracking' ||
        req.body?.category === 'verification' ||
        req.body?.category === 'payment' ||
        req.body?.category === 'support' ||
        req.body?.category === 'medication'
          ? req.body.category
          : 'reminder';

      if (!title || !body) {
        res.status(400).json({ error: 'Broadcast title and message body are required.' });
        return;
      }

      const recipients = db.users.filter((u) => targetRole === 'all' || u.role === targetRole);
      for (const recipient of recipients) {
        const notif = createNotification({
          userId: recipient.id,
          title,
          body,
          category,
        });
        broadcastEvent({ type: 'notification:reminder', payload: notif }, [recipient.id]);
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_NOTIFICATION_BROADCAST',
        targetId: targetRole,
        outcome: 'allowed',
        detail: `Broadcast "${title}" sent to ${recipients.length} ${targetRole} user(s).`,
      });

      saveDatabase();
      res.status(201).json({
        sentCount: recipients.length,
        targetRole,
        title,
        overview: buildAdminOverview(adminUser),
      });
    },
  );

  // -------------------------------------------------------------------------
  // Referrals & Ask-a-Doctor Growth Moderation
  // -------------------------------------------------------------------------
  const DOCTOR_DISCIPLINES = new Set([
    'allopathic',
    'pediatrician',
    'gynecology',
    'ayurveda',
    'homeopathy',
    'dental',
    'psychology',
  ]);

  const buildAdminGrowthOverview = (): AdminGrowthOverviewPayload => {
    const referrals = [...db.referralRewards].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    const clusterMap = new Map<
      string,
      {
        signalType: 'network' | 'device';
        signalHash: string;
        count: number;
        codes: Set<string>;
        exposureInr: number;
        latestAt: string;
      }
    >();

    const recordCluster = (
      signalType: 'network' | 'device',
      signalHash: string | undefined,
      referralCode: string,
      exposureInr: number,
      createdAt: string,
    ) => {
      if (!signalHash) return;
      const key = `${signalType}:${signalHash}`;
      const existing = clusterMap.get(key);
      if (existing) {
        existing.count += 1;
        existing.codes.add(referralCode);
        existing.exposureInr += exposureInr;
        if (new Date(createdAt).getTime() > new Date(existing.latestAt).getTime()) {
          existing.latestAt = createdAt;
        }
      } else {
        clusterMap.set(key, {
          signalType,
          signalHash,
          count: 1,
          codes: new Set([referralCode]),
          exposureInr,
          latestAt: createdAt,
        });
      }
    };

    for (const r of referrals) {
      const activeExposure = r.status === 'reversed' ? 0 : r.rewardPerPartyInr * 2;
      recordCluster('network', r.networkSignalHash, r.referralCode, activeExposure, r.createdAt);
      recordCluster('device', r.deviceSignalHash, r.referralCode, activeExposure, r.createdAt);
    }

    const burstAlerts: ReferralBurstAlert[] = [...clusterMap.values()]
      .filter((c) => c.count >= 2)
      .sort((a, b) => b.count - a.count || new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime())
      .map((c) => ({
        signalType: c.signalType,
        signalHash: c.signalHash,
        count: c.count,
        referralCodes: [...c.codes],
        totalPayoutExposureInr: c.exposureInr,
        latestAt: c.latestAt,
      }));

    const qnaItems = [...db.doctorQna].sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    const onDutyDoctors = db.staff
      .filter(
        (s) =>
          s.verificationStatus === 'verified' &&
          (s.isDoctor === true || DOCTOR_DISCIPLINES.has(s.discipline)),
      )
      .sort((a, b) => {
        const aOn = a.dutyStatus === 'on_duty' ? 0 : 1;
        const bOn = b.dutyStatus === 'on_duty' ? 0 : 1;
        if (aOn !== bOn) return aOn - bOn;
        return a.name.localeCompare(b.name);
      })
      .map((s) => ({
        id: s.id,
        name: s.name,
        roleTitle: s.roleTitle,
        discipline: s.discipline,
        dutyStatus: s.dutyStatus,
      }));

    const totalPayoutInr = referrals
      .filter((r) => r.status !== 'reversed')
      .reduce((sum, r) => sum + r.rewardPerPartyInr * 2, 0);

    return {
      summary: {
        totalReferrals: referrals.length,
        totalPayoutInr,
        flaggedCount: referrals.filter((r) => r.status === 'flagged').length,
        reversedCount: referrals.filter((r) => r.status === 'reversed').length,
        burstAlertsCount: burstAlerts.length,
        totalQuestions: qnaItems.length,
        unansweredCount: qnaItems.filter((q) => q.answers.length === 0).length,
        pinnedCount: qnaItems.filter((q) => Boolean(q.pinned)).length,
      },
      referrals,
      burstAlerts,
      qnaItems,
      onDutyDoctors,
    };
  };

  app.get(
    '/api/admin/growth',
    requireAuth,
    requireAdminPermission('growth'),
    (_req, res) => {
      res.json(buildAdminGrowthOverview());
    },
  );

  app.patch(
    '/api/admin/growth/referrals/:id',
    requireAuth,
    requireAdminPermission('growth'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const referral = db.referralRewards.find((r) => r.id === req.params.id);
      if (!referral) {
        res.status(404).json({ error: 'Referral record not found.' });
        return;
      }

      const action = req.body?.action;
      if (action !== 'flag' && action !== 'clear' && action !== 'reverse') {
        res.status(400).json({ error: 'Action must be "flag", "clear", or "reverse".' });
        return;
      }
      const reason = sanitizeText(req.body?.reason, 200);

      if (action === 'flag') {
        if (referral.status === 'reversed') {
          res.status(409).json({ error: 'Cannot flag an already reversed referral payout.' });
          return;
        }
        referral.status = 'flagged';
        referral.flaggedReason = reason || 'Manually flagged for burst/abuse review by Admin.';
      } else if (action === 'clear') {
        if (referral.status === 'reversed') {
          res.status(409).json({ error: 'Cannot clear an already reversed referral payout.' });
          return;
        }
        referral.status = 'credited';
        delete referral.flaggedReason;
      } else if (action === 'reverse') {
        if (referral.status === 'reversed') {
          res.status(409).json({ error: 'This referral payout has already been reversed.' });
          return;
        }
        referral.status = 'reversed';
        referral.reversedAt = new Date().toISOString();
        referral.flaggedReason =
          reason || referral.flaggedReason || 'Reversed by Admin after referral abuse review.';

        const parties = [
          { userId: referral.referrerUserId, label: 'referrer' },
          { userId: referral.refereeUserId, label: 'referee' },
        ];
        for (const party of parties) {
          const user = db.users.find((u) => u.id === party.userId);
          if (!user) continue;
          const prevBalance = Number(user.walletBalanceInr || 0);
          const debitAmt = Math.min(prevBalance, referral.rewardPerPartyInr);
          user.walletBalanceInr = Number(Math.max(0, prevBalance - referral.rewardPerPartyInr).toFixed(2));
          if (user.staffId) {
            const staff = db.staff.find((s) => s.id === user.staffId);
            if (staff) {
              staff.walletBalanceInr = Number(
                Math.max(0, Number(staff.walletBalanceInr || 0) - referral.rewardPerPartyInr).toFixed(2),
              );
            }
          }
          if (debitAmt > 0) {
            recordWalletTx({
              userId: user.id,
              staffId: user.staffId,
              actorName: user.name,
              actorRole: user.role,
              type: 'debit',
              amountInr: debitAmt,
              category: 'referral_reward',
              description: `Referral reward reversal (${referral.referralCode}): ${referral.flaggedReason}`,
            });
          }
          const notif = createNotification({
            userId: user.id,
            title: 'Referral credit reversed',
            body: `Your ₹${referral.rewardPerPartyInr} bonus for code ${referral.referralCode} was reversed after a review.`,
            category: 'payment',
          });
          broadcastEvent({ type: 'notification:reminder', payload: notif }, [user.id]);
          broadcastEvent(
            {
              type: 'WALLET_UPDATED',
              payload: { userId: user.id, walletBalanceInr: user.walletBalanceInr },
            },
            [user.id],
          );
        }
      }

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_GROWTH_MODERATED',
        targetId: referral.id,
        outcome: 'allowed',
        detail: `Referral ${referral.referralCode} action="${action}"${reason ? ` (${reason})` : ''}.`,
      });

      saveDatabase();
      res.json({ referral, growth: buildAdminGrowthOverview() });
    },
  );

  app.patch(
    '/api/admin/growth/qna/:id',
    requireAuth,
    requireAdminPermission('growth'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const item = db.doctorQna.find((q) => q.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Ask-a-Doctor question not found.' });
        return;
      }

      const changes: string[] = [];

      if (typeof req.body?.pinned === 'boolean') {
        item.pinned = req.body.pinned;
        if (req.body.pinned) {
          item.pinnedAt = new Date().toISOString();
        } else {
          delete item.pinnedAt;
        }
        changes.push(req.body.pinned ? 'pinned' : 'unpinned');
      }

      if ('assignStaffId' in (req.body || {})) {
        const rawAssign = req.body?.assignStaffId;
        if (rawAssign === null || rawAssign === '') {
          delete item.assignedStaffId;
          delete item.assignedStaffName;
          delete item.assignedAt;
          changes.push('unassigned doctor');
        } else if (typeof rawAssign === 'string') {
          const staff = db.staff.find(
            (s) => s.id === rawAssign.trim() && s.verificationStatus === 'verified',
          );
          if (!staff) {
            res.status(404).json({ error: 'Verified doctor not found for assignment.' });
            return;
          }
          item.assignedStaffId = staff.id;
          item.assignedStaffName = staff.name;
          item.assignedAt = new Date().toISOString();
          changes.push(`assigned to ${staff.name}`);

          const doctorUser = db.users.find((u) => u.staffId === staff.id);
          if (doctorUser) {
            const notif = createNotification({
              userId: doctorUser.id,
              title: 'New Ask-a-Doctor question assigned',
              body: `Admin assigned "${item.title.slice(0, 80)}" for your verified clinical reply.`,
              category: 'support',
            });
            broadcastEvent({ type: 'notification:reminder', payload: notif }, [doctorUser.id]);
          }
        } else {
          res.status(400).json({ error: 'assignStaffId must be a string or null.' });
          return;
        }
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'Provide pinned (boolean) or assignStaffId.' });
        return;
      }

      item.updatedAt = new Date().toISOString();
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_GROWTH_MODERATED',
        targetId: item.id,
        outcome: 'allowed',
        detail: `Q&A "${item.title.slice(0, 60)}" updated: ${changes.join(', ')}.`,
      });

      saveDatabase();
      broadcastEvent({ type: 'QNA_UPDATED', payload: { itemId: item.id } });
      res.json({ item, growth: buildAdminGrowthOverview() });
    },
  );

  app.delete(
    '/api/admin/growth/qna/:id',
    requireAuth,
    requireAdminPermission('growth'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const idx = db.doctorQna.findIndex((q) => q.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Ask-a-Doctor question not found.' });
        return;
      }
      const [removed] = db.doctorQna.splice(idx, 1);

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_GROWTH_MODERATED',
        targetId: removed.id,
        outcome: 'allowed',
        detail: `Removed spam Q&A question "${removed.title.slice(0, 70)}".`,
      });

      saveDatabase();
      broadcastEvent({ type: 'QNA_UPDATED', payload: { itemId: removed.id, deleted: true } });
      res.json({ deleted: true, id: removed.id, growth: buildAdminGrowthOverview() });
    },
  );

  app.delete(
    '/api/admin/growth/qna/:id/answers/:answerId',
    requireAuth,
    requireAdminPermission('growth'),
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const item = db.doctorQna.find((q) => q.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Ask-a-Doctor question not found.' });
        return;
      }
      const ansIdx = item.answers.findIndex((a) => a.id === req.params.answerId);
      if (ansIdx === -1) {
        res.status(404).json({ error: 'Answer not found.' });
        return;
      }
      const [removedAns] = item.answers.splice(ansIdx, 1);
      item.updatedAt = new Date().toISOString();

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_GROWTH_MODERATED',
        targetId: item.id,
        outcome: 'allowed',
        detail: `Removed answer ${removedAns.id} from Q&A "${item.title.slice(0, 60)}".`,
      });

      saveDatabase();
      broadcastEvent({ type: 'QNA_UPDATED', payload: { itemId: item.id } });
      res.json({ item, growth: buildAdminGrowthOverview() });
    },
  );

  // -------------------------------------------------------------------------
  // Delegated Limited Staff Access Management (Master Admin Only)
  // -------------------------------------------------------------------------
  app.patch(
    '/api/admin/staff-access/:userId',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const targetUserId = sanitizeText(req.params.userId, 64);
      const target = db.users.find((u) => u.id === targetUserId);
      if (!target) {
        res.status(404).json({ error: 'Working staff account not found.' });
        return;
      }
      if (target.role !== 'staff') {
        res.status(400).json({
          error:
            target.role === 'admin'
              ? 'Full Master Admin accounts already have complete access and cannot be downgraded here.'
              : 'Delegated Admin Console access can only be assigned to working staff accounts (role: staff).',
        });
        return;
      }

      const hasPermissionsInput =
        (typeof req.body?.presetId === 'string' && req.body.presetId.trim().length > 0) ||
        Array.isArray(req.body?.permissions);
      const hasRestrictionsInput = Array.isArray(req.body?.restrictions);

      if (!hasPermissionsInput && !hasRestrictionsInput) {
        res.status(400).json({
          error: 'Provide a presetId, permissions array, or restrictions array.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const nextRestrictions = hasRestrictionsInput
        ? normalizeStaffRestrictions(req.body.restrictions)
        : normalizeStaffRestrictions(target.staffRestrictions);

      let nextPermissions = Array.isArray(target.adminPermissions)
        ? normalizeDelegablePermissions(target.adminPermissions)
        : [];
      let nextPreset: AdminAccessPresetId =
        target.adminAccessPreset || resolvePresetIdFromPermissions(nextPermissions);

      if (hasPermissionsInput) {
        const requestedPreset =
          typeof req.body?.presetId === 'string' ? req.body.presetId.trim() : '';

        if (requestedPreset && requestedPreset !== 'custom') {
          const presetMatch = ADMIN_ACCESS_PRESETS.find((p) => p.id === requestedPreset);
          if (!presetMatch) {
            res.status(400).json({ error: 'Invalid staff access preset.' });
            return;
          }
          nextPermissions = [...presetMatch.permissions];
          nextPreset = presetMatch.id;
        } else {
          if (!Array.isArray(req.body?.permissions)) {
            res.status(400).json({ error: 'Provide a permissions array or a valid presetId.' });
            return;
          }
          nextPermissions = normalizeDelegablePermissions(req.body.permissions);
          nextPreset = resolvePresetIdFromPermissions(nextPermissions);
        }
      }

      // Consistency guardrail: blocking view_billing automatically removes treasury scope
      if (nextRestrictions.includes('view_billing') && nextPermissions.includes('treasury')) {
        nextPermissions = nextPermissions.filter((p) => p !== 'treasury');
        nextPreset = resolvePresetIdFromPermissions(nextPermissions);
      }

      target.staffRestrictions = nextRestrictions.length > 0 ? nextRestrictions : undefined;

      if (nextPermissions.length === 0) {
        target.adminPermissions = undefined;
        target.adminAccessPreset = undefined;
        target.adminAccessGrantedBy = hasRestrictionsInput ? adminUser.name : undefined;
        target.adminAccessUpdatedAt = nowIso;

        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: 'admin',
          action: hasRestrictionsInput ? 'ADMIN_STAFF_ACCESS_UPDATED' : 'ADMIN_STAFF_ACCESS_REVOKED',
          targetId: target.id,
          outcome: 'allowed',
          detail: hasRestrictionsInput
            ? `Updated restrictions for ${target.name} (${target.growLifeUserId || target.phone}): [${nextRestrictions.join(', ') || 'none'}]. Console access: none.`
            : `Revoked all delegated Admin Console permissions from ${target.name} (${target.growLifeUserId || target.phone}).`,
        });

        const notif = createNotification({
          userId: target.id,
          title: hasRestrictionsInput ? 'Staff Permissions Updated' : 'Admin Console Access Updated',
          body: hasRestrictionsInput
            ? nextRestrictions.length > 0
              ? `Master Admin updated your portal restrictions (${nextRestrictions.length} active).`
              : 'Master Admin cleared your portal restrictions.'
            : 'Your temporary delegated Admin Console access has been removed by the Master Admin.',
          category: 'verification',
        });
        broadcastEvent({ type: 'notification:reminder', payload: notif }, [target.id]);
      } else {
        target.adminPermissions = nextPermissions;
        target.adminAccessPreset = nextPreset;
        target.adminAccessGrantedBy = adminUser.name;
        target.adminAccessUpdatedAt = nowIso;

        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: 'admin',
          action: 'ADMIN_STAFF_ACCESS_UPDATED',
          targetId: target.id,
          outcome: 'allowed',
          detail: `Updated delegated Admin Console access for ${target.name} (${getPresetLabel(nextPreset)}): [${nextPermissions.join(', ')}] | restrictions: [${nextRestrictions.join(', ') || 'none'}].`,
        });

        const notif = createNotification({
          userId: target.id,
          title: 'Staff Access Permissions Updated',
          body: `Master Admin updated ${getPresetLabel(nextPreset)} (${nextPermissions.length} sections${nextRestrictions.length > 0 ? `, ${nextRestrictions.length} restriction(s)` : ''}) on your Grow-Life staff portal.`,
          category: 'verification',
        });
        broadcastEvent({ type: 'notification:reminder', payload: notif }, [target.id]);
      }

      saveDatabase();
      res.json({
        user: toSanitizedAdminUser(target),
        overview: buildAdminOverview(adminUser),
      });
    },
  );

  app.delete(
    '/api/admin/staff-access/:userId',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const adminUser = req.authUser!;
      const targetUserId = sanitizeText(req.params.userId, 64);
      const target = db.users.find((u) => u.id === targetUserId);
      if (!target) {
        res.status(404).json({ error: 'Working staff account not found.' });
        return;
      }
      if (target.role !== 'staff') {
        res.status(400).json({ error: 'Only working staff accounts have delegated access to revoke.' });
        return;
      }

      target.adminPermissions = undefined;
      target.adminAccessPreset = undefined;
      target.adminAccessGrantedBy = undefined;
      target.adminAccessUpdatedAt = new Date().toISOString();

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_STAFF_ACCESS_REVOKED',
        targetId: target.id,
        outcome: 'allowed',
        detail: `Revoked all delegated Admin Console permissions from ${target.name} (${target.growLifeUserId || target.phone}).`,
      });

      const notif = createNotification({
        userId: target.id,
        title: 'Admin Console Access Revoked',
        body: 'Master Admin removed your delegated Admin Console permissions. Standard Staff Portal remains active.',
        category: 'verification',
      });
      broadcastEvent({ type: 'notification:reminder', payload: notif }, [target.id]);

      saveDatabase();
      res.json({
        user: toSanitizedAdminUser(target),
        overview: buildAdminOverview(adminUser),
      });
    },
  );

  registerPushDiagnosticsRoutes(app, requireAdminPermission);
  registerOperationalIntelligenceRoutes(app, requireAdminPermission, broadcastEvent);
  registerAutomationEngineRoutes(app, requireAdminPermission, broadcastEvent);
  registerRevenueIntegrityRoutes(app, requireAdminPermission, broadcastEvent);
  registerFraudRiskRoutes(app, requireAdminPermission, broadcastEvent);
}

