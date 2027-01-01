import crypto from 'node:crypto';
import type express from 'express';

import {
  STAFF_DOCUMENT_TYPES,
  type AmbulanceDispatchCall,
  type AmbulanceFleetPayload,
  type AmbulanceFleetVehicle,
  type ClinicianDutySlot,
  type ClinicianDutyStatus,
  type ServiceCategoryId,
  type StaffDocument,
  type StaffDocumentType,
} from '../../src/types/grow-life.ts';
import { attachLiveRouteMetrics } from './consentRoutes.ts';
import { isStaffRestrictedFrom } from '../../src/utils/adminPermissions.ts';
import {
  sha256Hex,
  signPaymentOrder,
  verifyPaymentOrderSignature,
} from '../crypto.ts';
import {
  createPaymentGatewayOrder,
  getPaymentGatewayCapabilities,
  verifyCashfreeWebhookSignature,
  verifyGatewayOrderCompletion,
  verifyRazorpayWebhookSignature,
} from '../paymentGateway.ts';
import {
  CARE_FACILITIES_CATALOG,
  computeFacilitiesFee,
  createDefaultDutySlots,
  db,
  DETAILED_FACILITIES_CATALOG,
  getActivePortalConfig,
  getDoctorQualificationCharges,
  HUMAN_SUPPORT_DESK_AGENTS,
  isMedicalDoctorDiscipline,
  NURSING_CARE_PLANS,
  resolveNursingCareCharge,
  resolveProcedurePricing,
  resolveTherapyPackageBundle,
  saveDatabase,
  SERVICES_CATALOG,
  SUPPORTED_LANGUAGES,
  THERAPY_PACKAGE_ELIGIBLE_SERVICES,
} from '../store.ts';
import {
  appendAuditLog,
  createNotification,
  enrichStaffWithFlow,
  MONTHLY_RECHARGE_INR,
  recordWalletTx,
  requireActiveMonthlyRecharge,
  requireAuth,
  resolveOwnedFamilyMember,
  sanitizeText,
  SERVICE_DEBIT_INR,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';

export function registerStaffAndPaymentsRoutes(
  app: express.Express,
  broadcastEvent: BroadcastFn,
): void {
  // Services, Facilities & Staff Catalog
  app.get('/api/catalog', (_req, res) => {
    const publicStaff = enrichStaffWithFlow(db.staff).map((s) => ({
      id: s.id,
      growLifeUserId: s.growLifeUserId,
      name: s.name,
      roleTitle: s.roleTitle,
      discipline: s.discipline,
      qualificationLevel: s.qualificationLevel,
      isDoctor: s.isDoctor,
      qualificationDegree: s.qualificationDegree,
      qualificationBadge: s.qualificationBadge,
      specializations: s.specializations,
      presentAvailabilityLabel: s.presentAvailabilityLabel,
      dutyStatus: s.dutyStatus || (s.verificationStatus === 'verified' ? 'on_duty' : 'offline'),
      dutyNote: s.dutyNote,
      dutyUpdatedAt: s.dutyUpdatedAt,
      availableSlots:
        s.availableSlots && s.availableSlots.length > 0
          ? s.availableSlots
          : createDefaultDutySlots(s.verificationStatus !== 'verified'),
      avatarUrl: s.avatarUrl,
      homeVisitFeeInr: s.homeVisitFeeInr,
      videoRatePerMinInr: s.videoRatePerMinInr,
      serviceIds: s.serviceIds,
      registrationNumber: s.registrationNumber,
      experienceYears: s.experienceYears,
      rating: s.rating,
      ratingCount: s.ratingCount,
      completedVisits: s.completedVisits,
      patientFlowSharePct: s.patientFlowSharePct,
      patientFlowTier: s.patientFlowTier,
      verificationStatus: s.verificationStatus,
      verifiedAt: s.verifiedAt,
      languagesSpoken: s.languagesSpoken || ['English', 'Hindi'],
      conductVerified: s.conductVerified !== false,
      conductStrikes: s.conductStrikes ?? 0,
      currentLocation: s.currentLocation,
      documentCount: s.documents?.length || 0,
    }));
    res.json({
      services: SERVICES_CATALOG,
      nursingPlans: NURSING_CARE_PLANS,
      facilitiesCatalog: CARE_FACILITIES_CATALOG,
      detailedFacilities: DETAILED_FACILITIES_CATALOG,
      staff: publicStaff,
      supportedLanguages: SUPPORTED_LANGUAGES,
      humanSupportAgents: HUMAN_SUPPORT_DESK_AGENTS,
      portalConfig: getActivePortalConfig(),
      subscriptionMonthlyInr: 49,
    });
  });

  // Staff directory with verification documents
  app.get('/api/staff', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const items = enrichStaffWithFlow(db.staff).map((s) => {
      const canSeePrivateDocs = user.role === 'admin' || (user.role === 'staff' && user.staffId === s.id);
      return {
        ...s,
        documents: canSeePrivateDocs
          ? s.documents || []
          : (s.documents || []).map((d) => ({
              id: d.id,
              type: d.type,
              status: d.status,
              uploadedAt: d.uploadedAt,
              fileName: 'Verified Credential',
              fileSizeKb: d.fileSizeKb,
              checksumSha256: d.checksumSha256.slice(0, 12),
              vehicleNumber: d.vehicleNumber,
            })),
      };
    });
    res.json({ staff: items });
  });

  // Staff uploads credential or ambulance verification document
  app.post('/api/staff/documents', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'staff' && user.role !== 'admin') {
      res.status(403).json({ error: 'Only staff or verification admins can submit staff credentials.' });
      return;
    }
    const requestedStaffId = sanitizeText(req.body?.staffId, 64);
    if (user.role === 'staff' && requestedStaffId && requestedStaffId !== user.staffId) {
      res.status(403).json({ error: 'You can only upload credential documents for your own profile.' });
      return;
    }
    const staffId = user.role === 'admin' ? requestedStaffId || user.staffId || '' : user.staffId || '';
    const staff = db.staff.find((s) => s.id === staffId);
    if (!staff) {
      res.status(404).json({ error: 'Staff profile not found.' });
      return;
    }

    const rawDocType = sanitizeText(req.body?.type, 80);
    if (!(STAFF_DOCUMENT_TYPES as readonly string[]).includes(rawDocType)) {
      res.status(400).json({ error: 'Unsupported document category. Select a valid license, permit, or KYC document type.' });
      return;
    }
    const docType = rawDocType as StaffDocumentType;
    const fileName = sanitizeText(req.body?.fileName, 120);
    const fileSizeKb = Math.max(12, Math.min(10240, Number(req.body?.fileSizeKb || 240)));
    if (!fileName) {
      res.status(400).json({ error: 'Document type and file name are required.' });
      return;
    }

    const documentNumber = sanitizeText(req.body?.documentNumber, 48).toUpperCase() || undefined;
    const vehicleNumber = sanitizeText(req.body?.vehicleNumber, 28).toUpperCase() || undefined;
    const rawExpiry = sanitizeText(req.body?.expiryDate, 20);
    if (rawExpiry && !/^\d{4}-\d{2}-\d{2}$/.test(rawExpiry)) {
      res.status(400).json({ error: 'Expiry date must use YYYY-MM-DD format.' });
      return;
    }

    let fileDataUrl: string | undefined;
    if (typeof req.body?.fileDataUrl === 'string' && req.body.fileDataUrl.trim()) {
      const trimmedUrl = req.body.fileDataUrl.trim();
      if (
        trimmedUrl.length > 780_000 ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmedUrl)
      ) {
        res.status(400).json({
          error: 'Document scan image must be a valid JPEG, PNG, or WebP photo under 550 KB.',
        });
        return;
      }
      fileDataUrl = trimmedUrl;
    }

    const docItem: StaffDocument = {
      id: `doc-${crypto.randomUUID().slice(0, 8)}`,
      type: docType,
      fileName,
      fileSizeKb,
      checksumSha256: sha256Hex(`${staffId}:${docType}:${fileName}:${documentNumber || ''}:${Date.now()}`),
      uploadedAt: new Date().toISOString(),
      status: 'pending',
      ...(documentNumber ? { documentNumber } : {}),
      ...(vehicleNumber ? { vehicleNumber } : {}),
      ...(rawExpiry ? { expiryDate: rawExpiry } : {}),
      ...(fileDataUrl ? { fileDataUrl } : {}),
    };
    staff.documents = staff.documents || [];
    staff.documents.unshift(docItem);
    staff.verificationStatus = 'pending';

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: staff.discipline === 'ambulance' ? 'AMBULANCE_DOC_UPLOADED' : 'STAFF_DOC_UPLOADED',
      targetId: staff.id,
      outcome: 'allowed',
      detail: `${staff.name} uploaded ${docType} (${fileName}${vehicleNumber ? ` · Vehicle ${vehicleNumber}` : ''}).`,
    });

    for (const adminUser of db.users.filter((u) => u.role === 'admin')) {
      createNotification({
        userId: adminUser.id,
        title:
          staff.discipline === 'ambulance'
            ? `Ambulance KYC Uploaded: ${staff.name}`
            : `Staff Credential Uploaded: ${staff.name}`,
        body: `${docType} (${fileName}) submitted for verification review.`,
        category: 'verification',
        staffId: staff.id,
      });
    }

    saveDatabase();

    broadcastEvent({
      type: 'staff:verified',
      payload: { staffId: staff.id, verificationStatus: staff.verificationStatus },
    });

    res.status(201).json({ document: docItem, staff });
  });

  // Admin approves or rejects an individual uploaded credential or ambulance document
  app.post('/api/staff/:staffId/documents/:docId/review', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Verification Officer (admin) privileges required.' });
      return;
    }

    const staff = db.staff.find((s) => s.id === req.params.staffId);
    if (!staff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }

    const docItem = (staff.documents || []).find((d) => d.id === req.params.docId);
    if (!docItem) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const rawDecision = req.body?.decision;
    if (rawDecision !== 'verified' && rawDecision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be verified or rejected.' });
      return;
    }
    const decision = rawDecision;
    const notes = sanitizeText(req.body?.notes, 200);
    const nowIso = new Date().toISOString();

    docItem.status = decision;
    docItem.verifiedByName = user.name;
    docItem.verifiedAt = nowIso;
    docItem.reviewerNotes =
      notes ||
      (decision === 'verified'
        ? 'Approved by Verification Officer'
        : 'Unclear or expired scan — please re-upload');

    if (decision === 'rejected') {
      staff.verificationStatus = 'pending';
      staff.currentLocation.statusLabel = `${docItem.type} rejected — re-upload required`;
      staff.currentLocation.updatedAt = nowIso;
    }

    const ownerUser = db.users.find((u) => u.staffId === staff.id);
    if (ownerUser) {
      createNotification({
        userId: ownerUser.id,
        title:
          decision === 'verified'
            ? `${docItem.type} Verified`
            : `${docItem.type} Requires Re-upload`,
        body: docItem.reviewerNotes,
        category: 'verification',
        staffId: staff.id,
      });
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: decision === 'verified' ? 'STAFF_DOC_VERIFIED' : 'STAFF_DOC_REJECTED',
      targetId: `${staff.id}:${docItem.id}`,
      outcome: 'allowed',
      detail: `${docItem.type} for ${staff.name} marked ${decision}. ${docItem.reviewerNotes}`,
    });

    saveDatabase();
    broadcastEvent({
      type: 'staff:verified',
      payload: { staffId: staff.id, verificationStatus: staff.verificationStatus },
    });

    res.json({ document: docItem, staff });
  });

  // Admin approves or rejects staff credential verification
  app.post('/api/staff/:staffId/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Verification Officer (admin) privileges required.' });
      return;
    }

    const staff = db.staff.find((s) => s.id === req.params.staffId);
    if (!staff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }

    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'verified';
    const notes = sanitizeText(req.body?.notes, 200);
    const nowIso = new Date().toISOString();

    staff.verificationStatus = decision;
    staff.verifiedAt = decision === 'verified' ? nowIso : null;
    if (decision === 'verified') {
      staff.dutyStatus = 'on_duty';
      if (!staff.availableSlots || staff.availableSlots.every((sl) => !sl.enabled)) {
        staff.availableSlots = createDefaultDutySlots(false);
      }
      staff.presentAvailabilityLabel = `On Duty Now · ${staff.currentLocation?.etaMinutes ?? 12} min away`;
    } else {
      staff.dutyStatus = 'offline';
      staff.presentAvailabilityLabel = 'Verification Rejected · Offline';
    }
    if (staff.documents) {
      staff.documents = staff.documents.map((docItem) => ({
        ...docItem,
        status: decision,
        verifiedByName: user.name,
        verifiedAt: nowIso,
        reviewerNotes:
          notes || (decision === 'verified' ? 'Approved by Verification Officer' : 'Resubmission required'),
      }));
    }
    staff.currentLocation.statusLabel =
      decision === 'verified' ? 'Verified & active for dispatch' : 'Verification rejected';
    staff.currentLocation.updatedAt = nowIso;

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: decision === 'verified' ? 'STAFF_VERIFIED' : 'STAFF_REJECTED',
      targetId: staff.id,
      outcome: 'allowed',
      detail: `${staff.name} (${staff.registrationNumber}) marked ${decision}. ${notes}`,
    });

    saveDatabase();
    broadcastEvent({
      type: 'staff:verified',
      payload: { staffId: staff.id, verificationStatus: staff.verificationStatus },
    });

    res.json({ staff });
  });

  // Clinician Duty Toggle & Custom Home-Visit Slot Calendar
  app.patch('/api/staff/:staffId/duty', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'staff' && user.role !== 'admin') {
      res.status(403).json({ error: 'Doctor, staff, or admin permissions required.' });
      return;
    }
    const staff = db.staff.find((s) => s.id === req.params.staffId);
    if (!staff) {
      res.status(404).json({ error: 'Staff profile not found.' });
      return;
    }
    if (user.role === 'staff' && user.staffId !== staff.id) {
      res.status(403).json({ error: 'You can only update your own clinician duty status and slots.' });
      return;
    }
    if (user.role === 'staff' && isStaffRestrictedFrom(user, 'modify_visit_schedules')) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: staff.id,
        outcome: 'denied',
        detail: 'Blocked duty schedule/slot change due to modify_visit_schedules restriction.',
      });
      res.status(403).json({
        error: 'Modifying visit schedules is restricted for this staff account by Master Admin.',
        code: 'STAFF_RESTRICTION_DENIED',
      });
      return;
    }

    const rawDuty = sanitizeText(req.body?.dutyStatus, 24);
    const validDuties: ClinicianDutyStatus[] = ['on_duty', 'on_break', 'offline'];
    if (!validDuties.includes(rawDuty as ClinicianDutyStatus)) {
      res.status(400).json({ error: 'dutyStatus must be on_duty, on_break, or offline.' });
      return;
    }
    const dutyStatus = rawDuty as ClinicianDutyStatus;
    const dutyNote = sanitizeText(req.body?.dutyNote, 120) || undefined;

    if (Array.isArray(req.body?.availableSlots)) {
      const hmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
      const sanitizedSlots: ClinicianDutySlot[] = [];
      for (const rawSlot of req.body.availableSlots.slice(0, 8)) {
        if (!rawSlot || typeof rawSlot !== 'object') continue;
        const startHm = sanitizeText((rawSlot as Record<string, unknown>).startHm, 8);
        const endHm = sanitizeText((rawSlot as Record<string, unknown>).endHm, 8);
        if (!hmRegex.test(startHm) || !hmRegex.test(endHm) || startHm >= endHm) {
          res.status(400).json({
            error: `Invalid home-visit time window (${startHm || '?'}–${endHm || '?'}). End time must be after start time.`,
          });
          return;
        }
        const label = sanitizeText((rawSlot as Record<string, unknown>).label, 40) || 'Custom Window';
        const slotId =
          sanitizeText((rawSlot as Record<string, unknown>).id, 48) ||
          `slot-${startHm.replace(':', '')}-${endHm.replace(':', '')}`;
        const enabled = Boolean((rawSlot as Record<string, unknown>).enabled);
        sanitizedSlots.push({
          id: slotId,
          label,
          startHm,
          endHm,
          enabled,
        });
      }
      if (sanitizedSlots.length > 0) {
        staff.availableSlots = sanitizedSlots;
      }
    } else if (!Array.isArray(staff.availableSlots) || staff.availableSlots.length === 0) {
      staff.availableSlots = createDefaultDutySlots(staff.verificationStatus !== 'verified');
    }

    const nowIso = new Date().toISOString();
    staff.dutyStatus = dutyStatus;
    staff.dutyNote = dutyNote;
    staff.dutyUpdatedAt = nowIso;
    const openCount = (staff.availableSlots || []).filter((sl) => sl.enabled).length;

    if (dutyStatus === 'offline') {
      staff.presentAvailabilityLabel = dutyNote ? `Offline · ${dutyNote}` : 'Offline · Not accepting visits';
    } else if (dutyStatus === 'on_break') {
      staff.presentAvailabilityLabel = dutyNote
        ? `On Break · ${dutyNote}`
        : `On Break · ${openCount} open slot${openCount === 1 ? '' : 's'} next`;
    } else {
      staff.presentAvailabilityLabel = `On Duty Now · ${staff.currentLocation?.etaMinutes ?? 12} min away`;
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'STAFF_DUTY_UPDATED',
      targetId: staff.id,
      outcome: 'allowed',
      detail: `${staff.name} switched to ${dutyStatus} (${openCount} active home-visit windows).`,
    });

    saveDatabase();
    broadcastEvent({
      type: 'staff:duty_updated',
      payload: {
        staffId: staff.id,
        dutyStatus: staff.dutyStatus,
        dutyNote: staff.dutyNote,
        dutyUpdatedAt: staff.dutyUpdatedAt,
        availableSlots: staff.availableSlots,
        presentAvailabilityLabel: staff.presentAvailabilityLabel,
      },
    });

    res.json({ staff });
  });

  // Live GPS location update endpoint
  app.post('/api/staff/:staffId/location', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!requireActiveMonthlyRecharge(user, res)) return;
    if (user.role !== 'staff' && user.role !== 'admin') {
      res.status(403).json({ error: 'Clinician or dispatch permissions required to broadcast GPS location.' });
      return;
    }

    const staff = db.staff.find((s) => s.id === req.params.staffId);
    if (!staff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    if (user.role === 'staff' && user.staffId !== staff.id) {
      res.status(403).json({ error: 'You can only broadcast live GPS for your own clinician profile.' });
      return;
    }

    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const etaMinutes = Math.max(1, Math.min(180, Math.round(Number(req.body?.etaMinutes ?? 7))));
    const speedKmh = Math.max(0, Math.min(120, Math.round(Number(req.body?.speedKmh ?? 24))));
    const headingDeg = Math.max(0, Math.min(360, Math.round(Number(req.body?.headingDeg ?? 45))));
    const statusLabel = sanitizeText(req.body?.statusLabel, 120) || 'En route to patient home';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Invalid geographic coordinates.' });
      return;
    }

    staff.currentLocation = {
      lat,
      lng,
      headingDeg,
      speedKmh,
      etaMinutes,
      statusLabel,
      updatedAt: new Date().toISOString(),
    };
    saveDatabase();

    broadcastEvent({
      type: 'staff:location',
      payload: { staffId: staff.id, location: staff.currentLocation },
    });

    res.json({ staffId: staff.id, location: staff.currentLocation });
  });

  // Live route simulation step
  app.post('/api/staff/:staffId/simulate-step', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!requireActiveMonthlyRecharge(user, res)) return;
    const staff = db.staff.find((s) => s.id === req.params.staffId);
    if (!staff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }

    const targetLat = Number.isFinite(Number(req.body?.targetLat)) ? Number(req.body.targetLat) : user.coords.lat;
    const targetLng = Number.isFinite(Number(req.body?.targetLng)) ? Number(req.body.targetLng) : user.coords.lng;

    const dLat = targetLat - staff.currentLocation.lat;
    const dLng = targetLng - staff.currentLocation.lng;
    const distApproxKm = Math.hypot(dLat * 111, dLng * 111 * Math.cos((targetLat * Math.PI) / 180));

    let nextLat: number;
    let nextLng: number;
    let nextEta: number;
    let statusLabel: string;
    let headingDeg = Math.round(((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360);

    if (distApproxKm < 0.08) {
      const offsets: Record<string, { dLat: number; dLng: number }> = {
        'staff-doc-1': { dLat: -0.011, dLng: -0.009 },
        'staff-nurse-1': { dLat: 0.012, dLng: -0.008 },
        'staff-physio-1': { dLat: -0.009, dLng: 0.013 },
        'staff-lab-1': { dLat: 0.008, dLng: 0.011 },
        'staff-ayur-1': { dLat: -0.013, dLng: 0.007 },
        'staff-amb-1': { dLat: -0.012, dLng: -0.011 },
        'staff-amb-2': { dLat: 0.009, dLng: 0.012 },
      };
      const offset = offsets[staff.id] || { dLat: -0.01, dLng: -0.01 };
      nextLat = Number((targetLat + offset.dLat).toFixed(5));
      nextLng = Number((targetLng + offset.dLng).toFixed(5));
      nextEta = 8;
      headingDeg = Math.round(((Math.atan2(-offset.dLng, -offset.dLat) * 180) / Math.PI + 360) % 360);
      statusLabel = 'Dispatched from hub · On the way';
    } else {
      const stepFactor = distApproxKm < 0.35 ? 0.55 : 0.24;
      nextLat = Number((staff.currentLocation.lat + dLat * stepFactor).toFixed(5));
      nextLng = Number((staff.currentLocation.lng + dLng * stepFactor).toFixed(5));
      const remainingKm = Math.max(0.05, distApproxKm * (1 - stepFactor));
      nextEta = Math.max(1, Math.round((remainingKm / 24) * 60));
      statusLabel =
        remainingKm <= 0.15
          ? 'Arriving at your doorstep now'
          : `On the way · ${remainingKm.toFixed(1)} km away`;
    }

    staff.currentLocation = {
      lat: nextLat,
      lng: nextLng,
      headingDeg,
      speedKmh: staff.discipline === 'ambulance' ? 42 : 26,
      etaMinutes: nextEta,
      statusLabel,
      updatedAt: new Date().toISOString(),
    };
    saveDatabase();

    broadcastEvent({
      type: 'staff:location',
      payload: { staffId: staff.id, location: staff.currentLocation },
    });

    res.json({ staffId: staff.id, location: staff.currentLocation });
  });

  // Live Ambulance Fleet Map & Active Emergency Dispatches (Verified Ambulance Owners & Admins only)
  app.get('/api/ambulance/fleet', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const isAdmin = user.role === 'admin';
    const ownStaff =
      user.role === 'staff' && user.staffId
        ? db.staff.find((s) => s.id === user.staffId)
        : undefined;
    const isVerifiedAmbulanceOwner = Boolean(
      ownStaff && ownStaff.discipline === 'ambulance' && ownStaff.verificationStatus === 'verified',
    );

    if (!isAdmin && !isVerifiedAmbulanceOwner) {
      const isPendingOrRejectedAmbulance = ownStaff?.discipline === 'ambulance';
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: 'ambulance-fleet-map',
        outcome: 'denied',
        detail: isPendingOrRejectedAmbulance
          ? `Blocked unverified ambulance owner (${ownStaff?.verificationStatus}) from Live Fleet Map.`
          : `Blocked ${user.role} (${user.id}) from Live Ambulance Fleet Map.`,
      });
      saveDatabase();
      if (isPendingOrRejectedAmbulance) {
        res.status(403).json({
          error:
            'Ambulance verification pending. Upload and verify your RTO vehicle & EMT documents before accessing the Live Fleet Map.',
          code: 'AMBULANCE_KYC_REQUIRED',
        });
        return;
      }
      res.status(403).json({
        error: 'Live Ambulance Fleet Map is restricted to verified ambulance owners and dispatchers.',
        code: 'AMBULANCE_FLEET_FORBIDDEN',
      });
      return;
    }

    const maskPatientName = (fullName: string): string => {
      const parts = fullName.trim().split(/\s+/).filter(Boolean);
      if (parts.length === 0) return 'Emergency Patient';
      if (parts.length === 1) return `${parts[0].slice(0, 1)}***`;
      return `${parts[0]} ${parts[parts.length - 1].slice(0, 1)}.`;
    };

    const maskNeighborhood = (addr: string): string => {
      const segments = addr
        .split(',')
        .map((seg) => seg.trim())
        .filter(Boolean);
      if (segments.length >= 2) {
        return segments.slice(-2).join(', ');
      }
      return 'Bengaluru Dispatch Zone';
    };

    const activeAmbulanceVisits = db.visits
      .filter(
        (v) =>
          v.serviceId === 'ambulance-service' &&
          v.status !== 'completed' &&
          v.status !== 'cancelled',
      )
      .map((v) => attachLiveRouteMetrics(v));

    const allAmbulanceStaff = db.staff.filter((s) => s.discipline === 'ambulance');
    const visibleFleetStaff = isAdmin
      ? allAmbulanceStaff
      : allAmbulanceStaff.filter(
          (s) => s.verificationStatus === 'verified' || s.id === ownStaff?.id,
        );

    const vehicleNumberByStaffId = new Map<string, string>();
    const vehicles: AmbulanceFleetVehicle[] = visibleFleetStaff.map((s) => {
      const docVehicle = s.documents?.find((d) => d.vehicleNumber)?.vehicleNumber;
      const vehicleNumber = docVehicle || s.registrationNumber;
      vehicleNumberByStaffId.set(s.id, vehicleNumber);

      const badgeBlob = `${s.qualificationBadge || ''} ${s.qualificationDegree || ''} ${s.name}`.toUpperCase();
      const unitType: AmbulanceFleetVehicle['unitType'] =
        badgeBlob.includes('ALS') || badgeBlob.includes('ICU')
          ? 'ALS ICU'
          : badgeBlob.includes('BLS') || badgeBlob.includes('OXYGEN')
            ? 'BLS Oxygen'
            : 'Emergency Transport';

      const assignedCall = activeAmbulanceVisits.find((v) => v.staffId === s.id);
      const docs = s.documents || [];
      const verifiedDocsCount = docs.filter((d) => d.status === 'verified').length;

      return {
        staffId: s.id,
        growLifeUserId: s.growLifeUserId,
        name: s.name,
        roleTitle: s.roleTitle,
        vehicleNumber,
        unitType,
        registrationNumber: s.registrationNumber,
        verificationStatus: s.verificationStatus,
        dutyStatus: s.dutyStatus || (s.verificationStatus === 'verified' ? 'on_duty' : 'offline'),
        dutyNote: s.dutyNote,
        presentAvailabilityLabel: s.presentAvailabilityLabel,
        rating: s.rating,
        completedVisits: s.completedVisits,
        currentLocation: s.currentLocation,
        activeCallId: assignedCall ? assignedCall.id : null,
        verifiedDocsCount,
        totalDocsCount: docs.length,
      };
    });

    const activeCalls: AmbulanceDispatchCall[] = activeAmbulanceVisits.map((v) => {
      const isAssignedToCaller = isAdmin || (Boolean(ownStaff) && v.staffId === ownStaff!.id);
      return {
        id: v.id,
        serviceId: v.serviceId,
        serviceName: v.serviceName,
        staffId: v.staffId,
        staffName: v.staffName,
        vehicleNumber: vehicleNumberByStaffId.get(v.staffId),
        patientDisplayName: isAssignedToCaller ? v.patientName : maskPatientName(v.patientName),
        isAssignedToCaller,
        status: v.status,
        dispatchDecision: v.dispatchDecision || 'pending',
        scheduledAt: v.scheduledAt,
        areaLabel: isAssignedToCaller ? v.address : maskNeighborhood(v.address),
        patientCoords: v.patientCoords,
        symptomsSummary: isAssignedToCaller
          ? v.symptomsNote
          : 'Emergency dispatch unit active in nearby sector',
        amountPaidInr: v.amountPaidInr,
        routeMetrics: v.routeMetrics,
        delayMinutes: v.delayMinutes,
        delayReason: v.delayReason,
        createdAt: v.createdAt,
      };
    });

    const verifiedVehicles = vehicles.filter((v) => v.verificationStatus === 'verified');
    const enRouteUnitsCount = verifiedVehicles.filter((v) =>
      activeCalls.some((c) => c.staffId === v.staffId && c.status === 'en_route'),
    ).length;
    const standbyUnitsCount = verifiedVehicles.filter(
      (v) =>
        v.dutyStatus === 'on_duty' &&
        !activeCalls.some((c) => c.staffId === v.staffId && c.status === 'en_route'),
    ).length;
    const pendingDispatchCount = activeCalls.filter(
      (c) => (c.dispatchDecision || 'pending') === 'pending',
    ).length;

    const payload: AmbulanceFleetPayload = {
      generatedAt: new Date().toISOString(),
      viewerRole: isAdmin ? 'admin' : 'ambulance_owner',
      viewerStaffId: ownStaff?.id,
      vehicles,
      activeCalls,
      summary: {
        totalFleet: vehicles.length,
        verifiedCount: verifiedVehicles.length,
        enRouteUnitsCount,
        standbyUnitsCount,
        pendingDispatchCount,
        activeCallsCount: activeCalls.length,
      },
    };

    res.json(payload);
  });

  // Secure Payment Order Creation & HMAC Signature Verification
  app.post('/api/payments/create-order', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const rawKind = req.body?.kind;
    const kind: 'subscription' | 'booking' | 'wallet_topup' =
      rawKind === 'subscription'
        ? 'subscription'
        : rawKind === 'wallet_topup'
          ? 'wallet_topup'
          : 'booking';

    let amountInr = MONTHLY_RECHARGE_INR;
    const metadata: Record<string, string> = {};

    if (kind === 'subscription') {
      amountInr = MONTHLY_RECHARGE_INR;
      metadata.plan = 'Grow-Life Care Pass (Monthly)';
    } else if (kind === 'wallet_topup') {
      const requested = Math.round(Number(req.body?.amountInr || 100));
      if (!Number.isFinite(requested) || requested < 10 || requested > 5000) {
        res.status(400).json({ error: 'Wallet top-up amount must be between ₹10 and ₹5000.' });
        return;
      }
      amountInr = requested;
      metadata.walletTopup = `₹${requested}`;
    } else {
      if (!requireActiveMonthlyRecharge(user, res)) return;
      if ((user.walletBalanceInr ?? 0) < SERVICE_DEBIT_INR) {
        res.status(402).json({
          error: `Minimum ₹${SERVICE_DEBIT_INR} wallet balance required for the patient service fee. Please top up your wallet.`,
          code: 'WALLET_LOW',
        });
        return;
      }
      const serviceId = sanitizeText(req.body?.serviceId, 48) as ServiceCategoryId;
      const service = SERVICES_CATALOG.find((s) => s.id === serviceId);
      if (!service) {
        res.status(400).json({ error: 'Valid healthcare service is required.' });
        return;
      }
      const rawFacilityIds = Array.isArray(req.body?.facilityIds)
        ? req.body.facilityIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];
      const procedureId = sanitizeText(req.body?.procedureId, 64) || undefined;
      const requestedStaffId = sanitizeText(req.body?.staffId, 64) || undefined;
      if (user.staffId && requestedStaffId && requestedStaffId === user.staffId) {
        res.status(400).json({ error: 'Select another verified doctor or staff member when booking care for yourself.' });
        return;
      }
      const selectedStaff = requestedStaffId
        ? db.staff.find((s) => s.id === requestedStaffId && s.verificationStatus === 'verified')
        : undefined;
      if (requestedStaffId && !selectedStaff) {
        res.status(400).json({ error: 'Selected doctor or staff member is not currently verified for booking.' });
        return;
      }
      let chosenSlot: ClinicianDutySlot | undefined;
      if (selectedStaff) {
        if (selectedStaff.dutyStatus === 'offline') {
          res.status(409).json({
            error: `${selectedStaff.name} is currently Offline. Please select an On-Duty clinician.`,
          });
          return;
        }
        const slots = selectedStaff.availableSlots || createDefaultDutySlots(false);
        const enabledSlots = slots.filter((sl) => sl.enabled);
        if (enabledSlots.length === 0) {
          res.status(409).json({
            error: `${selectedStaff.name} has no open home-visit time windows right now. Choose another clinician.`,
          });
          return;
        }
        const requestedSlotId = sanitizeText(req.body?.slotId, 64);
        const requestedHm = sanitizeText(req.body?.scheduledLocalHm, 8);
        if (requestedSlotId) {
          chosenSlot = enabledSlots.find((sl) => sl.id === requestedSlotId);
          if (!chosenSlot) {
            res.status(409).json({
              error: 'Selected home-visit time window is paused or unavailable. Choose an open window.',
            });
            return;
          }
        } else if (/^([01]\d|2[0-3]):[0-5]\d$/.test(requestedHm)) {
          chosenSlot = enabledSlots.find((sl) => requestedHm >= sl.startHm && requestedHm <= sl.endHm);
          if (!chosenSlot) {
            res.status(409).json({
              error: `Selected time (${requestedHm}) is outside ${selectedStaff.name}'s open home-visit hours.`,
            });
            return;
          }
        }
      }
      const rawNursingPlan = sanitizeText(req.body?.nursingCarePlan, 32);
      if (
        service.id === 'nursing-care' &&
        rawNursingPlan &&
        rawNursingPlan !== 'one-time' &&
        rawNursingPlan !== 'full-care-12h' &&
        rawNursingPlan !== 'full-care-24h'
      ) {
        res.status(400).json({ error: 'Invalid nursing care duration option selected.' });
        return;
      }

      const { validIds, feeInr: facilitiesFeeInr } = computeFacilitiesFee(service.id, rawFacilityIds);
      const { procedure, basePriceInr: procPriceInr } = resolveProcedurePricing(procedureId, false);
      const qualificationVisitPrice =
        selectedStaff && (selectedStaff.isDoctor || isMedicalDoctorDiscipline(selectedStaff.discipline))
          ? selectedStaff.homeVisitFeeInr ??
            getDoctorQualificationCharges(selectedStaff.discipline, selectedStaff.qualificationLevel)
              .homeVisitFeeInr
          : undefined;
      const nursingResolved =
        service.id === 'nursing-care'
          ? resolveNursingCareCharge(rawNursingPlan, procPriceInr)
          : null;
      const basePrice = nursingResolved
        ? nursingResolved.priceInr
        : procPriceInr !== null
          ? procPriceInr
          : qualificationVisitPrice ?? service.standardPriceInr;
      const singleSessionTotal = Number((basePrice + facilitiesFeeInr).toFixed(2));
      const rawPackageDays = req.body?.packageDays;
      if (
        rawPackageDays !== undefined &&
        Number(rawPackageDays) !== 1 &&
        Number(rawPackageDays) !== 5 &&
        Number(rawPackageDays) !== 10
      ) {
        res.status(400).json({ error: 'Package duration must be 1, 5, or 10 sessions.' });
        return;
      }
      if (
        (Number(rawPackageDays) === 5 || Number(rawPackageDays) === 10) &&
        !THERAPY_PACKAGE_ELIGIBLE_SERVICES.includes(service.id)
      ) {
        res.status(400).json({
          error: 'Multi-session 5-day and 10-day bundles apply to Physiotherapy, Nursing Care, or Panchakarma.',
        });
        return;
      }
      const pkg = resolveTherapyPackageBundle(service.id, rawPackageDays);
      const grossBundleInr = singleSessionTotal * pkg.packageDays;
      amountInr =
        pkg.packageDays > 1
          ? Number((grossBundleInr * (1 - pkg.bundleDiscountPct / 100)).toFixed(2))
          : singleSessionTotal;
      const bundleSavingsInr = Number((grossBundleInr - amountInr).toFixed(2));
      metadata.serviceId = service.id;
      metadata.serviceName = service.name;
      metadata.facilitiesJson = JSON.stringify(validIds);
      metadata.facilitiesFeeInr = String(facilitiesFeeInr);
      metadata.packageDays = String(pkg.packageDays);
      if (pkg.packageDays > 1) {
        metadata.packageLabel = pkg.packageLabel;
        metadata.bundleDiscountPct = String(pkg.bundleDiscountPct);
        metadata.perSessionPriceInr = String(singleSessionTotal);
        metadata.bundleSavingsInr = String(bundleSavingsInr);
      }
      if (nursingResolved) {
        metadata.nursingCarePlan = nursingResolved.plan.id;
        metadata.nursingCarePlanLabel = nursingResolved.plan.shortLabel;
        metadata.nursingCareHours = String(nursingResolved.plan.durationHours);
      }
      if (selectedStaff) {
        metadata.staffId = selectedStaff.id;
        metadata.qualificationDegree = selectedStaff.qualificationDegree;
      }
      if (chosenSlot) {
        metadata.slotId = chosenSlot.id;
        metadata.slotLabel = `${chosenSlot.label} (${chosenSlot.startHm}–${chosenSlot.endHm})`;
      }
      const familyCheck = resolveOwnedFamilyMember(user, req.body?.familyMemberId);
      if (!familyCheck.ok) {
        res.status(familyCheck.status).json({ error: familyCheck.error });
        return;
      }
      if (familyCheck.member) {
        metadata.familyMemberId = familyCheck.member.id;
        metadata.familyMemberName = familyCheck.member.name;
        metadata.familyRelationship = familyCheck.member.relationship;
      }
      if (procedure) {
        metadata.procedureId = procedure.id;
        metadata.procedureName = procedure.name;
        metadata.procedurePriceInr = String(basePrice);
      }
    }

    const amountPaise = Math.round(amountInr * 100);
    const orderId = `ord_grow_life_${crypto.randomBytes(6).toString('hex')}`;
    const signature = signPaymentOrder(orderId, amountPaise, user.id);

    let gatewayOrder: Awaited<ReturnType<typeof createPaymentGatewayOrder>>;
    try {
      gatewayOrder = await createPaymentGatewayOrder({
        internalOrderId: orderId,
        amountInr,
        amountPaise,
        kind,
        user,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to initialize payment gateway checkout order.',
      });
      return;
    }

    db.paymentOrders.push({
      orderId,
      userId: user.id,
      kind,
      amountInr,
      amountPaise,
      signature,
      status: 'created',
      provider: gatewayOrder.provider,
      providerOrderId: gatewayOrder.providerOrderId,
      paymentSessionId: gatewayOrder.paymentSessionId,
      metadata,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();

    res.json({
      orderId,
      amountInr,
      amountPaise,
      currency: 'INR',
      kind,
      signature,
      merchantName: 'Grow-Life Health Services Pvt Ltd',
      provider: gatewayOrder.provider,
      ...(gatewayOrder.providerOrderId
        ? { providerOrderId: gatewayOrder.providerOrderId }
        : {}),
      ...(gatewayOrder.paymentSessionId
        ? { paymentSessionId: gatewayOrder.paymentSessionId }
        : {}),
      ...(gatewayOrder.razorpayKeyId
        ? { razorpayKeyId: gatewayOrder.razorpayKeyId }
        : {}),
      ...(gatewayOrder.cashfreeEnv
        ? { cashfreeEnv: gatewayOrder.cashfreeEnv }
        : {}),
    });
  });

  const settlePaidPaymentOrder = (
    order: (typeof db.paymentOrders)[number],
    user: NonNullable<AuthenticatedRequest['authUser']>,
    paymentId: string,
    paymentMethod: string,
  ): { alreadyProcessed: boolean; paymentId: string } => {
    if (order.status === 'paid') {
      return {
        alreadyProcessed: true,
        paymentId: order.paymentId || paymentId,
      };
    }

    order.status = 'paid';
    order.paymentId = paymentId;
    order.paymentMethod = paymentMethod;

    if (order.kind === 'subscription') {
      user.subscription = {
        planName: 'Grow-Life Care Pass (Monthly)',
        monthlyFeeInr: MONTHLY_RECHARGE_INR,
        status: 'active',
        renewsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
        lastOrderId: order.orderId,
        lastPaymentId: paymentId,
      };
      recordWalletTx({
        userId: user.id,
        staffId: user.staffId,
        actorName: user.name,
        actorRole: user.role,
        type: 'debit',
        amountInr: MONTHLY_RECHARGE_INR,
        category: 'monthly_recharge',
        description: `Monthly APK Recharge — ${user.role === 'staff' ? 'Doctor/Staff Portal' : 'Grow-Life Care Pass'} (30 days)`,
      });
      const notif = createNotification({
        userId: user.id,
        title: `Monthly Recharge Active (₹${MONTHLY_RECHARGE_INR}/mo)`,
        body: 'All Grow-Life APK functions, live tracking, bookings, and encrypted vault access are now unlocked for 30 days.',
        category: 'payment',
      });
      broadcastEvent({ type: 'notification:reminder', payload: notif }, [user.id]);
    } else if (order.kind === 'wallet_topup') {
      user.walletBalanceInr = (user.walletBalanceInr ?? 0) + order.amountInr;
      if (user.staffId) {
        const staffEntry = db.staff.find((s) => s.id === user.staffId);
        if (staffEntry) {
          staffEntry.walletBalanceInr = user.walletBalanceInr;
        }
      }
      recordWalletTx({
        userId: user.id,
        staffId: user.staffId,
        actorName: user.name,
        actorRole: user.role,
        type: 'credit',
        amountInr: order.amountInr,
        category: 'wallet_topup',
        description: `Wallet top-up via ${paymentMethod}`,
      });
      const notif = createNotification({
        userId: user.id,
        title: `Wallet Credited (+₹${order.amountInr})`,
        body: `Updated wallet balance: ₹${user.walletBalanceInr}.`,
        category: 'payment',
      });
      broadcastEvent({ type: 'notification:reminder', payload: notif }, [user.id]);
    }

    saveDatabase();
    return { alreadyProcessed: false, paymentId };
  };

  app.post('/api/payments/verify', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const orderId = sanitizeText(req.body?.orderId, 80);
    const signature = sanitizeText(req.body?.signature, 160);
    const paymentMethod = sanitizeText(req.body?.paymentMethod, 60) || 'UPI (Grow-Life Pay)';

    const order = db.paymentOrders.find((o) => o.orderId === orderId && o.userId === user.id);
    if (!order) {
      res.status(404).json({ error: 'Payment order not found for this account.' });
      return;
    }

    if (!verifyPaymentOrderSignature(order.orderId, order.amountPaise, user.id, signature)) {
      res.status(400).json({ error: 'Payment HMAC signature verification failed.' });
      return;
    }

    if (order.status === 'paid') {
      res.json({
        verified: true,
        alreadyProcessed: true,
        orderId: order.orderId,
        paymentId: order.paymentId || `pay_grow_life_${order.orderId.slice(-8)}`,
        amountInr: order.amountInr,
        paymentMethod: order.paymentMethod || paymentMethod,
        provider: order.provider || 'sandbox',
        subscription: user.subscription,
        walletBalanceInr: user.walletBalanceInr,
      });
      return;
    }

    const gatewayOutcome = await verifyGatewayOrderCompletion({
      provider: order.provider || 'sandbox',
      internalOrderId: order.orderId,
      providerOrderId: order.providerOrderId,
      amountInr: order.amountInr,
      proof: {
        razorpayOrderId: sanitizeText(req.body?.razorpayOrderId || req.body?.razorpay_order_id, 100),
        razorpayPaymentId: sanitizeText(
          req.body?.razorpayPaymentId || req.body?.razorpay_payment_id,
          100,
        ),
        razorpaySignature: sanitizeText(
          req.body?.razorpaySignature || req.body?.razorpay_signature,
          160,
        ),
        cashfreeOrderId: sanitizeText(req.body?.cashfreeOrderId, 100),
      },
    });

    if (!gatewayOutcome.verified) {
      res.status(gatewayOutcome.statusCode || 400).json({
        error: gatewayOutcome.errorMessage || 'Gateway payment verification failed.',
      });
      return;
    }

    const resolvedPaymentId =
      gatewayOutcome.providerPaymentId || `pay_grow_life_${crypto.randomBytes(6).toString('hex')}`;
    const resolvedMethod = gatewayOutcome.paymentMethodLabel || paymentMethod;

    const settlementResult = settlePaidPaymentOrder(order, user, resolvedPaymentId, resolvedMethod);

    res.json({
      verified: true,
      alreadyProcessed: settlementResult.alreadyProcessed,
      orderId: order.orderId,
      paymentId: settlementResult.paymentId,
      amountInr: order.amountInr,
      paymentMethod: resolvedMethod,
      provider: order.provider || 'sandbox',
      subscription: user.subscription,
      walletBalanceInr: user.walletBalanceInr,
    });
  });

  // Razorpay Signed Webhook (idempotent fallback if user closes modal before client /verify)
  app.post('/api/payments/webhook/razorpay', (req, res) => {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const headerSig = req.header('x-razorpay-signature');
    if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) {
      res.status(503).json({ error: 'Razorpay webhook secret is not configured.' });
      return;
    }
    const payloadBuffer = rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    if (!verifyRazorpayWebhookSignature(payloadBuffer, headerSig)) {
      res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
      return;
    }

    const eventType = sanitizeText(req.body?.event, 64);
    if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
      res.json({ received: true, ignored: true, event: eventType });
      return;
    }

    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const rzpOrderId = sanitizeText(paymentEntity?.order_id || orderEntity?.id, 100);
    const rzpPaymentId = sanitizeText(paymentEntity?.id, 100) || `rzp_wh_${crypto.randomBytes(5).toString('hex')}`;
    const rzpMethod = sanitizeText(paymentEntity?.method, 32) || 'razorpay';

    const order = db.paymentOrders.find(
      (o) =>
        o.provider === 'razorpay' &&
        (o.providerOrderId === rzpOrderId || o.orderId === orderEntity?.receipt),
    );
    if (!order) {
      res.json({ received: true, matched: false });
      return;
    }

    const user = db.users.find((u) => u.id === order.userId);
    if (!user) {
      res.json({ received: true, matched: false });
      return;
    }

    const settled = settlePaidPaymentOrder(
      order,
      user,
      rzpPaymentId,
      `Razorpay (${rzpMethod.toUpperCase()})`,
    );
    res.json({
      received: true,
      matched: true,
      orderId: order.orderId,
      paymentId: settled.paymentId,
      alreadyProcessed: settled.alreadyProcessed,
    });
  });

  // Cashfree Signed Webhook (idempotent fallback for Checkout PG callbacks)
  app.post('/api/payments/webhook/cashfree', (req, res) => {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const sigHeader = req.header('x-webhook-signature');
    const tsHeader = req.header('x-webhook-timestamp');
    if (!process.env.CASHFREE_SECRET_KEY?.trim()) {
      res.status(503).json({ error: 'Cashfree webhook secret is not configured.' });
      return;
    }
    const payloadBuffer = rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    if (!verifyCashfreeWebhookSignature(payloadBuffer, tsHeader, sigHeader)) {
      res.status(400).json({ error: 'Invalid Cashfree webhook signature.' });
      return;
    }

    const eventType = sanitizeText(req.body?.type, 64);
    const cfOrderId = sanitizeText(req.body?.data?.order?.order_id, 100);
    const cfPaymentId =
      sanitizeText(String(req.body?.data?.payment?.cf_payment_id || ''), 100) ||
      `cf_wh_${crypto.randomBytes(5).toString('hex')}`;
    const cfPaymentStatus = sanitizeText(req.body?.data?.payment?.payment_status, 32).toUpperCase();
    const cfPaymentGroup = sanitizeText(req.body?.data?.payment?.payment_group, 32) || 'Cashfree';

    if (eventType !== 'PAYMENT_SUCCESS_WEBHOOK' || cfPaymentStatus !== 'SUCCESS') {
      res.json({ received: true, ignored: true, event: eventType });
      return;
    }

    const order = db.paymentOrders.find(
      (o) => o.orderId === cfOrderId || o.providerOrderId === cfOrderId,
    );
    if (!order) {
      res.json({ received: true, matched: false });
      return;
    }

    const user = db.users.find((u) => u.id === order.userId);
    if (!user) {
      res.json({ received: true, matched: false });
      return;
    }

    const settled = settlePaidPaymentOrder(
      order,
      user,
      cfPaymentId,
      `Cashfree (${cfPaymentGroup.toUpperCase()})`,
    );
    res.json({
      received: true,
      matched: true,
      orderId: order.orderId,
      paymentId: settled.paymentId,
      alreadyProcessed: settled.alreadyProcessed,
    });
  });

  app.get('/api/payments/capabilities', requireAuth, (_req, res) => {
    res.json(getPaymentGatewayCapabilities());
  });
}
