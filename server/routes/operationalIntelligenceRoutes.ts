import type express from 'express';

import type {
  AdminPermissionKey,
  VisitRecord,
} from '../../src/types/grow-life.ts';
import type {
  AutoBackupProviderCategory,
  OperationalAnomaly,
  OperationalDailyPoint,
  OperationalDisciplineMetric,
  OperationalHealthComponent,
  OperationalHealthStatus,
  OperationalIntelligenceSnapshot,
  OperationalProviderSnapshot,
  OperationalRecommendation,
  OperationalServiceMetric,
  OperationalWindow,
} from '../../src/types/operationalIntelligence.ts';
import { isStaffRestrictedFrom } from '../../src/utils/adminPermissions.ts';
import {
  appendAuditLog,
  requireAuth,
  sanitizeText,
  SERVICE_DEBIT_INR,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';
import { db, getActiveAutoBackupPolicy, saveDatabase, SERVICES_CATALOG } from '../store.ts';
import {
  applyAutoBackupAssignment,
  computeAutoBackupIntelligence,
  DISCIPLINE_CATALOG,
  findRankedBackupCandidates,
  isValidDiscipline,
  STANDARD_DUTY_SLOTS,
} from './autoBackupEngine.ts';

const ALLOWED_WINDOWS = new Set<OperationalWindow>(['7d', '30d', 'all']);

const DISCIPLINE_LABELS: Record<string, string> = {
  allopathic: 'Doctors (MBBS/MD)',
  pediatrics: 'Pediatrics',
  gynecology: 'Gynecology',
  nursing: 'Nursing Care',
  physiotherapy: 'Physiotherapy',
  ayurveda: 'Ayurveda',
  homeopathy: 'Homeopathy',
  dental: 'Dental Care',
  psychology: 'Psychology',
  'lab-diagnostics': 'Lab & Diagnostics',
  ambulance: 'Ambulance Fleet',
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function round2(value: number): number {
  return Number((Number.isFinite(value) ? value : 0).toFixed(2));
}

function parseWindow(raw: unknown): OperationalWindow {
  if (typeof raw === 'string' && ALLOWED_WINDOWS.has(raw as OperationalWindow)) {
    return raw as OperationalWindow;
  }
  return '30d';
}

function formatDayLabel(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return dt.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function isVisitInWindow(visit: VisitRecord, cutoffMs: number): boolean {
  if (cutoffMs <= 0) return true;
  const ts = Date.parse(visit.createdAt || visit.scheduledAt || '');
  if (!Number.isFinite(ts)) return false;
  return ts >= cutoffMs;
}

function computeIntelligenceSnapshot(windowKey: OperationalWindow): OperationalIntelligenceSnapshot {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const windowDays = windowKey === '7d' ? 7 : windowKey === '30d' ? 30 : 0;
  const cutoffMs = windowDays > 0 ? now - windowDays * 24 * 60 * 60 * 1000 : 0;

  const visits = db.visits.filter((v) => isVisitInWindow(v, cutoffMs));
  const totalVisits = visits.length;
  const completedVisits = visits.filter((v) => v.status === 'completed');
  const activeVisits = visits.filter(
    (v) => v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress',
  );
  const cancelledVisits = visits.filter((v) => v.status === 'cancelled');
  const delayedVisits = visits.filter(
    (v) =>
      v.fulfillmentStatus === 'delayed' ||
      (typeof v.delayMinutes === 'number' && v.delayMinutes >= 15 && v.status !== 'cancelled'),
  );
  const pendingAcceptanceVisits = activeVisits.filter(
    (v) => v.status === 'scheduled' && (!v.dispatchDecision || v.dispatchDecision === 'pending'),
  );
  const pendingAmbulanceVisits = pendingAcceptanceVisits.filter(
    (v) => v.serviceId === 'ambulance-service',
  );
  const reassignedVisits = visits.filter(
    (v) =>
      Boolean(v.backupStaffId) ||
      v.fulfillmentStatus === 'backup_assigned' ||
      (Array.isArray(v.reassignmentHistory) && v.reassignmentHistory.length > 0),
  );
  const providerFailureCancels = cancelledVisits.filter(
    (v) =>
      v.walletFeeState === 'waived_provider_failure' ||
      v.cancellationInfo?.reasonCode === 'clinician_cancelled' ||
      v.cancellationInfo?.reasonCode === 'provider_no_show' ||
      v.cancellationInfo?.reasonCode === 'provider_delayed_over_30m',
  );

  // Latency & ETA calculations
  const etaSamples = activeVisits
    .map((v) => v.routeMetrics?.etaMinutes)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
  const avgEtaMinutes =
    etaSamples.length > 0
      ? round2(etaSamples.reduce((sum, n) => sum + n, 0) / etaSamples.length)
      : 0;

  const delaySamples = delayedVisits
    .map((v) => v.delayMinutes ?? 0)
    .filter((n) => n > 0);
  const avgDelayMinutes =
    delaySamples.length > 0
      ? round2(delaySamples.reduce((sum, n) => sum + n, 0) / delaySamples.length)
      : 0;

  const acceptLatencySamples: number[] = [];
  for (const v of visits) {
    if (!v.acceptedAt || !v.createdAt) continue;
    const createdMs = Date.parse(v.createdAt);
    const acceptedMs = Date.parse(v.acceptedAt);
    if (Number.isFinite(createdMs) && Number.isFinite(acceptedMs) && acceptedMs >= createdMs) {
      const minutes = (acceptedMs - createdMs) / 60_000;
      if (minutes <= 24 * 60) {
        acceptLatencySamples.push(minutes);
      }
    }
  }
  const avgAcceptLatencyMinutes =
    acceptLatencySamples.length > 0
      ? round2(acceptLatencySamples.reduce((a, b) => a + b, 0) / acceptLatencySamples.length)
      : null;

  const deliveredOrActive = totalVisits - cancelledVisits.length;
  const onTimeCount = visits.filter(
    (v) =>
      v.status !== 'cancelled' &&
      v.fulfillmentStatus !== 'delayed' &&
      (v.delayMinutes ?? 0) < 15,
  ).length;
  const onTimeRatePct =
    deliveredOrActive > 0 ? round2((onTimeCount / deliveredOrActive) * 100) : 100;
  const cancellationRatePct =
    totalVisits > 0 ? round2((cancelledVisits.length / totalVisits) * 100) : 0;
  const completionRatePct =
    totalVisits > 0 ? round2((completedVisits.length / totalVisits) * 100) : 100;

  // Dual-side ₹5 + ₹5 fee reconciliation
  const expectedTotalFeesInr = round2(completedVisits.length * SERVICE_DEBIT_INR * 2);
  let patientFeesCollectedInr = 0;
  let providerFeesCollectedInr = 0;
  let unreconciledVisitsCount = 0;
  let ambulanceCompletedCount = 0;
  let ambulanceFeesCollectedInr = 0;

  for (const v of completedVisits) {
    const patFee = Number(v.patientDebitInr ?? 0);
    const provFee = Number(v.staffDebitInr ?? 0);
    patientFeesCollectedInr += patFee;
    providerFeesCollectedInr += provFee;
    if (patFee < SERVICE_DEBIT_INR || provFee < SERVICE_DEBIT_INR) {
      unreconciledVisitsCount += 1;
    }
    if (v.serviceId === 'ambulance-service') {
      ambulanceCompletedCount += 1;
      ambulanceFeesCollectedInr += patFee + provFee;
    }
  }
  patientFeesCollectedInr = round2(patientFeesCollectedInr);
  providerFeesCollectedInr = round2(providerFeesCollectedInr);
  const actualTotalFeesInr = round2(patientFeesCollectedInr + providerFeesCollectedInr);
  const shortfallInr = round2(Math.max(0, expectedTotalFeesInr - actualTotalFeesInr));
  const reconciliationRatePct =
    expectedTotalFeesInr > 0
      ? round2(Math.min(100, (actualTotalFeesInr / expectedTotalFeesInr) * 100))
      : 100;

  const videoCompletedCount = db.videoConsults.filter((vc) => {
    if (vc.status !== 'completed') return false;
    if (cutoffMs <= 0) return true;
    const ts = Date.parse(vc.endedAt || vc.startedAt || '');
    return Number.isFinite(ts) && ts >= cutoffMs;
  }).length;
  const videoFeesExpectedInr = round2(videoCompletedCount * SERVICE_DEBIT_INR * 2);

  const activeCarePassesCount = db.users.filter(
    (u) => u.subscription?.status === 'active',
  ).length;
  const monthlyCarePassMrrInr = round2(activeCarePassesCount * 49);

  // Support SLA
  const tickets = db.supportTickets.filter((t) => {
    if (cutoffMs <= 0) return true;
    const ts = Date.parse(t.createdAt || '');
    return !Number.isFinite(ts) || ts >= cutoffMs;
  });
  const openTickets = tickets.filter((t) => t.status === 'assigned_to_human').length;
  const inProgressTickets = tickets.filter((t) => t.status === 'in_progress').length;
  const resolvedTickets = tickets.filter((t) => t.status === 'resolved').length;
  const callbackRequestsOpen = tickets.filter(
    (t) => t.status !== 'resolved' && Boolean(t.callbackRequested),
  ).length;
  const resolutionRatePct =
    tickets.length > 0 ? round2((resolvedTickets / tickets.length) * 100) : 100;

  // Fleet & discipline utilization
  const busyStaffIds = new Set(
    db.visits
      .filter((v) => v.status === 'en_route' || v.status === 'in_progress')
      .map((v) => v.backupStaffId || v.staffId)
      .filter((id): id is string => Boolean(id)),
  );
  const disciplineMap = new Map<string, typeof db.staff>();
  for (const s of db.staff) {
    const key = s.discipline || 'allopathic';
    const arr = disciplineMap.get(key) || [];
    arr.push(s);
    disciplineMap.set(key, arr);
  }

  const byDiscipline: OperationalDisciplineMetric[] = Array.from(disciplineMap.entries())
    .map(([discipline, members]) => {
      const verifiedCount = members.filter((m) => m.verificationStatus === 'verified').length;
      const pendingKycCount = members.filter((m) => m.verificationStatus === 'pending').length;
      const busyCount = members.filter(
        (m) => m.verificationStatus === 'verified' && busyStaffIds.has(m.id),
      ).length;
      const availableCount = members.filter(
        (m) =>
          m.verificationStatus === 'verified' &&
          (!m.dutyStatus || m.dutyStatus === 'on_duty') &&
          !busyStaffIds.has(m.id),
      ).length;
      const onBreakCount = members.filter((m) => m.dutyStatus === 'on_break').length;
      const offlineCount = members.filter((m) => m.dutyStatus === 'offline').length;
      const lowWalletCount = members.filter((m) => (m.walletBalanceInr ?? 200) < SERVICE_DEBIT_INR).length;
      const avgRating =
        members.length > 0
          ? round2(members.reduce((sum, m) => sum + (m.rating || 0), 0) / members.length)
          : 0;
      const avgWalletBalanceInr =
        members.length > 0
          ? round2(members.reduce((sum, m) => sum + (m.walletBalanceInr ?? 200), 0) / members.length)
          : 0;
      const totalCompletedTrips = members.reduce((sum, m) => sum + (m.completedVisits || 0), 0);

      return {
        discipline,
        label: DISCIPLINE_LABELS[discipline] || discipline,
        totalProviders: members.length,
        verifiedCount,
        pendingKycCount,
        availableCount,
        busyCount,
        onBreakCount,
        offlineCount,
        lowWalletCount,
        avgRating,
        avgWalletBalanceInr,
        totalCompletedTrips,
      };
    })
    .sort((a, b) => b.totalProviders - a.totalProviders);

  // Service line metrics
  const byService: OperationalServiceMetric[] = SERVICES_CATALOG.map((svc) => {
    const svcVisits = visits.filter((v) => v.serviceId === svc.id);
    const svcCompleted = svcVisits.filter((v) => v.status === 'completed');
    const svcActive = svcVisits.filter(
      (v) => v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress',
    );
    const svcCancelled = svcVisits.filter((v) => v.status === 'cancelled');
    const svcDelayed = svcVisits.filter(
      (v) => v.fulfillmentStatus === 'delayed' || (v.delayMinutes ?? 0) >= 15,
    );
    const grossVolumeInr = round2(
      svcCompleted.reduce((sum, v) => sum + Number(v.amountPaidInr || 0), 0),
    );
    const dualFeesCollectedInr = round2(
      svcCompleted.reduce(
        (sum, v) => sum + Number(v.patientDebitInr ?? 0) + Number(v.staffDebitInr ?? 0),
        0,
      ),
    );
    const svcProviders = db.staff.filter(
      (s) => s.verificationStatus === 'verified' && s.serviceIds.includes(svc.id),
    );
    const onDutyProvidersCount = svcProviders.filter(
      (s) => s.dutyStatus !== 'offline',
    ).length;
    const avgRating =
      svcProviders.length > 0
        ? round2(svcProviders.reduce((sum, s) => sum + (s.rating || 0), 0) / svcProviders.length)
        : 0;
    const utilizationRatioPct =
      onDutyProvidersCount > 0
        ? clampScore((svcActive.length / onDutyProvidersCount) * 100)
        : svcActive.length > 0
          ? 100
          : 0;

    return {
      serviceId: svc.id,
      serviceName: svc.name,
      shortName: svc.shortName,
      totalVisits: svcVisits.length,
      completedVisits: svcCompleted.length,
      activeVisits: svcActive.length,
      cancelledVisits: svcCancelled.length,
      delayedVisits: svcDelayed.length,
      grossVolumeInr,
      dualFeesCollectedInr,
      verifiedProvidersCount: svcProviders.length,
      onDutyProvidersCount,
      avgRating,
      utilizationRatioPct,
    };
  }).sort((a, b) => b.grossVolumeInr - a.grossVolumeInr || b.totalVisits - a.totalVisits);

  // Daily trend (last 7 days for 7d window, else last 14 days)
  const trendDays = windowKey === '7d' ? 7 : 14;
  const dailyMap = new Map<string, OperationalDailyPoint>();
  for (let i = trendDays - 1; i >= 0; i -= 1) {
    const dayDate = new Date(now - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    dailyMap.set(dayDate, {
      date: dayDate,
      label: formatDayLabel(dayDate),
      bookings: 0,
      completed: 0,
      cancelled: 0,
      delayed: 0,
      grossInr: 0,
      patientFeesInr: 0,
      providerFeesInr: 0,
      totalFeesInr: 0,
    });
  }
  for (const v of visits) {
    const dateKey = (v.createdAt || v.scheduledAt || '').slice(0, 10);
    const point = dailyMap.get(dateKey);
    if (!point) continue;
    point.bookings += 1;
    if (v.status === 'completed') {
      point.completed += 1;
      point.grossInr = round2(point.grossInr + Number(v.amountPaidInr || 0));
      const pf = Number(v.patientDebitInr ?? 0);
      const sf = Number(v.staffDebitInr ?? 0);
      point.patientFeesInr = round2(point.patientFeesInr + pf);
      point.providerFeesInr = round2(point.providerFeesInr + sf);
      point.totalFeesInr = round2(point.patientFeesInr + point.providerFeesInr);
    } else if (v.status === 'cancelled') {
      point.cancelled += 1;
    }
    if (v.fulfillmentStatus === 'delayed' || (v.delayMinutes ?? 0) >= 15) {
      point.delayed += 1;
    }
  }
  const dailyTrend = Array.from(dailyMap.values());

  // Provider risk & top performers
  const riskProviders: OperationalProviderSnapshot[] = [];
  const verifiedProviders: OperationalProviderSnapshot[] = [];
  for (const s of db.staff) {
    const riskReasons: string[] = [];
    const wallet = Number(s.walletBalanceInr ?? 200);
    const strikes = Number(s.conductStrikes ?? 0);
    if (wallet < SERVICE_DEBIT_INR) {
      riskReasons.push(`Wallet ₹${wallet} below ₹${SERVICE_DEBIT_INR} minimum`);
    } else if (wallet < SERVICE_DEBIT_INR * 3) {
      riskReasons.push(`Low ₹${wallet} fee buffer`);
    }
    if (strikes >= 1) {
      riskReasons.push(`${strikes} conduct strike${strikes === 1 ? '' : 's'}`);
    }
    if (s.rating > 0 && s.rating < 4.2) {
      riskReasons.push(`Rating ${s.rating.toFixed(1)} below 4.2 target`);
    }
    if (s.verificationStatus === 'pending') {
      riskReasons.push('Pending KYC verification');
    }

    const snap: OperationalProviderSnapshot = {
      staffId: s.id,
      name: s.name,
      roleTitle: s.roleTitle,
      discipline: s.discipline,
      dutyStatus: s.dutyStatus || 'on_duty',
      walletBalanceInr: round2(wallet),
      rating: round2(s.rating || 0),
      conductStrikes: strikes,
      completedVisits: s.completedVisits || 0,
      riskReasons,
    };

    if (riskReasons.length > 0) {
      riskProviders.push(snap);
    }
    if (s.verificationStatus === 'verified') {
      verifiedProviders.push(snap);
    }
  }
  riskProviders.sort((a, b) => b.riskReasons.length - a.riskReasons.length || a.walletBalanceInr - b.walletBalanceInr);
  const topPerformers = verifiedProviders
    .sort((a, b) => b.rating - a.rating || b.completedVisits - a.completedVisits)
    .slice(0, 5);

  // Fleet totals for health score
  const totalVerifiedStaff = db.staff.filter((s) => s.verificationStatus === 'verified').length;
  const totalOnDutyStaff = db.staff.filter(
    (s) => s.verificationStatus === 'verified' && s.dutyStatus !== 'offline',
  ).length;
  const pendingKycCount = db.staff.filter((s) => s.verificationStatus === 'pending').length;
  const lowWalletStaffCount = db.staff.filter(
    (s) => s.verificationStatus === 'verified' && (s.walletBalanceInr ?? 200) < SERVICE_DEBIT_INR,
  ).length;
  const lowWalletPatientCount = db.users.filter(
    (u) => u.role === 'patient' && (u.walletBalanceInr ?? 0) < SERVICE_DEBIT_INR,
  ).length;

  const fleetReadinessPct =
    totalVerifiedStaff > 0
      ? clampScore(((totalOnDutyStaff - lowWalletStaffCount * 0.5) / totalVerifiedStaff) * 100)
      : 100;
  const dispatchScore = clampScore(
    100 -
      pendingAmbulanceVisits.length * 22 -
      Math.max(0, pendingAcceptanceVisits.length - pendingAmbulanceVisits.length) * 8 -
      delayedVisits.length * 10,
  );
  const fulfillmentScore = clampScore(
    onTimeRatePct * 0.65 + (100 - cancellationRatePct) * 0.35,
  );
  const feesScore = clampScore(reconciliationRatePct);
  const supportScore = clampScore(
    resolutionRatePct - callbackRequestsOpen * 12 - openTickets * 4,
  );

  const components: OperationalHealthComponent[] = [
    {
      id: 'dispatch',
      label: 'Dispatch SLA',
      score: dispatchScore,
      weightPct: 25,
      summary: `${pendingAcceptanceVisits.length} awaiting accept · ${delayedVisits.length} delayed`,
    },
    {
      id: 'fulfillment',
      label: 'Fulfillment Reliability',
      score: fulfillmentScore,
      weightPct: 25,
      summary: `${onTimeRatePct}% on-time · ${cancellationRatePct}% cancelled`,
    },
    {
      id: 'fleet',
      label: 'Fleet Readiness',
      score: fleetReadinessPct,
      weightPct: 20,
      summary: `${totalOnDutyStaff}/${totalVerifiedStaff} on duty · ${lowWalletStaffCount} low wallet`,
    },
    {
      id: 'fees',
      label: '₹5+₹5 Fee Integrity',
      score: feesScore,
      weightPct: 15,
      summary: `${reconciliationRatePct}% reconciled (${unreconciledVisitsCount} shortfall)`,
    },
    {
      id: 'support',
      label: 'Support Responsiveness',
      score: supportScore,
      weightPct: 15,
      summary: `${openTickets} open · ${callbackRequestsOpen} callback urgent`,
    },
  ];

  const overallScore = clampScore(
    components.reduce((sum, c) => sum + c.score * (c.weightPct / 100), 0),
  );
  const status: OperationalHealthStatus =
    overallScore >= 82 ? 'optimal' : overallScore >= 60 ? 'watch' : 'critical';

  // Actionable anomaly queue
  const anomalies: OperationalAnomaly[] = [];
  if (pendingAmbulanceVisits.length > 0) {
    anomalies.push({
      id: 'anom-pending-ambulance',
      severity: 'critical',
      category: 'fleet',
      title: 'Emergency ambulance requests awaiting dispatch accept',
      detail: `${pendingAmbulanceVisits.length} active ambulance trip${pendingAmbulanceVisits.length === 1 ? '' : 's'} still pending operator acceptance.`,
      metricValue: `${pendingAmbulanceVisits.length} trip${pendingAmbulanceVisits.length === 1 ? '' : 's'}`,
      targetView: 'fleet',
      actionLabel: 'Open Fleet Map',
      detectedAt: nowIso,
    });
  }
  if (delayedVisits.length > 0) {
    anomalies.push({
      id: 'anom-delayed-visits',
      severity: delayedVisits.length >= 2 || avgDelayMinutes >= 30 ? 'critical' : 'warning',
      category: 'dispatch',
      title: 'Active or recent visits experiencing delays',
      detail: `${delayedVisits.length} visit${delayedVisits.length === 1 ? '' : 's'} flagged delayed with an average delay of ${avgDelayMinutes} min.`,
      metricValue: `${avgDelayMinutes}m avg`,
      targetView: 'visits',
      actionLabel: 'Manage Visits',
      detectedAt: nowIso,
    });
  }
  if (pendingAcceptanceVisits.length - pendingAmbulanceVisits.length > 0) {
    const count = pendingAcceptanceVisits.length - pendingAmbulanceVisits.length;
    anomalies.push({
      id: 'anom-pending-dispatch',
      severity: count >= 3 ? 'warning' : 'info',
      category: 'dispatch',
      title: 'Scheduled bookings pending provider acceptance',
      detail: `${count} home care booking${count === 1 ? '' : 's'} waiting for doctor/staff confirmation.`,
      metricValue: `${count} pending`,
      targetView: 'visits',
      actionLabel: 'Review Queue',
      detectedAt: nowIso,
    });
  }
  if (lowWalletStaffCount > 0) {
    anomalies.push({
      id: 'anom-low-wallet-staff',
      severity: 'warning',
      category: 'wallet',
      title: 'Verified providers below ₹5 platform fee minimum',
      detail: `${lowWalletStaffCount} provider/ambulance account${lowWalletStaffCount === 1 ? '' : 's'} cannot accept new bookings until topped up.`,
      metricValue: `${lowWalletStaffCount} blocked`,
      targetView: 'staff',
      actionLabel: 'View Providers',
      detectedAt: nowIso,
    });
  }
  if (unreconciledVisitsCount > 0 || shortfallInr > 0) {
    anomalies.push({
      id: 'anom-fee-shortfall',
      severity: shortfallInr >= 20 ? 'critical' : 'warning',
      category: 'fees',
      title: 'Dual-side ₹5+₹5 fee reconciliation shortfall',
      detail: `${unreconciledVisitsCount} completed visit${unreconciledVisitsCount === 1 ? '' : 's'} collected less than ₹${SERVICE_DEBIT_INR * 2} total across patient + provider wallets.`,
      metricValue: `₹${shortfallInr} short`,
      targetView: 'treasury',
      actionLabel: 'Audit Treasury',
      detectedAt: nowIso,
    });
  }
  if (callbackRequestsOpen > 0) {
    anomalies.push({
      id: 'anom-callback-urgent',
      severity: 'warning',
      category: 'support',
      title: 'Urgent human callback requests open',
      detail: `${callbackRequestsOpen} patient/provider support ticket${callbackRequestsOpen === 1 ? '' : 's'} requested a direct coordinator callback.`,
      metricValue: `${callbackRequestsOpen} open`,
      targetView: 'moderation',
      actionLabel: 'Open Support',
      detectedAt: nowIso,
    });
  }
  if (pendingKycCount > 0) {
    anomalies.push({
      id: 'anom-pending-kyc',
      severity: pendingKycCount >= 4 ? 'warning' : 'info',
      category: 'kyc',
      title: 'Clinician & ambulance KYC applications awaiting review',
      detail: `${pendingKycCount} provider onboarding profile${pendingKycCount === 1 ? '' : 's'} waiting for document verification.`,
      metricValue: `${pendingKycCount} queued`,
      targetView: 'staff',
      actionLabel: 'Verify KYC',
      detectedAt: nowIso,
    });
  }
  if (lowWalletPatientCount > 0) {
    anomalies.push({
      id: 'anom-low-wallet-patients',
      severity: 'info',
      category: 'wallet',
      title: 'Patients below ₹5 booking reserve',
      detail: `${lowWalletPatientCount} patient wallet${lowWalletPatientCount === 1 ? '' : 's'} need a top-up before confirming new visits or ambulance dispatches.`,
      metricValue: `${lowWalletPatientCount} accounts`,
      targetView: 'users',
      actionLabel: 'Open Wallets',
      detectedAt: nowIso,
    });
  }
  if (providerFailureCancels.length > 0) {
    anomalies.push({
      id: 'anom-provider-cancels',
      severity: 'warning',
      category: 'quality',
      title: 'Provider-failure cancellations detected',
      detail: `${providerFailureCancels.length} booking${providerFailureCancels.length === 1 ? '' : 's'} refunded with ₹0 fee due to clinician delay, no-show, or cancellation.`,
      metricValue: `${providerFailureCancels.length} refund${providerFailureCancels.length === 1 ? '' : 's'}`,
      targetView: 'visits',
      actionLabel: 'Inspect Visits',
      detectedAt: nowIso,
    });
  }

  const severityRank: Record<string, number> = { critical: 0, warning: 1, info: 2 };
  anomalies.sort((a, b) => (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3));

  // Rule-based operational recommendations
  const recommendations: OperationalRecommendation[] = [];
  if (pendingAmbulanceVisits.length > 0) {
    recommendations.push({
      id: 'rec-amb-dispatch',
      priority: 'high',
      title: 'Assign idle ALS/BLS ambulance immediately',
      action: 'Open the Live Ambulance Fleet Map and confirm operator dispatch for waiting emergency trips.',
      impactLabel: 'Protects emergency response SLA',
      targetView: 'fleet',
    });
  }
  if (pendingKycCount > 0) {
    recommendations.push({
      id: 'rec-kyc-capacity',
      priority: pendingKycCount >= 3 ? 'high' : 'medium',
      title: 'Clear pending provider KYC queue',
      action: `Approving the ${pendingKycCount} pending clinician/ambulance profile${pendingKycCount === 1 ? '' : 's'} adds on-duty capacity and lowers average ETAs.`,
      impactLabel: `+${pendingKycCount} active provider${pendingKycCount === 1 ? '' : 's'}`,
      targetView: 'staff',
    });
  }
  if (lowWalletStaffCount > 0) {
    recommendations.push({
      id: 'rec-staff-wallet',
      priority: 'high',
      title: 'Notify low-balance providers to top up above ₹5',
      action: 'Providers under ₹5 cannot accept bookings under the ₹5-per-side platform fee policy.',
      impactLabel: `Unblocks ${lowWalletStaffCount} provider${lowWalletStaffCount === 1 ? '' : 's'}`,
      targetView: 'staff',
    });
  }
  if (unreconciledVisitsCount > 0) {
    recommendations.push({
      id: 'rec-fee-audit',
      priority: 'medium',
      title: 'Reconcile ₹5+₹5 dual-side platform fees',
      action: `Review ${unreconciledVisitsCount} completed visit${unreconciledVisitsCount === 1 ? '' : 's'} in Treasury to confirm patient and provider fee settlements match.`,
      impactLabel: `Recover ₹${shortfallInr}`,
      targetView: 'treasury',
    });
  }
  if (callbackRequestsOpen > 0 || openTickets > 0) {
    recommendations.push({
      id: 'rec-support-callbacks',
      priority: callbackRequestsOpen > 0 ? 'high' : 'medium',
      title: 'Resolve open support & callback queue',
      action: `Handle ${callbackRequestsOpen} urgent callback${callbackRequestsOpen === 1 ? '' : 's'} and ${openTickets} open ticket${openTickets === 1 ? '' : 's'} to keep patient trust high.`,
      impactLabel: `${resolutionRatePct}% resolved`,
      targetView: 'moderation',
    });
  }
  if (recommendations.length === 0) {
    recommendations.push({
      id: 'rec-healthy',
      priority: 'low',
      title: 'Operations running smoothly across all service lines',
      action: 'Continue monitoring daily settlement batches and fleet coverage during peak evening hours.',
      impactLabel: 'All SLAs on target',
      targetView: 'treasury',
    });
  }

  const autoBackup = computeAutoBackupIntelligence();
  if (autoBackup.summary.unbackedAtRiskCount > 0) {
    anomalies.unshift({
      id: 'anom-unbacked-at-risk',
      severity: autoBackup.backupQueue.some((q) => q.needsBackup && q.riskLevel === 'critical')
        ? 'critical'
        : 'warning',
      category: 'dispatch',
      title: 'At-risk visits without assigned backup provider',
      detail: `${autoBackup.summary.unbackedAtRiskCount} active booking${autoBackup.summary.unbackedAtRiskCount === 1 ? '' : 's'} need a nearby slot-matched doctor, staff, or ambulance backup.`,
      metricValue: `${autoBackup.summary.unbackedAtRiskCount} unbacked`,
      targetView: 'visits',
      actionLabel: 'Inspect Dispatch',
      detectedAt: nowIso,
    });
    recommendations.unshift({
      id: 'rec-auto-backup-run',
      priority: 'high',
      title: 'Trigger Auto-Backup for unbacked at-risk visits',
      action: `Assign nearest verified slot-matched backups (avg ${autoBackup.summary.avgRecommendedDistanceKm} km away) right from the Auto-Backup panel below.`,
      impactLabel: `${autoBackup.summary.unbackedAtRiskCount} visit${autoBackup.summary.unbackedAtRiskCount === 1 ? '' : 's'} protected`,
      targetView: 'visits',
    });
  }
  if (autoBackup.summary.slotGapsCount > 0) {
    anomalies.push({
      id: 'anom-slot-coverage-gap',
      severity: 'warning',
      category: 'fleet',
      title: 'Qualification stream slot backup gap detected',
      detail: `${autoBackup.summary.slotGapsCount} exact stream/slot bucket${autoBackup.summary.slotGapsCount === 1 ? '' : 's'} have zero backup headroom (cross-stream substitution is strictly disabled).`,
      metricValue: `${autoBackup.summary.slotGapsCount} gap${autoBackup.summary.slotGapsCount === 1 ? '' : 's'}`,
      targetView: 'staff',
      actionLabel: 'Review Roster',
      detectedAt: nowIso,
    });
  }

  return {
    generatedAt: nowIso,
    window: windowKey,
    health: {
      overallScore,
      status,
      components,
    },
    dispatchSla: {
      totalVisits,
      completedVisits: completedVisits.length,
      activeVisits: activeVisits.length,
      cancelledVisits: cancelledVisits.length,
      delayedVisits: delayedVisits.length,
      pendingAcceptanceCount: pendingAcceptanceVisits.length,
      reassignedCount: reassignedVisits.length,
      providerFailureCancels: providerFailureCancels.length,
      onTimeRatePct,
      cancellationRatePct,
      completionRatePct,
      avgEtaMinutes,
      avgDelayMinutes,
      avgAcceptLatencyMinutes,
    },
    feeReconciliation: {
      perSideFeeInr: SERVICE_DEBIT_INR,
      completedVisitsCount: completedVisits.length,
      expectedTotalFeesInr,
      patientFeesCollectedInr,
      providerFeesCollectedInr,
      actualTotalFeesInr,
      shortfallInr,
      reconciliationRatePct,
      unreconciledVisitsCount,
      ambulanceCompletedCount,
      ambulanceFeesCollectedInr: round2(ambulanceFeesCollectedInr),
      videoCompletedCount,
      videoFeesExpectedInr,
      activeCarePassesCount,
      monthlyCarePassMrrInr,
    },
    supportSla: {
      totalTickets: tickets.length,
      openTickets,
      inProgressTickets,
      callbackRequestsOpen,
      resolvedTickets,
      resolutionRatePct,
    },
    anomalies,
    byService,
    byDiscipline,
    dailyTrend,
    riskProviders: riskProviders.slice(0, 8),
    topPerformers,
    recommendations: recommendations.slice(0, 5),
    autoBackup,
  };
}

const ALLOWED_PROVIDER_CATEGORIES = new Set<AutoBackupProviderCategory>([
  'doctor',
  'staff',
  'ambulance',
]);

export function registerOperationalIntelligenceRoutes(
  app: express.Express,
  requireAdminPermission: (
    ...requiredAny: AdminPermissionKey[]
  ) => (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => void,
  broadcastEvent?: BroadcastFn,
): void {
  app.get(
    '/api/admin/operational-intelligence',
    requireAuth,
    requireAdminPermission('overview'),
    (req: AuthenticatedRequest, res) => {
      const windowKey = parseWindow(req.query.window);
      const snapshot = computeIntelligenceSnapshot(windowKey);
      res.json(snapshot);
    },
  );

  app.patch(
    '/api/admin/operational-intelligence/auto-backup-policy',
    requireAuth,
    requireAdminPermission('overview'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.authUser!;
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const current = getActiveAutoBackupPolicy();

      const clampNum = (raw: unknown, fallback: number, min: number, max: number, round = false) => {
        const num = Number(raw);
        if (!Number.isFinite(num)) return fallback;
        const clamped = Math.max(min, Math.min(max, num));
        return round ? Math.round(clamped) : Number(clamped.toFixed(1));
      };

      const nextPolicy = {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
        maxRadiusKm: clampNum(body.maxRadiusKm, current.maxRadiusKm, 2, 50),
        maxAmbulanceRadiusKm: clampNum(body.maxAmbulanceRadiusKm, current.maxAmbulanceRadiusKm, 2, 60),
        autoTriggerDelayMinutes: clampNum(
          body.autoTriggerDelayMinutes,
          current.autoTriggerDelayMinutes,
          5,
          60,
          true,
        ),
        requireSlotMatch:
          typeof body.requireSlotMatch === 'boolean'
            ? body.requireSlotMatch
            : current.requireSlotMatch,
        fallbackOutsideSlot:
          typeof body.fallbackOutsideSlot === 'boolean'
            ? body.fallbackOutsideSlot
            : current.fallbackOutsideSlot,
        autoIncludeAmbulances:
          typeof body.autoIncludeAmbulances === 'boolean'
            ? body.autoIncludeAmbulances
            : current.autoIncludeAmbulances,
        strictQualificationLevel:
          typeof body.strictQualificationLevel === 'boolean'
            ? body.strictQualificationLevel
            : current.strictQualificationLevel,
        minWalletInr: clampNum(
          body.minWalletInr,
          current.minWalletInr,
          SERVICE_DEBIT_INR,
          500,
          true,
        ),
        updatedAt: new Date().toISOString(),
        updatedBy: actor.name,
      };

      db.autoBackupPolicy = nextPolicy;
      appendAuditLog({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUTO_BACKUP_POLICY_UPDATED',
        targetId: 'auto-backup-policy',
        outcome: 'allowed',
        detail: `Updated auto-backup policy (enabled=${nextPolicy.enabled}, radius=${nextPolicy.maxRadiusKm}km, ambulance=${nextPolicy.maxAmbulanceRadiusKm}km, delay>=${nextPolicy.autoTriggerDelayMinutes}m, slotMatch=${nextPolicy.requireSlotMatch}, strictQual=${nextPolicy.strictQualificationLevel}).`,
      });
      saveDatabase();

      const windowKey = parseWindow(req.query.window);
      res.json({
        policy: nextPolicy,
        snapshot: computeIntelligenceSnapshot(windowKey),
      });
    },
  );

  app.post(
    '/api/admin/operational-intelligence/auto-backup-simulate',
    requireAuth,
    requireAdminPermission('overview'),
    (req: AuthenticatedRequest, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const rawSlotId = typeof body.slotId === 'string' ? body.slotId.trim() : '';
      const slotId = STANDARD_DUTY_SLOTS.some((s) => s.id === rawSlotId)
        ? rawSlotId
        : 'slot-morning';

      const requiredDiscipline = isValidDiscipline(body.requiredDiscipline)
        ? body.requiredDiscipline
        : undefined;

      const rawCategory =
        typeof body.providerCategory === 'string' ? body.providerCategory.trim() : '';
      const providerCategory = ALLOWED_PROVIDER_CATEGORIES.has(
        rawCategory as AutoBackupProviderCategory,
      )
        ? (rawCategory as AutoBackupProviderCategory)
        : undefined;

      const discMeta = requiredDiscipline
        ? DISCIPLINE_CATALOG.find((d) => d.discipline === requiredDiscipline)
        : undefined;
      const serviceId =
        typeof body.serviceId === 'string' && body.serviceId.trim()
          ? sanitizeText(body.serviceId, 64)
          : discMeta?.defaultServiceId;
      const excludeStaffId =
        typeof body.excludeStaffId === 'string' && body.excludeStaffId.trim()
          ? sanitizeText(body.excludeStaffId, 64)
          : undefined;

      const latNum = Number(body.lat);
      const lngNum = Number(body.lng);
      const lat =
        Number.isFinite(latNum) && latNum >= -90 && latNum <= 90 ? latNum : 12.9784;
      const lng =
        Number.isFinite(lngNum) && lngNum >= -180 && lngNum <= 180 ? lngNum : 77.6408;

      const radiusNum = Number(body.maxRadiusKm);
      const maxRadiusKm =
        Number.isFinite(radiusNum) && radiusNum >= 1 && radiusNum <= 60
          ? radiusNum
          : undefined;

      const candidates = findRankedBackupCandidates({
        serviceId,
        requiredDiscipline,
        providerCategory,
        slotId,
        lat,
        lng,
        maxRadiusKm,
        excludeStaffId,
        limit: 12,
      });

      res.json({
        query: {
          serviceId: serviceId || null,
          requiredDiscipline: requiredDiscipline || null,
          providerCategory: providerCategory || null,
          slotId,
          lat,
          lng,
          maxRadiusKm: maxRadiusKm ?? null,
        },
        candidates,
        eligibleCount: candidates.filter((c) => c.eligible).length,
      });
    },
  );

  app.post(
    '/api/admin/operational-intelligence/auto-backup-assign',
    requireAuth,
    requireAdminPermission('visits', 'fleet', 'overview'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.authUser!;
      if (isStaffRestrictedFrom(actor, 'modify_visit_schedules')) {
        res.status(403).json({
          error: 'Your staff account is restricted from modifying visit schedules or reassigning providers.',
          code: 'STAFF_RESTRICTION_DENIED',
        });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mode = body.mode === 'batch' ? 'batch' : 'single';
      const windowKey = parseWindow(req.query.window || body.window);

      if (mode === 'batch') {
        const intel = computeAutoBackupIntelligence();
        const targets = intel.backupQueue.filter((item) => item.needsBackup);
        const assigned: Array<{ visitId: string; toStaffName: string; distanceKm: number; matchScore: number }> = [];
        const skipped: Array<{ visitId: string; reason: string }> = [];

        for (const item of targets) {
          if (item.category === 'ambulance' && !intel.policy.autoIncludeAmbulances) {
            skipped.push({ visitId: item.visitId, reason: 'Ambulances excluded by policy' });
            continue;
          }
          const result = applyAutoBackupAssignment({
            visitId: item.visitId,
            actor,
            reason: `Batch auto-backup (${item.riskReasons.join(', ')})`,
            broadcastEvent,
          });
          if (result.ok) {
            assigned.push({
              visitId: item.visitId,
              toStaffName: result.backupStaff.name,
              distanceKm: result.match.distanceKm,
              matchScore: result.match.matchScore,
            });
          } else {
            skipped.push({ visitId: item.visitId, reason: result.error });
          }
        }

        res.json({
          mode: 'batch',
          assigned,
          skipped,
          snapshot: computeIntelligenceSnapshot(windowKey),
        });
        return;
      }

      const visitId = sanitizeText(body.visitId, 80);
      if (!visitId) {
        res.status(400).json({ error: 'visitId is required for single auto-backup assignment.' });
        return;
      }
      const backupStaffId =
        typeof body.backupStaffId === 'string' && body.backupStaffId.trim()
          ? sanitizeText(body.backupStaffId, 64)
          : undefined;
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? sanitizeText(body.reason, 180)
          : undefined;

      const result = applyAutoBackupAssignment({
        visitId,
        actor,
        backupStaffId,
        reason,
        broadcastEvent,
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({
        mode: 'single',
        visit: result.visit,
        backupStaff: result.backupStaff,
        match: result.match,
        snapshot: computeIntelligenceSnapshot(windowKey),
      });
    },
  );
}
