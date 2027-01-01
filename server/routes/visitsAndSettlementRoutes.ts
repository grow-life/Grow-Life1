import crypto from 'node:crypto';
import type express from 'express';

import type {
  CancellationDetails,
  ClinicalConsultationSummary,
  DailyPerformancePoint,
  DailySettlementBatch,
  DailyStaffPayoutRow,
  NursingCareDuration,
  RefundTrackingInfo,
  SettlementSummary,
  TherapyPackageDays,
  UserProfile,
  VisitPrescriptionItem,
  VisitRecord,
  VisitStatus,
} from '../../src/types/grow-life.ts';
import {
  CANCELLATION_FEE_PERCENT,
  FREE_CANCELLATION_ALLOWANCE,
  countPriorPatientCasualCancellations,
  isStrongExemptCancellationReason,
} from '../../src/utils/cancellationReasons.ts';
import { isStaffRestrictedFrom } from '../../src/utils/adminPermissions.ts';
import {
  assignGrowLifeUserIdForStaff,
  assignGrowLifeUserIdForUser,
  computeHaversineKm,
  computeVisitSettlement,
  createDefaultDutySlots,
  createDefaultTreatmentConsent,
  createTherapyPackageTracker,
  db,
  saveDatabase,
  screenConductLanguage,
  SERVICES_CATALOG,
} from '../store.ts';
import {
  appendAuditLog,
  applyClinicianRating,
  createNotification,
  enrichStaffWithFlow,
  recordWalletTx,
  requireActiveMonthlyRecharge,
  requireAuth,
  resolveOwnedFamilyMember,
  sanitizeText,
  SERVICE_DEBIT_INR,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';
import {
  attachLiveRouteMetrics,
  completeAndReleaseVisitPayout,
  hasDualConsentConfirmed,
} from './consentRoutes.ts';

export function registerVisitsAndSettlementRoutes(
  app: express.Express,
  broadcastEvent: BroadcastFn,
  enableSchedulers: boolean,
): ReturnType<typeof setInterval> | null {
  app.get('/api/visits', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    let visibleVisits: VisitRecord[];
    if (user.role === 'admin') {
      visibleVisits = db.visits;
    } else if (user.role === 'staff') {
      visibleVisits = db.visits.filter((v) => v.staffId === user.staffId || v.patientId === user.id);
    } else {
      visibleVisits = db.visits.filter((v) => v.patientId === user.id);
    }
    res.json({ visits: visibleVisits.map(attachLiveRouteMetrics) });
  });

  app.post('/api/visits', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!requireActiveMonthlyRecharge(user, res)) return;

    if (user.walletLocked) {
      const providedPin = sanitizeText(req.body?.safetyPin, 8);
      if (!providedPin || providedPin !== (user.walletSafetyPin || '4829')) {
        res.status(423).json({
          error: 'Patient wallet is locked. Unlock it using your 4-digit Verification Safety Lock Code.',
          code: 'WALLET_LOCKED',
        });
        return;
      }
    }

    if ((user.walletBalanceInr ?? 0) < SERVICE_DEBIT_INR) {
      res.status(402).json({
        error: `Minimum ₹${SERVICE_DEBIT_INR} wallet balance required from patient wallet (₹${SERVICE_DEBIT_INR} patient + ₹${SERVICE_DEBIT_INR} provider platform fee per booking, including ambulance). Please top up your wallet.`,
        code: 'WALLET_LOW',
      });
      return;
    }

    const serviceId = sanitizeText(req.body?.serviceId, 48);
    const staffId = sanitizeText(req.body?.staffId, 64);
    const scheduledAt = sanitizeText(req.body?.scheduledAt, 64);
    const address = sanitizeText(req.body?.address, 180) || user.address;
    const symptomsNote = sanitizeText(req.body?.symptomsNote, 400);
    const orderId = sanitizeText(req.body?.orderId, 80);
    const paymentId = sanitizeText(req.body?.paymentId, 80);
    const paymentMethod = sanitizeText(req.body?.paymentMethod, 60) || 'UPI (Grow-Life Pay)';

    const service = SERVICES_CATALOG.find((s) => s.id === serviceId);
    if (!service) {
      res.status(400).json({ error: 'Selected healthcare service is invalid.' });
      return;
    }

    const staff = db.staff.find((s) => s.id === staffId);
    if (!staff || staff.verificationStatus !== 'verified') {
      res.status(400).json({ error: 'Only verified clinicians can be booked for doorstep visits.' });
      return;
    }
    if (staff.dutyStatus === 'offline') {
      res.status(409).json({
        error: `${staff.name} is currently Offline. Pick an On-Duty specialist to avoid reassignments.`,
      });
      return;
    }
    const staffEnabledSlots = (staff.availableSlots || createDefaultDutySlots(false)).filter(
      (sl) => sl.enabled,
    );
    if (staffEnabledSlots.length === 0) {
      res.status(409).json({
        error: `${staff.name} has no open home-visit time windows right now.`,
      });
      return;
    }
    const reqSlotId = sanitizeText(req.body?.slotId, 64);
    const reqSlotLabel = sanitizeText(req.body?.slotLabel, 80);
    const reqLocalHm = sanitizeText(req.body?.scheduledLocalHm, 8);
    let confirmedSlot = reqSlotId
      ? staffEnabledSlots.find((sl) => sl.id === reqSlotId)
      : undefined;
    if (reqSlotId && !confirmedSlot) {
      res.status(409).json({
        error: 'Chosen home-visit time window is no longer available. Select another open slot.',
      });
      return;
    }
    if (!confirmedSlot && /^([01]\d|2[0-3]):[0-5]\d$/.test(reqLocalHm)) {
      confirmedSlot = staffEnabledSlots.find(
        (sl) => reqLocalHm >= sl.startHm && reqLocalHm <= sl.endHm,
      );
      if (!confirmedSlot) {
        res.status(409).json({
          error: `Requested visit time (${reqLocalHm}) is outside ${staff.name}'s available windows.`,
        });
        return;
      }
    }
    if (user.staffId && staff.id === user.staffId) {
      res.status(400).json({ error: 'Select another verified doctor or staff member when booking care for yourself.' });
      return;
    }

    const staffWalletBefore = staff.walletBalanceInr ?? 200;
    if (staffWalletBefore < SERVICE_DEBIT_INR) {
      res.status(400).json({
        error: `Assigned provider wallet has insufficient ₹${SERVICE_DEBIT_INR} platform fee balance (both patient and provider pay ₹${SERVICE_DEBIT_INR} each).`,
      });
      return;
    }

    const order = db.paymentOrders.find(
      (o) => o.orderId === orderId && o.userId === user.id && o.status === 'paid' && o.kind === 'booking',
    );
    if (!order || !paymentId) {
      res.status(402).json({ error: 'Verified payment completion is required before confirming booking.' });
      return;
    }
    if (order.consumedByVisitId) {
      res.status(409).json({ error: 'This payment order has already been redeemed for a booked visit.' });
      return;
    }
    if (order.metadata?.serviceId && order.metadata.serviceId !== service.id) {
      res.status(400).json({ error: 'Paid order service does not match requested booking service.' });
      return;
    }
    if (order.metadata?.staffId && order.metadata.staffId !== staff.id) {
      res.status(400).json({ error: 'Paid order clinician does not match selected doctor/staff member.' });
      return;
    }

    const visitId = `visit-${crypto.randomInt(2000, 9999)}`;
    const linkedStaffUser = db.users.find((u) => u.staffId === staff.id);

    let selectedFacilities: string[] = [];
    try {
      const parsedFacilities = order.metadata?.facilitiesJson
        ? JSON.parse(order.metadata.facilitiesJson)
        : [];
      if (Array.isArray(parsedFacilities)) {
        selectedFacilities = parsedFacilities.filter((f): f is string => typeof f === 'string');
      }
    } catch {
      selectedFacilities = [];
    }
    const facilitiesFeeInr = Number(order.metadata?.facilitiesFeeInr || 0);
    const selectedProcedureId = order.metadata?.procedureId || undefined;
    const selectedProcedureName = order.metadata?.procedureName || undefined;
    const selectedProcedurePriceInr = order.metadata?.procedurePriceInr
      ? Number(order.metadata.procedurePriceInr)
      : undefined;
    const nursingCarePlan = (order.metadata?.nursingCarePlan || undefined) as
      | NursingCareDuration
      | undefined;
    const nursingCarePlanLabel = order.metadata?.nursingCarePlanLabel || undefined;
    const nursingCareHours = order.metadata?.nursingCareHours
      ? Number(order.metadata.nursingCareHours)
      : undefined;

    const baseServiceTitle = selectedProcedureName
      ? `${service.shortName}: ${selectedProcedureName}`
      : service.name;
    const pkgDaysNum = Number(order.metadata?.packageDays || 1) as TherapyPackageDays;
    const isBundledPkg = pkgDaysNum === 5 || pkgDaysNum === 10;
    const withNursingTitle =
      nursingCarePlanLabel && service.id === 'nursing-care'
        ? `${baseServiceTitle} · ${nursingCarePlanLabel}`
        : baseServiceTitle;
    const resolvedServiceName = isBundledPkg
      ? `${withNursingTitle} · ${pkgDaysNum}-Day Pack`
      : withNursingTitle;
    const resolvedSlotLabel = confirmedSlot
      ? `${confirmedSlot.label} (${confirmedSlot.startHm}–${confirmedSlot.endHm})`
      : reqSlotLabel || order.metadata?.slotLabel || undefined;
    const startScheduledAt = scheduledAt || new Date(Date.now() + 1000 * 60 * 90).toISOString();
    const therapyPackage = isBundledPkg
      ? createTherapyPackageTracker({
          packageDays: pkgDaysNum,
          bundleDiscountPct: Number(order.metadata?.bundleDiscountPct || (pkgDaysNum === 10 ? 12 : 8)),
          packageLabel:
            order.metadata?.packageLabel ||
            (pkgDaysNum === 10
              ? '10-Day Recovery Bundle (12% Saved)'
              : '5-Day Rehab Bundle (8% Saved)'),
          perSessionPriceInr: Number(order.metadata?.perSessionPriceInr || order.amountInr / pkgDaysNum),
          bundleSavingsInr: Number(order.metadata?.bundleSavingsInr || 0),
          startAtIso: startScheduledAt,
          slotLabel: resolvedSlotLabel,
        })
      : undefined;

    const reqFamilyId = sanitizeText(req.body?.familyMemberId, 64) || order.metadata?.familyMemberId;
    if (
      order.metadata?.familyMemberId &&
      reqFamilyId &&
      order.metadata.familyMemberId !== reqFamilyId
    ) {
      res.status(400).json({ error: 'Paid order recipient does not match requested family profile.' });
      return;
    }
    const visitFamilyCheck = resolveOwnedFamilyMember(user, reqFamilyId);
    if (!visitFamilyCheck.ok) {
      res.status(visitFamilyCheck.status).json({ error: visitFamilyCheck.error });
      return;
    }
    const familyRecipient = visitFamilyCheck.member;

    const newVisit: VisitRecord = {
      id: visitId,
      patientId: user.id,
      patientGrowLifeUserId: user.growLifeUserId || assignGrowLifeUserIdForUser(user, db.users, db.staff),
      patientName: user.name,
      familyMemberId: familyRecipient?.id,
      familyMemberName: familyRecipient?.name,
      familyRelationship: familyRecipient?.relationship,
      serviceId: service.id,
      serviceName: resolvedServiceName,
      staffId: staff.id,
      staffGrowLifeUserId: staff.growLifeUserId || assignGrowLifeUserIdForStaff(staff.id, staff.discipline, db.staff),
      staffName: staff.name,
      staffRole: staff.roleTitle,
      scheduledAt: startScheduledAt,
      selectedSlotId: confirmedSlot?.id || order.metadata?.slotId || undefined,
      selectedSlotLabel: resolvedSlotLabel,
      address,
      patientCoords: user.coords,
      status: 'scheduled',
      dispatchDecision: 'pending',
      acceptedAt: null,
      rejectedByStaffIds: [],
      reassignmentHistory: [],
      treatmentConsent: createDefaultTreatmentConsent({
        id: visitId,
        patientName: familyRecipient ? `${familyRecipient.name} (c/o ${user.name})` : user.name,
        staffName: staff.name,
        serviceName: resolvedServiceName,
      }),
      fulfillmentStatus: 'on_time',
      walletFeeState: 'held_until_delivered',
      amountPaidInr: order.amountInr,
      nursingCarePlan,
      nursingCarePlanLabel,
      nursingCareHours,
      therapyPackage,
      selectedProcedureId,
      selectedProcedureName,
      selectedProcedurePriceInr,
      selectedFacilities,
      facilitiesFeeInr,
      patientDebitInr: 0,
      staffDebitInr: 0,
      settlement: computeVisitSettlement(order.amountInr, 'scheduled'),
      memberDiscountApplied: false,
      paymentId,
      paymentMethod,
      symptomsNote: symptomsNote || 'General doorstep consultation requested.',
      reminderSent: true,
      createdAt: new Date().toISOString(),
    };
    attachLiveRouteMetrics(newVisit);

    order.consumedByVisitId = newVisit.id;
    db.visits.unshift(newVisit);
    const recipientTag = familyRecipient ? ` for ${familyRecipient.name}` : '';
    const notif = createNotification({
      userId: user.id,
      title: `Confirmed${recipientTag}: ${service.name}`,
      body: `${staff.name} is scheduled${recipientTag}. ₹${SERVICE_DEBIT_INR} from your wallet and ₹${SERVICE_DEBIT_INR} from the provider wallet (₹${SERVICE_DEBIT_INR * 2} total) are held safely and debited ONLY upon confirmed delivery.`,
      category: 'reminder',
      visitId: newVisit.id,
    });
    if (linkedStaffUser && linkedStaffUser.id !== user.id) {
      const isAmbulanceDispatch = service.id === 'ambulance-service';
      const staffNotif = createNotification({
        userId: linkedStaffUser.id,
        title: isAmbulanceDispatch
          ? `URGENT AMBULANCE DISPATCH: ${service.name}`
          : `New Visit Assigned: ${service.name}`,
        body: isAmbulanceDispatch
          ? `Emergency pickup requested for ${familyRecipient ? `${familyRecipient.name} (via ${user.name})` : user.name} at ${address}. Accept immediately in Ambulance Portal.`
          : `Patient ${familyRecipient ? `${familyRecipient.name} (via ${user.name})` : user.name} booked a visit. Open Doctor/Staff Portal to accept dispatch.`,
        category: isAmbulanceDispatch ? 'tracking' : 'payment',
        visitId: newVisit.id,
        staffId: staff.id,
      });
      broadcastEvent({ type: 'notification:reminder', payload: staffNotif }, [linkedStaffUser.id]);
    }
    saveDatabase();

    broadcastEvent({ type: 'visit:updated', payload: newVisit });
    broadcastEvent({ type: 'notification:reminder', payload: notif }, [user.id]);

    res.status(201).json({
      visit: newVisit,
      patientWalletBalanceInr: user.walletBalanceInr,
      staffWalletBalanceInr: staff.walletBalanceInr,
    });
  });

  app.get('/api/settlements', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({
        error: 'Escrow, staff payout summary, platform revenue, and revenue performance are restricted to Grow-Life Admin only.',
        code: 'ADMIN_ONLY_REVENUE_ACCESS',
      });
      return;
    }
    const visibleVisits = db.visits;

    const visibleTxs = db.walletTransactions.filter(
      (tx) =>
        user.role === 'admin' ||
        tx.userId === user.id ||
        (user.staffId && tx.staffId === user.staffId),
    );

    const monthlyRechargeRevenueInr =
      user.role === 'admin'
        ? db.walletTransactions
            .filter((t) => t.category === 'monthly_recharge')
            .reduce((acc, t) => acc + t.amountInr, 0)
        : visibleTxs
            .filter((t) => t.category === 'monthly_recharge')
            .reduce((acc, t) => acc + t.amountInr, 0);

    const activeSubscribersCount =
      user.role === 'admin'
        ? db.users.filter((u) => u.subscription.status === 'active').length
        : user.subscription.status === 'active'
          ? 1
          : 0;

    let totalGrossInr = 0;
    let escrowHeldInr = 0;
    let settledToStaffInr = 0;
    let refundedInr = 0;
    let dualWalletFeesInr = 0;
    let gatewayFeesInr = 0;
    let visitNetProfitInr = 0;

    for (const v of visibleVisits) {
      const s = v.settlement || computeVisitSettlement(v.amountPaidInr, v.status, v.createdAt);
      if (s.settlementStatus === 'refunded') {
        refundedInr += s.grossVisitInr;
        continue;
      }
      totalGrossInr += s.grossVisitInr;
      if (s.settlementStatus === 'escrow_held') {
        escrowHeldInr += s.grossVisitInr;
      } else if (s.settlementStatus === 'settled') {
        settledToStaffInr += s.staffNetPayoutInr;
      }
      dualWalletFeesInr += s.patientWalletFeeInr + s.staffWalletFeeInr;
      gatewayFeesInr += s.gatewayFeeInr;
      visitNetProfitInr += s.platformNetProfitInr;
    }

    const summary: SettlementSummary = {
      totalGrossInr: Number(totalGrossInr.toFixed(2)),
      escrowHeldInr: Number(escrowHeldInr.toFixed(2)),
      settledToStaffInr: Number(settledToStaffInr.toFixed(2)),
      refundedInr: Number(refundedInr.toFixed(2)),
      platformCommissionInr: 0,
      dualWalletFeesInr: Number(dualWalletFeesInr.toFixed(2)),
      monthlyRechargeRevenueInr: Number(monthlyRechargeRevenueInr.toFixed(2)),
      gatewayFeesInr: Number(gatewayFeesInr.toFixed(2)),
      netPlatformProfitInr: Number((visitNetProfitInr + monthlyRechargeRevenueInr).toFixed(2)),
      activeSubscribersCount,
    };

    const dailyMap = new Map<string, DailyPerformancePoint>();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let offset = 29; offset >= 0; offset--) {
      const d = new Date(today.getTime() - offset * 24 * 60 * 60 * 1000);
      const isoDate = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      dailyMap.set(isoDate, {
        date: isoDate,
        label,
        completedVisits: 0,
        platformFeesInr: 0,
        dualWalletFeesInr: 0,
        monthlyRechargesInr: 0,
      });
    }

    for (const v of visibleVisits) {
      if (v.status === 'completed') {
        const dayKey = (v.settlement?.settledAt || v.scheduledAt || v.createdAt).slice(0, 10);
        const point = dailyMap.get(dayKey);
        if (point) {
          point.completedVisits += 1;
        }
      }
    }

    for (const tx of visibleTxs) {
      const dayKey = tx.createdAt.slice(0, 10);
      const point = dailyMap.get(dayKey);
      if (!point) continue;
      if (
        tx.category === 'service_debit_patient' ||
        tx.category === 'service_debit_staff'
      ) {
        point.dualWalletFeesInr = Number((point.dualWalletFeesInr + tx.amountInr).toFixed(2));
        point.platformFeesInr = Number((point.platformFeesInr + tx.amountInr).toFixed(2));
      } else if (tx.category === 'monthly_recharge') {
        point.monthlyRechargesInr = Number((point.monthlyRechargesInr + tx.amountInr).toFixed(2));
        point.platformFeesInr = Number((point.platformFeesInr + tx.amountInr).toFixed(2));
      }
    }

    res.json({
      summary,
      visits: visibleVisits,
      walletTransactions: visibleTxs,
      dailyPerformance: Array.from(dailyMap.values()),
    });
  });

  function buildDailySettlementBatch(): DailySettlementBatch {
    const meta = db.dailySettlementMeta;
    const disbursedSet = new Set(meta.disbursedVisitIds);

    const patientWalletsTotalInr = Number(
      db.users
        .filter((u) => u.role === 'patient')
        .reduce((acc, u) => acc + (u.walletBalanceInr ?? 0), 0)
        .toFixed(2),
    );
    const adminWalletsTotalInr = Number(
      db.users
        .filter((u) => u.role === 'admin')
        .reduce((acc, u) => acc + (u.walletBalanceInr ?? 0), 0)
        .toFixed(2),
    );
    const staffIdsInCatalog = new Set(db.staff.map((s) => s.id));
    const catalogStaffWallets = db.staff.reduce(
      (acc, s) => acc + (s.walletBalanceInr ?? 200),
      0,
    );
    const unlinkedStaffWallets = db.users
      .filter((u) => u.role === 'staff' && (!u.staffId || !staffIdsInCatalog.has(u.staffId)))
      .reduce((acc, u) => acc + (u.walletBalanceInr ?? 0), 0);
    const staffWalletsTotalInr = Number((catalogStaffWallets + unlinkedStaffWallets).toFixed(2));
    const totalPlatformWalletBalanceInr = Number(
      (patientWalletsTotalInr + staffWalletsTotalInr + adminWalletsTotalInr).toFixed(2),
    );

    const staffRows: DailyStaffPayoutRow[] = [];
    let pendingStaffPayoutsTotalInr = 0;
    let totalStaffFeeDeductedInr = 0;

    for (const staff of db.staff) {
      const staffVisits = db.visits.filter((v) => v.staffId === staff.id);
      const pendingCompleted = staffVisits.filter(
        (v) => v.status === 'completed' && !disbursedSet.has(v.id),
      );
      const escrowInProgress = staffVisits.filter(
        (v) => v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress',
      );
      const alreadyDisbursed = staffVisits.filter(
        (v) => v.status === 'completed' && disbursedSet.has(v.id),
      );

      if (pendingCompleted.length === 0 && escrowInProgress.length === 0 && alreadyDisbursed.length === 0) {
        continue;
      }

      let grossEarningsInr = 0;
      let platformCommissionInr = 0;
      let staffFeeDeductedInr = 0;
      let netPayableToStaffInr = 0;

      for (const v of pendingCompleted) {
        const s = v.settlement || computeVisitSettlement(v.amountPaidInr, v.status, v.createdAt);
        grossEarningsInr += s.grossVisitInr;
        platformCommissionInr += s.platformCommissionInr;
        staffFeeDeductedInr += s.staffWalletFeeInr;
        netPayableToStaffInr += Math.max(0, s.staffNetPayoutInr - s.staffWalletFeeInr);
      }

      grossEarningsInr = Number(grossEarningsInr.toFixed(2));
      platformCommissionInr = Number(platformCommissionInr.toFixed(2));
      staffFeeDeductedInr = Number(staffFeeDeductedInr.toFixed(2));
      netPayableToStaffInr = Number(netPayableToStaffInr.toFixed(2));

      pendingStaffPayoutsTotalInr += netPayableToStaffInr;
      totalStaffFeeDeductedInr += staffFeeDeductedInr;

      const payoutStatus: DailyStaffPayoutRow['payoutStatus'] =
        pendingCompleted.length > 0
          ? 'ready'
          : alreadyDisbursed.length > 0
            ? 'disbursed'
            : 'escrow_only';

      staffRows.push({
        staffId: staff.id,
        staffName: staff.name,
        roleTitle: staff.roleTitle,
        registrationNumber: staff.registrationNumber,
        completedPendingCount: pendingCompleted.length,
        escrowInProgressCount: escrowInProgress.length,
        grossEarningsInr,
        platformCommissionInr,
        staffFeeDeductedInr,
        netPayableToStaffInr,
        staffWalletBalanceInr: Number((staff.walletBalanceInr ?? 200).toFixed(2)),
        payoutStatus,
      });
    }

    const nowDate = new Date();
    const nextMidnight = new Date(nowDate);
    nextMidnight.setHours(23, 59, 0, 0);
    if (nextMidnight.getTime() <= nowDate.getTime()) {
      nextMidnight.setDate(nextMidnight.getDate() + 1);
    }

    return {
      batchDate: nowDate.toISOString().slice(0, 10),
      nextAutoRunAt: nextMidnight.toISOString(),
      lastRunAt: meta.lastRunAt,
      autoBatchEnabled: meta.autoBatchEnabled,
      totalPlatformWalletBalanceInr,
      patientWalletsTotalInr,
      staffWalletsTotalInr,
      adminWalletsTotalInr,
      pendingStaffPayoutsTotalInr: Number(pendingStaffPayoutsTotalInr.toFixed(2)),
      totalStaffFeeDeductedInr: Number(totalStaffFeeDeductedInr.toFixed(2)),
      disbursedTodayTotalInr: Number(meta.disbursedTotalTodayInr.toFixed(2)),
      staffRows,
    };
  }

  function executeDailySettlementBatch(actor: { id: string; name: string; role: 'admin' }) {
    const meta = db.dailySettlementMeta;
    const todayStr = new Date().toISOString().slice(0, 10);
    if (meta.lastBatchDate !== todayStr) {
      meta.disbursedTotalTodayInr = 0;
      meta.lastBatchDate = todayStr;
    }

    const disbursedSet = new Set(meta.disbursedVisitIds);
    const pendingVisits = db.visits.filter(
      (v) => v.status === 'completed' && !disbursedSet.has(v.id),
    );
    const nowIso = new Date().toISOString();
    let disbursedAmountInr = 0;

    const perStaffTotals = new Map<string, { staffName: string; amount: number; count: number }>();

    for (const visit of pendingVisits) {
      const s = visit.settlement || computeVisitSettlement(visit.amountPaidInr, 'completed', nowIso);
      s.dailyDisbursedAt = nowIso;
      visit.settlement = s;
      const netAfterFee = Number(Math.max(0, s.staffNetPayoutInr - s.staffWalletFeeInr).toFixed(2));
      disbursedAmountInr += netAfterFee;
      meta.disbursedVisitIds.push(visit.id);

      const cur = perStaffTotals.get(visit.staffId) || {
        staffName: visit.staffName,
        amount: 0,
        count: 0,
      };
      cur.amount = Number((cur.amount + netAfterFee).toFixed(2));
      cur.count += 1;
      perStaffTotals.set(visit.staffId, cur);
    }

    disbursedAmountInr = Number(disbursedAmountInr.toFixed(2));
    meta.lastRunAt = nowIso;
    meta.disbursedTotalTodayInr = Number((meta.disbursedTotalTodayInr + disbursedAmountInr).toFixed(2));

    for (const [staffId, info] of perStaffTotals.entries()) {
      const linkedUser = db.users.find((u) => u.staffId === staffId);
      if (linkedUser) {
        const notif = createNotification({
          userId: linkedUser.id,
          title: `Daily Bank Payout Disbursed: ₹${info.amount}`,
          body: `Automated daily settlement processed ${info.count} completed visit(s) net of ₹5 platform fees.`,
          category: 'payment',
        });
        broadcastEvent({ type: 'notification:reminder', payload: notif }, [linkedUser.id]);
      }
    }

    if (pendingVisits.length > 0) {
      appendAuditLog({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'DAILY_SETTLEMENT_BATCH',
        targetId: `batch-${todayStr}`,
        outcome: 'allowed',
        detail: `Disbursed ₹${disbursedAmountInr} across ${pendingVisits.length} completed visit(s) net of ₹5 staff platform fee.`,
      });
    }

    saveDatabase();
    return {
      disbursedCount: pendingVisits.length,
      disbursedAmountInr,
      batch: buildDailySettlementBatch(),
    };
  }

  const settlementRolloverTimer = enableSchedulers
    ? setInterval(() => {
        const todayStr = new Date().toISOString().slice(0, 10);
        if (
          db.dailySettlementMeta.autoBatchEnabled &&
          db.dailySettlementMeta.lastBatchDate !== todayStr
        ) {
          executeDailySettlementBatch({
            id: 'system-auto-batch',
            name: 'Automated Daily Settlement Scheduler',
            role: 'admin',
          });
        }
      }, 60_000)
    : null;

  app.get('/api/admin/daily-settlement', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Admin privileges required to view daily settlement batch.' });
      return;
    }
    res.json({ batch: buildDailySettlementBatch() });
  });

  app.post('/api/admin/daily-settlement/run', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Admin privileges required to run daily settlement batch.' });
      return;
    }
    const result = executeDailySettlementBatch({
      id: user.id,
      name: user.name,
      role: 'admin',
    });
    res.json(result);
  });

  app.post('/api/admin/daily-settlement/toggle-auto', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }
    db.dailySettlementMeta.autoBatchEnabled = !db.dailySettlementMeta.autoBatchEnabled;
    saveDatabase();
    res.json({ batch: buildDailySettlementBatch() });
  });

  function applyUnifiedVisitCancellation(
    visit: VisitRecord,
    actor: UserProfile,
    reasonCodeInput?: string,
    customReasonLabel?: string,
  ): {
    cancellation: CancellationDetails;
    refundTracking: RefundTrackingInfo;
    patientWalletBalanceInr: number;
  } {
    const prevStatus = visit.status;
    const nowIso = new Date().toISOString();
    const validCodes: CancellationDetails['reasonCode'][] = [
      'provider_no_show',
      'provider_delayed_over_30m',
      'clinician_cancelled',
      'medical_emergency_108',
      'rescheduled_early',
      'symptoms_resolved',
      'incorrect_booking_details',
      'random_reason',
      'last_minute_unjustified',
      'patient_unavailable_on_arrival',
    ];
    const reasonCode: CancellationDetails['reasonCode'] = validCodes.includes(
      reasonCodeInput as CancellationDetails['reasonCode'],
    )
      ? (reasonCodeInput as CancellationDetails['reasonCode'])
      : actor.role === 'staff'
        ? 'clinician_cancelled'
        : prevStatus === 'en_route' || prevStatus === 'in_progress'
          ? 'last_minute_unjustified'
          : 'rescheduled_early';

    const reasonLabels: Record<CancellationDetails['reasonCode'], string> = {
      provider_no_show: 'Provider failed to arrive / service not delivered',
      provider_delayed_over_30m: 'Provider delayed > 30 minutes beyond arrival window',
      clinician_cancelled: 'Clinician cancelled assigned visit',
      medical_emergency_108: 'Medical emergency / hospital 108 escalation',
      rescheduled_early: 'Patient cancelled well before dispatch',
      symptoms_resolved: 'Patient recovered / symptoms improved — visit no longer needed',
      incorrect_booking_details: 'Incorrect slot, service, or doorstep details entered',
      random_reason: 'Patient cancelled with personal / random reason (no strong cause)',
      last_minute_unjustified: 'Unjustified patient cancellation while clinician en route',
      patient_unavailable_on_arrival: 'Patient unreachable or unavailable on clinician arrival',
    };

    const isProviderFailure =
      reasonCode === 'provider_no_show' ||
      reasonCode === 'provider_delayed_over_30m' ||
      reasonCode === 'clinician_cancelled';

    const isStrongReason = isStrongExemptCancellationReason(reasonCode);
    const isInTransit = prevStatus === 'en_route' || prevStatus === 'in_progress';
    const isRandomOrLastMinute =
      reasonCode === 'random_reason' ||
      reasonCode === 'last_minute_unjustified' ||
      reasonCode === 'patient_unavailable_on_arrival';
    const priorCasualCancellations = countPriorPatientCasualCancellations(
      db.visits,
      visit.patientId,
      visit.id,
    );
    const exceedsFreeAllowance = priorCasualCancellations >= FREE_CANCELLATION_ALLOWANCE;

    const isUnjustifiedPatient =
      !isStrongReason && (isRandomOrLastMinute || isInTransit || exceedsFreeAllowance);

    const justification: CancellationDetails['justification'] = isProviderFailure
      ? 'provider_failure'
      : isUnjustifiedPatient
        ? 'unjustified_patient'
        : 'justified';

    const patientUser = db.users.find((u) => u.id === visit.patientId);
    const staffMember = db.staff.find((s) => s.id === visit.staffId);
    const staffUser = db.users.find((u) => u.staffId === visit.staffId);

    let penaltyInr = 0;
    let penaltyPercent = 0;
    let strictActionTaken = 'Zero penalty — full automatic escrow refund processed.';

    if (isProviderFailure) {
      if (staffMember) {
        staffMember.conductStrikes = (staffMember.conductStrikes ?? 0) + 1;
        staffMember.rating = Number(Math.max(3.0, staffMember.rating - 0.25).toFixed(2));
        const providerPenalty = 50;
        staffMember.walletBalanceInr = Number(
          Math.max(0, (staffMember.walletBalanceInr ?? 200) - providerPenalty).toFixed(2),
        );
        if (staffUser && staffUser.id !== patientUser?.id) {
          staffUser.walletBalanceInr = staffMember.walletBalanceInr;
        }
        if (staffMember.conductStrikes >= 3) {
          staffMember.verificationStatus = 'rejected';
          staffMember.presentAvailabilityLabel = 'Suspended — Unjustified Cancellations';
        }
        strictActionTaken =
          staffMember.conductStrikes >= 3
            ? `Provider suspended after ${staffMember.conductStrikes} delivery strikes, -0.25 rating & ₹${providerPenalty} penalty.`
            : `Provider penalized ₹${providerPenalty}, -0.25 rating & Strike #${staffMember.conductStrikes} recorded.`;
      }
      visit.fulfillmentStatus = 'failed_provider_no_show';
    } else if (isUnjustifiedPatient) {
      penaltyPercent = CANCELLATION_FEE_PERCENT;
      penaltyInr = Number(
        (Math.max(0, visit.amountPaidInr) * (CANCELLATION_FEE_PERCENT / 100)).toFixed(2),
      );
      if (patientUser) {
        patientUser.conductStrikes = (patientUser.conductStrikes ?? 0) + 1;
      }
      if (isInTransit && staffMember && penaltyInr > 0) {
        staffMember.walletBalanceInr = Number(
          ((staffMember.walletBalanceInr ?? 200) + penaltyInr).toFixed(2),
        );
        if (staffUser && staffUser.id !== patientUser?.id) {
          staffUser.walletBalanceInr = staffMember.walletBalanceInr;
        }
        recordWalletTx({
          userId: staffUser?.id,
          staffId: staffMember.id,
          actorName: staffMember.name,
          actorRole: 'staff',
          type: 'credit',
          amountInr: penaltyInr,
          category: 'staff_payout_settled',
          description: `₹${penaltyInr} (${CANCELLATION_FEE_PERCENT}% late-dispatch compensation) — unjustified cancellation (${visit.id})`,
          visitId: visit.id,
        });
      }
      const strikes = patientUser?.conductStrikes ?? 1;
      strictActionTaken = exceedsFreeAllowance
        ? `Repeated cancellation (#${priorCasualCancellations + 1}) without strong reason: ${CANCELLATION_FEE_PERCENT}% cancellation charge (₹${penaltyInr}) deducted · Patient Strike #${strikes} logged.`
        : reasonCode === 'random_reason'
          ? `No strong cancellation reason provided: ${CANCELLATION_FEE_PERCENT}% cancellation charge (₹${penaltyInr}) deducted · Patient Strike #${strikes} logged.`
          : `Post-dispatch cancellation without emergency: ${CANCELLATION_FEE_PERCENT}% cancellation charge (₹${penaltyInr}) credited to clinician · Patient Strike #${strikes} logged.`;
      visit.fulfillmentStatus = 'cancelled_unjustified';
    } else {
      visit.fulfillmentStatus = 'cancelled_justified';
    }

    visit.status = 'cancelled';
    visit.settlement = computeVisitSettlement(visit.amountPaidInr, 'cancelled');

    const priorPatientDebit = visit.patientDebitInr ?? 0;
    const visitAmountRefundedInr = Number(Math.max(0, visit.amountPaidInr - penaltyInr).toFixed(2));
    const totalWalletRefund = Number((visitAmountRefundedInr + priorPatientDebit).toFixed(2));

    if (patientUser && totalWalletRefund > 0) {
      patientUser.walletBalanceInr = Number(
        ((patientUser.walletBalanceInr ?? 0) + totalWalletRefund).toFixed(2),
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
        type: 'credit',
        amountInr: totalWalletRefund,
        category: 'visit_refund',
        description: isProviderFailure
          ? `Automatic non-delivery refund (+₹${visitAmountRefundedInr}) · ₹0 wallet fee debited (${visit.id})`
          : `Escrow refund (+₹${totalWalletRefund}${penaltyInr > 0 ? `, minus ${CANCELLATION_FEE_PERCENT}% cancellation charge ₹${penaltyInr}` : ''}) — ${visit.id}`,
        visitId: visit.id,
      });
    }

    const staffFeeReturn = visit.staffDebitInr ?? 0;
    if (staffMember && staffFeeReturn > 0 && !isProviderFailure) {
      staffMember.walletBalanceInr = Number(
        ((staffMember.walletBalanceInr ?? 200) + staffFeeReturn).toFixed(2),
      );
      if (staffUser && staffUser.id !== patientUser?.id) {
        staffUser.walletBalanceInr = staffMember.walletBalanceInr;
      }
      recordWalletTx({
        userId: staffUser?.id,
        staffId: staffMember.id,
        actorName: staffMember.name,
        actorRole: 'staff',
        type: 'credit',
        amountInr: staffFeeReturn,
        category: 'staff_fee_reversal',
        description: `₹${staffFeeReturn} Staff dispatch fee reversed — cancelled visit ${visit.id}`,
        visitId: visit.id,
      });
    }

    visit.patientDebitInr = 0;
    visit.staffDebitInr = 0;
    visit.walletFeeState = isProviderFailure ? 'waived_provider_failure' : 'refunded';

    const safeCustomReason = customReasonLabel
      ? sanitizeText(customReasonLabel.replace(/<[^>]*>/g, '').replace(/[<>]/g, ''), 140)
      : '';
    const resolvedReasonLabel = safeCustomReason
      ? safeCustomReason.toLowerCase().includes(reasonLabels[reasonCode].toLowerCase())
        ? safeCustomReason
        : `${reasonLabels[reasonCode]} — ${safeCustomReason}`
      : reasonLabels[reasonCode];

    const cancellation: CancellationDetails = {
      cancelledByRole: actor.role,
      reasonCode,
      reasonLabel: sanitizeText(resolvedReasonLabel, 220),
      justification,
      strictActionTaken,
      penaltyInr,
      penaltyPercent,
      cancelledAt: nowIso,
    };
    const refundTracking: RefundTrackingInfo = {
      refundId: `RFD-${crypto.randomInt(100000, 999999)}`,
      stage: 'credited_to_wallet',
      visitAmountRefundedInr,
      walletFeeProtectedOrRefundedInr: priorPatientDebit > 0 ? priorPatientDebit : SERVICE_DEBIT_INR,
      penaltyDeductedInr: penaltyInr,
      penaltyPercent,
      netRefundedInr: totalWalletRefund,
      walletNeverDebitedReason:
        priorPatientDebit === 0
          ? '₹5 platform wallet fee was NEVER debited because service was not delivered.'
          : 'Pre-held ₹5 fee returned cleanly in full.',
      reasonSummary: cancellation.reasonLabel,
      utrReference: `UTRGRWL${crypto.randomInt(10000000, 99999999)}`,
      initiatedAt: nowIso,
      creditedAt: nowIso,
    };

    visit.cancellationInfo = cancellation;
    visit.refundTracking = refundTracking;

    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: isProviderFailure || isUnjustifiedPatient ? 'STRICT_CANCELLATION_ACTION' : 'AUTO_REFUND_ISSUED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `${cancellation.reasonLabel} · ${strictActionTaken} · Refund ${refundTracking.refundId} (₹${refundTracking.netRefundedInr}).`,
    });

    const refundNotif = createNotification({
      userId: visit.patientId,
      title: `Refund Credited: ₹${refundTracking.netRefundedInr} (${refundTracking.refundId})`,
      body: `${refundTracking.walletNeverDebitedReason} Escrow protection verified cleanly.`,
      category: 'refund',
      visitId: visit.id,
    });
    broadcastEvent({ type: 'notification:reminder', payload: refundNotif }, [visit.patientId]);

    return {
      cancellation,
      refundTracking,
      patientWalletBalanceInr: patientUser?.walletBalanceInr ?? 0,
    };
  }

  app.patch('/api/visits/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }

    const isOwner = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to update this visit.' });
      return;
    }
    if (isAssignedStaff && isStaffRestrictedFrom(user, 'modify_visit_schedules')) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: visit.id,
        outcome: 'denied',
        detail: 'Blocked visit status change due to modify_visit_schedules restriction.',
      });
      res.status(403).json({
        error: 'Modifying visit schedules is restricted for this staff account by Master Admin.',
        code: 'STAFF_RESTRICTION_DENIED',
      });
      return;
    }

    const nextStatus = sanitizeText(req.body?.status, 32) as VisitStatus;
    const allowedStatuses: VisitStatus[] = ['scheduled', 'en_route', 'in_progress', 'completed', 'cancelled'];
    if (!allowedStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid visit status.' });
      return;
    }
    if (isOwner && !isAssignedStaff && !isAdmin && nextStatus !== 'cancelled') {
      res.status(403).json({ error: 'Patients may only cancel their own visit.' });
      return;
    }

    const prevStatus = visit.status;
    if (prevStatus === nextStatus) {
      res.json({ visit: attachLiveRouteMetrics(visit) });
      return;
    }

    if (nextStatus === 'cancelled' && prevStatus !== 'completed') {
      const reasonCode = sanitizeText(req.body?.reasonCode, 48);
      const customLabel = sanitizeText(req.body?.reasonLabel, 140);
      if (
        isOwner &&
        !isAssignedStaff &&
        !isAdmin &&
        (reasonCode === 'clinician_cancelled' || reasonCode === 'patient_unavailable_on_arrival')
      ) {
        res.status(400).json({ error: 'Invalid cancellation reason for patient cancellation.' });
        return;
      }
      const outcome = applyUnifiedVisitCancellation(visit, user, reasonCode, customLabel);
      saveDatabase();
      broadcastEvent({ type: 'visit:updated', payload: attachLiveRouteMetrics(visit) });
      res.json({ visit, ...outcome });
      return;
    }

    if (nextStatus === 'completed' && prevStatus !== 'completed') {
      const check = hasDualConsentConfirmed(visit);
      if (!check.ready) {
        res.status(400).json({
          error: `Both Patient and Doctor/Staff must complete digital E-Consent before releasing payout (${check.missing.join(', ')} missing; no photo upload required).`,
          code: 'DUAL_E_CONSENT_REQUIRED',
          missing: check.missing,
        });
        return;
      }
      completeAndReleaseVisitPayout(
        visit,
        user,
        broadcastEvent,
        sanitizeText(req.body?.clinicalSummary, 400) || undefined,
      );
    } else {
      visit.status = nextStatus;
      if (nextStatus === 'en_route' && visit.dispatchDecision !== 'accepted') {
        visit.dispatchDecision = 'accepted';
        visit.acceptedAt = new Date().toISOString();
      }
    }

    attachLiveRouteMetrics(visit);
    saveDatabase();

    broadcastEvent({ type: 'visit:updated', payload: visit });
    const statusTitle =
      nextStatus === 'in_progress'
        ? `${visit.staffName} Has Arrived!`
        : nextStatus === 'en_route'
          ? `${visit.staffName} Is En Route`
          : `Visit Status: ${nextStatus.replace('_', ' ')}`;
    const statusBody =
      nextStatus === 'in_progress'
        ? `${visit.staffName} arrived at your doorstep for ${visit.serviceName}. Verify ID QR & consent in Grow-Life.`
        : `${visit.serviceName} with ${visit.staffName} is now ${nextStatus.replace('_', ' ')}.`;
    const notif = createNotification({
      userId: visit.patientId,
      title: statusTitle,
      body: statusBody,
      category: nextStatus === 'en_route' || nextStatus === 'in_progress' ? 'tracking' : 'reminder',
      visitId: visit.id,
      staffId: visit.staffId,
    });
    broadcastEvent({ type: 'notification:reminder', payload: notif }, [visit.patientId]);

    res.json({ visit });
  });

  app.patch(
    '/api/visits/:id/package-sessions/:sessionNumber',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const visit = db.visits.find((v) => v.id === req.params.id);
      if (!visit) {
        res.status(404).json({ error: 'Visit not found.' });
        return;
      }
      if (!visit.therapyPackage) {
        res.status(400).json({ error: 'This visit is not a multi-session therapy package.' });
        return;
      }
      if (visit.status === 'cancelled') {
        res.status(409).json({ error: 'Cannot check off sessions for a cancelled package.' });
        return;
      }

      const sessionNum = Number(req.params.sessionNumber);
      const session = visit.therapyPackage.sessions.find((s) => s.sessionNumber === sessionNum);
      if (!session) {
        res.status(404).json({ error: 'Session number not found in package.' });
        return;
      }

      const isPatientOwner = visit.patientId === user.id;
      const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
      const isAdmin = user.role === 'admin';
      if (!isPatientOwner && !isAssignedStaff && !isAdmin) {
        res.status(403).json({ error: 'Not authorized to update sessions for this package.' });
        return;
      }

      const nowIso = new Date().toISOString();
      if (isPatientOwner && !isAssignedStaff && !isAdmin) {
        if (req.body?.status !== undefined) {
          res.status(403).json({ error: 'Only assigned clinicians or admins may check off package sessions.' });
          return;
        }
        if (req.body?.patientAcknowledge !== true) {
          res.status(400).json({ error: 'Invalid session confirmation payload.' });
          return;
        }
        if (session.status !== 'completed') {
          res.status(409).json({ error: 'Clinician must complete this session before you confirm it.' });
          return;
        }
        session.patientAcknowledgedAt = nowIso;
      } else {
        const nextStatus =
          req.body?.status === 'pending'
            ? 'pending'
            : req.body?.status === 'completed'
              ? 'completed'
              : session.status;
        if (nextStatus === 'completed') {
          session.status = 'completed';
          session.completedAt = nowIso;
          session.completedByName = user.name;
          if (typeof req.body?.clinicianNotes === 'string') {
            session.clinicianNotes = sanitizeText(req.body.clinicianNotes, 200) || undefined;
          }
          if (visit.status === 'scheduled') {
            visit.status = 'in_progress';
          }
          if (visit.dispatchDecision !== 'accepted') {
            visit.dispatchDecision = 'accepted';
            visit.acceptedAt = nowIso;
          }
        } else {
          session.status = 'pending';
          session.completedAt = null;
          session.completedByName = undefined;
          session.patientAcknowledgedAt = null;
        }
      }

      visit.therapyPackage.completedSessions = visit.therapyPackage.sessions.filter(
        (s) => s.status === 'completed',
      ).length;
      visit.therapyPackage.updatedAt = nowIso;

      db.auditLogs.unshift({
        id: `aud-${crypto.randomBytes(4).toString('hex')}`,
        timestamp: nowIso,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'THERAPY_SESSION_CHECKED',
        targetId: `${visit.id}-day-${session.sessionNumber}`,
        outcome: 'allowed',
        detail: `${user.name} updated ${visit.serviceName} ${session.dayLabel} (${visit.therapyPackage.completedSessions}/${visit.therapyPackage.totalSessions} completed).`,
      });

      const payloadVisit = attachLiveRouteMetrics(visit);
      saveDatabase();
      broadcastEvent({ type: 'visit:updated', payload: payloadVisit });

      if (isAssignedStaff || isAdmin) {
        const notif = createNotification({
          userId: visit.patientId,
          title: `${session.dayLabel} Completed (${visit.therapyPackage.completedSessions}/${visit.therapyPackage.totalSessions})`,
          body: `${user.name} checked off ${session.dayLabel} of ${visit.serviceName}. Tap to review & confirm.`,
          category: 'reminder',
          visitId: visit.id,
        });
        broadcastEvent({ type: 'notification:reminder', payload: notif }, [visit.patientId]);
      }

      res.json({ visit: payloadVisit });
    },
  );

  app.post('/api/visits/:id/dispatch-decision', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isAssignedStaff && !isAdmin) {
      res.status(403).json({
        error: 'Only the assigned doctor/staff member or admin can accept or reject this visit.',
      });
      return;
    }
    if (isAssignedStaff && isStaffRestrictedFrom(user, 'modify_visit_schedules')) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: visit.id,
        outcome: 'denied',
        detail: 'Blocked visit dispatch decision due to modify_visit_schedules restriction.',
      });
      res.status(403).json({
        error: 'Modifying visit schedules is restricted for this staff account by Master Admin.',
        code: 'STAFF_RESTRICTION_DENIED',
      });
      return;
    }
    if (visit.status === 'completed' || visit.status === 'cancelled') {
      res.status(400).json({ error: 'Completed or cancelled visits cannot change dispatch status.' });
      return;
    }

    const action = req.body?.action === 'reject' ? 'reject' : 'accept';
    const reason =
      sanitizeText(req.body?.reason, 180) || 'Clinician unavailable for this route window';
    const nowIso = new Date().toISOString();

    if (action === 'accept') {
      visit.dispatchDecision = 'accepted';
      visit.acceptedAt = nowIso;
      if (visit.status === 'scheduled') {
        visit.status = 'en_route';
      }
      attachLiveRouteMetrics(visit);
      const metrics = visit.routeMetrics!;

      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'VISIT_ACCEPTED_BY_STAFF',
        targetId: visit.id,
        outcome: 'allowed',
        detail: `${visit.staffName} accepted visit (${metrics.distanceKm} km, ${metrics.trafficCondition} traffic, ETA ${metrics.etaMinutes} min).`,
      });

      const patNotif = createNotification({
        userId: visit.patientId,
        title: `Accepted by ${visit.staffName}`,
        body: `Distance ${metrics.distanceKm} km · ${metrics.trafficCondition} traffic · Estimated arrival in ${metrics.etaMinutes} min.`,
        category: 'tracking',
        visitId: visit.id,
      });
      saveDatabase();
      broadcastEvent({ type: 'visit:updated', payload: visit });
      broadcastEvent({ type: 'notification:reminder', payload: patNotif }, [visit.patientId]);
      res.json({ visit, accepted: true });
      return;
    }

    const rejectingStaffId = visit.staffId;
    const rejectingStaffName = visit.staffName;
    const currentStaffObj = db.staff.find((s) => s.id === rejectingStaffId);
    visit.rejectedByStaffIds = Array.from(
      new Set([...(visit.rejectedByStaffIds || []), rejectingStaffId]),
    );
    const excluded = new Set(visit.rejectedByStaffIds);

    const patientUser = db.users.find((u) => u.id === visit.patientId);
    const requiredDiscipline = currentStaffObj?.discipline;
    const candidates = db.staff
      .filter(
        (s) =>
          s.verificationStatus === 'verified' &&
          s.dutyStatus !== 'offline' &&
          !excluded.has(s.id) &&
          s.id !== patientUser?.staffId &&
          (s.walletBalanceInr ?? 200) >= SERVICE_DEBIT_INR &&
          s.serviceIds.includes(visit.serviceId) &&
          (!requiredDiscipline || s.discipline === requiredDiscipline),
      )
      .sort((a, b) => {
        const aOnDuty = a.dutyStatus !== 'on_break' ? 1 : 0;
        const bOnDuty = b.dutyStatus !== 'on_break' ? 1 : 0;
        if (bOnDuty !== aOnDuty) return bOnDuty - aOnDuty;
        const distA = computeHaversineKm(
          a.currentLocation.lat,
          a.currentLocation.lng,
          visit.patientCoords.lat,
          visit.patientCoords.lng,
        );
        const distB = computeHaversineKm(
          b.currentLocation.lat,
          b.currentLocation.lng,
          visit.patientCoords.lat,
          visit.patientCoords.lng,
        );
        if (Math.abs(distA - distB) > 0.4) return distA - distB;
        return b.rating - a.rating;
      });

    const nextStaff = candidates[0];
    if (!nextStaff) {
      const outcome = applyUnifiedVisitCancellation(
        visit,
        user,
        'clinician_cancelled',
        'No alternate clinician available after rejection — 100% escrow refund issued',
      );
      saveDatabase();
      broadcastEvent({ type: 'visit:updated', payload: attachLiveRouteMetrics(visit) });
      res.json({ visit, reassigned: false, ...outcome });
      return;
    }

    visit.originalStaffId = visit.originalStaffId || rejectingStaffId;
    visit.originalStaffName = visit.originalStaffName || rejectingStaffName;
    visit.reassignmentHistory = visit.reassignmentHistory || [];
    visit.reassignmentHistory.unshift({
      fromStaffId: rejectingStaffId,
      fromStaffName: rejectingStaffName,
      toStaffId: nextStaff.id,
      toStaffName: nextStaff.name,
      reason,
      at: nowIso,
    });
    visit.staffId = nextStaff.id;
    visit.staffName = nextStaff.name;
    visit.staffRole = nextStaff.roleTitle;
    visit.dispatchDecision = 'pending';
    visit.acceptedAt = null;
    visit.status = 'scheduled';
    visit.fulfillmentStatus = 'backup_assigned';
    visit.treatmentConsent = {
      ...createDefaultTreatmentConsent(visit),
      signedByPatientAt: visit.treatmentConsent?.signedByPatientAt || null,
      patientCopyPhotoUrl: visit.treatmentConsent?.patientCopyPhotoUrl || null,
      patientPhotoUploadedAt: visit.treatmentConsent?.patientPhotoUploadedAt || null,
    };

    attachLiveRouteMetrics(visit);
    const nextMetrics = visit.routeMetrics!;

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'VISIT_REJECTED_AUTO_SHIFTED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `${rejectingStaffName} rejected visit (${reason}). Auto-shifted to ${nextStaff.name} (${nextMetrics.distanceKm} km, ${nextMetrics.trafficCondition} traffic).`,
    });

    const patNotif = createNotification({
      userId: visit.patientId,
      title: `Visit Shifted to ${nextStaff.name}`,
      body: `${rejectingStaffName} could not take this slot. Automatically reassigned to ${nextStaff.name} (${nextMetrics.distanceKm} km away · ${nextMetrics.trafficCondition} traffic) at ₹0 extra charge.`,
      category: 'tracking',
      visitId: visit.id,
    });
    broadcastEvent({ type: 'notification:reminder', payload: patNotif }, [visit.patientId]);

    const nextStaffUser = db.users.find((u) => u.staffId === nextStaff.id);
    if (nextStaffUser) {
      const staffNotif = createNotification({
        userId: nextStaffUser.id,
        title: `Auto-Shifted Visit Assigned: ${visit.serviceName}`,
        body: `Distance ${nextMetrics.distanceKm} km · ${nextMetrics.trafficCondition} traffic · Fare ₹${visit.amountPaidInr}. Review & Accept on your Doctor/Staff profile.`,
        category: 'tracking',
        visitId: visit.id,
      });
      broadcastEvent({ type: 'notification:reminder', payload: staffNotif }, [nextStaffUser.id]);
    }

    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    res.json({ visit, reassigned: true, reassignedTo: nextStaff });
  });

  app.post('/api/visits/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isOwner = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to cancel this visit.' });
      return;
    }
    if (visit.status === 'completed') {
      res.status(400).json({ error: 'Completed visits cannot be cancelled. Use Human Support if you have a dispute.' });
      return;
    }
    if (visit.status === 'cancelled') {
      res.json({
        visit,
        cancellation: visit.cancellationInfo,
        refundTracking: visit.refundTracking,
      });
      return;
    }

    const reasonCode = sanitizeText(req.body?.reasonCode, 48);
    const customLabel = sanitizeText(req.body?.reasonLabel, 140);
    if (
      isOwner &&
      !isAssignedStaff &&
      !isAdmin &&
      (reasonCode === 'clinician_cancelled' || reasonCode === 'patient_unavailable_on_arrival')
    ) {
      res.status(400).json({ error: 'Invalid cancellation reason for patient cancellation.' });
      return;
    }

    const outcome = applyUnifiedVisitCancellation(visit, user, reasonCode, customLabel);

    const assignedStaffUser = db.users.find((u) => u.staffId === visit.staffId);
    if (isOwner && assignedStaffUser && assignedStaffUser.id !== user.id) {
      const staffAlert = createNotification({
        userId: assignedStaffUser.id,
        title: `Visit Cancelled by Patient: ${visit.serviceName}`,
        body: `${visit.patientName} cancelled ${visit.id} (${outcome.cancellation.reasonLabel}).`,
        category: 'reminder',
        visitId: visit.id,
      });
      broadcastEvent({ type: 'notification:reminder', payload: staffAlert }, [assignedStaffUser.id]);
    }

    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });

    res.json({ visit, ...outcome });
  });

  app.post('/api/visits/:id/delay', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isOwner = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to update delay status for this visit.' });
      return;
    }
    if (visit.status === 'completed' || visit.status === 'cancelled') {
      res.status(400).json({ error: 'Cannot report delay on a completed or cancelled visit.' });
      return;
    }

    const delayMinutes = Math.max(5, Math.min(180, Math.round(Number(req.body?.delayMinutes || 25))));
    const delayReason =
      sanitizeText(req.body?.delayReason, 200) ||
      'Route traffic is heavier than usual — another verified specialist is available if you prefer.';

    visit.fulfillmentStatus = 'delayed';
    visit.delayMinutes = delayMinutes;
    visit.delayReason = delayReason;
    visit.delayAlertSentAt = new Date().toISOString();

    const alertNotif = createNotification({
      userId: visit.patientId,
      title: `Updated Arrival (+${delayMinutes} min): ${visit.serviceName}`,
      body: `${visit.staffName} is running about ${delayMinutes} min behind (${delayReason}). You can switch to another verified specialist at ₹0 extra charge or cancel with zero wallet debit.`,
      category: 'tracking',
      visitId: visit.id,
    });
    saveDatabase();

    broadcastEvent({ type: 'visit:updated', payload: visit });
    broadcastEvent({ type: 'notification:reminder', payload: alertNotif }, [visit.patientId]);
    res.json({ visit, notification: alertNotif });
  });

  app.post('/api/visits/:id/backup', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isOwner = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to assign a backup professional for this visit.' });
      return;
    }
    if (visit.status === 'completed' || visit.status === 'cancelled') {
      res.status(400).json({ error: 'Backup cannot be assigned to a finished or cancelled visit.' });
      return;
    }

    const requestedBackupId = sanitizeText(req.body?.backupStaffId, 64);
    const patientUser = db.users.find((u) => u.id === visit.patientId);
    const currentPrimaryStaff = db.staff.find((s) => s.id === visit.staffId);
    const requiredDiscipline = currentPrimaryStaff?.discipline;

    if (requestedBackupId) {
      const requested = db.staff.find((s) => s.id === requestedBackupId);
      if (requested && requiredDiscipline && requested.discipline !== requiredDiscipline) {
        res.status(400).json({
          error: `Cross-stream backup blocked: ${requested.name} (${requested.discipline}) cannot replace a ${requiredDiscipline} specialist.`,
        });
        return;
      }
      if (requested && !requested.serviceIds.includes(visit.serviceId)) {
        res.status(400).json({
          error: `Service mismatch blocked: ${requested.name} is not qualified for ${visit.serviceName}.`,
        });
        return;
      }
    }

    const candidates = db.staff
      .filter(
        (s) =>
          s.verificationStatus === 'verified' &&
          s.dutyStatus !== 'offline' &&
          s.id !== visit.staffId &&
          s.id !== patientUser?.staffId &&
          (s.walletBalanceInr ?? 200) >= SERVICE_DEBIT_INR &&
          s.serviceIds.includes(visit.serviceId) &&
          (!requiredDiscipline || s.discipline === requiredDiscipline),
      )
      .sort((a, b) => {
        const aOnDuty = a.dutyStatus !== 'on_break' ? 1 : 0;
        const bOnDuty = b.dutyStatus !== 'on_break' ? 1 : 0;
        if (bOnDuty !== aOnDuty) return bOnDuty - aOnDuty;
        return b.rating - a.rating;
      });

    const backup =
      (requestedBackupId ? candidates.find((c) => c.id === requestedBackupId) : undefined) ||
      candidates[0];

    if (!backup) {
      res.status(409).json({
        error: `No alternate verified ${requiredDiscipline || visit.serviceName} specialist is currently free. Cross-stream assignment is blocked — triggering Human Care Support or 100% automatic refund.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const prevStaffId = visit.staffId;
    const prevStaffName = visit.staffName;
    visit.originalStaffId = visit.originalStaffId || prevStaffId;
    visit.originalStaffName = visit.originalStaffName || prevStaffName;
    visit.reassignmentHistory = visit.reassignmentHistory || [];
    visit.reassignmentHistory.unshift({
      fromStaffId: prevStaffId,
      fromStaffName: prevStaffName,
      toStaffId: backup.id,
      toStaffName: backup.name,
      reason: 'Backup specialist dispatched',
      at: nowIso,
    });
    visit.backupStaffId = backup.id;
    visit.backupStaffName = backup.name;
    visit.backupAssignedAt = nowIso;
    visit.staffId = backup.id;
    visit.staffName = backup.name;
    visit.staffRole = backup.roleTitle;
    visit.status = 'en_route';
    visit.dispatchDecision = 'accepted';
    visit.acceptedAt = nowIso;
    visit.fulfillmentStatus = 'backup_assigned';
    visit.delayMinutes = 0;
    visit.treatmentConsent = {
      ...createDefaultTreatmentConsent(visit),
      signedByPatientAt: visit.treatmentConsent?.signedByPatientAt || null,
      patientCopyPhotoUrl: visit.treatmentConsent?.patientCopyPhotoUrl || null,
      patientPhotoUploadedAt: visit.treatmentConsent?.patientPhotoUploadedAt || null,
    };

    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'BACKUP_DISPATCHED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `Backup clinician ${backup.name} (${backup.registrationNumber}) replaced ${visit.originalStaffName} at zero extra fee.`,
    });

    const patientNotif = createNotification({
      userId: visit.patientId,
      title: `Specialist Updated: ${backup.name}`,
      body: `${backup.name} will take over for ${visit.originalStaffName} at zero extra charge. Live GPS tracking & ₹${visit.amountPaidInr} escrow transferred smoothly.`,
      category: 'tracking',
      visitId: visit.id,
    });
    saveDatabase();

    broadcastEvent({ type: 'visit:updated', payload: attachLiveRouteMetrics(visit) });
    broadcastEvent({ type: 'notification:reminder', payload: patientNotif }, [visit.patientId]);
    res.json({ visit, backupStaff: backup, notification: patientNotif });
  });

  app.post('/api/visits/:id/remind', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isOwner = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }

    visit.reminderSent = true;
    const notif = createNotification({
      userId: visit.patientId,
      title: `Reminder: ${visit.serviceName}`,
      body: `Scheduled with ${visit.staffName} at ${new Date(visit.scheduledAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })}. Keep medical records ready if needed.`,
      category: 'reminder',
      visitId: visit.id,
    });
    saveDatabase();
    broadcastEvent({ type: 'notification:reminder', payload: notif }, [visit.patientId]);
    res.json({ notification: notif });
  });

  app.post('/api/visits/:id/feedback', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }

    if (visit.patientId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Only the patient who booked this visit can rate it.' });
      return;
    }

    if (visit.status !== 'completed') {
      res.status(400).json({ error: 'Feedback can only be submitted once a visit is completed.' });
      return;
    }

    const rawRating = Number(req.body?.rating);
    if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
      res.status(400).json({ error: 'Please provide a whole-star rating between 1 and 5.' });
      return;
    }

    const comment = sanitizeText(req.body?.comment, 300);
    if (comment) {
      const conductCheck = screenConductLanguage(comment);
      if (!conductCheck.ok) {
        db.auditLogs.unshift({
          id: `aud-${crypto.randomUUID().slice(0, 8)}`,
          timestamp: new Date().toISOString(),
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'CONDUCT_FLAG_BLOCKED',
          targetId: visit.id,
          outcome: 'denied',
          detail: `Feedback blocked by Conduct & Language screener: ${conductCheck.reason}`,
        });
        saveDatabase();
        res.status(422).json({
          error: conductCheck.reason || 'Review comment violates Conduct & Respectful Language policy.',
          code: 'CONDUCT_VIOLATION',
        });
        return;
      }
    }

    visit.feedback = {
      rating: rawRating as 1 | 2 | 3 | 4 | 5,
      comment: comment || undefined,
      submittedAt: new Date().toISOString(),
    };

    const updatedStaff = applyClinicianRating(visit.staffId, rawRating);
    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    if (updatedStaff) {
      broadcastEvent({
        type: 'staff:verified',
        payload: { staffId: updatedStaff.id, rating: updatedStaff.rating },
      });
    }
    res.json({ visit, staff: enrichStaffWithFlow(db.staff) });
  });

  app.put('/api/visits/:id/consultation-summary', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }

    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isAssignedStaff && !isAdmin) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: visit.id,
        outcome: 'denied',
        detail: 'Unauthorized attempt to modify clinical consultation summary.',
      });
      saveDatabase();
      res.status(403).json({
        error: 'Only the assigned clinician or clinic admin may update clinical consultation summaries.',
      });
      return;
    }

    const diagnosis = sanitizeText(req.body?.diagnosis, 260);
    const followUpInstructions = sanitizeText(req.body?.followUpInstructions, 500);
    if (!diagnosis || !followUpInstructions) {
      res.status(400).json({
        error: 'Doctor diagnosis and follow-up instructions are required.',
      });
      return;
    }

    const clinicalFindings = sanitizeText(req.body?.clinicalFindings, 400) || undefined;
    const vitalsSnapshot = sanitizeText(req.body?.vitalsSnapshot, 180) || undefined;
    const warningSigns = sanitizeText(req.body?.warningSigns, 280) || undefined;

    const rawFollowUpDueAt = sanitizeText(req.body?.followUpDueAt, 48);
    let followUpDueAt: string | undefined;
    if (rawFollowUpDueAt) {
      const parsedMs = Date.parse(rawFollowUpDueAt);
      if (Number.isNaN(parsedMs)) {
        res.status(400).json({ error: 'Invalid follow-up date format.' });
        return;
      }
      followUpDueAt = new Date(parsedMs).toISOString();
    }

    const rawPrescriptions = Array.isArray(req.body?.prescriptions) ? req.body.prescriptions : [];
    const prescriptions: VisitPrescriptionItem[] = [];
    for (const item of rawPrescriptions.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      const medication = sanitizeText((item as Record<string, unknown>).medication, 140);
      if (!medication) continue;
      prescriptions.push({
        medication,
        dosage: sanitizeText((item as Record<string, unknown>).dosage, 80) || 'As directed',
        frequency:
          sanitizeText((item as Record<string, unknown>).frequency, 90) || 'Once daily',
        duration: sanitizeText((item as Record<string, unknown>).duration, 60) || '5 days',
        notes: sanitizeText((item as Record<string, unknown>).notes, 160) || undefined,
      });
    }

    const nowIso = new Date().toISOString();
    const summary: ClinicalConsultationSummary = {
      diagnosis,
      clinicalFindings,
      vitalsSnapshot,
      prescriptions,
      followUpInstructions,
      followUpDueAt,
      warningSigns,
      recordedByName: user.name || visit.staffName,
      recordedByRole: visit.staffRole,
      recordedAt: nowIso,
    };

    visit.consultationSummary = summary;
    visit.clinicalSummary = diagnosis;
    visit.medicationsDispensed = prescriptions.map((rx) =>
      `${rx.medication} (${rx.dosage})`,
    );

    attachLiveRouteMetrics(visit);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'CONSULTATION_SUMMARY_SAVED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `Saved clinical diagnosis, ${prescriptions.length} Rx item(s), and follow-up plan for ${visit.id}.`,
    });

    const summaryNotif = createNotification({
      userId: visit.patientId,
      title: `Consultation Summary Ready: ${visit.serviceName}`,
      body: `${summary.recordedByName} added diagnosis, prescriptions, and follow-up instructions for visit ${visit.id}.`,
      category: 'reminder',
      visitId: visit.id,
      staffId: visit.staffId,
    });

    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    broadcastEvent({ type: 'notification:reminder', payload: summaryNotif }, [visit.patientId]);

    res.json({ visit, consultationSummary: summary });
  });

  app.put('/api/visits/:id/pre-visit-vitals', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }

    const isOwner = visit.patientId === user.id;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAdmin) {
      res.status(403).json({
        error: 'Only the patient who booked this visit may submit pre-visit vitals.',
      });
      return;
    }

    if (visit.status === 'cancelled') {
      res.status(409).json({
        error: 'Cannot attach pre-visit vitals to a cancelled visit.',
      });
      return;
    }

    const temperatureF = sanitizeText(req.body?.temperatureF, 24) || undefined;
    const bloodPressure = sanitizeText(req.body?.bloodPressure, 24) || undefined;

    let spo2Pct: number | undefined;
    if (
      req.body?.spo2Pct !== undefined &&
      req.body?.spo2Pct !== null &&
      `${req.body.spo2Pct}`.trim() !== ''
    ) {
      const parsedSpo2 = Number(req.body.spo2Pct);
      if (!Number.isFinite(parsedSpo2) || parsedSpo2 < 50 || parsedSpo2 > 100) {
        res.status(400).json({ error: 'SpO2 must be a valid reading between 50% and 100%.' });
        return;
      }
      spo2Pct = Math.round(parsedSpo2);
    }

    let heartRateBpm: number | undefined;
    if (
      req.body?.heartRateBpm !== undefined &&
      req.body?.heartRateBpm !== null &&
      `${req.body.heartRateBpm}`.trim() !== ''
    ) {
      const parsedHr = Number(req.body.heartRateBpm);
      if (!Number.isFinite(parsedHr) || parsedHr < 30 || parsedHr > 240) {
        res.status(400).json({ error: 'Heart rate must be between 30 and 240 bpm.' });
        return;
      }
      heartRateBpm = Math.round(parsedHr);
    }

    const rawTags = Array.isArray(req.body?.symptomTags) ? req.body.symptomTags : [];
    const symptomTags = rawTags
      .slice(0, 8)
      .map((tag: unknown) => sanitizeText(tag, 40))
      .filter(Boolean);

    const notes = sanitizeText(req.body?.notes, 360) || undefined;
    const prescriptionPhotoName = sanitizeText(req.body?.prescriptionPhotoName, 120) || undefined;
    const rawPhotoUrl =
      typeof req.body?.prescriptionPhotoDataUrl === 'string'
        ? req.body.prescriptionPhotoDataUrl.trim()
        : '';

    let prescriptionPhotoDataUrl: string | undefined;
    if (rawPhotoUrl) {
      const isSafeDataImage = /^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=]+$/i.test(
        rawPhotoUrl,
      );
      if (!isSafeDataImage || rawPhotoUrl.length > 950_000) {
        res.status(400).json({
          error: 'Prescription photo must be a compressed JPEG, PNG, or WebP image under 700 KB.',
        });
        return;
      }
      prescriptionPhotoDataUrl = rawPhotoUrl;
    }

    if (
      !temperatureF &&
      !bloodPressure &&
      spo2Pct === undefined &&
      heartRateBpm === undefined &&
      symptomTags.length === 0 &&
      !notes &&
      !prescriptionPhotoDataUrl
    ) {
      res.status(400).json({
        error: 'Enter at least one reading, symptom note, or prescription photo before sharing.',
      });
      return;
    }

    visit.preVisitVitals = {
      temperatureF,
      bloodPressure,
      spo2Pct,
      heartRateBpm,
      symptomTags: symptomTags.length > 0 ? symptomTags : undefined,
      notes,
      prescriptionPhotoDataUrl,
      prescriptionPhotoName,
      submittedAt: new Date().toISOString(),
    };

    const linkedStaffUser = db.users.find((u) => u.staffId === visit.staffId);
    if (linkedStaffUser) {
      const summaryParts = [
        temperatureF ? `Temp ${temperatureF}°F` : null,
        bloodPressure ? `BP ${bloodPressure}` : null,
        spo2Pct !== undefined ? `SpO2 ${spo2Pct}%` : null,
        prescriptionPhotoDataUrl ? 'Rx photo attached' : null,
      ].filter(Boolean);
      const staffNotif = createNotification({
        userId: linkedStaffUser.id,
        title: `Pre-Visit Vitals Ready: ${visit.patientName}`,
        body:
          summaryParts.length > 0
            ? summaryParts.join(' · ')
            : 'Patient shared pre-visit clinical notes.',
        category: 'tracking',
        visitId: visit.id,
        staffId: visit.staffId,
      });
      broadcastEvent({ type: 'notification:reminder', payload: staffNotif }, [linkedStaffUser.id]);
    }

    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    res.json({ visit });
  });

  return settlementRolloverTimer;
}
