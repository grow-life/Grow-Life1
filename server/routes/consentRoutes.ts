import type express from 'express';

import type { UserProfile, VisitRecord } from '../../src/types/grow-life.ts';
import { sha256Hex, signConsentQrToken, verifyConsentQrToken } from '../crypto.ts';
import {
  computeRouteMetricsForVisit,
  computeVisitSettlement,
  createDefaultTreatmentConsent,
  db,
  saveDatabase,
} from '../store.ts';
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

export function attachLiveRouteMetrics(visit: VisitRecord): VisitRecord {
  const assignedStaff = db.staff.find((s) => s.id === visit.staffId);
  const patientUser = db.users.find((u) => u.id === visit.patientId);
  if (!visit.patientGrowLifeUserId && patientUser?.growLifeUserId) {
    visit.patientGrowLifeUserId = patientUser.growLifeUserId;
  }
  if (!visit.staffGrowLifeUserId && assignedStaff?.growLifeUserId) {
    visit.staffGrowLifeUserId = assignedStaff.growLifeUserId;
  }
  visit.routeMetrics = computeRouteMetricsForVisit(visit, assignedStaff);
  if (!visit.treatmentConsent) {
    visit.treatmentConsent = createDefaultTreatmentConsent(visit);
  }
  return visit;
}

export function validateConsentPhotoDataUrl(
  raw: unknown,
): { ok: true; value: string } | { ok: false; status: number; error: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, status: 400, error: 'Consent copy photo is required.' };
  }
  const trimmed = raw.trim();
  const validPattern = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  if (!validPattern.test(trimmed)) {
    return {
      ok: false,
      status: 400,
      error: 'Upload or capture a valid JPEG, PNG, or WebP photo of the signed consent copy.',
    };
  }
  if (trimmed.length > 780_000) {
    return {
      ok: false,
      status: 413,
      error: 'Consent copy photo exceeds size limit. Please retake or upload a compressed photo.',
    };
  }
  return { ok: true, value: trimmed };
}

export function hasDualConsentConfirmed(visit: VisitRecord): {
  ready: boolean;
  missing: string[];
} {
  const consent = visit.treatmentConsent;
  const missing: string[] = [];
  if (!consent?.signedByPatientAt) missing.push('Patient digital E-Consent signature');
  if (!consent?.signedByStaffAt) missing.push('Doctor/Staff digital E-Consent signature');
  return { ready: missing.length === 0, missing };
}

export function completeAndReleaseVisitPayout(
  visit: VisitRecord,
  actor: UserProfile,
  broadcastEvent: BroadcastFn,
  clinicalSummaryInput?: string,
): number {
  const nowIso = new Date().toISOString();
  const alreadySettled =
    visit.settlement?.settlementStatus === 'settled' && visit.status === 'completed';
  visit.status = 'completed';
  visit.dispatchDecision = 'accepted';
  visit.acceptedAt = visit.acceptedAt || nowIso;
  visit.fulfillmentStatus = 'delivered';
  visit.clinicalSummary =
    clinicalSummaryInput ||
    visit.clinicalSummary ||
    'Doorstep session completed cleanly; dual treatment consent copies verified and vitals recorded.';
  if (!visit.consultationSummary) {
    visit.consultationSummary = {
      diagnosis:
        clinicalSummaryInput ||
        visit.clinicalSummary ||
        `${visit.serviceName} evaluation completed`,
      clinicalFindings: visit.symptomsNote || 'Vitals and doorstep clinical exam documented.',
      prescriptions: (visit.medicationsDispensed || []).map((med) => ({
        medication: med,
        dosage: 'As directed',
        frequency: 'Per clinician schedule',
        duration: '5–7 days',
      })),
      followUpInstructions:
        'Stay hydrated, follow prescribed schedule, and reach out via Grow-Life chat or book a follow-up visit if symptoms persist.',
      recordedByName: actor.name || visit.staffName,
      recordedByRole: visit.staffRole,
      recordedAt: nowIso,
    };
  }

  const settled = computeVisitSettlement(visit.amountPaidInr, 'completed', nowIso);
  visit.settlement = settled;

  if (!visit.treatmentConsent) {
    visit.treatmentConsent = createDefaultTreatmentConsent(visit);
  }
  visit.treatmentConsent.confirmedForPayoutAt = nowIso;
  visit.treatmentConsent.payoutReleasedToStaffInr = settled.staffNetPayoutInr;

  if (alreadySettled) {
    return settled.staffNetPayoutInr;
  }

  const patientUser = db.users.find((u) => u.id === visit.patientId);
  const staffMember = db.staff.find((s) => s.id === visit.staffId);
  const staffUser = db.users.find((u) => u.staffId === visit.staffId);

  const patientFeeDue = Math.max(
    0,
    Number((SERVICE_DEBIT_INR - (visit.patientDebitInr ?? 0)).toFixed(2)),
  );
  const staffFeeDue = Math.max(
    0,
    Number((SERVICE_DEBIT_INR - (visit.staffDebitInr ?? 0)).toFixed(2)),
  );

  // 1. Patient side: debit ₹5 from patient wallet independently
  if (patientFeeDue > 0 && patientUser) {
    const patientBal = patientUser.walletBalanceInr ?? 0;
    const actualPatientDebit = Math.min(patientBal, patientFeeDue);
    if (actualPatientDebit > 0) {
      patientUser.walletBalanceInr = Number((patientBal - actualPatientDebit).toFixed(2));
      if (patientUser.staffId) {
        const patientStaffProfile = db.staff.find((s) => s.id === patientUser.staffId);
        if (patientStaffProfile) {
          patientStaffProfile.walletBalanceInr = patientUser.walletBalanceInr;
        }
      }
      visit.patientDebitInr = Number(
        ((visit.patientDebitInr ?? 0) + actualPatientDebit).toFixed(2),
      );
      recordWalletTx({
        userId: patientUser.id,
        actorName: patientUser.name,
        actorRole: patientUser.role,
        type: 'debit',
        amountInr: actualPatientDebit,
        category: 'service_debit_patient',
        description: `₹${actualPatientDebit} Patient platform fee (₹${SERVICE_DEBIT_INR} patient + ₹${SERVICE_DEBIT_INR} provider) — ${visit.serviceName} (${visit.id})`,
        visitId: visit.id,
      });
    }
  }

  // 2. Provider side (Doctor / Nurse / Therapist / Lab / Ambulance):
  // Always debit ₹5 platform fee from provider wallet (netted against incoming payout if wallet dipped below ₹5).
  let payoutAlreadyApplied = false;
  if (staffMember && staffFeeDue > 0) {
    const staffBal = staffMember.walletBalanceInr ?? 200;
    if (staffBal >= staffFeeDue) {
      staffMember.walletBalanceInr = Number((staffBal - staffFeeDue).toFixed(2));
    } else {
      const combined = Number((staffBal + settled.staffNetPayoutInr).toFixed(2));
      staffMember.walletBalanceInr = Math.max(0, Number((combined - staffFeeDue).toFixed(2)));
      payoutAlreadyApplied = true;
    }
    if (staffUser && staffUser.id !== patientUser?.id) {
      staffUser.walletBalanceInr = staffMember.walletBalanceInr;
    }
    visit.staffDebitInr = Number(((visit.staffDebitInr ?? 0) + staffFeeDue).toFixed(2));
    recordWalletTx({
      userId: staffUser?.id,
      staffId: staffMember.id,
      actorName: staffMember.name,
      actorRole: 'staff',
      type: 'debit',
      amountInr: staffFeeDue,
      category: 'service_debit_staff',
      description: `₹${staffFeeDue} Provider platform fee (₹${SERVICE_DEBIT_INR} patient + ₹${SERVICE_DEBIT_INR} provider) — ${visit.serviceName} (${visit.id})`,
      visitId: visit.id,
    });
  }

  if (patientFeeDue > 0 || staffFeeDue > 0 || visit.walletFeeState === 'held_until_delivered') {
    visit.walletFeeState = 'debited_on_delivery';
  }

  if (staffMember) {
    staffMember.completedVisits += 1;
    staffMember.settledPayoutsInr = Number(
      ((staffMember.settledPayoutsInr || 0) + settled.staffNetPayoutInr).toFixed(2),
    );
    if (!payoutAlreadyApplied) {
      staffMember.walletBalanceInr = Number(
        ((staffMember.walletBalanceInr ?? 200) + settled.staffNetPayoutInr).toFixed(2),
      );
    }
    if (staffUser && staffUser.id !== patientUser?.id) {
      staffUser.walletBalanceInr = staffMember.walletBalanceInr ?? 200;
    }
  }
  recordWalletTx({
    userId: staffUser?.id,
    staffId: visit.staffId,
    actorName: visit.staffName,
    actorRole: 'staff',
    type: 'credit',
    amountInr: settled.staffNetPayoutInr,
    category: 'staff_payout_settled',
    description: `Dual-consent verified payout credited to clinician account (100% visit fee, 0% commission) — ${visit.serviceName} (${visit.id})`,
    visitId: visit.id,
  });

  appendAuditLog({
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'PAYMENT_RELEASED_AFTER_CONSENT',
    targetId: visit.id,
    outcome: 'allowed',
    detail: `Dual-side digital E-Consent verified (zero negligence, no photo upload required); ₹${settled.staffNetPayoutInr} credited to ${visit.staffName}'s account.`,
  });

  if (staffUser) {
    const payoutNotif = createNotification({
      userId: staffUser.id,
      title: `Payout Credited: ₹${settled.staffNetPayoutInr}`,
      body: `Both Patient & Staff completed digital E-Consent for ${visit.serviceName}. ₹${settled.staffNetPayoutInr} credited directly to your account.`,
      category: 'payment',
      visitId: visit.id,
    });
    broadcastEvent({ type: 'notification:reminder', payload: payoutNotif }, [staffUser.id]);
  }
  return settled.staffNetPayoutInr;
}

export function registerConsentRoutes(app: express.Express, broadcastEvent: BroadcastFn): void {
  app.post('/api/visits/:id/consent/sign', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isPatient = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isPatient && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to sign treatment consent for this visit.' });
      return;
    }

    if (!visit.treatmentConsent) {
      visit.treatmentConsent = createDefaultTreatmentConsent(visit);
    }

    const side: 'patient' | 'staff' =
      isAdmin && (req.body?.side === 'patient' || req.body?.side === 'staff')
        ? req.body.side
        : isAssignedStaff
          ? 'staff'
          : 'patient';
    const nowIso = new Date().toISOString();

    if (side === 'staff') {
      visit.treatmentConsent.signedByStaffAt = nowIso;
      visit.treatmentConsent.zeroNegligenceAttestedByStaffAt = nowIso;
    } else {
      visit.treatmentConsent.signedByPatientAt = nowIso;
      visit.treatmentConsent.zeroNegligenceAttestedByPatientAt = nowIso;
    }
    visit.treatmentConsent.noPhotoRequired = true;

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'CONSENT_SIGNED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `${side === 'staff' ? 'Doctor/Staff' : 'Patient'} completed zero-negligence digital E-Consent ${visit.treatmentConsent.consentId} (no photo upload required).`,
    });

    attachLiveRouteMetrics(visit);
    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    res.json({ visit, signedSide: side });
  });

  app.post('/api/visits/:id/consent/upload-photo', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isPatient = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isPatient && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to upload consent photo for this visit.' });
      return;
    }

    const photoCheck = validateConsentPhotoDataUrl(req.body?.photoDataUrl);
    if (!photoCheck.ok) {
      res.status(photoCheck.status).json({ error: photoCheck.error });
      return;
    }

    if (!visit.treatmentConsent) {
      visit.treatmentConsent = createDefaultTreatmentConsent(visit);
    }

    const side: 'patient' | 'staff' =
      isAdmin && (req.body?.side === 'patient' || req.body?.side === 'staff')
        ? req.body.side
        : isAssignedStaff
          ? 'staff'
          : 'patient';
    const nowIso = new Date().toISOString();

    if (side === 'staff') {
      visit.treatmentConsent.staffCopyPhotoUrl = photoCheck.value;
      visit.treatmentConsent.staffPhotoUploadedAt = nowIso;
      visit.treatmentConsent.signedByStaffAt = visit.treatmentConsent.signedByStaffAt || nowIso;
    } else {
      visit.treatmentConsent.patientCopyPhotoUrl = photoCheck.value;
      visit.treatmentConsent.patientPhotoUploadedAt = nowIso;
      visit.treatmentConsent.signedByPatientAt = visit.treatmentConsent.signedByPatientAt || nowIso;
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'CONSENT_PHOTO_UPLOADED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `${side === 'staff' ? 'Doctor/Staff' : 'Patient'} uploaded signed treatment consent photo (${visit.treatmentConsent.consentId}).`,
    });

    if (side === 'staff') {
      const patNotif = createNotification({
        userId: visit.patientId,
        title: `Doctor/Staff Consent Copy Uploaded`,
        body: `${visit.staffName} uploaded their signed treatment consent photo for ${visit.serviceName}. Upload your Patient Copy photo to confirm payout release.`,
        category: 'verification',
        visitId: visit.id,
      });
      broadcastEvent({ type: 'notification:reminder', payload: patNotif }, [visit.patientId]);
    } else {
      const staffUser = db.users.find((u) => u.staffId === visit.staffId);
      if (staffUser) {
        const staffNotif = createNotification({
          userId: staffUser.id,
          title: `Patient Consent Copy Uploaded`,
          body: `${visit.patientName} uploaded their Patient Copy consent photo for ${visit.serviceName}.`,
          category: 'verification',
          visitId: visit.id,
        });
        broadcastEvent({ type: 'notification:reminder', payload: staffNotif }, [staffUser.id]);
      }
    }

    attachLiveRouteMetrics(visit);
    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    res.json({ visit, uploadedSide: side });
  });

  app.post('/api/visits/:id/consent/qr-token', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isPatient = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isPatient && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to generate a consent QR for this visit.' });
      return;
    }
    if (visit.status === 'cancelled') {
      res.status(400).json({ error: 'Cancelled visits cannot exchange treatment consent.' });
      return;
    }

    if (!visit.treatmentConsent) {
      visit.treatmentConsent = createDefaultTreatmentConsent(visit);
    }

    const side: 'patient' | 'staff' =
      isAdmin && (req.body?.side === 'patient' || req.body?.side === 'staff')
        ? req.body.side
        : isAssignedStaff
          ? 'staff'
          : 'patient';
    const nowIso = new Date().toISOString();

    if (side === 'staff') {
      visit.treatmentConsent.signedByStaffAt = visit.treatmentConsent.signedByStaffAt || nowIso;
    } else {
      visit.treatmentConsent.signedByPatientAt = visit.treatmentConsent.signedByPatientAt || nowIso;
    }

    const ttlMs = 1000 * 60 * 30;
    const token = signConsentQrToken(
      {
        visitId: visit.id,
        consentId: visit.treatmentConsent.consentId,
        side,
        signerUserId: user.id,
      },
      ttlMs,
    );

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'CONSENT_QR_GENERATED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `${side === 'staff' ? 'Doctor/Staff' : 'Patient'} generated consent QR pass (${visit.treatmentConsent.consentId}).`,
    });

    attachLiveRouteMetrics(visit);
    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    res.json({
      token,
      side,
      consentId: visit.treatmentConsent.consentId,
      expiresAt: new Date(Date.now() + ttlMs).toISOString(),
      visit,
    });
  });

  app.post('/api/visits/:id/consent/qr-exchange', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isPatient = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isPatient && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to exchange treatment consent for this visit.' });
      return;
    }
    if (visit.status === 'cancelled') {
      res.status(400).json({ error: 'Cancelled visits cannot exchange treatment consent.' });
      return;
    }

    const rawQr = sanitizeText(req.body?.qrToken, 2048);
    if (!rawQr) {
      res.status(400).json({ error: 'QR consent code is required.' });
      return;
    }

    const verified = verifyConsentQrToken(rawQr);
    if (!verified) {
      res.status(400).json({
        error: 'Invalid or expired consent QR code. Please refresh the QR on the other device and scan again.',
      });
      return;
    }

    if (!visit.treatmentConsent) {
      visit.treatmentConsent = createDefaultTreatmentConsent(visit);
    }

    if (verified.visitId !== visit.id || verified.consentId !== visit.treatmentConsent.consentId) {
      res.status(400).json({
        error: 'This QR code belongs to a different appointment or consent record.',
      });
      return;
    }

    const scannerSide: 'patient' | 'staff' =
      isAdmin && (req.body?.side === 'patient' || req.body?.side === 'staff')
        ? req.body.side
        : isAssignedStaff
          ? 'staff'
          : 'patient';

    if (!isAdmin && verified.side === scannerSide) {
      res.status(400).json({
        error:
          scannerSide === 'staff'
            ? 'Please scan the Patient Copy QR displayed on the patient’s device.'
            : 'Please scan the Doctor/Staff Copy QR displayed on the clinician’s device.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const exchangeCode = `QREX-${sha256Hex(`${visit.id}|${verified.consentId}|${nowIso}`).slice(0, 8).toUpperCase()}`;

    visit.treatmentConsent.signedByPatientAt = visit.treatmentConsent.signedByPatientAt || nowIso;
    visit.treatmentConsent.signedByStaffAt = visit.treatmentConsent.signedByStaffAt || nowIso;
    visit.treatmentConsent.qrVerifiedByPatientAt =
      visit.treatmentConsent.qrVerifiedByPatientAt || nowIso;
    visit.treatmentConsent.qrVerifiedByStaffAt =
      visit.treatmentConsent.qrVerifiedByStaffAt || nowIso;
    visit.treatmentConsent.qrExchangedAt = nowIso;
    visit.treatmentConsent.qrExchangeCode = exchangeCode;

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'CONSENT_QR_EXCHANGED',
      targetId: visit.id,
      outcome: 'allowed',
      detail: `${scannerSide === 'staff' ? 'Doctor/Staff' : 'Patient'} scanned ${verified.side === 'staff' ? 'Doctor/Staff' : 'Patient'} QR (${visit.treatmentConsent.consentId}); consent copies confirmed & exchanged (${exchangeCode}).`,
    });

    const patNotif = createNotification({
      userId: visit.patientId,
      title: `Consent Confirmed & Exchanged (${visit.treatmentConsent.consentId})`,
      body: `Patient and ${visit.staffName} copies exchanged cleanly via QR verification (${exchangeCode}).`,
      category: 'verification',
      visitId: visit.id,
    });
    broadcastEvent({ type: 'notification:reminder', payload: patNotif }, [visit.patientId]);

    const staffUser = db.users.find((u) => u.staffId === visit.staffId);
    if (staffUser && staffUser.id !== visit.patientId) {
      const staffNotif = createNotification({
        userId: staffUser.id,
        title: `Consent Confirmed via QR (${visit.treatmentConsent.consentId})`,
        body: `Mutual treatment consent copies exchanged with ${visit.patientName} (${exchangeCode}).`,
        category: 'verification',
        visitId: visit.id,
      });
      broadcastEvent({ type: 'notification:reminder', payload: staffNotif }, [staffUser.id]);
    }

    attachLiveRouteMetrics(visit);
    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });
    res.json({
      visit,
      exchangedWithSide: verified.side,
      qrExchangeCode: exchangeCode,
    });
  });

  app.post('/api/visits/:id/consent/confirm-payout', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const visit = db.visits.find((v) => v.id === req.params.id);
    if (!visit) {
      res.status(404).json({ error: 'Visit not found.' });
      return;
    }
    const isPatient = visit.patientId === user.id;
    const isAssignedStaff = user.role === 'staff' && user.staffId === visit.staffId;
    const isAdmin = user.role === 'admin';
    if (!isPatient && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to confirm payout for this visit.' });
      return;
    }
    if (visit.status === 'cancelled') {
      res.status(400).json({ error: 'Cancelled visits cannot release clinician payout.' });
      return;
    }

    const check = hasDualConsentConfirmed(visit);
    if (!check.ready) {
      res.status(400).json({
        error: `Cannot release payment yet. Missing: ${check.missing.join(', ')}. Both Patient and Doctor/Staff must complete digital E-Consent (no photo upload required).`,
        code: 'DUAL_E_CONSENT_REQUIRED',
        missing: check.missing,
      });
      return;
    }

    const payoutReleasedInr = completeAndReleaseVisitPayout(
      visit,
      user,
      broadcastEvent,
      sanitizeText(req.body?.clinicalSummary, 400) || undefined,
    );
    attachLiveRouteMetrics(visit);
    saveDatabase();
    broadcastEvent({ type: 'visit:updated', payload: visit });

    res.json({
      visit,
      payoutReleasedInr,
      confirmedAt: visit.treatmentConsent?.confirmedForPayoutAt,
    });
  });
}
