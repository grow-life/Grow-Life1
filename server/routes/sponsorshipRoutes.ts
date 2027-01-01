import crypto from 'node:crypto';
import type express from 'express';

import type {
  FamilyCareSponsorship,
  PublicFamilyEtaSnapshot,
  SponsorshipPackageType,
  SponsorshipRegionId,
  TrafficCondition,
  VisitRecord,
} from '../../src/types/grow-life.ts';
import {
  computeHaversineKm,
  computeRouteMetricsForVisit,
  createDefaultTreatmentConsent,
  db,
  saveDatabase,
  SPONSORSHIP_DEFAULT_STAFF_BY_PACKAGE,
  SPONSORSHIP_PACKAGES,
} from '../store.ts';
import {
  appendAuditLog,
  createNotification,
  recordWalletTx,
  requireAuth,
  resolveOwnedFamilyMember,
  sanitizeText,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';

const VALID_PACKAGE_TYPES: readonly SponsorshipPackageType[] = [
  'monthly_care_pass',
  'weekly_nursing_checkup',
  'weekly_physio_checkup',
];

const VALID_REGIONS: readonly SponsorshipRegionId[] = [
  'north',
  'south',
  'west',
  'east',
  'universal',
];

const DEFAULT_BLESSINGS_BY_REGION: Record<
  SponsorshipRegionId,
  { title: string; note: string }
> = {
  north: {
    title: 'Heartland Morning Prayer & Harmony',
    note: 'सर्वे भवन्तु सुखिनः · Sending warm blessings from afar—may your home courtyard glow with health, peace, and steady strength.',
  },
  south: {
    title: 'Dawn Lamp Blessing & Inner Stillness',
    note: 'लोकाः समस्ताः सुखिनो भवन्तु · Like a quiet dawn brass lamp beside jasmine, may calm healing hands bring comfort today.',
  },
  west: {
    title: 'Ardas, Seva & Compassionate Grace',
    note: 'ਸਰਬੱਤ ਦਾ ਭਲਾ · Wishing you gentle healing, warm strength, and thoughtful doorstep care filled with gratitude.',
  },
  east: {
    title: 'Himalayan Breath & Loving-Kindness',
    note: 'सब्वे सत्ता सुखि होंतु · As morning light clears the hills, may worry fade into quiet comfort and restorative care.',
  },
  universal: {
    title: 'Vasudhaiva Kutumbakam · One Family Care',
    note: 'Though we live in different cities, our care and prayers reach your doorstep today for good health and peace of mind.',
  },
};

function firstNameOnly(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] || 'Family';
  return first.slice(0, 32);
}

function maskParentDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || 'Parent';
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || '';
  return lastInitial ? `${parts[0]} ${lastInitial}.` : parts[0];
}

export function buildPublicEtaSnapshot(
  sponsorship: FamilyCareSponsorship,
): PublicFamilyEtaSnapshot {
  const staff = db.staff.find((s) => s.id === sponsorship.assignedStaffId);
  const linkedVisit = sponsorship.linkedVisitId
    ? db.visits.find((v) => v.id === sponsorship.linkedVisitId)
    : undefined;

  const etaMinutes =
    linkedVisit?.routeMetrics?.etaMinutes ??
    staff?.currentLocation?.etaMinutes ??
    14;
  const distanceKm =
    linkedVisit?.routeMetrics?.distanceKm ??
    (staff?.currentLocation
      ? computeHaversineKm(
          staff.currentLocation.lat,
          staff.currentLocation.lng,
          12.9784,
          77.6408,
        )
      : 2.1);

  const trafficCondition: TrafficCondition =
    linkedVisit?.routeMetrics?.trafficCondition ??
    (etaMinutes >= 24 ? 'Heavy' : etaMinutes >= 14 ? 'Moderate' : 'Light');

  const statusLabel =
    linkedVisit?.status === 'completed'
      ? 'Visit completed · Checkup notes updated'
      : linkedVisit?.status === 'in_progress'
        ? 'Clinician arrived · Checkup in progress'
        : staff?.currentLocation?.statusLabel ||
          `On the way · ${distanceKm.toFixed(1)} km away`;

  return {
    id: sponsorship.id,
    sponsorFirstName: firstNameOnly(sponsorship.sponsorName),
    sponsorCity: sponsorship.sponsorCity,
    parentDisplayName: maskParentDisplayName(sponsorship.parentName),
    parentCity: sponsorship.parentCity,
    packageType: sponsorship.packageType,
    packageTitle: sponsorship.packageTitle,
    status: sponsorship.status,
    region: sponsorship.region,
    blessingTitle: sponsorship.blessingTitle,
    blessingNote: sponsorship.blessingNote,
    sessionsTotal: sponsorship.sessionsTotal,
    sessionsCompleted: sponsorship.sessionsCompleted,
    clinician: {
      name: staff?.name || sponsorship.assignedStaffName,
      roleTitle: staff?.roleTitle || sponsorship.assignedStaffRole,
      qualificationBadge: staff?.qualificationBadge,
      rating: staff?.rating ?? 4.9,
      verificationStatus: staff?.verificationStatus ?? 'verified',
      statusLabel,
      etaMinutes,
      distanceKm: Number(distanceKm.toFixed(2)),
      trafficCondition,
      speedKmh: staff?.currentLocation?.speedKmh ?? 24,
      updatedAt:
        staff?.currentLocation?.updatedAt ||
        linkedVisit?.routeMetrics?.updatedAt ||
        sponsorship.createdAt,
    },
    visitStatus: linkedVisit?.status,
    scheduledAt: linkedVisit?.scheduledAt,
    createdAt: sponsorship.createdAt,
    expiresAt: sponsorship.expiresAt,
  };
}

export function registerSponsorshipRoutes(
  app: express.Express,
  broadcastEvent: BroadcastFn,
): void {
  // Authenticated: list sponsorships created by the user (or all for admin)
  app.get('/api/family-sponsorships', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const items = (db.familySponsorships || [])
      .filter((s) => user.role === 'admin' || s.sponsorUserId === user.id)
      .map((s) => ({
        ...s,
        etaSnapshot: buildPublicEtaSnapshot(s),
      }));

    res.json({
      sponsorships: items,
      packages: SPONSORSHIP_PACKAGES,
    });
  });

  // Public tokenized read-only endpoint for WhatsApp-shared live doctor ETA & regional blessing link.
  // Strict non-PHI boundary: never exposes phone numbers, street addresses, wallet balances, or medical records.
  app.get('/api/family-sponsorships/share/:shareToken', (req, res) => {
    const rawToken = sanitizeText(req.params.shareToken, 64);
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(rawToken)) {
      res.status(400).json({ error: 'Invalid live ETA share token.' });
      return;
    }

    const match = (db.familySponsorships || []).find((s) => {
      if (s.shareToken.length !== rawToken.length) return false;
      try {
        return crypto.timingSafeEqual(
          Buffer.from(s.shareToken, 'utf8'),
          Buffer.from(rawToken, 'utf8'),
        );
      } catch {
        return false;
      }
    });

    if (!match) {
      res.status(404).json({ error: 'Shared family care link not found or expired.' });
      return;
    }

    res.json({
      etaSnapshot: buildPublicEtaSnapshot(match),
    });
  });

  // Authenticated: create a new Care From Afar parent sponsorship
  app.post('/api/family-sponsorships', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const rawPackage = sanitizeText(req.body?.packageType, 40) as SponsorshipPackageType;
    if (!VALID_PACKAGE_TYPES.includes(rawPackage)) {
      res.status(400).json({
        error:
          'packageType must be monthly_care_pass, weekly_nursing_checkup, or weekly_physio_checkup.',
      });
      return;
    }

    const pkg = SPONSORSHIP_PACKAGES.find((p) => p.id === rawPackage);
    if (!pkg) {
      res.status(400).json({ error: 'Selected sponsorship package not found.' });
      return;
    }

    const familyCheck = resolveOwnedFamilyMember(user, req.body?.familyMemberId);
    if (!familyCheck.ok) {
      res.status(familyCheck.status).json({ error: familyCheck.error });
      return;
    }

    const parentName =
      sanitizeText(req.body?.parentName, 60) || familyCheck.member?.name || '';
    if (parentName.length < 2) {
      res.status(400).json({ error: 'Parent or elder name must be at least 2 characters.' });
      return;
    }

    const parentCity = sanitizeText(req.body?.parentCity, 60);
    if (parentCity.length < 2) {
      res.status(400).json({ error: 'Parent city is required (e.g., Bengaluru, Jaipur).' });
      return;
    }

    const sponsorCity = sanitizeText(req.body?.sponsorCity, 60);
    if (sponsorCity.length < 2) {
      res.status(400).json({ error: 'Your current city is required (e.g., Mumbai, Pune).' });
      return;
    }

    const rawRegion = sanitizeText(req.body?.region, 24) as SponsorshipRegionId;
    const region: SponsorshipRegionId = VALID_REGIONS.includes(rawRegion)
      ? rawRegion
      : 'universal';
    const regionDefaults = DEFAULT_BLESSINGS_BY_REGION[region];

    const blessingTitle =
      sanitizeText(req.body?.blessingTitle, 100) || regionDefaults.title;
    const blessingNote =
      sanitizeText(req.body?.blessingNote, 320) || regionDefaults.note;

    const paymentMode =
      sanitizeText(req.body?.paymentMode, 24) === 'wallet' ? 'wallet' : 'upi';
    if (paymentMode === 'wallet') {
      if (user.walletLocked) {
        res.status(403).json({
          error: 'Care Wallet is locked. Unlock wallet or choose UPI Sponsor checkout.',
        });
        return;
      }
      if ((user.walletBalanceInr ?? 0) < pkg.amountInr) {
        res.status(402).json({
          error: `Insufficient Care Wallet balance (₹${user.walletBalanceInr ?? 0} available; ₹${pkg.amountInr} needed).`,
          code: 'WALLET_LOW',
        });
        return;
      }
      user.walletBalanceInr = Number(((user.walletBalanceInr ?? 0) - pkg.amountInr).toFixed(2));
    }

    const requestedStaffId = sanitizeText(req.body?.staffId, 64);
    const preferredDefaultStaffId = SPONSORSHIP_DEFAULT_STAFF_BY_PACKAGE[rawPackage];
    const assignedStaff =
      (requestedStaffId
        ? db.staff.find(
            (s) => s.id === requestedStaffId && s.verificationStatus === 'verified',
          )
        : undefined) ||
      db.staff.find(
        (s) => s.id === preferredDefaultStaffId && s.verificationStatus === 'verified',
      ) ||
      db.staff.find((s) => s.verificationStatus === 'verified');

    if (!assignedStaff) {
      res.status(503).json({ error: 'No verified clinician available right now.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const expiresAtIso = new Date(
      Date.now() + pkg.durationDays * 24 * 60 * 60 * 1000,
    ).toISOString();
    const sponsorshipId = `spon-${crypto.randomUUID().slice(0, 8)}`;
    const shareToken = crypto.randomBytes(12).toString('base64url');
    const paymentId = `pay_spon_${crypto.randomBytes(6).toString('hex')}`;
    const paymentMethod =
      paymentMode === 'wallet' ? 'Care Wallet (Sponsor)' : 'UPI (Care From Afar)';

    let linkedVisitId: string | undefined;

    if (
      rawPackage === 'weekly_nursing_checkup' ||
      rawPackage === 'weekly_physio_checkup'
    ) {
      const visitId = `visit-spon-${crypto.randomBytes(4).toString('hex')}`;
      const newVisit: VisitRecord = {
        id: visitId,
        patientId: user.id,
        patientGrowLifeUserId: user.growLifeUserId,
        patientName: user.name,
        familyMemberId: familyCheck.member?.id,
        familyMemberName: parentName,
        familyRelationship: 'parent',
        serviceId: pkg.serviceId || 'nursing-care',
        serviceName: `${pkg.title} · Checkup 1/3`,
        staffId: assignedStaff.id,
        staffGrowLifeUserId: assignedStaff.growLifeUserId,
        staffName: assignedStaff.name,
        staffRole: assignedStaff.roleTitle,
        scheduledAt: new Date(Date.now() + 25 * 60 * 1000).toISOString(),
        selectedSlotId: 'slot-morning',
        selectedSlotLabel: 'Morning Care (08:00–12:00)',
        address: `${parentCity} · Sponsored Parent Home Care`,
        patientCoords: user.coords || { lat: 12.9784, lng: 77.6408 },
        status: 'en_route',
        dispatchDecision: 'accepted',
        acceptedAt: nowIso,
        rejectedByStaffIds: [],
        reassignmentHistory: [],
        treatmentConsent: createDefaultTreatmentConsent({
          id: visitId,
          patientName: parentName,
          staffName: assignedStaff.name,
          serviceName: pkg.title,
        }),
        amountPaidInr: pkg.amountInr,
        memberDiscountApplied: false,
        paymentId,
        paymentMethod,
        symptomsNote: `Sponsored from ${sponsorCity} for ${parentName} in ${parentCity}. Blessing: ${blessingNote}`,
        reminderSent: true,
        createdAt: nowIso,
      };
      newVisit.routeMetrics = computeRouteMetricsForVisit(newVisit, assignedStaff);
      db.visits.unshift(newVisit);
      linkedVisitId = visitId;
    }

    const sponsorship: FamilyCareSponsorship = {
      id: sponsorshipId,
      sponsorUserId: user.id,
      sponsorName: user.name,
      sponsorCity,
      parentName,
      parentCity,
      familyMemberId: familyCheck.member?.id,
      packageType: rawPackage,
      packageTitle: pkg.title,
      serviceId: pkg.serviceId,
      amountInr: pkg.amountInr,
      paymentId,
      paymentMethod,
      status: 'active',
      region,
      blessingTitle,
      blessingNote,
      shareToken,
      assignedStaffId: assignedStaff.id,
      assignedStaffName: assignedStaff.name,
      assignedStaffRole: assignedStaff.roleTitle,
      linkedVisitId,
      sessionsTotal: pkg.sessionsTotal,
      sessionsCompleted: 0,
      createdAt: nowIso,
      expiresAt: expiresAtIso,
    };

    db.familySponsorships = db.familySponsorships || [];
    db.familySponsorships.unshift(sponsorship);

    recordWalletTx({
      userId: user.id,
      actorName: user.name,
      actorRole: user.role,
      type: 'debit',
      amountInr: pkg.amountInr,
      category: 'family_sponsorship',
      description: `Care From Afar · ${pkg.title} for ${parentName} (${parentCity}) from ${sponsorCity}`,
      visitId: linkedVisitId,
    });

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'SPONSORSHIP_CREATED',
      targetId: sponsorship.id,
      outcome: 'allowed',
      detail: `${user.name} (${sponsorCity}) sponsored ${pkg.title} (₹${pkg.amountInr}) for ${parentName} in ${parentCity}.`,
    });

    const notif = createNotification({
      userId: user.id,
      title: `Parent Care Sponsored · ${parentName}`,
      body: `${pkg.title} is live with ${assignedStaff.name}. Share your WhatsApp Live ETA & blessing link anytime.`,
      category: 'tracking',
      visitId: linkedVisitId,
      staffId: assignedStaff.id,
    });

    saveDatabase();

    const etaSnapshot = buildPublicEtaSnapshot(sponsorship);
    broadcastEvent(
      {
        type: 'sponsorship:created',
        payload: { sponsorship: { ...sponsorship, etaSnapshot } },
      },
      [user.id],
    );
    broadcastEvent({ type: 'notification:reminder', payload: notif }, [user.id]);

    res.status(201).json({
      sponsorship: {
        ...sponsorship,
        etaSnapshot,
      },
      etaSnapshot,
      walletBalanceInr: user.walletBalanceInr,
    });
  });

  // Authenticated: advance weekly checkup session progress (sponsor, assigned staff, or admin)
  app.post(
    '/api/family-sponsorships/:sponsorshipId/advance-session',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const sponsorship = (db.familySponsorships || []).find(
        (s) => s.id === req.params.sponsorshipId,
      );
      if (!sponsorship) {
        res.status(404).json({ error: 'Family sponsorship record not found.' });
        return;
      }

      const isAuthorized =
        user.role === 'admin' ||
        sponsorship.sponsorUserId === user.id ||
        (user.role === 'staff' && user.staffId === sponsorship.assignedStaffId);
      if (!isAuthorized) {
        res.status(403).json({
          error: 'Only the sponsoring child, assigned clinician, or admin can update checkup progress.',
        });
        return;
      }

      if (sponsorship.sessionsCompleted < sponsorship.sessionsTotal) {
        sponsorship.sessionsCompleted += 1;
      }
      if (sponsorship.sessionsCompleted >= sponsorship.sessionsTotal) {
        sponsorship.status = 'completed';
      }

      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'SPONSORSHIP_SESSION_UPDATED',
        targetId: sponsorship.id,
        outcome: 'allowed',
        detail: `Session checkup ${sponsorship.sessionsCompleted}/${sponsorship.sessionsTotal} logged for ${sponsorship.parentName}.`,
      });

      saveDatabase();
      const etaSnapshot = buildPublicEtaSnapshot(sponsorship);
      broadcastEvent(
        {
          type: 'sponsorship:updated',
          payload: { sponsorship: { ...sponsorship, etaSnapshot } },
        },
        [sponsorship.sponsorUserId],
      );

      res.json({
        sponsorship: {
          ...sponsorship,
          etaSnapshot,
        },
        etaSnapshot,
      });
    },
  );
}
