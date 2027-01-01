import type express from 'express';

import type {
  AdminPermissionKey,
  VisitRecord,
  WalletTransaction,
} from '../../src/types/grow-life.ts';
import type {
  DailyRevenuePoint,
  FeeStreamBreakdown,
  RefundReasonSummary,
  RevenueHealthBand,
  RevenueIntegrityOverview,
  RevenueIntegrityPolicyConfig,
  RevenueIntegrityWindow,
  RevenueLeakageItem,
  RevenueRemediationAction,
  RevenueStreamId,
} from '../../src/types/revenueIntegrity.ts';
import {
  appendAuditLog,
  createNotification,
  recordWalletTx,
  requireAuth,
  sanitizeText,
  SERVICE_DEBIT_INR,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';
import { db, getActiveRevenueIntegrityPolicy, saveDatabase } from '../store.ts';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampWindow(raw: unknown): RevenueIntegrityWindow {
  if (raw === '7d' || raw === '30d' || raw === '90d' || raw === 'all') return raw;
  return '30d';
}

function windowCutoffMs(window: RevenueIntegrityWindow, nowMs: number): number {
  if (window === 'all') return 0;
  const days = window === '7d' ? 7 : window === '30d' ? 30 : 90;
  return nowMs - days * 86_400_000;
}

function formatDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function formatShortLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00.000Z`);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

function isInWindow(iso: string | undefined | null, cutoffMs: number): boolean {
  if (cutoffMs <= 0) return true;
  if (!iso) return false;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) && ts >= cutoffMs;
}

function getHealthBand(score: number): RevenueHealthBand {
  if (score >= 92) return 'excellent';
  if (score >= 78) return 'healthy';
  if (score >= 58) return 'watch';
  return 'critical';
}

function getVideoFeeSums(
  sessionId: string,
  txByVideoRef: Map<string, WalletTransaction[]>,
): { patientFeeInr: number; providerFeeInr: number } {
  const txs = txByVideoRef.get(sessionId) || [];
  let patientFeeInr = 0;
  let providerFeeInr = 0;
  for (const tx of txs) {
    if (tx.type !== 'debit') continue;
    if (tx.actorRole === 'patient') {
      if (tx.category === 'service_debit_patient') {
        patientFeeInr += Number(tx.amountInr || 0);
      } else if (
        tx.category === 'video_consult_debit' &&
        /platform fee/i.test(tx.description || '')
      ) {
        patientFeeInr += Number(tx.amountInr || 0);
      }
    } else if (tx.actorRole === 'staff') {
      if (tx.category === 'service_debit_staff') {
        providerFeeInr += Number(tx.amountInr || 0);
      } else if (
        tx.category === 'video_consult_debit' &&
        /platform fee/i.test(tx.description || '')
      ) {
        providerFeeInr += Number(tx.amountInr || 0);
      }
    }
  }
  return {
    patientFeeInr: round2(patientFeeInr),
    providerFeeInr: round2(providerFeeInr),
  };
}

function resolveVisitFees(
  v: VisitRecord,
  txByVisitId: Map<string, WalletTransaction[]>,
): { patientFeeInr: number; providerFeeInr: number } {
  let patientFeeInr = Number(v.patientDebitInr ?? 0);
  let providerFeeInr = Number(v.staffDebitInr ?? 0);

  if (v.settlement) {
    patientFeeInr = Math.max(patientFeeInr, Number(v.settlement.patientWalletFeeInr ?? 0));
    providerFeeInr = Math.max(providerFeeInr, Number(v.settlement.staffWalletFeeInr ?? 0));
  }

  const visitTxs = txByVisitId.get(v.id) || [];
  let ledgerPatientDebit = 0;
  let ledgerStaffDebit = 0;
  let ledgerPatientRefund = 0;
  let ledgerStaffReversal = 0;
  for (const tx of visitTxs) {
    if (tx.category === 'service_debit_patient' && tx.type === 'debit') {
      ledgerPatientDebit += Number(tx.amountInr || 0);
    } else if (tx.category === 'service_debit_staff' && tx.type === 'debit') {
      ledgerStaffDebit += Number(tx.amountInr || 0);
    } else if (tx.category === 'staff_fee_reversal' && tx.type === 'credit') {
      ledgerStaffReversal += Number(tx.amountInr || 0);
    } else if (
      tx.category === 'visit_refund' &&
      tx.type === 'credit' &&
      /platform fee|wallet fee/i.test(tx.description || '')
    ) {
      ledgerPatientRefund += Number(tx.amountInr || 0);
    }
  }

  const netLedgerPatient = Math.max(0, ledgerPatientDebit - ledgerPatientRefund);
  const netLedgerStaff = Math.max(0, ledgerStaffDebit - ledgerStaffReversal);
  return {
    patientFeeInr: round2(Math.max(patientFeeInr, netLedgerPatient)),
    providerFeeInr: round2(Math.max(providerFeeInr, netLedgerStaff)),
  };
}

export function buildRevenueIntegrityOverview(
  window: RevenueIntegrityWindow,
  nowMs = Date.now(),
): RevenueIntegrityOverview {
  const policy: RevenueIntegrityPolicyConfig = getActiveRevenueIntegrityPolicy();
  const perSideFee = Math.max(1, Number(policy.perSideFeeInr || SERVICE_DEBIT_INR));
  const cutoffMs = windowCutoffMs(window, nowMs);

  // Index wallet ledger by visitId & video session id for fast accurate checks
  const txByVisitId = new Map<string, WalletTransaction[]>();
  const txByVideoRef = new Map<string, WalletTransaction[]>();

  let ledgerFeeCreditsRecordedInr = 0;
  let ledgerPayoutsDisbursedInr = 0;
  let ledgerRefundsRecordedInr = 0;

  for (const tx of db.walletTransactions) {
    if (tx.visitId) {
      const list = txByVisitId.get(tx.visitId) || [];
      list.push(tx);
      txByVisitId.set(tx.visitId, list);
    }
    if (tx.description) {
      const vidMatch = tx.description.match(/\((vc-[a-zA-Z0-9_-]+)\)/);
      if (vidMatch?.[1]) {
        const list = txByVideoRef.get(vidMatch[1]) || [];
        list.push(tx);
        txByVideoRef.set(vidMatch[1], list);
      }
    }
    if (isInWindow(tx.createdAt, cutoffMs)) {
      if (
        tx.type === 'debit' &&
        (tx.category === 'service_debit_patient' || tx.category === 'service_debit_staff')
      ) {
        ledgerFeeCreditsRecordedInr += Number(tx.amountInr || 0);
      } else if (tx.category === 'staff_payout_settled' && tx.type === 'credit') {
        ledgerPayoutsDisbursedInr += Number(tx.amountInr || 0);
      } else if (tx.category === 'visit_refund' && tx.type === 'credit') {
        ledgerRefundsRecordedInr += Number(tx.amountInr || 0);
      }
    }
  }

  const windowVisits = db.visits.filter((v) =>
    isInWindow(v.settlement?.settledAt || v.createdAt || v.scheduledAt, cutoffMs),
  );
  const completedVisits = windowVisits.filter((v) => v.status === 'completed');

  const windowVideoConsults = db.videoConsults.filter((vc) =>
    isInWindow(vc.endedAt || vc.startedAt, cutoffMs),
  );
  const completedVideos = windowVideoConsults.filter((vc) => vc.status === 'completed');

  // Stream accumulators
  const makeStream = (streamId: RevenueStreamId, label: string): FeeStreamBreakdown => ({
    streamId,
    label,
    completedCount: 0,
    expectedPatientFeesInr: 0,
    collectedPatientFeesInr: 0,
    expectedProviderFeesInr: 0,
    collectedProviderFeesInr: 0,
    expectedTotalFeesInr: 0,
    collectedTotalFeesInr: 0,
    missedFeeCount: 0,
    leakageInr: 0,
    captureRatePct: 100,
  });

  const homeStream = makeStream('homeCare', 'Home Care Services');
  const ambStream = makeStream('ambulance', 'Ambulance Dispatch');
  const videoStream = makeStream('videoConsult', 'Video Consultations');

  const leakageItems: RevenueLeakageItem[] = [];
  let stuckEscrowCount = 0;
  let stuckEscrowInr = 0;
  let payoutMismatchCount = 0;
  let payoutMismatchDeltaInr = 0;
  let missedFeeCount = 0;

  // Audit completed visits for missed per-side ₹5 fees & payout mismatches
  for (const v of completedVisits) {
    const isAmb = v.serviceId === 'ambulance-service';
    const stream = isAmb ? ambStream : homeStream;
    stream.completedCount += 1;
    stream.expectedPatientFeesInr += perSideFee;
    stream.expectedProviderFeesInr += perSideFee;

    const { patientFeeInr, providerFeeInr } = resolveVisitFees(v, txByVisitId);
    const cappedPat = Math.min(patientFeeInr, perSideFee);
    const cappedProv = Math.min(providerFeeInr, perSideFee);
    stream.collectedPatientFeesInr += cappedPat;
    stream.collectedProviderFeesInr += cappedProv;

    const missingPat = Math.max(0, round2(perSideFee - patientFeeInr));
    const missingProv = Math.max(0, round2(perSideFee - providerFeeInr));
    const createdMs = Date.parse(v.settlement?.settledAt || v.createdAt || v.scheduledAt || '');
    const ageHours = Number.isFinite(createdMs) ? Math.max(0, round2((nowMs - createdMs) / 3_600_000)) : 0;

    if (missingPat > 0.01 || missingProv > 0.01) {
      missedFeeCount += 1;
      stream.missedFeeCount += 1;
      const totalMissing = round2(missingPat + missingProv);
      const kind =
        missingPat > 0.01 && missingProv > 0.01
          ? 'missed_both_fees'
          : missingPat > 0.01
            ? 'missed_patient_fee'
            : 'missed_provider_fee';
      leakageItems.push({
        id: `leak-fee-${v.id}`,
        kind,
        severity: totalMissing >= perSideFee * 2 ? 'critical' : 'warning',
        stream: stream.streamId,
        referenceId: v.id,
        patientId: v.patientId,
        patientName: v.patientName,
        staffId: v.staffId,
        staffName: v.staffName,
        serviceName: v.serviceName,
        expectedInr: round2(perSideFee * 2),
        actualInr: round2(patientFeeInr + providerFeeInr),
        deltaInr: totalMissing,
        ageHours,
        reason:
          kind === 'missed_both_fees'
            ? `Missing ₹${missingPat} patient fee & ₹${missingProv} provider fee on completed visit.`
            : kind === 'missed_patient_fee'
              ? `Patient wallet short ₹${missingPat} of ₹${perSideFee} platform fee.`
              : `Provider wallet short ₹${missingProv} of ₹${perSideFee} platform fee.`,
        suggestedAction: 'Recover missing ₹5 fee(s) directly into platform ledger.',
        createdAt: v.settlement?.settledAt || v.createdAt,
        canRecoverFee: true,
        canReleaseEscrow: false,
        canReconcileMismatch: false,
      });
    }

    // Payout mismatch check
    if (v.settlement) {
      const expectedNetPayout = round2(
        Math.max(
          0,
          Number(v.settlement.grossVisitInr || v.amountPaidInr || 0) -
            Number(v.settlement.platformCommissionInr || 0) -
            perSideFee,
        ),
      );
      const recordedNetPayout = round2(Number(v.settlement.staffNetPayoutInr || 0));
      const settlementDelta = round2(Math.abs(recordedNetPayout - expectedNetPayout));

      const payoutTxs = (txByVisitId.get(v.id) || []).filter(
        (tx) => tx.category === 'staff_payout_settled' && tx.type === 'credit',
      );
      const ledgerPayoutSum = round2(
        payoutTxs.reduce((acc, tx) => acc + Number(tx.amountInr || 0), 0),
      );
      const hasLedgerPayoutMismatch =
        v.settlement.settlementStatus === 'settled' &&
        payoutTxs.length > 0 &&
        Math.abs(ledgerPayoutSum - recordedNetPayout) > policy.payoutMismatchToleranceInr;

      if (settlementDelta > policy.payoutMismatchToleranceInr || hasLedgerPayoutMismatch) {
        const delta = hasLedgerPayoutMismatch
          ? round2(Math.abs(ledgerPayoutSum - recordedNetPayout))
          : settlementDelta;
        payoutMismatchCount += 1;
        payoutMismatchDeltaInr = round2(payoutMismatchDeltaInr + delta);
        leakageItems.push({
          id: `leak-mismatch-${v.id}`,
          kind: 'payout_mismatch',
          severity: delta >= 50 ? 'critical' : 'warning',
          stream: stream.streamId,
          referenceId: v.id,
          patientId: v.patientId,
          patientName: v.patientName,
          staffId: v.staffId,
          staffName: v.staffName,
          serviceName: v.serviceName,
          expectedInr: expectedNetPayout,
          actualInr: hasLedgerPayoutMismatch ? ledgerPayoutSum : recordedNetPayout,
          deltaInr: delta,
          ageHours,
          reason: hasLedgerPayoutMismatch
            ? `Ledger payout ₹${ledgerPayoutSum} differs from settlement record ₹${recordedNetPayout}.`
            : `Settlement net payout ₹${recordedNetPayout} differs from expected ₹${expectedNetPayout} (after ₹${perSideFee} provider fee).`,
          suggestedAction: 'Reconcile settlement payout math to match policy and ledger.',
          createdAt: v.settlement.settledAt || v.createdAt,
          canRecoverFee: false,
          canReleaseEscrow: false,
          canReconcileMismatch: true,
        });
      }
    }
  }

  // Stuck escrows check (across all non-cancelled visits so older stuck funds never hide)
  for (const v of db.visits) {
    if (v.status === 'cancelled') continue;
    if (v.settlement?.settlementStatus !== 'escrow_held') continue;
    const createdMs = Date.parse(v.createdAt || v.scheduledAt || '');
    const ageHours = Number.isFinite(createdMs) ? Math.max(0, round2((nowMs - createdMs) / 3_600_000)) : 0;
    const isCompletedAndUnsettled = v.status === 'completed';
    const isStaleOpenEscrow = ageHours >= policy.stuckEscrowHours;
    if (!isCompletedAndUnsettled && !isStaleOpenEscrow) continue;

    const heldAmount = round2(Number(v.settlement.grossVisitInr || v.amountPaidInr || 0));
    stuckEscrowCount += 1;
    stuckEscrowInr = round2(stuckEscrowInr + heldAmount);
    leakageItems.push({
      id: `leak-escrow-${v.id}`,
      kind: 'stuck_escrow',
      severity: isCompletedAndUnsettled || ageHours >= policy.stuckEscrowHours * 2 ? 'critical' : 'warning',
      stream: v.serviceId === 'ambulance-service' ? 'ambulance' : 'homeCare',
      referenceId: v.id,
      patientId: v.patientId,
      patientName: v.patientName,
      staffId: v.staffId,
      staffName: v.staffName,
      serviceName: v.serviceName,
      expectedInr: heldAmount,
      actualInr: 0,
      deltaInr: heldAmount,
      ageHours,
      reason: isCompletedAndUnsettled
        ? `Visit completed ${ageHours}h ago but ₹${heldAmount} remains stuck in escrow.`
        : `Open booking escrow ₹${heldAmount} held for ${ageHours}h (threshold ${policy.stuckEscrowHours}h).`,
      suggestedAction: isCompletedAndUnsettled
        ? 'Release escrow to settle provider payout & lock ₹5+₹5 fees.'
        : 'Inspect visit status or complete consent payout before releasing.',
      createdAt: v.createdAt,
      canRecoverFee: false,
      canReleaseEscrow: isCompletedAndUnsettled,
      canReconcileMismatch: false,
    });
  }

  // Video consult per-side ₹5 fee audit
  for (const vc of completedVideos) {
    videoStream.completedCount += 1;
    videoStream.expectedPatientFeesInr += perSideFee;
    videoStream.expectedProviderFeesInr += perSideFee;

    const { patientFeeInr, providerFeeInr } = getVideoFeeSums(vc.id, txByVideoRef);
    const cappedPat = Math.min(patientFeeInr, perSideFee);
    const cappedProv = Math.min(providerFeeInr, perSideFee);
    videoStream.collectedPatientFeesInr += cappedPat;
    videoStream.collectedProviderFeesInr += cappedProv;

    const missing = round2(Math.max(0, perSideFee - patientFeeInr) + Math.max(0, perSideFee - providerFeeInr));
    if (missing > 0.01) {
      missedFeeCount += 1;
      videoStream.missedFeeCount += 1;
      const endedMs = Date.parse(vc.endedAt || vc.startedAt || '');
      const ageHours = Number.isFinite(endedMs) ? Math.max(0, round2((nowMs - endedMs) / 3_600_000)) : 0;
      leakageItems.push({
        id: `leak-video-${vc.id}`,
        kind: 'video_fee_missing',
        severity: missing >= perSideFee * 2 ? 'warning' : 'info',
        stream: 'videoConsult',
        referenceId: vc.id,
        patientId: vc.patientId,
        patientName: vc.patientName,
        staffId: vc.staffId,
        staffName: vc.staffName,
        serviceName: 'Video Consultation',
        expectedInr: round2(perSideFee * 2),
        actualInr: round2(patientFeeInr + providerFeeInr),
        deltaInr: missing,
        ageHours,
        reason: `Completed video consult missing ₹${missing} of dual-side ₹${perSideFee}+₹${perSideFee} ledger fee.`,
        suggestedAction: 'Audit video consult close flow and wallet debit ledger.',
        createdAt: vc.endedAt || vc.startedAt,
        canRecoverFee: false,
        canReleaseEscrow: false,
        canReconcileMismatch: false,
      });
    }
  }

  const finalizeStream = (s: FeeStreamBreakdown): FeeStreamBreakdown => {
    const expectedPatient = round2(s.expectedPatientFeesInr);
    const collectedPatient = round2(s.collectedPatientFeesInr);
    const expectedProvider = round2(s.expectedProviderFeesInr);
    const collectedProvider = round2(s.collectedProviderFeesInr);
    const expectedTotal = round2(expectedPatient + expectedProvider);
    const collectedTotal = round2(collectedPatient + collectedProvider);
    const leakage = round2(Math.max(0, expectedTotal - collectedTotal));
    return {
      ...s,
      expectedPatientFeesInr: expectedPatient,
      collectedPatientFeesInr: collectedPatient,
      expectedProviderFeesInr: expectedProvider,
      collectedProviderFeesInr: collectedProvider,
      expectedTotalFeesInr: expectedTotal,
      collectedTotalFeesInr: collectedTotal,
      leakageInr: leakage,
      captureRatePct: expectedTotal > 0 ? round2((collectedTotal / expectedTotal) * 100) : 100,
    };
  };

  const streams = [
    finalizeStream(homeStream),
    finalizeStream(ambStream),
    finalizeStream(videoStream),
  ];

  const expectedDualFeesInr = round2(streams.reduce((acc, s) => acc + s.expectedTotalFeesInr, 0));
  const collectedDualFeesInr = round2(streams.reduce((acc, s) => acc + s.collectedTotalFeesInr, 0));
  const feeCaptureRatePct =
    expectedDualFeesInr > 0
      ? round2(Math.min(100, (collectedDualFeesInr / expectedDualFeesInr) * 100))
      : 100;
  const totalLeakageInr = round2(streams.reduce((acc, s) => acc + s.leakageInr, 0));

  // Refund spike detection
  const refundedVisits = windowVisits.filter(
    (v) =>
      v.status === 'cancelled' ||
      v.settlement?.settlementStatus === 'refunded' ||
      Boolean(v.refundTracking),
  );
  const totalRefundedInr = round2(
    refundedVisits.reduce(
      (acc, v) => acc + Number(v.refundTracking?.netRefundedInr ?? (v.settlement?.settlementStatus === 'refunded' ? v.amountPaidInr : 0)),
      0,
    ),
  );
  const totalOrdersConsidered = Math.max(windowVisits.length, refundedVisits.length);
  const refundRatePct =
    totalOrdersConsidered > 0 ? round2((refundedVisits.length / totalOrdersConsidered) * 100) : 0;

  const day7Ms = nowMs - 7 * 86_400_000;
  const day14Ms = nowMs - 14 * 86_400_000;
  let recent7dCount = 0;
  let recent7dInr = 0;
  let prev7dCount = 0;
  let prev7dInr = 0;
  const reasonMap = new Map<string, RefundReasonSummary>();

  for (const v of db.visits) {
    if (
      v.status !== 'cancelled' &&
      v.settlement?.settlementStatus !== 'refunded' &&
      !v.refundTracking
    ) {
      continue;
    }
    const ts = Date.parse(v.cancellationInfo?.cancelledAt || v.createdAt || '');
    const amt = Number(v.refundTracking?.netRefundedInr ?? v.amountPaidInr ?? 0);
    if (Number.isFinite(ts)) {
      if (ts >= day7Ms) {
        recent7dCount += 1;
        recent7dInr += amt;
      } else if (ts >= day14Ms) {
        prev7dCount += 1;
        prev7dInr += amt;
      }
    }
    if (isInWindow(v.cancellationInfo?.cancelledAt || v.createdAt, cutoffMs)) {
      const label = (v.cancellationInfo?.reasonLabel || v.cancellationInfo?.reasonCode || 'Cancelled visit')
        .replace(/_/g, ' ')
        .trim();
      const prev = reasonMap.get(label) || { reason: label, count: 0, totalInr: 0 };
      prev.count += 1;
      prev.totalInr = round2(prev.totalInr + amt);
      reasonMap.set(label, prev);
    }
  }

  recent7dInr = round2(recent7dInr);
  prev7dInr = round2(prev7dInr);
  const weekOverWeekPct =
    prev7dInr > 0
      ? round2(((recent7dInr - prev7dInr) / prev7dInr) * 100)
      : recent7dInr > 0
        ? 100
        : 0;

  const isSpike =
    (refundedVisits.length >= policy.refundSpikeMinCount &&
      refundRatePct >= policy.refundSpikeRatePct) ||
    (recent7dCount >= policy.refundSpikeMinCount && weekOverWeekPct >= 50);

  const spikeReason = isSpike
    ? refundRatePct >= policy.refundSpikeRatePct
      ? `Refund rate ${refundRatePct}% exceeded ${policy.refundSpikeRatePct}% threshold (${refundedVisits.length} refunds).`
      : `7-day refund volume jumped ${weekOverWeekPct}% vs previous 7 days.`
    : null;

  const topReasons = Array.from(reasonMap.values())
    .sort((a, b) => b.totalInr - a.totalInr || b.count - a.count)
    .slice(0, 5);

  // Daily series (7d -> 7 buckets, others -> 30 buckets)
  const chartDays = window === '7d' ? 7 : 30;
  const activeCarePassesCount = db.users.filter((u) => u.subscription?.status === 'active').length;
  const carePassMrrInr = round2(activeCarePassesCount * policy.carePassMonthlyFeeInr);
  const dailyCarePassShare = round2(carePassMrrInr / 30);

  const bucketMap = new Map<string, DailyRevenuePoint>();
  for (let i = chartDays - 1; i >= 0; i -= 1) {
    const dateKey = formatDateKey(nowMs - i * 86_400_000);
    bucketMap.set(dateKey, {
      date: dateKey,
      label: formatShortLabel(dateKey),
      patientFeesInr: 0,
      providerFeesInr: 0,
      ambulanceFeesInr: 0,
      videoFeesInr: 0,
      carePassShareInr: dailyCarePassShare,
      refundsInr: 0,
      netRevenueInr: dailyCarePassShare,
      completedOrders: 0,
    });
  }

  for (const v of db.visits) {
    const refIso = v.settlement?.settledAt || v.cancellationInfo?.cancelledAt || v.createdAt;
    const ts = Date.parse(refIso || '');
    if (!Number.isFinite(ts)) continue;
    const bucket = bucketMap.get(formatDateKey(ts));
    if (!bucket) continue;

    if (v.status === 'completed') {
      const { patientFeeInr, providerFeeInr } = resolveVisitFees(v, txByVisitId);
      bucket.patientFeesInr = round2(bucket.patientFeesInr + patientFeeInr);
      bucket.providerFeesInr = round2(bucket.providerFeesInr + providerFeeInr);
      if (v.serviceId === 'ambulance-service') {
        bucket.ambulanceFeesInr = round2(bucket.ambulanceFeesInr + patientFeeInr + providerFeeInr);
      }
      bucket.completedOrders += 1;
    } else if (v.status === 'cancelled' && v.refundTracking?.netRefundedInr) {
      bucket.refundsInr = round2(bucket.refundsInr + Number(v.refundTracking.netRefundedInr));
    }
  }

  for (const vc of db.videoConsults) {
    if (vc.status !== 'completed') continue;
    const ts = Date.parse(vc.endedAt || vc.startedAt || '');
    if (!Number.isFinite(ts)) continue;
    const bucket = bucketMap.get(formatDateKey(ts));
    if (!bucket) continue;
    const { patientFeeInr, providerFeeInr } = getVideoFeeSums(vc.id, txByVideoRef);
    bucket.videoFeesInr = round2(bucket.videoFeesInr + patientFeeInr + providerFeeInr);
    bucket.completedOrders += 1;
  }

  const dailySeries = Array.from(bucketMap.values()).map((pt) => {
    const grossFees = pt.patientFeesInr + pt.providerFeesInr + pt.videoFeesInr;
    const estimatedGatewayDrag = grossFees * 0.02;
    return {
      ...pt,
      netRevenueInr: round2(grossFees + pt.carePassShareInr - estimatedGatewayDrag),
    };
  });

  // Projection using actual trailing run-rate
  const trailingDays = window === '7d' ? 7 : window === '30d' ? 30 : window === '90d' ? 90 : 30;
  const scaleToMonthly = 30 / trailingDays;
  const homeFeesMonthly = round2(streams[0].collectedTotalFeesInr * scaleToMonthly);
  const ambFeesMonthly = round2(streams[1].collectedTotalFeesInr * scaleToMonthly);
  const videoFeesMonthly = round2(streams[2].collectedTotalFeesInr * scaleToMonthly);
  const totalGrossFeesWindow = round2(collectedDualFeesInr);
  const avgDailyGrossFeesInr = round2(totalGrossFeesWindow / trailingDays);
  const avgDailyRefundDragInr = round2(totalRefundedInr / trailingDays);
  const estimatedGatewayDragMonthly = round2((homeFeesMonthly + ambFeesMonthly + videoFeesMonthly) * 0.02);
  // Treat gateway/fee friction on refunds (2% payment overhead) as revenue drag rather than gross refunded principal
  const projectedRefundDragMonthly = round2(totalRefundedInr * scaleToMonthly * 0.02);
  const projectedMonthlyNetInr = round2(
    Math.max(
      0,
      homeFeesMonthly +
        ambFeesMonthly +
        videoFeesMonthly +
        carePassMrrInr -
        estimatedGatewayDragMonthly -
        projectedRefundDragMonthly,
    ),
  );
  const projectedDailyNetInr = round2(projectedMonthlyNetInr / 30);
  const projectedRecoverableUpsideInr = round2(
    (totalLeakageInr + payoutMismatchDeltaInr) * scaleToMonthly,
  );
  const totalCompletedAcrossStreams = streams.reduce((acc, s) => acc + s.completedCount, 0);
  const confidenceLabel =
    totalCompletedAcrossStreams >= 20
      ? 'high'
      : totalCompletedAcrossStreams >= 5
        ? 'moderate'
        : 'early_data';

  // Wallet exposure summary
  const lowThresh = policy.lowWalletThresholdInr;
  const patientsBelowFeeCount = db.users.filter(
    (u) => u.role === 'patient' && Number(u.walletBalanceInr ?? 0) < lowThresh,
  ).length;
  const providersBelowFeeCount = db.staff.filter(
    (s) =>
      s.verificationStatus === 'verified' &&
      s.discipline !== 'ambulance' &&
      Number(s.walletBalanceInr ?? 200) < lowThresh,
  ).length;
  const ambulancesBelowFeeCount = db.staff.filter(
    (s) =>
      s.verificationStatus === 'verified' &&
      s.discipline === 'ambulance' &&
      Number(s.walletBalanceInr ?? 200) < lowThresh,
  ).length;
  const patientWalletsTotalInr = round2(
    db.users
      .filter((u) => u.role === 'patient')
      .reduce((acc, u) => acc + Number(u.walletBalanceInr ?? 0), 0),
  );
  const staffWalletsTotalInr = round2(
    db.staff.reduce((acc, s) => acc + Number(s.walletBalanceInr ?? 0), 0),
  );
  const totalEscrowHeldInr = round2(
    db.visits
      .filter((v) => v.status !== 'cancelled' && v.settlement?.settlementStatus === 'escrow_held')
      .reduce((acc, v) => acc + Number(v.settlement?.grossVisitInr || v.amountPaidInr || 0), 0),
  );

  // Integrity Score (0..100)
  const feeComponent = (feeCaptureRatePct / 100) * 45;
  const escrowPenalty = Math.min(20, stuckEscrowCount * 6);
  const mismatchPenalty = Math.min(20, payoutMismatchCount * 8);
  const refundPenalty = isSpike ? 15 : refundRatePct >= policy.refundSpikeRatePct * 0.7 ? 6 : 0;
  const integrityScore = Math.max(
    0,
    Math.min(100, Math.round(feeComponent + 55 - escrowPenalty - mismatchPenalty - refundPenalty)),
  );

  const severityRank = { critical: 0, warning: 1, info: 2 };
  leakageItems.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity] || b.deltaInr - a.deltaInr,
  );

  return {
    window,
    generatedAt: new Date(nowMs).toISOString(),
    policy,
    kpis: {
      integrityScore,
      healthBand: getHealthBand(integrityScore),
      expectedDualFeesInr,
      collectedDualFeesInr,
      feeCaptureRatePct,
      totalLeakageInr,
      missedFeeCount,
      stuckEscrowCount,
      stuckEscrowInr,
      payoutMismatchCount,
      payoutMismatchDeltaInr,
      refundRatePct,
      isRefundSpike: isSpike,
      projectedDailyNetInr,
      projectedMonthlyNetInr,
    },
    streams,
    refundSpike: {
      totalRefundsCount: refundedVisits.length,
      totalRefundedInr,
      totalOrdersConsidered,
      refundRatePct,
      thresholdRatePct: policy.refundSpikeRatePct,
      recent7dCount,
      recent7dInr,
      prev7dCount,
      prev7dInr,
      weekOverWeekPct,
      isSpike,
      spikeReason,
      topReasons,
    },
    walletExposure: {
      patientsBelowFeeCount,
      providersBelowFeeCount,
      ambulancesBelowFeeCount,
      patientWalletsTotalInr,
      staffWalletsTotalInr,
      totalEscrowHeldInr,
      ledgerFeeCreditsRecordedInr: round2(ledgerFeeCreditsRecordedInr),
      ledgerPayoutsDisbursedInr: round2(ledgerPayoutsDisbursedInr),
      ledgerRefundsRecordedInr: round2(ledgerRefundsRecordedInr),
      atRiskBookingFeeInr: round2(
        (patientsBelowFeeCount + providersBelowFeeCount + ambulancesBelowFeeCount) * perSideFee,
      ),
    },
    leakageItems: leakageItems.slice(0, 60),
    dailySeries,
    projection: {
      trailingDays,
      avgDailyGrossFeesInr,
      avgDailyRefundDragInr,
      avgDailyNetRevenueInr: projectedDailyNetInr,
      projectedDailyNetInr,
      projectedMonthlyNetInr,
      projectedRecoverableUpsideInr,
      carePassMrrInr,
      activeCarePassesCount,
      confidenceLabel,
      monthlyBreakdown: {
        homeCareDualFeesInr: homeFeesMonthly,
        ambulanceDualFeesInr: ambFeesMonthly,
        videoDualFeesInr: videoFeesMonthly,
        carePassMrrInr,
        estimatedGatewayDragInr: estimatedGatewayDragMonthly,
        projectedRefundDragInr: projectedRefundDragMonthly,
      },
    },
    lastAuditRun: db.revenueIntegrityLastRun || null,
  };
}

export function registerRevenueIntegrityRoutes(
  app: express.Express,
  requireAdminPermission: (...perms: AdminPermissionKey[]) => express.RequestHandler,
  broadcastEvent: BroadcastFn,
): void {
  // 1. Live Revenue, Leakage & Fee Integrity Overview
  app.get(
    '/api/admin/revenue-integrity',
    requireAuth,
    requireAdminPermission('treasury', 'overview'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const window = clampWindow(req.query.window);
      res.json(buildRevenueIntegrityOverview(window));
    },
  );

  // 2. Update Policy Thresholds (treasury permission required)
  app.patch(
    '/api/admin/revenue-integrity/policy',
    requireAuth,
    requireAdminPermission('treasury'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const adminUser = req.authUser!;
      const body = (req.body || {}) as Partial<RevenueIntegrityPolicyConfig>;
      const current = getActiveRevenueIntegrityPolicy();
      const clampNum = (val: unknown, fallback: number, min: number, max: number) => {
        if (val === undefined || val === null || val === '') return fallback;
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
      };

      const nextPolicy: RevenueIntegrityPolicyConfig = {
        perSideFeeInr: clampNum(body.perSideFeeInr, current.perSideFeeInr, 1, 50),
        stuckEscrowHours: Math.round(
          clampNum(body.stuckEscrowHours, current.stuckEscrowHours, 1, 168),
        ),
        refundSpikeRatePct: clampNum(body.refundSpikeRatePct, current.refundSpikeRatePct, 2, 80),
        refundSpikeMinCount: Math.round(
          clampNum(body.refundSpikeMinCount, current.refundSpikeMinCount, 1, 50),
        ),
        payoutMismatchToleranceInr: clampNum(
          body.payoutMismatchToleranceInr,
          current.payoutMismatchToleranceInr,
          0,
          25,
        ),
        lowWalletThresholdInr: clampNum(
          body.lowWalletThresholdInr,
          current.lowWalletThresholdInr,
          5,
          500,
        ),
        carePassMonthlyFeeInr: clampNum(
          body.carePassMonthlyFeeInr,
          current.carePassMonthlyFeeInr,
          0,
          999,
        ),
        autoNotifyLowWallet:
          typeof body.autoNotifyLowWallet === 'boolean'
            ? body.autoNotifyLowWallet
            : current.autoNotifyLowWallet,
        updatedAt: new Date().toISOString(),
        updatedBy: adminUser.name,
      };

      db.revenueIntegrityPolicy = nextPolicy;
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'REVENUE_INTEGRITY_POLICY_UPDATED',
        targetId: 'revenue-integrity-policy',
        outcome: 'allowed',
        detail: `Updated Fee Integrity policy: ₹${nextPolicy.perSideFeeInr}/side, escrow ${nextPolicy.stuckEscrowHours}h, refund spike ${nextPolicy.refundSpikeRatePct}%, payout tolerance ₹${nextPolicy.payoutMismatchToleranceInr}.`,
      });
      saveDatabase();
      res.json({
        policy: nextPolicy,
        overview: buildRevenueIntegrityOverview(clampWindow(req.query.window)),
      });
    },
  );

  // 3. Snapshot Audit Scan
  app.post(
    '/api/admin/revenue-integrity/audit-run',
    requireAuth,
    requireAdminPermission('treasury', 'overview'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const adminUser = req.authUser!;
      const window = clampWindow(req.body?.window || req.query.window);
      const overview = buildRevenueIntegrityOverview(window);
      const runRecord = {
        ranAt: new Date().toISOString(),
        actorId: adminUser.id,
        actorName: adminUser.name,
        window,
        integrityScore: overview.kpis.integrityScore,
        issuesFound: overview.leakageItems.length,
        totalLeakageInr: round2(overview.kpis.totalLeakageInr + overview.kpis.payoutMismatchDeltaInr),
      };
      db.revenueIntegrityLastRun = runRecord;
      appendAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.name,
        actorRole: adminUser.role,
        action: 'REVENUE_INTEGRITY_AUDIT_RUN',
        targetId: `rev-audit-${window}`,
        outcome: 'allowed',
        detail: `Ran revenue integrity scan (${window}): score ${runRecord.integrityScore}/100, ${runRecord.issuesFound} issue(s), ₹${runRecord.totalLeakageInr} leakage/delta.`,
      });
      saveDatabase();
      res.json({
        auditRun: runRecord,
        overview: { ...overview, lastAuditRun: runRecord },
      });
    },
  );

  // 4. Remediation Actions
  app.post(
    '/api/admin/revenue-integrity/remediate',
    requireAuth,
    requireAdminPermission('treasury'),
    (req: AuthenticatedRequest, res: express.Response) => {
      const adminUser = req.authUser!;
      const action = sanitizeText(req.body?.action, 40) as RevenueRemediationAction;
      const referenceId = sanitizeText(req.body?.referenceId, 80);
      const window = clampWindow(req.body?.window);
      const policy = getActiveRevenueIntegrityPolicy();
      const perSideFee = Math.max(1, Number(policy.perSideFeeInr || SERVICE_DEBIT_INR));

      if (action === 'notify_low_wallet_fees') {
        const threshold = policy.lowWalletThresholdInr;
        const notifiedIds: string[] = [];
        for (const u of db.users) {
          if (u.role !== 'patient') continue;
          if (Number(u.walletBalanceInr ?? 0) >= threshold) continue;
          const notif = createNotification({
            userId: u.id,
            title: 'Low Wallet Balance — Fee Integrity Alert',
            body: `Your wallet balance is below ₹${threshold}. Add funds so future bookings smoothly cover the ₹${perSideFee} patient platform fee.`,
            category: 'payment',
          });
          broadcastEvent({ type: 'notification:reminder', payload: notif }, [u.id]);
          notifiedIds.push(u.id);
        }
        for (const s of db.staff) {
          if (s.verificationStatus !== 'verified') continue;
          if (Number(s.walletBalanceInr ?? 200) >= threshold) continue;
          const staffUser = db.users.find((u) => u.staffId === s.id);
          if (!staffUser) continue;
          const notif = createNotification({
            userId: staffUser.id,
            title: 'Provider Wallet Below Fee Minimum',
            body: `Your provider wallet is below ₹${threshold}. Top up to keep accepting dispatches under the ₹${perSideFee}-per-side fee policy.`,
            category: 'payment',
          });
          broadcastEvent({ type: 'notification:reminder', payload: notif }, [staffUser.id]);
          notifiedIds.push(staffUser.id);
        }
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'REVENUE_INTEGRITY_REMEDIATED',
          targetId: 'low-wallet-alerts',
          outcome: 'allowed',
          detail: `Sent ${notifiedIds.length} low-wallet fee alert(s) for balances below ₹${threshold}.`,
        });
        saveDatabase();
        res.json({
          message:
            notifiedIds.length > 0
              ? `Sent ${notifiedIds.length} low-wallet top-up alert(s).`
              : 'All active patient and provider wallets meet the minimum fee threshold.',
          affectedCount: notifiedIds.length,
          overview: buildRevenueIntegrityOverview(window),
        });
        return;
      }

      if (!referenceId) {
        res.status(400).json({ error: 'A valid referenceId is required for this remediation action.' });
        return;
      }

      const visit = db.visits.find((v) => v.id === referenceId);
      if (!visit) {
        res.status(404).json({ error: 'Visit record not found for remediation.' });
        return;
      }

      if (action === 'recover_visit_fee') {
        if (visit.status !== 'completed') {
          res.status(400).json({ error: 'Fee recovery is only permitted for completed visits.' });
          return;
        }
        const patient = db.users.find((u) => u.id === visit.patientId);
        const staff = db.staff.find((s) => s.id === visit.staffId);
        const txByVisit = new Map<string, WalletTransaction[]>([[
          visit.id,
          db.walletTransactions.filter((t) => t.visitId === visit.id),
        ]]);
        const { patientFeeInr, providerFeeInr } = resolveVisitFees(visit, txByVisit);
        const missingPat = Math.max(0, round2(perSideFee - patientFeeInr));
        const missingProv = Math.max(0, round2(perSideFee - providerFeeInr));
        let recoveredTotal = 0;

        if (missingPat > 0.01 && patient) {
          const available = Math.max(0, Number(patient.walletBalanceInr ?? 0));
          const debitAmt = round2(Math.min(missingPat, available));
          if (debitAmt > 0) {
            patient.walletBalanceInr = round2(available - debitAmt);
            visit.patientDebitInr = round2((visit.patientDebitInr ?? 0) + debitAmt);
            if (visit.settlement) {
              visit.settlement.patientWalletFeeInr = round2(
                Math.max(visit.settlement.patientWalletFeeInr || 0, visit.patientDebitInr),
              );
            }
            recordWalletTx({
              userId: patient.id,
              actorName: patient.name,
              actorRole: patient.role,
              type: 'debit',
              amountInr: debitAmt,
              category: 'service_debit_patient',
              visitId: visit.id,
              description: `₹${debitAmt} Fee Integrity Recovery — Patient side (${visit.serviceName})`,
            });
            recoveredTotal += debitAmt;
          }
        }

        if (missingProv > 0.01 && staff) {
          const available = Math.max(0, Number(staff.walletBalanceInr ?? 0));
          const debitAmt = round2(Math.min(missingProv, available));
          if (debitAmt > 0) {
            staff.walletBalanceInr = round2(available - debitAmt);
            visit.staffDebitInr = round2((visit.staffDebitInr ?? 0) + debitAmt);
            if (visit.settlement) {
              visit.settlement.staffWalletFeeInr = round2(
                Math.max(visit.settlement.staffWalletFeeInr || 0, visit.staffDebitInr),
              );
            }
            recordWalletTx({
              staffId: staff.id,
              actorName: staff.name,
              actorRole: 'staff',
              type: 'debit',
              amountInr: debitAmt,
              category: 'service_debit_staff',
              visitId: visit.id,
              description: `₹${debitAmt} Fee Integrity Recovery — Provider side (${visit.serviceName})`,
            });
            recoveredTotal += debitAmt;
          }
        }

        if (recoveredTotal <= 0) {
          res.status(409).json({
            error: 'Insufficient wallet balance on the short side(s) to recover the missing fee right now.',
          });
          return;
        }

        if (visit.settlement) {
          visit.settlement.platformNetProfitInr = round2(
            Number(visit.settlement.platformCommissionInr || 0) +
              Number(visit.settlement.patientWalletFeeInr || 0) +
              Number(visit.settlement.staffWalletFeeInr || 0) -
              Number(visit.settlement.gatewayFeeInr || 0),
          );
        }

        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'REVENUE_INTEGRITY_REMEDIATED',
          targetId: visit.id,
          outcome: 'allowed',
          detail: `Recovered ₹${round2(recoveredTotal)} missing dual-side fee on completed visit ${visit.id}.`,
        });
        saveDatabase();
        res.json({
          message: `Recovered ₹${round2(recoveredTotal)} missing platform fee for ${visit.id}.`,
          recoveredInr: round2(recoveredTotal),
          overview: buildRevenueIntegrityOverview(window),
        });
        return;
      }

      if (action === 'release_stuck_escrow') {
        if (visit.status !== 'completed') {
          res.status(400).json({ error: 'Only completed visits stuck in escrow can be released here.' });
          return;
        }
        if (visit.settlement?.settlementStatus !== 'escrow_held') {
          res.status(400).json({ error: 'Visit escrow is not currently held.' });
          return;
        }
        const staff = db.staff.find((s) => s.id === visit.staffId);
        const gross = round2(Number(visit.settlement.grossVisitInr || visit.amountPaidInr || 0));
        const comm = round2(Number(visit.settlement.platformCommissionInr || 0));
        const netPayout = round2(Math.max(0, gross - comm - perSideFee));
        const nowIso = new Date().toISOString();

        visit.settlement.staffNetPayoutInr = netPayout;
        visit.settlement.staffWalletFeeInr = Math.max(visit.settlement.staffWalletFeeInr || 0, perSideFee);
        visit.settlement.settlementStatus = 'settled';
        visit.settlement.settledAt = nowIso;
        visit.settlement.dailyDisbursedAt = nowIso;

        if (staff) {
          staff.walletBalanceInr = round2(Number(staff.walletBalanceInr ?? 0) + netPayout);
          staff.settledPayoutsInr = round2(Number(staff.settledPayoutsInr ?? 0) + netPayout);
          recordWalletTx({
            staffId: staff.id,
            actorName: staff.name,
            actorRole: 'staff',
            type: 'credit',
            amountInr: netPayout,
            category: 'staff_payout_settled',
            visitId: visit.id,
            description: `Stuck escrow released — ₹${netPayout} net payout after ₹${perSideFee} provider fee (${visit.id})`,
          });
        }

        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'REVENUE_INTEGRITY_REMEDIATED',
          targetId: visit.id,
          outcome: 'allowed',
          detail: `Released stuck escrow for ${visit.id}: credited ₹${netPayout} net payout to ${visit.staffName}.`,
        });
        saveDatabase();
        res.json({
          message: `Escrow released for ${visit.id} (₹${netPayout} settled to ${visit.staffName}).`,
          overview: buildRevenueIntegrityOverview(window),
        });
        return;
      }

      if (action === 'reconcile_mismatch') {
        if (!visit.settlement) {
          res.status(400).json({ error: 'Visit has no settlement record to reconcile.' });
          return;
        }
        const gross = round2(Number(visit.settlement.grossVisitInr || visit.amountPaidInr || 0));
        const comm = round2(Number(visit.settlement.platformCommissionInr || 0));
        const expectedNet = round2(Math.max(0, gross - comm - perSideFee));
        const oldNet = round2(Number(visit.settlement.staffNetPayoutInr || 0));
        visit.settlement.staffNetPayoutInr = expectedNet;
        visit.settlement.platformNetProfitInr = round2(
          comm +
            Number(visit.settlement.patientWalletFeeInr || 0) +
            Number(visit.settlement.staffWalletFeeInr || 0) -
            Number(visit.settlement.gatewayFeeInr || 0),
        );
        appendAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.name,
          actorRole: adminUser.role,
          action: 'REVENUE_INTEGRITY_REMEDIATED',
          targetId: visit.id,
          outcome: 'allowed',
          detail: `Reconciled payout mismatch on ${visit.id}: ₹${oldNet} → ₹${expectedNet} (after ₹${perSideFee} provider fee).`,
        });
        saveDatabase();
        res.json({
          message: `Reconciled settlement payout for ${visit.id} (₹${oldNet} → ₹${expectedNet}).`,
          overview: buildRevenueIntegrityOverview(window),
        });
        return;
      }

      res.status(400).json({ error: 'Unsupported remediation action.' });
    },
  );
}
