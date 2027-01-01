import type express from 'express';

import type { AdminPermissionKey } from '../../src/types/grow-life.ts';
import type {
  FraudCategorySummary,
  FraudDispositionStatus,
  FraudEntityRiskProfile,
  FraudRiskActionType,
  FraudRiskAlertItem,
  FraudRiskBand,
  FraudRiskCategory,
  FraudRiskOverview,
  FraudRiskPolicyConfig,
  FraudRiskSeverity,
  FraudRiskWindow,
} from '../../src/types/fraudRisk.ts';
import {
  appendAuditLog,
  createNotification,
  requireAuth,
  sanitizeText,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';
import { db, getActiveFraudRiskPolicy, saveDatabase } from '../store.ts';

const CATEGORY_LABELS: Record<FraudRiskCategory, string> = {
  wallet_velocity: 'Wallet Velocity',
  cancellation_abuse: 'Cancellation Abuse',
  referral_abuse: 'Referral Burst / Fraud',
  duplicate_identity: 'Duplicate Accounts',
  qr_conduct_bypass: 'Conduct & QR Bypass',
  gps_anomaly: 'GPS Speed / Stale Signal',
  provider_risk: 'Provider Conduct & KYC',
};

const ALL_CATEGORIES: FraudRiskCategory[] = [
  'wallet_velocity',
  'cancellation_abuse',
  'referral_abuse',
  'duplicate_identity',
  'qr_conduct_bypass',
  'gps_anomaly',
  'provider_risk',
];

function clampWindow(raw: unknown): FraudRiskWindow {
  if (raw === '7d' || raw === '30d' || raw === '90d' || raw === 'all') return raw;
  return '30d';
}

function windowCutoffMs(window: FraudRiskWindow, nowMs: number): number {
  if (window === 'all') return 0;
  const days = window === '7d' ? 7 : window === '30d' ? 30 : 90;
  return nowMs - days * 86_400_000;
}

function inWindow(iso: string | undefined | null, cutoffMs: number): boolean {
  if (cutoffMs <= 0) return true;
  if (!iso) return false;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) && ts >= cutoffMs;
}

function scoreToSeverity(score: number): FraudRiskSeverity {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 38) return 'medium';
  return 'low';
}

function scoreToBand(score: number): FraudRiskBand {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'elevated';
  if (score >= 25) return 'guarded';
  return 'safe';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildFraudRiskOverview(
  window: FraudRiskWindow,
  nowMs = Date.now(),
): FraudRiskOverview {
  const policy: FraudRiskPolicyConfig = getActiveFraudRiskPolicy();
  const cutoffMs = windowCutoffMs(window, nowMs);

  const dispMap = new Map<string, FraudDispositionStatus>();
  for (const d of db.fraudRiskDispositions || []) {
    dispMap.set(d.alertId, d.status);
  }

  const rawAlerts: FraudRiskAlertItem[] = [];
  const pushAlert = (alert: Omit<FraudRiskAlertItem, 'status'>) => {
    rawAlerts.push({
      ...alert,
      status: dispMap.get(alert.id) || 'open',
    });
  };

  // 1. Wallet Velocity Risk (24h rolling burst per user)
  const last24hMs = nowMs - 86_400_000;
  const topupsByUser = new Map<string, { count: number; sumInr: number; lastAt: string }>();
  for (const tx of db.walletTransactions) {
    if (!tx.userId) continue;
    if (tx.type !== 'credit') continue;
    if (tx.category !== 'wallet_topup' && tx.category !== 'monthly_recharge') continue;
    const ts = Date.parse(tx.createdAt || '');
    if (!Number.isFinite(ts) || ts < last24hMs) continue;
    const cur = topupsByUser.get(tx.userId) || { count: 0, sumInr: 0, lastAt: tx.createdAt };
    cur.count += 1;
    cur.sumInr = round2(cur.sumInr + Number(tx.amountInr || 0));
    if (tx.createdAt > cur.lastAt) cur.lastAt = tx.createdAt;
    topupsByUser.set(tx.userId, cur);
  }

  for (const [userId, stats] of topupsByUser.entries()) {
    const countBreach = stats.count >= policy.walletTopup24hMaxCount;
    const sumBreach = stats.sumInr >= policy.walletTopup24hMaxInr;
    if (!countBreach && !sumBreach) continue;
    const user = db.users.find((u) => u.id === userId);
    if (!user) continue;
    const score = Math.min(95, (countBreach ? 42 : 0) + (sumBreach ? 40 : 0) + stats.count * 3);
    pushAlert({
      id: `fr-wallet-${user.id}`,
      category: 'wallet_velocity',
      severity: scoreToSeverity(score),
      score,
      entityType: 'user',
      entityId: user.id,
      entityName: user.name,
      entityRole: user.role,
      title: 'Unusual 24h Wallet Top-Up Velocity',
      evidence: `${stats.count} credit(s) totaling ₹${stats.sumInr} within 24h (limits: ${policy.walletTopup24hMaxCount} tx / ₹${policy.walletTopup24hMaxInr}).`,
      recommendedAction: 'Review payment source and lock wallet if unauthorized.',
      detectedAt: stats.lastAt,
      walletLocked: Boolean(user.walletLocked),
      canLockWallet: user.role !== 'admin',
      userIdForLock: user.id,
    });
  }

  // 2. Cancellation & Refund Abuse per patient
  const visitsByPatient = new Map<string, { total: number; cancelled: number; refundedInr: number; lastAt: string }>();
  for (const v of db.visits) {
    if (!inWindow(v.createdAt || v.scheduledAt, cutoffMs)) continue;
    const cur = visitsByPatient.get(v.patientId) || { total: 0, cancelled: 0, refundedInr: 0, lastAt: v.createdAt };
    cur.total += 1;
    if (v.status === 'cancelled') {
      cur.cancelled += 1;
      cur.refundedInr = round2(cur.refundedInr + Number(v.refundTracking?.netRefundedInr ?? v.amountPaidInr ?? 0));
    }
    const ts = v.cancellationInfo?.cancelledAt || v.createdAt;
    if (ts > cur.lastAt) cur.lastAt = ts;
    visitsByPatient.set(v.patientId, cur);
  }

  for (const [patientId, stats] of visitsByPatient.entries()) {
    if (stats.cancelled < policy.cancellationMinVisits) continue;
    const ratePct = stats.total > 0 ? round2((stats.cancelled / stats.total) * 100) : 0;
    if (ratePct < policy.cancellationAbuseRatePct) continue;
    const user = db.users.find((u) => u.id === patientId);
    const name = user?.name || db.visits.find((v) => v.patientId === patientId)?.patientName || patientId;
    const score = Math.min(92, Math.round(ratePct * 0.8 + stats.cancelled * 6));
    pushAlert({
      id: `fr-cancel-${patientId}`,
      category: 'cancellation_abuse',
      severity: scoreToSeverity(score),
      score,
      entityType: 'user',
      entityId: patientId,
      entityName: name,
      entityRole: user?.role || 'patient',
      title: 'Elevated Cancellation & Refund Pattern',
      evidence: `${stats.cancelled}/${stats.total} bookings cancelled (${ratePct}% vs ${policy.cancellationAbuseRatePct}% limit), ₹${stats.refundedInr} refunded.`,
      recommendedAction: 'Audit cancellation reasons or place account under review.',
      detectedAt: stats.lastAt,
      walletLocked: Boolean(user?.walletLocked),
      canLockWallet: Boolean(user && user.role !== 'admin'),
      userIdForLock: user?.id,
    });
  }

  // 3. Referral Burst & Device/Network Hash Collisions
  let flaggedReferralsCount = 0;
  const refsByReferrer = new Map<string, Array<{ createdAt: string; status: string; reward: number; name: string }>>();
  const networkHashMap = new Map<string, Set<string>>();
  for (const r of db.referralRewards) {
    if (r.status === 'flagged') flaggedReferralsCount += 1;
    if (inWindow(r.createdAt, cutoffMs)) {
      const list = refsByReferrer.get(r.referrerUserId) || [];
      list.push({ createdAt: r.createdAt, status: r.status, reward: Number(r.rewardPerPartyInr || 0), name: r.referrerName });
      refsByReferrer.set(r.referrerUserId, list);
    }
    if (r.networkSignalHash) {
      const set = networkHashMap.get(r.networkSignalHash) || new Set<string>();
      set.add(r.referrerUserId);
      set.add(r.refereeUserId);
      networkHashMap.set(r.networkSignalHash, set);
    }
    if (r.status === 'flagged') {
      const owner = db.users.find((u) => u.id === r.referrerUserId);
      pushAlert({
        id: `fr-ref-flag-${r.id}`,
        category: 'referral_abuse',
        severity: 'high',
        score: 74,
        entityType: 'referral',
        entityId: r.referrerUserId,
        entityName: r.referrerName,
        entityRole: owner?.role || 'patient',
        title: 'Flagged Referral Bonus Attempt',
        evidence: r.flaggedReason || `Referral ${r.referralCode} flagged for suspicious network/device pattern (₹${r.rewardPerPartyInr}).`,
        recommendedAction: 'Review referral graph and reverse reward if self-referral confirmed.',
        detectedAt: r.createdAt,
        walletLocked: Boolean(owner?.walletLocked),
        canLockWallet: Boolean(owner && owner.role !== 'admin'),
        userIdForLock: owner?.id,
      });
    }
  }

  const burstCutoffMs = nowMs - policy.referralBurstHours * 3_600_000;
  for (const [referrerId, list] of refsByReferrer.entries()) {
    const burst = list.filter((r) => {
      const ts = Date.parse(r.createdAt || '');
      return Number.isFinite(ts) && ts >= burstCutoffMs;
    });
    if (burst.length < policy.referralBurstCount) continue;
    const owner = db.users.find((u) => u.id === referrerId);
    const totalReward = round2(burst.reduce((acc, x) => acc + x.reward, 0));
    const score = Math.min(95, 58 + burst.length * 6);
    pushAlert({
      id: `fr-ref-burst-${referrerId}`,
      category: 'referral_abuse',
      severity: scoreToSeverity(score),
      score,
      entityType: 'user',
      entityId: referrerId,
      entityName: owner?.name || burst[0].name,
      entityRole: owner?.role || 'patient',
      title: 'Referral Reward Burst Detected',
      evidence: `${burst.length} referrals within ${policy.referralBurstHours}h (₹${totalReward} reward exposure, threshold ${policy.referralBurstCount}).`,
      recommendedAction: 'Pause referral bonus payouts pending identity verification.',
      detectedAt: burst[0].createdAt,
      walletLocked: Boolean(owner?.walletLocked),
      canLockWallet: Boolean(owner && owner.role !== 'admin'),
      userIdForLock: owner?.id,
    });
  }

  for (const [hash, users] of networkHashMap.entries()) {
    if (users.size < 3) continue;
    const firstId = Array.from(users)[0];
    const firstUser = db.users.find((u) => u.id === firstId);
    pushAlert({
      id: `fr-dup-net-${hash.slice(0, 12)}`,
      category: 'duplicate_identity',
      severity: 'high',
      score: 72,
      entityType: 'user',
      entityId: firstId,
      entityName: firstUser?.name || 'Shared Network Cluster',
      entityRole: firstUser?.role || 'patient',
      title: 'Shared Network Signal Across Multiple Accounts',
      evidence: `${users.size} accounts share identical network signal hash (${hash.slice(0, 10)}…).`,
      recommendedAction: 'Audit linked accounts for duplicate signups or promo abuse.',
      detectedAt: new Date(nowMs).toISOString(),
      walletLocked: Boolean(firstUser?.walletLocked),
      canLockWallet: Boolean(firstUser && firstUser.role !== 'admin'),
      userIdForLock: firstUser?.id,
    });
  }

  // 4. Duplicate Identity (same phone digits across multiple user accounts)
  const phoneGroups = new Map<string, typeof db.users>();
  for (const u of db.users) {
    const digits = (u.phone || '').replace(/\D/g, '').slice(-10);
    if (digits.length < 10) continue;
    const list = phoneGroups.get(digits) || [];
    list.push(u);
    phoneGroups.set(digits, list);
  }
  for (const [digits, users] of phoneGroups.entries()) {
    if (users.length < 2) continue;
    const lead = users[0];
    pushAlert({
      id: `fr-dup-phone-${digits}`,
      category: 'duplicate_identity',
      severity: 'high',
      score: 68,
      entityType: 'user',
      entityId: lead.id,
      entityName: `${lead.name} (+${users.length - 1} linked)`,
      entityRole: lead.role,
      title: 'Duplicate Phone Number Accounts',
      evidence: `${users.length} accounts share phone ending in ****${digits.slice(-4)}: ${users.map((u) => u.name).join(', ')}.`,
      recommendedAction: 'Verify account ownership and merge or restrict duplicates.',
      detectedAt: new Date(nowMs).toISOString(),
      walletLocked: Boolean(lead.walletLocked),
      canLockWallet: lead.role !== 'admin',
      userIdForLock: lead.id,
    });
  }

  // 5. Security, Conduct, Contact-Share & Access Denied Audit Signals
  const secEventsByActor = new Map<string, { name: string; role: string; count: number; actions: Set<string>; lastAt: string }>();
  let blockedSecurityEventsCount = 0;
  const securityActions = new Set([
    'ACCESS_DENIED',
    'CONDUCT_FLAG_BLOCKED',
    'VIDEO_CONTACT_SHARE_BLOCKED',
    'ENTERTAINMENT_CONTENT_BLOCKED',
  ]);
  for (const log of db.auditLogs) {
    if (!inWindow(log.timestamp, cutoffMs)) continue;
    if (!securityActions.has(log.action) && log.outcome !== 'denied') continue;
    blockedSecurityEventsCount += 1;
    const cur = secEventsByActor.get(log.actorId) || {
      name: log.actorName,
      role: log.actorRole,
      count: 0,
      actions: new Set<string>(),
      lastAt: log.timestamp,
    };
    cur.count += 1;
    cur.actions.add(log.action);
    if (log.timestamp > cur.lastAt) cur.lastAt = log.timestamp;
    secEventsByActor.set(log.actorId, cur);
  }
  for (const [actorId, stats] of secEventsByActor.entries()) {
    const hasConductOrContact =
      stats.actions.has('CONDUCT_FLAG_BLOCKED') || stats.actions.has('VIDEO_CONTACT_SHARE_BLOCKED');
    if (!hasConductOrContact && stats.count < policy.accessDeniedAlertCount) continue;
    const user = db.users.find((u) => u.id === actorId);
    const score = Math.min(94, 38 + stats.count * 12 + (hasConductOrContact ? 18 : 0));
    pushAlert({
      id: `fr-sec-${actorId}`,
      category: 'qr_conduct_bypass',
      severity: scoreToSeverity(score),
      score,
      entityType: user?.role === 'staff' ? 'staff' : 'user',
      entityId: actorId,
      entityName: stats.name,
      entityRole: stats.role,
      title: hasConductOrContact
        ? 'Conduct / Off-Platform Bypass Block Triggered'
        : 'Repeated Unauthorized Access Attempts',
      evidence: `${stats.count} blocked event(s): ${Array.from(stats.actions).join(', ').replace(/_/g, ' ')}.`,
      recommendedAction: 'Inspect audit history and restrict account privileges if repeated.',
      detectedAt: stats.lastAt,
      walletLocked: Boolean(user?.walletLocked),
      canLockWallet: Boolean(user && user.role !== 'admin'),
      userIdForLock: user?.id,
    });
  }

  // 6. GPS Speed Anomaly & Stale Active Telemetry
  for (const s of db.staff) {
    const speed = Number(s.currentLocation?.speedKmh ?? 0);
    const hasHighSpeed = speed > policy.gpsMaxSpeedKmh;
    const activeVisit = db.visits.find(
      (v) => v.staffId === s.id && (v.status === 'en_route' || v.status === 'in_progress'),
    );
    const updatedMs = Date.parse(s.currentLocation?.updatedAt || '');
    const staleMinutes = Number.isFinite(updatedMs) ? (nowMs - updatedMs) / 60_000 : 0;
    const isStaleActive = Boolean(activeVisit && staleMinutes >= 45);
    if (!hasHighSpeed && !isStaleActive) continue;

    const linkedUser = db.users.find((u) => u.staffId === s.id);
    const score = hasHighSpeed ? Math.min(92, 65 + Math.round((speed - policy.gpsMaxSpeedKmh) / 5)) : 52;
    pushAlert({
      id: `fr-gps-${s.id}`,
      category: 'gps_anomaly',
      severity: scoreToSeverity(score),
      score,
      entityType: 'staff',
      entityId: s.id,
      entityName: s.name,
      entityRole: s.discipline,
      title: hasHighSpeed ? 'Implausible GPS Speed Spike' : 'Stale GPS Telemetry on Active Visit',
      evidence: hasHighSpeed
        ? `Reported speed ${speed} km/h exceeds max threshold ${policy.gpsMaxSpeedKmh} km/h (possible mock GPS).`
        : `Active visit ${activeVisit?.id} has had no GPS update for ${Math.round(staleMinutes)} min.`,
      recommendedAction: hasHighSpeed
        ? 'Check device location integrity and pause live dispatch if spoofed.'
        : 'Confirm provider connectivity and backup availability.',
      detectedAt: s.currentLocation?.updatedAt || new Date(nowMs).toISOString(),
      walletLocked: Boolean(linkedUser?.walletLocked),
      canLockWallet: Boolean(linkedUser && linkedUser.role !== 'admin'),
      userIdForLock: linkedUser?.id,
    });
  }

  // 7. Provider Conduct Strikes & Verification Risk
  for (const s of db.staff) {
    const strikes = Number(s.conductStrikes ?? 0);
    const unverifiedOnDuty = s.verificationStatus !== 'verified' && s.dutyStatus === 'on_duty';
    if (strikes < policy.conductStrikeAlertCount && !unverifiedOnDuty) continue;
    const linkedUser = db.users.find((u) => u.staffId === s.id);
    const score = Math.min(96, strikes * 30 + (unverifiedOnDuty ? 42 : 0) + 18);
    pushAlert({
      id: `fr-provider-${s.id}`,
      category: 'provider_risk',
      severity: scoreToSeverity(score),
      score,
      entityType: 'staff',
      entityId: s.id,
      entityName: s.name,
      entityRole: s.discipline,
      title: unverifiedOnDuty
        ? 'Unverified Provider Marked On-Duty'
        : 'Provider Conduct Strike Alert',
      evidence: unverifiedOnDuty
        ? `KYC status is "${s.verificationStatus}" while duty status is "on_duty"${strikes > 0 ? ` (${strikes} conduct strike(s))` : ''}.`
        : `${strikes} recorded conduct strike(s) (threshold ${policy.conductStrikeAlertCount}).`,
      recommendedAction: 'Audit KYC documents, suspend duty, or lock payouts pending review.',
      detectedAt: s.dutyUpdatedAt || new Date(nowMs).toISOString(),
      walletLocked: Boolean(linkedUser?.walletLocked),
      canLockWallet: Boolean(linkedUser && linkedUser.role !== 'admin'),
      userIdForLock: linkedUser?.id,
    });
  }

  // Sort alerts by status (open/escalated first), then score desc
  const statusRank: Record<FraudDispositionStatus, number> = {
    escalated: 0,
    open: 1,
    reviewed: 2,
    dismissed: 3,
  };
  rawAlerts.sort(
    (a, b) => statusRank[a.status] - statusRank[b.status] || b.score - a.score,
  );

  // Category summaries
  const categories: FraudCategorySummary[] = ALL_CATEGORIES.map((cat) => {
    const items = rawAlerts.filter((a) => a.category === cat);
    const openItems = items.filter((a) => a.status === 'open' || a.status === 'escalated');
    const avgScore =
      openItems.length > 0
        ? Math.round(openItems.reduce((acc, a) => acc + a.score, 0) / openItems.length)
        : 0;
    return {
      category: cat,
      label: CATEGORY_LABELS[cat],
      openCount: openItems.length,
      totalCount: items.length,
      criticalCount: openItems.filter((a) => a.severity === 'critical').length,
      avgScore,
    };
  });

  // High-risk entity aggregation
  const entityMap = new Map<string, FraudEntityRiskProfile>();
  for (const alert of rawAlerts) {
    if (alert.status === 'dismissed') continue;
    const key = `${alert.entityType === 'staff' ? 'staff' : 'user'}:${alert.entityId}`;
    const existing = entityMap.get(key);
    const userObj = db.users.find((u) => u.id === (alert.userIdForLock || alert.entityId));
    const staffObj = alert.entityType === 'staff' ? db.staff.find((s) => s.id === alert.entityId) : undefined;
    if (!existing) {
      entityMap.set(key, {
        entityId: alert.entityId,
        entityType: alert.entityType === 'staff' ? 'staff' : 'user',
        name: alert.entityName,
        role: alert.entityRole,
        growLifeUserId: userObj?.growLifeUserId || staffObj?.growLifeUserId,
        riskScore: Math.min(100, alert.score),
        riskBand: scoreToBand(alert.score),
        alertCount: 1,
        topCategories: [alert.category],
        walletBalanceInr: round2(
          Number(staffObj?.walletBalanceInr ?? userObj?.walletBalanceInr ?? 0),
        ),
        walletLocked: Boolean(userObj?.walletLocked),
        lastSignalAt: alert.detectedAt,
        canLockWallet: alert.canLockWallet,
        userIdForLock: alert.userIdForLock,
      });
    } else {
      existing.alertCount += 1;
      existing.riskScore = Math.min(100, Math.max(existing.riskScore, alert.score) + 6);
      existing.riskBand = scoreToBand(existing.riskScore);
      if (!existing.topCategories.includes(alert.category)) {
        existing.topCategories.push(alert.category);
      }
      if (alert.detectedAt > existing.lastSignalAt) existing.lastSignalAt = alert.detectedAt;
    }
  }

  const highRiskEntities = Array.from(entityMap.values())
    .sort((a, b) => b.riskScore - a.riskScore || b.alertCount - a.alertCount)
    .slice(0, 20);

  const openAlerts = rawAlerts.filter((a) => a.status === 'open' || a.status === 'escalated');
  const criticalAlertsCount = openAlerts.filter((a) => a.severity === 'critical').length;
  const highRiskEntitiesCount = highRiskEntities.filter(
    (e) => e.riskScore >= policy.highRiskScoreCutoff,
  ).length;
  const walletsLockedCount = db.users.filter((u) => Boolean(u.walletLocked)).length;
  const dismissedCount = rawAlerts.filter((a) => a.status === 'dismissed').length;

  const platformRiskScore = Math.min(
    100,
    Math.round(
      criticalAlertsCount * 16 +
        Math.max(0, openAlerts.length - criticalAlertsCount) * 6 +
        highRiskEntitiesCount * 8,
    ),
  );

  return {
    window,
    generatedAt: new Date(nowMs).toISOString(),
    policy,
    kpis: {
      platformRiskScore,
      riskBand: scoreToBand(platformRiskScore),
      openAlertsCount: openAlerts.length,
      criticalAlertsCount,
      highRiskEntitiesCount,
      walletsLockedCount,
      flaggedReferralsCount,
      blockedSecurityEventsCount,
      dismissedCount,
    },
    categories,
    highRiskEntities,
    alerts: rawAlerts.slice(0, 80),
    lastScan: db.fraudRiskLastScan || null,
  };
}

export function registerFraudRiskRoutes(
  app: express.Express,
  requireAdminPermission: (...perms: AdminPermissionKey[]) => express.RequestHandler,
  broadcastEvent: BroadcastFn,
): void {
  // 1. Live Fraud & Risk Intelligence Overview
  app.get(
    '/api/admin/fraud-risk',
    requireAuth,
    requireAdminPermission('overview', 'moderation', 'users', 'treasury'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const window = clampWindow(req.query.window);
      res.json(buildFraudRiskOverview(window));
    },
  );

  // 2. Update Fraud Risk Policy Thresholds
  app.patch(
    '/api/admin/fraud-risk/policy',
    requireAuth,
    requireAdminPermission('moderation', 'users'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const adminUser = req.authUser!;
      const body = (req.body || {}) as Partial<FraudRiskPolicyConfig>;
      const current = getActiveFraudRiskPolicy();
      const clampInt = (val: unknown, fallback: number, min: number, max: number) => {
        if (val === undefined || val === null || val === '') return fallback;
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, Math.round(n)));
      };

      const nextPolicy: FraudRiskPolicyConfig = {
        walletTopup24hMaxCount: clampInt(body.walletTopup24hMaxCount, current.walletTopup24hMaxCount, 2, 30),
        walletTopup24hMaxInr: clampInt(body.walletTopup24hMaxInr, current.walletTopup24hMaxInr, 500, 100000),
        cancellationAbuseRatePct: clampInt(body.cancellationAbuseRatePct, current.cancellationAbuseRatePct, 10, 95),
        cancellationMinVisits: clampInt(body.cancellationMinVisits, current.cancellationMinVisits, 1, 20),
        referralBurstCount: clampInt(body.referralBurstCount, current.referralBurstCount, 2, 25),
        referralBurstHours: clampInt(body.referralBurstHours, current.referralBurstHours, 1, 168),
        gpsMaxSpeedKmh: clampInt(body.gpsMaxSpeedKmh, current.gpsMaxSpeedKmh, 60, 300),
        conductStrikeAlertCount: clampInt(body.conductStrikeAlertCount, current.conductStrikeAlertCount, 1, 10),
        accessDeniedAlertCount: clampInt(body.accessDeniedAlertCount, current.accessDeniedAlertCount, 1, 20),
        highRiskScoreCutoff: clampInt(body.highRiskScoreCutoff, current.highRiskScoreCutoff, 25, 95),
        updatedAt: new Date().toISOString(),
        updatedBy: adminUser.name,
      };

      db.fraudRiskPolicy = nextPolicy;
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'FRAUD_RISK_POLICY_UPDATED',
        targetId: 'fraud-risk-policy',
        outcome: 'allowed',
        detail: `Updated Fraud & Risk policy: top-up ${nextPolicy.walletTopup24hMaxCount}/₹${nextPolicy.walletTopup24hMaxInr}, cancel ${nextPolicy.cancellationAbuseRatePct}%, GPS ${nextPolicy.gpsMaxSpeedKmh} km/h, high-risk cutoff ${nextPolicy.highRiskScoreCutoff}.`,
      });
      saveDatabase();
      res.json({
        policy: nextPolicy,
        overview: buildFraudRiskOverview(clampWindow(req.query.window)),
      });
    },
  );

  // 3. On-Demand Risk Scan Snapshot
  app.post(
    '/api/admin/fraud-risk/scan',
    requireAuth,
    requireAdminPermission('overview', 'moderation', 'users'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const adminUser = req.authUser!;
      const window = clampWindow(req.body?.window || req.query.window);
      const overview = buildFraudRiskOverview(window);
      const scanRecord = {
        ranAt: new Date().toISOString(),
        actorId: adminUser.id,
        actorName: adminUser.name,
        window,
        platformRiskScore: overview.kpis.platformRiskScore,
        openAlertsCount: overview.kpis.openAlertsCount,
        highRiskEntitiesCount: overview.kpis.highRiskEntitiesCount,
      };
      db.fraudRiskLastScan = scanRecord;
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'FRAUD_RISK_SCAN_RUN',
        targetId: `fraud-scan-${window}`,
        outcome: 'allowed',
        detail: `Ran Fraud & Risk scan (${window}): score ${scanRecord.platformRiskScore}/100, ${scanRecord.openAlertsCount} open alert(s), ${scanRecord.highRiskEntitiesCount} high-risk entities.`,
      });
      saveDatabase();
      res.json({
        scan: scanRecord,
        overview: { ...overview, lastScan: scanRecord },
      });
    },
  );

  // 4. Risk Mitigation & Alert Disposition Actions
  app.post(
    '/api/admin/fraud-risk/action',
    requireAuth,
    requireAdminPermission('moderation', 'users', 'treasury'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const adminUser = req.authUser!;
      const action = sanitizeText(req.body?.action, 40) as FraudRiskActionType;
      const alertId = sanitizeText(req.body?.alertId, 120);
      const userId = sanitizeText(req.body?.userId, 120);
      const note = sanitizeText(req.body?.note, 240);
      const window = clampWindow(req.body?.window);

      if (action === 'lock_wallet' || action === 'unlock_wallet') {
        if (!userId) {
          res.status(400).json({ error: 'A valid userId is required to lock or unlock a wallet.' });
          return;
        }
        const target = db.users.find((u) => u.id === userId);
        if (!target) {
          res.status(404).json({ error: 'User account not found.' });
          return;
        }
        if (target.role === 'admin') {
          res.status(403).json({ error: 'Master Admin wallet cannot be locked via Fraud Engine.' });
          return;
        }
        const shouldLock = action === 'lock_wallet';
        target.walletLocked = shouldLock;
        const notif = createNotification({
          userId: target.id,
          title: shouldLock ? 'Wallet Temporarily Held for Security Review' : 'Wallet Security Hold Lifted',
          body: shouldLock
            ? 'Our Risk Desk placed a temporary security hold on your wallet. Please contact support to verify recent activity.'
            : 'Your wallet review is complete and normal bookings/payouts have resumed.',
          category: 'verification',
        });
        broadcastEvent({ type: 'notification:reminder', payload: notif }, [target.id]);
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'FRAUD_RISK_ACTION_TAKEN',
          targetId: target.id,
          outcome: 'allowed',
          detail: `${shouldLock ? 'Locked' : 'Unlocked'} wallet for ${target.name} via Fraud & Risk Engine${note ? `: ${note}` : ''}.`,
        });
        saveDatabase();
        res.json({
          message: `${shouldLock ? 'Locked' : 'Unlocked'} wallet for ${target.name}.`,
          overview: buildFraudRiskOverview(window),
        });
        return;
      }

      const dispositionByAction: Record<string, FraudDispositionStatus> = {
        mark_reviewed: 'reviewed',
        escalate_alert: 'escalated',
        dismiss_alert: 'dismissed',
        reopen_alert: 'open',
      };
      const nextStatus = dispositionByAction[action];
      if (!nextStatus) {
        res.status(400).json({ error: 'Unsupported Fraud & Risk action.' });
        return;
      }
      if (!alertId) {
        res.status(400).json({ error: 'A valid alertId is required for disposition actions.' });
        return;
      }
      const list = db.fraudRiskDispositions || [];
      const idx = list.findIndex((d) => d.alertId === alertId);
      const record = {
        alertId,
        status: nextStatus,
        note: note || undefined,
        updatedAt: new Date().toISOString(),
        updatedBy: adminUser.name,
      };
      if (idx >= 0) {
        list[idx] = record;
      } else {
        list.push(record);
      }
      db.fraudRiskDispositions = list.slice(-300);

      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'FRAUD_RISK_ACTION_TAKEN',
        targetId: alertId,
        outcome: 'allowed',
        detail: `Marked risk alert ${alertId} as ${nextStatus}${note ? `: ${note}` : ''}.`,
      });
      saveDatabase();
      res.json({
        message: `Risk alert marked ${nextStatus}.`,
        overview: buildFraudRiskOverview(window),
      });
    },
  );
}
