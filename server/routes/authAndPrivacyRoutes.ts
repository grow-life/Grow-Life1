import crypto from 'node:crypto';
import type express from 'express';

import type {
  BiometricCredentialRecord,
  ClinicianDiscipline,
  DataDeletionRequest,
  FamilyMemberProfile,
  FamilyRelationship,
  QualificationLevel,
  ServiceCategoryId,
  StaffMember,
  UserProfile,
} from '../../src/types/grow-life.ts';
import {
  hashOtpCode,
  isValidEcdsaP256Spki,
  signIdentityQrToken,
  signSessionToken,
  verifyEcdsaP256Signature,
  verifyIdentityQrToken,
} from '../crypto.ts';
import { isStaffRestrictedFrom } from '../../src/utils/adminPermissions.ts';
import {
  assignGrowLifeUserIdForStaff,
  assignGrowLifeUserIdForUser,
  createDefaultDutySlots,
  db,
  getDoctorQualificationCharges,
  isMedicalDoctorDiscipline,
  LEGAL_POLICIES,
  LEGAL_POLICIES_VERSION,
  saveDatabase,
  SERVICES_CATALOG,
  SUPPORTED_LANGUAGES,
} from '../store.ts';
import { getPaymentGatewayCapabilities } from '../paymentGateway.ts';
import { getSmsGatewayStatus, sendOtpViaSmsGateway } from '../smsGateway.ts';
import {
  appendAuditLog,
  enrichStaffWithFlow,
  MONTHLY_RECHARGE_INR,
  normalizePhone,
  pendingOtps,
  recordWalletTx,
  requireAuth,
  resolveOwnedFamilyMember,
  sanitizeText,
  SERVICE_DEBIT_INR,
  SPECIALTY_TITLES,
  toRecordMeta,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';

export function registerAuthAndPrivacyRoutes(
  app: express.Express,
  broadcastEvent: BroadcastFn,
): void {
  // Public health and Google Maps browser key endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'Grow-Life', timestamp: new Date().toISOString() });
  });

  app.get('/api/config/public', (_req, res) => {
    const mapsApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    res.json({
      mapsApiKey,
      subscriptionMonthlyInr: 49,
      hipaaCipher: 'AES-256-GCM',
      smsGateway: getSmsGatewayStatus(),
      paymentGateway: getPaymentGatewayCapabilities(),
    });
  });

  // OTP Authentication Flow (Separate Patient vs Doctor/Staff portals)
  app.post('/api/auth/request-otp', async (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    if (!phone) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number or E.164 phone number.' });
      return;
    }

    const name = sanitizeText(req.body?.name, 80);
    const preferredRole: 'patient' | 'staff' = req.body?.role === 'staff' ? 'staff' : 'patient';
    const rawSpecialty = sanitizeText(req.body?.specialty, 48) as ServiceCategoryId;
    const validSpecialty = SERVICES_CATALOG.some((s) => s.id === rawSpecialty)
      ? rawSpecialty
      : 'doctor-visit';
    const registrationNumber = sanitizeText(req.body?.registrationNumber, 40);
    const address = sanitizeText(req.body?.address, 140);
    const rawDiscipline = sanitizeText(req.body?.discipline, 32) as ClinicianDiscipline;
    const validDisciplines: ClinicianDiscipline[] = [
      'allopathic',
      'pediatrician',
      'gynecology',
      'ayurveda',
      'homeopathy',
      'dental',
      'nursing',
      'physiotherapy',
      'panchakarma',
      'lab-diagnostics',
      'psychology',
      'ambulance',
    ];
    const discipline = validDisciplines.includes(rawDiscipline) ? rawDiscipline : undefined;
    const rawQualLevel = sanitizeText(req.body?.qualificationLevel, 24) as QualificationLevel;
    const qualificationLevel: QualificationLevel | undefined =
      rawQualLevel === 'graduate' || rawQualLevel === 'postgraduate' || rawQualLevel === 'allied'
        ? rawQualLevel
        : undefined;
    const qualificationDegree = sanitizeText(req.body?.qualificationDegree, 80);

    const otp = String(crypto.randomInt(100000, 999999));
    pendingOtps[phone] = {
      phone,
      otpHash: hashOtpCode(phone, otp),
      expiresAt: Date.now() + 1000 * 60 * 5,
      attempts: 0,
      preferredRole,
      name: name || undefined,
      specialty: validSpecialty,
      discipline,
      qualificationLevel,
      qualificationDegree: qualificationDegree || undefined,
      registrationNumber: registrationNumber || undefined,
      address: address || undefined,
    };

    const smsStatus = getSmsGatewayStatus();
    let smsDelivery: { delivered: boolean; provider: string; providerMessageId?: string };
    try {
      smsDelivery = await sendOtpViaSmsGateway(phone, otp);
    } catch (err) {
      delete pendingOtps[phone];
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to dispatch OTP via SMS gateway. Please try again.',
      });
      return;
    }

    const existingUser = db.users.find((u) => u.phone === phone);
    const includeSandboxPreview =
      smsDelivery.provider === 'sandbox' && smsStatus.sandboxPreviewAllowed;

    res.json({
      sent: true,
      phone,
      maskedPhone: `${phone.slice(0, 5)}••••${phone.slice(-2)}`,
      isRegistered: Boolean(existingUser),
      registeredRole: existingUser?.role || null,
      expiresInSeconds: 300,
      deliveryMode: smsDelivery.provider,
      smsDelivered: smsDelivery.delivered,
      ...(smsDelivery.providerMessageId
        ? { providerMessageId: smsDelivery.providerMessageId }
        : {}),
      ...(includeSandboxPreview ? { sandboxOtpPreview: otp } : {}),
    });
  });

  app.post('/api/auth/verify-otp', (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const otp = sanitizeText(req.body?.otp, 10);
    if (!phone || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Valid phone number and 6-digit OTP are required.' });
      return;
    }

    const record = pendingOtps[phone];
    if (!record) {
      res.status(400).json({ error: 'No active OTP found. Please request a new code.' });
      return;
    }

    if (Date.now() > record.expiresAt) {
      delete pendingOtps[phone];
      res.status(400).json({ error: 'OTP expired. Please request a new code.' });
      return;
    }

    record.attempts += 1;
    if (record.attempts > 5) {
      delete pendingOtps[phone];
      res.status(429).json({ error: 'Too many invalid attempts. Request a new OTP.' });
      return;
    }

    const candidateHash = hashOtpCode(phone, otp);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(record.otpHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Incorrect OTP code. Please verify and try again.' });
      return;
    }

    delete pendingOtps[phone];

    let user = db.users.find((u) => u.phone === phone);
    if (!user) {
      const uid = `user-${crypto.randomUUID().slice(0, 8)}`;
      const assignedRole = record.preferredRole || 'patient';
      const starterBalance = assignedRole === 'staff' ? 100 : 50;
      let assignedStaffId: string | undefined;

      if (assignedRole === 'staff') {
        const specialty = record.specialty || 'doctor-visit';
        const regNo =
          record.registrationNumber || `REG-${crypto.randomInt(10000, 99999)}`;
        const staffId = `staff-${uid.slice(-6)}`;
        const staffName = record.name || 'Dr. Partner Clinician';
        const resolvedDiscipline: ClinicianDiscipline =
          record.discipline ||
          (specialty === 'doctor-visit'
            ? 'allopathic'
            : specialty === 'dental-health'
              ? 'dental'
              : specialty === 'nursing-care'
                ? 'nursing'
                : specialty === 'physiotherapy'
                  ? 'physiotherapy'
                  : specialty === 'lab-test'
                    ? 'lab-diagnostics'
                    : specialty === 'psychology-therapy'
                      ? 'psychology'
                      : specialty === 'ambulance-service'
                        ? 'ambulance'
                        : 'ayurveda');
        const resolvedIsDoctor = isMedicalDoctorDiscipline(resolvedDiscipline);
        const resolvedQualLevel: QualificationLevel = resolvedIsDoctor
          ? record.qualificationLevel === 'postgraduate'
            ? 'postgraduate'
            : record.qualificationLevel === 'graduate'
              ? 'graduate'
              : /\b(md|ms|dnb|dm|mch|mds|mphil|m\.phil|psyd|phd)\b/i.test(record.qualificationDegree || '')
                ? 'postgraduate'
                : 'graduate'
          : 'allied';
        const resolvedDegree =
          record.qualificationDegree ||
          (resolvedDiscipline === 'allopathic'
            ? resolvedQualLevel === 'postgraduate'
              ? 'MBBS, MD (Internal Medicine)'
              : 'MBBS (Graduation · NMC)'
            : resolvedDiscipline === 'pediatrician'
              ? resolvedQualLevel === 'postgraduate'
                ? 'MBBS, MD (Pediatrics)'
                : 'MBBS, DCH (Child Health)'
              : resolvedDiscipline === 'gynecology'
                ? resolvedQualLevel === 'postgraduate'
                  ? 'MBBS, MS / MD (OB-GYN)'
                  : "MBBS, DGO (Women's Health)"
                : resolvedDiscipline === 'ayurveda'
                  ? resolvedQualLevel === 'postgraduate'
                    ? 'BAMS, MD (Ayurveda)'
                    : 'BAMS (Graduation · NCISM)'
                  : resolvedDiscipline === 'homeopathy'
                    ? resolvedQualLevel === 'postgraduate'
                      ? 'BHMS, MD (Homeopathy)'
                      : 'BHMS (Graduation)'
                    : resolvedDiscipline === 'dental'
                      ? resolvedQualLevel === 'postgraduate'
                        ? 'BDS, MDS (Dental Surgery)'
                        : 'BDS (Dental Council Reg.)'
                      : resolvedDiscipline === 'psychology'
                        ? resolvedQualLevel === 'postgraduate'
                          ? 'M.Phil Clinical Psychology (RCI)'
                          : 'M.Sc Counseling Psychology'
                        : resolvedDiscipline === 'ambulance'
                          ? 'ALS/BLS Certified EMT · Commercial Ambulance Permit'
                          : SPECIALTY_TITLES[specialty]);
        const qualCharges = getDoctorQualificationCharges(resolvedDiscipline, resolvedQualLevel);
        const newStaffGrowLifeId = assignGrowLifeUserIdForStaff(staffId, resolvedDiscipline, db.staff);
        const newStaff: StaffMember = {
          id: staffId,
          growLifeUserId: newStaffGrowLifeId,
          name: staffName,
          roleTitle:
            resolvedDiscipline === 'pediatrician'
              ? 'Pediatrician (Child Specialist)'
              : resolvedDiscipline === 'gynecology'
                ? 'Gynecologist (OB-GYN)'
                : resolvedDiscipline === 'homeopathy'
                  ? 'Homeopathy Doctor'
                  : resolvedDiscipline === 'dental'
                    ? 'Dental Health Specialist'
                    : resolvedDiscipline === 'psychology'
                      ? resolvedQualLevel === 'postgraduate'
                        ? 'Clinical & Mental Health Psychologist (RCI)'
                        : 'Mental Health Counselor'
                      : resolvedDiscipline === 'ambulance'
                        ? '24×7 Ambulance Operator & EMT Partner'
                        : SPECIALTY_TITLES[specialty],
          discipline: resolvedDiscipline,
          qualificationLevel: resolvedQualLevel,
          isDoctor: resolvedIsDoctor,
          qualificationDegree: resolvedDegree,
          qualificationBadge: `${resolvedDegree} (${resolvedIsDoctor ? (resolvedQualLevel === 'postgraduate' ? 'Post-Grad' : 'Graduate') : 'Allied'}) · 4 yrs`,
          specializations: [
            resolvedIsDoctor ? 'Video & Doorstep Medical Consult' : SPECIALTY_TITLES[specialty],
            'Verified Clinical Care',
          ],
          presentAvailabilityLabel: 'Pending Credential Verification',
          dutyStatus: 'offline',
          availableSlots: createDefaultDutySlots(true),
          homeVisitFeeInr: qualCharges.homeVisitFeeInr,
          videoRatePerMinInr: qualCharges.videoRatePerMinInr,
          serviceIds: [specialty],
          registrationNumber: regNo,
          experienceYears: 4,
          rating: 4.8,
          ratingCount: 1,
          completedVisits: 0,
          verificationStatus: 'pending',
          verifiedAt: null,
          walletBalanceInr: starterBalance,
          currentLocation: {
            lat: 12.9712,
            lng: 77.6382,
            headingDeg: 45,
            speedKmh: 0,
            etaMinutes: 12,
            statusLabel: 'Registered · Upload credential for verification',
            updatedAt: new Date().toISOString(),
          },
          documents: [],
        };
        db.staff.push(newStaff);
        assignedStaffId = staffId;
      }

      const assignedGrowLifeUserId = assignGrowLifeUserIdForUser(
        {
          id: uid,
          role: assignedRole,
          staffId: assignedStaffId,
          specialty: assignedRole === 'staff' ? record.specialty : undefined,
        },
        db.users,
        db.staff,
      );

      user = {
        id: uid,
        growLifeUserId: assignedGrowLifeUserId,
        phone,
        name: record.name || (assignedRole === 'staff' ? 'Dr. Partner Clinician' : 'Grow-Life Patient'),
        role: assignedRole,
        address:
          sanitizeText(req.body?.address, 140) ||
          record.address ||
          (assignedRole === 'staff' ? 'Bengaluru Clinical Partner Hub' : 'Indiranagar, Bengaluru'),
        coords: { lat: 12.9784, lng: 77.6408 },
        staffId: assignedStaffId,
        specialty: assignedRole === 'staff' ? record.specialty : undefined,
        registrationNumber: assignedRole === 'staff' ? record.registrationNumber : undefined,
        favoriteStaffIds: [],
        favoritePatientIds: [],
        walletBalanceInr: starterBalance,
        walletSafetyPin: String(crypto.randomInt(1000, 9999)),
        walletLocked: false,
        preferredLanguage: 'English',
        subscription: {
          planName: 'Grow-Life Care Pass (Monthly)',
          monthlyFeeInr: MONTHLY_RECHARGE_INR,
          status: 'inactive',
          renewsAt: null,
          lastOrderId: null,
          lastPaymentId: null,
        },
      };
      db.users.push(user);
      recordWalletTx({
        userId: user.id,
        staffId: assignedStaffId,
        actorName: user.name,
        actorRole: user.role,
        type: 'credit',
        amountInr: starterBalance,
        category: 'starter_credit',
        description: `Welcome ${assignedRole === 'staff' ? 'Doctor/Staff' : 'Patient'} wallet credit`,
      });
      saveDatabase();
    }

    const token = signSessionToken({
      uid: user.id,
      role: user.role,
      phone: user.phone,
    });

    res.json({ token, user });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Persistent Preferred Language sync on authenticated UserProfile (follows user across devices)
  app.get('/api/profile/language', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json({
      preferredLanguage: user.preferredLanguage || 'English',
      supportedLanguages: SUPPORTED_LANGUAGES,
      user,
    });
  });

  const updatePreferredLanguageHandler = (req: AuthenticatedRequest, res: express.Response) => {
    const user = req.authUser!;
    const rawLanguage = sanitizeText(req.body?.preferredLanguage, 32);
    if (!rawLanguage || !(SUPPORTED_LANGUAGES as readonly string[]).includes(rawLanguage)) {
      res.status(400).json({
        error: 'Unsupported preferred language selection.',
        supportedLanguages: SUPPORTED_LANGUAGES,
      });
      return;
    }

    user.preferredLanguage = rawLanguage;
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'LANGUAGE_PREFERENCE_UPDATED',
      targetId: user.id,
      outcome: 'allowed',
      detail: `Preferred language synced to ${rawLanguage}.`,
    });
    saveDatabase();

    res.json({
      preferredLanguage: user.preferredLanguage,
      supportedLanguages: SUPPORTED_LANGUAGES,
      user,
    });
  };

  app.put('/api/profile/language', requireAuth, updatePreferredLanguageHandler);
  app.post('/api/profile/language', requireAuth, updatePreferredLanguageHandler);

  app.post('/api/family-profiles', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const name = sanitizeText(req.body?.name, 80);
    const rawRel = sanitizeText(req.body?.relationship, 24) as FamilyRelationship;
    const validRels: FamilyRelationship[] = ['parent', 'child', 'spouse', 'elder_relative'];
    const relationship: FamilyRelationship = validRels.includes(rawRel) ? rawRel : 'parent';
    const ageNum = Number(req.body?.ageYears);
    const bloodGroup = sanitizeText(req.body?.bloodGroup, 12) || undefined;
    const chronicNotes = sanitizeText(req.body?.chronicNotes, 180) || undefined;

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Family member name must be at least 2 characters.' });
      return;
    }
    if (!Number.isFinite(ageNum) || ageNum < 0 || ageNum > 115) {
      res.status(400).json({ error: 'Enter a valid age between 0 and 115 years.' });
      return;
    }

    user.familyMembers ??= [];
    if (user.familyMembers.length >= 8) {
      res.status(400).json({ error: 'Maximum 8 family care profiles allowed under one Care Pass.' });
      return;
    }

    const member: FamilyMemberProfile = {
      id: `fam-${crypto.randomBytes(4).toString('hex')}`,
      name,
      relationship,
      ageYears: Math.round(ageNum),
      bloodGroup,
      chronicNotes,
      createdAt: new Date().toISOString(),
    };
    user.familyMembers.push(member);

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'FAMILY_PROFILE_UPDATED',
      targetId: member.id,
      outcome: 'allowed',
      detail: `Added family care profile ${member.name} (${member.relationship}, ${member.ageYears}y) under primary Care Pass & wallet.`,
    });
    saveDatabase();

    res.status(201).json({ user, familyMember: member });
  });

  app.delete('/api/family-profiles/:memberId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const memberId = sanitizeText(req.params.memberId, 64);
    const existing = user.familyMembers || [];
    const idx = existing.findIndex((m) => m.id === memberId);
    if (idx === -1) {
      res.status(404).json({ error: 'Family care profile not found under your account.' });
      return;
    }
    const [removed] = existing.splice(idx, 1);
    user.familyMembers = existing;

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'FAMILY_PROFILE_UPDATED',
      targetId: memberId,
      outcome: 'allowed',
      detail: `Removed family care profile ${removed.name} (${removed.relationship}).`,
    });
    saveDatabase();

    res.json({ user });
  });

  // PhonePe-style Personal Grow-Life ID QR Generation (Authenticated User Only)
  app.get('/api/auth/id-qr', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { token: qrToken, expiresAt } = signIdentityQrToken({
      uid: user.id,
      role: user.role,
      phone: user.phone,
    });
    const staffMeta = user.staffId ? db.staff.find((s) => s.id === user.staffId) : undefined;
    const maskedPhone =
      user.phone.length >= 6
        ? `${user.phone.slice(0, 3)}••••${user.phone.slice(-4)}`
        : user.phone;

    const resolvedGrowLifeId =
      user.growLifeUserId || assignGrowLifeUserIdForUser(user, db.users, db.staff);

    res.json({
      qrToken,
      expiresAt,
      displayId: resolvedGrowLifeId,
      userSummary: {
        id: user.id,
        growLifeUserId: resolvedGrowLifeId,
        name: user.name,
        role: user.role,
        maskedPhone,
        avatarUrl: user.avatarUrl || staffMeta?.avatarUrl || null,
        registrationNumber: user.registrationNumber || staffMeta?.registrationNumber || null,
        roleTitle:
          staffMeta?.roleTitle ||
          (user.role === 'staff'
            ? 'Doctor / Staff'
            : user.role === 'admin'
              ? 'Verification Admin'
              : 'Verified Patient'),
      },
    });
  });

  // PhonePe-style Scan QR Authentication / OTP-Equivalent Account Confirmation
  app.post('/api/auth/verify-qr', (req, res) => {
    const rawQr = typeof req.body?.qrToken === 'string' ? req.body.qrToken.trim() : '';
    if (!rawQr) {
      res.status(400).json({ error: 'Scan or paste a valid Grow-Life ID QR code.' });
      return;
    }

    const verified = verifyIdentityQrToken(rawQr);
    if (!verified) {
      res.status(400).json({
        error: 'Invalid or expired Grow-Life ID QR pass. Refresh your QR card and scan again.',
      });
      return;
    }

    const user = db.users.find((u) => u.id === verified.uid && u.role === verified.role);
    if (!user) {
      res.status(404).json({ error: 'Account linked to this QR pass was not found.' });
      return;
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'AUTH_QR_ID_LOGIN',
      targetId: user.id,
      outcome: 'allowed',
      detail: `Authenticated via Grow-Life PhonePe-style ID QR scan (${user.role}).`,
    });
    saveDatabase();

    const token = signSessionToken({
      uid: user.id,
      role: user.role,
      phone: user.phone,
    });

    res.json({ token, user, verificationMethod: 'grow_life_id_qr' });
  });

  // Biometric (Fingerprint / Hardware Biometrics) Challenge-Response Authentication
  const pendingBiometricChallenges = new Map<
    string,
    { nonce: string; deviceId: string; expiresAt: number }
  >();
  const biometricRateBuckets = new Map<string, { count: number; resetAt: number }>();

  const checkBiometricRateLimit = (bucketKey: string, maxRequests = 30): boolean => {
    const now = Date.now();
    if (biometricRateBuckets.size > 1000) {
      for (const [k, v] of biometricRateBuckets) {
        if (v.resetAt <= now) biometricRateBuckets.delete(k);
      }
    }
    const existing = biometricRateBuckets.get(bucketKey);
    if (!existing || existing.resetAt <= now) {
      biometricRateBuckets.set(bucketKey, { count: 1, resetAt: now + 5 * 60 * 1000 });
      return true;
    }
    existing.count += 1;
    return existing.count <= maxRequests;
  };

  const pruneExpiredBiometricChallenges = () => {
    const now = Date.now();
    for (const [key, item] of pendingBiometricChallenges) {
      if (item.expiresAt <= now) {
        pendingBiometricChallenges.delete(key);
      }
    }
  };

  app.get('/api/auth/biometric/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const deviceId = sanitizeText(req.query?.deviceId, 64);
    const activeCreds = (db.biometricCredentials || []).filter(
      (c) => c.userId === user.id && !c.revokedAt,
    );
    const deviceCred = deviceId
      ? activeCreds.find((c) => c.deviceId === deviceId) || null
      : null;

    res.json({
      enrolledOnDevice: Boolean(deviceCred),
      credentialsCount: activeCreds.length,
      activeCredential: deviceCred
        ? {
            credentialId: deviceCred.id,
            deviceId: deviceCred.deviceId,
            deviceLabel: deviceCred.deviceLabel,
            biometryLabel: deviceCred.biometryLabel,
            createdAt: deviceCred.createdAt,
            lastUsedAt: deviceCred.lastUsedAt,
          }
        : null,
    });
  });

  app.post('/api/auth/biometric/enroll', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const deviceId = sanitizeText(req.body?.deviceId, 64);
    const publicKeySpkiBase64 =
      typeof req.body?.publicKeySpkiBase64 === 'string'
        ? req.body.publicKeySpkiBase64.trim()
        : '';
    const deviceLabel = sanitizeText(req.body?.deviceLabel, 80) || 'Android Device';
    const biometryLabel = sanitizeText(req.body?.biometryLabel, 48) || 'Fingerprint';

    if (!/^[A-Za-z0-9_-]{8,64}$/.test(deviceId)) {
      res.status(400).json({ error: 'Valid device identifier is required for biometric enrollment.' });
      return;
    }
    if (!isValidEcdsaP256Spki(publicKeySpkiBase64)) {
      res.status(400).json({ error: 'Invalid hardware public key format (ECDSA P-256 required).' });
      return;
    }

    const nowIso = new Date().toISOString();
    db.biometricCredentials ??= [];

    // Rotate any existing credential for this exact user + device so there are no stale duplicates
    for (const existing of db.biometricCredentials) {
      if (existing.userId === user.id && existing.deviceId === deviceId && !existing.revokedAt) {
        existing.revokedAt = nowIso;
      }
    }

    const activeForUser = db.biometricCredentials.filter(
      (c) => c.userId === user.id && !c.revokedAt,
    );
    if (activeForUser.length >= 5) {
      const oldest = activeForUser.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      )[0];
      if (oldest) oldest.revokedAt = nowIso;
    }

    const cred: BiometricCredentialRecord = {
      id: `bio-${crypto.randomBytes(10).toString('hex')}`,
      userId: user.id,
      role: user.role,
      deviceId,
      deviceLabel,
      biometryLabel,
      publicKeySpkiBase64,
      failedAttempts: 0,
      lockedUntil: null,
      revokedAt: null,
      createdAt: nowIso,
      lastUsedAt: null,
    };
    db.biometricCredentials.unshift(cred);

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'AUTH_BIOMETRIC_ENROLLED',
      targetId: cred.id,
      outcome: 'allowed',
      detail: `Enrolled ${biometryLabel} quick sign-in on ${deviceLabel} (${user.role}).`,
    });
    saveDatabase();

    const maskedPhone =
      user.phone.length >= 6
        ? `${user.phone.slice(0, 5)}••••${user.phone.slice(-2)}`
        : user.phone;

    res.status(201).json({
      credentialId: cred.id,
      deviceId: cred.deviceId,
      userSummary: {
        id: user.id,
        growLifeUserId: user.growLifeUserId || user.id,
        name: user.name,
        role: user.role,
        portal: user.role === 'patient' ? 'patient' : 'staff',
        maskedPhone,
        biometryLabel: cred.biometryLabel,
        enrolledAt: cred.createdAt,
      },
    });
  });

  app.post('/api/auth/biometric/challenge', (req, res) => {
    const ipKey = req.ip || 'unknown';
    if (!checkBiometricRateLimit(`bio-chal:${ipKey}`, 40)) {
      res.status(429).json({ error: 'Too many biometric sign-in requests. Please try again shortly.' });
      return;
    }

    const credentialId = sanitizeText(req.body?.credentialId, 64);
    const deviceId = sanitizeText(req.body?.deviceId, 64);
    if (!credentialId || !deviceId) {
      res.status(400).json({ error: 'Biometric credential and device ID are required.' });
      return;
    }

    const cred = (db.biometricCredentials || []).find(
      (c) => c.id === credentialId && c.deviceId === deviceId && !c.revokedAt,
    );
    if (!cred) {
      res.status(404).json({
        error: 'Biometric credential was removed or expired. Sign in via OTP and re-enable fingerprint.',
        code: 'BIOMETRIC_NOT_FOUND',
      });
      return;
    }

    if (cred.lockedUntil && new Date(cred.lockedUntil).getTime() > Date.now()) {
      res.status(429).json({
        error: 'Too many failed biometric checks. Use Mobile OTP or wait 15 minutes.',
        code: 'BIOMETRIC_LOCKED',
      });
      return;
    }

    const user = db.users.find((u) => u.id === cred.userId && u.role === cred.role);
    if (!user) {
      res.status(404).json({ error: 'Linked Grow-Life account not found.', code: 'BIOMETRIC_NOT_FOUND' });
      return;
    }

    pruneExpiredBiometricChallenges();
    const challengeNonce = crypto.randomBytes(24).toString('base64url');
    const expiresAt = Date.now() + 90_000;
    pendingBiometricChallenges.set(cred.id, {
      nonce: challengeNonce,
      deviceId: cred.deviceId,
      expiresAt,
    });

    res.json({
      challengeNonce,
      expiresAt: new Date(expiresAt).toISOString(),
    });
  });

  app.post('/api/auth/biometric/verify', (req, res) => {
    const ipKey = req.ip || 'unknown';
    if (!checkBiometricRateLimit(`bio-verify:${ipKey}`, 30)) {
      res.status(429).json({ error: 'Too many biometric verification attempts. Use Mobile OTP.' });
      return;
    }

    const credentialId = sanitizeText(req.body?.credentialId, 64);
    const deviceId = sanitizeText(req.body?.deviceId, 64);
    const challengeNonce = sanitizeText(req.body?.challengeNonce, 128);
    const signatureBase64 =
      typeof req.body?.signatureBase64 === 'string' ? req.body.signatureBase64.trim() : '';
    const requestedPortal =
      req.body?.portal === 'staff' || req.body?.portal === 'patient'
        ? (req.body.portal as 'patient' | 'staff')
        : undefined;

    if (!credentialId || !deviceId || !challengeNonce || !signatureBase64) {
      res.status(400).json({ error: 'Missing biometric verification challenge fields.' });
      return;
    }

    const pending = pendingBiometricChallenges.get(credentialId);
    // Atomically consume single-use challenge before verifying signature
    pendingBiometricChallenges.delete(credentialId);

    if (!pending || Date.now() > pending.expiresAt || pending.deviceId !== deviceId) {
      res.status(401).json({
        error: 'Biometric sign-in challenge expired. Tap Fingerprint again to retry.',
        code: 'CHALLENGE_EXPIRED',
      });
      return;
    }

    const expectedNonceBuf = Buffer.from(pending.nonce, 'utf8');
    const suppliedNonceBuf = Buffer.from(challengeNonce, 'utf8');
    if (
      expectedNonceBuf.length !== suppliedNonceBuf.length ||
      !crypto.timingSafeEqual(expectedNonceBuf, suppliedNonceBuf)
    ) {
      res.status(401).json({ error: 'Biometric challenge mismatch.' });
      return;
    }

    const cred = (db.biometricCredentials || []).find(
      (c) => c.id === credentialId && c.deviceId === deviceId && !c.revokedAt,
    );
    if (!cred) {
      res.status(404).json({
        error: 'Biometric pass not found or revoked. Sign in via Mobile OTP to re-enable.',
        code: 'BIOMETRIC_NOT_FOUND',
      });
      return;
    }

    if (cred.lockedUntil && new Date(cred.lockedUntil).getTime() > Date.now()) {
      res.status(429).json({
        error: 'Biometric sign-in temporarily locked after failed attempts. Use Mobile OTP.',
        code: 'BIOMETRIC_LOCKED',
      });
      return;
    }

    const user = db.users.find((u) => u.id === cred.userId && u.role === cred.role);
    if (!user) {
      res.status(404).json({ error: 'Account linked to this fingerprint was not found.' });
      return;
    }

    if (requestedPortal === 'patient' && user.role !== 'patient') {
      res.status(403).json({
        error: 'This fingerprint is enrolled for Doctor / Staff access. Switch to Doctor / Staff Sign In.',
      });
      return;
    }
    if (requestedPortal === 'staff' && user.role === 'patient') {
      res.status(403).json({
        error: 'This fingerprint is enrolled for a Patient account. Switch to Patient Sign In.',
      });
      return;
    }

    const signedPayload = `grow-life-bio-v1:${cred.id}:${cred.deviceId}:${pending.nonce}`;
    const validSig = verifyEcdsaP256Signature(
      cred.publicKeySpkiBase64,
      signedPayload,
      signatureBase64,
    );

    if (!validSig) {
      cred.failedAttempts = (cred.failedAttempts || 0) + 1;
      if (cred.failedAttempts >= 10) {
        cred.revokedAt = new Date().toISOString();
      } else if (cred.failedAttempts >= 5) {
        cred.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      }
      saveDatabase();
      res.status(cred.failedAttempts >= 5 ? 429 : 401).json({
        error:
          cred.failedAttempts >= 5
            ? 'Too many failed biometric proofs. Sign in via Mobile OTP.'
            : 'Biometric cryptographic signature could not be verified.',
      });
      return;
    }

    cred.failedAttempts = 0;
    cred.lockedUntil = null;
    cred.lastUsedAt = new Date().toISOString();

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'AUTH_BIOMETRIC_LOGIN',
      targetId: cred.id,
      outcome: 'allowed',
      detail: `Authenticated via ${cred.biometryLabel} biometric prompt on ${cred.deviceLabel} (${user.role}).`,
    });
    saveDatabase();

    const token = signSessionToken({
      uid: user.id,
      role: user.role,
      phone: user.phone,
    });

    res.json({
      token,
      user,
      verificationMethod: 'biometric_fingerprint',
    });
  });

  app.post('/api/auth/biometric/revoke', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const credentialId = sanitizeText(req.body?.credentialId, 64);
    const deviceId = sanitizeText(req.body?.deviceId, 64);
    const revokeAll = Boolean(req.body?.revokeAll);
    const nowIso = new Date().toISOString();

    let revokedCount = 0;
    for (const cred of db.biometricCredentials || []) {
      if (cred.userId !== user.id || cred.revokedAt) continue;
      if (
        revokeAll ||
        (credentialId && cred.id === credentialId) ||
        (deviceId && cred.deviceId === deviceId)
      ) {
        cred.revokedAt = nowIso;
        revokedCount += 1;
      }
    }

    if (revokedCount > 0) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'AUTH_BIOMETRIC_REVOKED',
        targetId: credentialId || user.id,
        outcome: 'allowed',
        detail: `Revoked ${revokedCount} biometric sign-in pass(es) for ${user.role} account.`,
      });
      saveDatabase();
    }

    res.json({ revoked: true, revokedCount });
  });

  // Real-time Profile Photo (DP) Upload for Patient / Doctor / Staff (strict MIME + size checks)
  app.post('/api/profile/avatar', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const rawDataUrl = typeof req.body?.avatarDataUrl === 'string' ? req.body.avatarDataUrl.trim() : '';
    const validPattern = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
    if (!rawDataUrl || !validPattern.test(rawDataUrl)) {
      res.status(400).json({
        error: 'Upload a valid JPEG, PNG, or WebP live camera photo.',
      });
      return;
    }
    if (rawDataUrl.length > 620_000) {
      res.status(413).json({
        error: 'Profile photo exceeds 450 KB limit. Please retake or compress image.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    user.avatarUrl = rawDataUrl;
    user.avatarUpdatedAt = nowIso;

    if (user.staffId) {
      const staff = db.staff.find((s) => s.id === user.staffId);
      if (staff) {
        staff.avatarUrl = rawDataUrl;
      }
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'AVATAR_UPDATED',
      targetId: user.staffId || user.id,
      outcome: 'allowed',
      detail: `Real-time profile DP photo updated for ${user.role} account.`,
    });

    saveDatabase();
    if (user.staffId) {
      broadcastEvent({
        type: 'staff:verified',
        payload: { staffId: user.staffId, avatarUpdatedAt: nowIso },
      });
    }

    res.json({ user, staff: enrichStaffWithFlow(db.staff) });
  });

  // Dual-Side User ID Lookup (Revisit & Rebook favorite doctors, staff, or returning patients)
  app.get('/api/users/lookup', requireAuth, (req: AuthenticatedRequest, res) => {
    const caller = req.authUser!;
    const rawQuery = sanitizeText(req.query?.userId, 48).toUpperCase();
    if (!rawQuery) {
      res.status(400).json({ error: 'Enter a Grow-Life User ID (e.g. GRW-DR-2001 or GRW-PT-1001).' });
      return;
    }

    const matchedStaff = db.staff.find(
      (s) => (s.growLifeUserId || '').toUpperCase() === rawQuery || s.id.toUpperCase() === rawQuery,
    );
    if (matchedStaff) {
      const priorVisits = db.visits
        .filter((v) => v.patientId === caller.id && v.staffId === matchedStaff.id)
        .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
      const publicClinician = enrichStaffWithFlow([matchedStaff])[0];
      res.json({
        kind: 'staff',
        growLifeUserId: matchedStaff.growLifeUserId || matchedStaff.id,
        priorVisitCount: priorVisits.length,
        lastVisitAt: priorVisits[0]?.scheduledAt || null,
        isFavorite: (caller.favoriteStaffIds || []).includes(matchedStaff.id),
        staff: publicClinician,
      });
      return;
    }

    const matchedUser = db.users.find(
      (u) => (u.growLifeUserId || '').toUpperCase() === rawQuery || u.id.toUpperCase() === rawQuery,
    );
    if (!matchedUser) {
      res.status(404).json({ error: `No Grow-Life account found for User ID "${rawQuery}".` });
      return;
    }

    if (matchedUser.role === 'staff' && matchedUser.staffId) {
      const linkedStaff = db.staff.find((s) => s.id === matchedUser.staffId);
      if (linkedStaff) {
        const priorVisits = db.visits
          .filter((v) => v.patientId === caller.id && v.staffId === linkedStaff.id)
          .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
        res.json({
          kind: 'staff',
          growLifeUserId: linkedStaff.growLifeUserId || matchedUser.growLifeUserId || linkedStaff.id,
          priorVisitCount: priorVisits.length,
          lastVisitAt: priorVisits[0]?.scheduledAt || null,
          isFavorite: (caller.favoriteStaffIds || []).includes(linkedStaff.id),
          staff: enrichStaffWithFlow([linkedStaff])[0],
        });
        return;
      }
    }

    if (caller.role !== 'staff' && caller.role !== 'admin' && caller.id !== matchedUser.id) {
      res.status(403).json({
        error: 'Patient User IDs can only be looked up by verified clinicians or the patient themselves.',
      });
      return;
    }

    const relevantVisits = db.visits
      .filter((v) =>
        caller.role === 'staff' && caller.staffId
          ? v.patientId === matchedUser.id && v.staffId === caller.staffId
          : v.patientId === matchedUser.id,
      )
      .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());

    res.json({
      kind: 'patient',
      growLifeUserId: matchedUser.growLifeUserId || matchedUser.id,
      priorVisitCount: relevantVisits.length,
      lastVisitAt: relevantVisits[0]?.scheduledAt || null,
      isFavorite: (caller.favoritePatientIds || []).includes(matchedUser.id),
      patient: {
        id: matchedUser.id,
        name: matchedUser.name,
        growLifeUserId: matchedUser.growLifeUserId || matchedUser.id,
        address: matchedUser.address,
      },
    });
  });

  // Save / Remove Favorite Clinician or Returning Patient
  app.post('/api/favorites/toggle', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const targetType = req.body?.targetType === 'patient' ? 'patient' : 'staff';
    const rawTargetId = sanitizeText(req.body?.targetId, 64);
    const rawGrowLifeId = sanitizeText(req.body?.growLifeUserId, 48).toUpperCase();

    if (targetType === 'patient') {
      if (user.role !== 'staff' && user.role !== 'admin') {
        res.status(403).json({ error: 'Only doctors and care staff can bookmark returning patients.' });
        return;
      }
      const targetPatient = db.users.find(
        (u) =>
          u.role === 'patient' &&
          ((rawTargetId && u.id === rawTargetId) ||
            (rawGrowLifeId && (u.growLifeUserId || '').toUpperCase() === rawGrowLifeId)),
      );
      if (!targetPatient) {
        res.status(404).json({ error: 'Patient profile not found.' });
        return;
      }
      if (!Array.isArray(user.favoritePatientIds)) user.favoritePatientIds = [];
      const exists = user.favoritePatientIds.includes(targetPatient.id);
      if (exists) {
        user.favoritePatientIds = user.favoritePatientIds.filter((id) => id !== targetPatient.id);
      } else {
        user.favoritePatientIds.push(targetPatient.id);
      }
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'FAVORITE_CLINICIAN_UPDATED',
        targetId: targetPatient.id,
        outcome: 'allowed',
        detail: `${exists ? 'Removed' : 'Saved'} returning patient ${targetPatient.name} (${targetPatient.growLifeUserId || targetPatient.id}).`,
      });
      saveDatabase();
      res.json({
        user,
        isFavorite: !exists,
        favoriteStaffIds: user.favoriteStaffIds || [],
        favoritePatientIds: user.favoritePatientIds,
      });
      return;
    }

    const targetStaff = db.staff.find(
      (s) =>
        (rawTargetId && s.id === rawTargetId) ||
        (rawGrowLifeId && (s.growLifeUserId || '').toUpperCase() === rawGrowLifeId),
    );
    if (!targetStaff) {
      res.status(404).json({ error: 'Clinician profile not found.' });
      return;
    }
    if (!Array.isArray(user.favoriteStaffIds)) user.favoriteStaffIds = [];
    const exists = user.favoriteStaffIds.includes(targetStaff.id);
    if (exists) {
      user.favoriteStaffIds = user.favoriteStaffIds.filter((id) => id !== targetStaff.id);
    } else {
      user.favoriteStaffIds.push(targetStaff.id);
    }
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'FAVORITE_CLINICIAN_UPDATED',
      targetId: targetStaff.id,
      outcome: 'allowed',
      detail: `${exists ? 'Removed' : 'Saved'} favorite clinician ${targetStaff.name} (${targetStaff.growLifeUserId || targetStaff.id}) for revisit & rebooking.`,
    });
    saveDatabase();
    res.json({
      user,
      isFavorite: !exists,
      favoriteStaffIds: user.favoriteStaffIds,
      favoritePatientIds: user.favoritePatientIds || [],
    });
  });

  // Legal Policy & Anti-Negligence Charter Endpoints
  app.get('/api/policies', (_req, res) => {
    res.json(LEGAL_POLICIES);
  });

  app.post('/api/policies/accept', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const zeroNegligenceAck = Boolean(req.body?.zeroNegligenceAck);
    if (!zeroNegligenceAck) {
      res.status(400).json({ error: 'Please acknowledge the zero-negligence clinical safety charter.' });
      return;
    }
    user.policyConsent = {
      version: LEGAL_POLICIES_VERSION,
      acceptedAt: new Date().toISOString(),
      role: user.role,
      zeroNegligenceAck: true,
    };
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'POLICY_ACCEPTED',
      targetId: user.id,
      outcome: 'allowed',
      detail: `Accepted ${user.role} anti-negligence policy v${LEGAL_POLICIES_VERSION}.`,
    });
    saveDatabase();
    res.json({ policyConsent: user.policyConsent, user });
  });

  // Google Play Health & DPDP Data Portability + Deletion Endpoints
  app.get('/api/account/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const userVisits = db.visits.filter(
      (v) => v.patientId === user.id || (user.staffId && v.staffId === user.staffId),
    );
    const userRecords = db.records.filter((r) => r.patientId === user.id).map(toRecordMeta);
    const userMeds = db.medications.filter((m) => m.patientId === user.id);
    const userMedLogs = db.medicationLogs.filter((l) => l.patientId === user.id);
    const userWellnessGoals = db.wellnessGoals.filter((g) => g.patientId === user.id);
    const userNotifs = db.notifications.filter((n) => n.userId === user.id);

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'DATA_EXPORTED',
      targetId: user.id,
      outcome: 'allowed',
      detail: `Exported portable DPDP personal/health archive (${userRecords.length} vault records, ${userMeds.length} medication plans, ${userWellnessGoals.length} wellness goals, ${userVisits.length} visits).`,
    });

    res.json({
      exportedAt: new Date().toISOString(),
      legalEntity: LEGAL_POLICIES.privacyPolicy.legalEntity,
      grievanceOfficer: LEGAL_POLICIES.grievanceOfficer,
      profile: {
        id: user.id,
        growLifeUserId: user.growLifeUserId,
        name: user.name,
        phone: user.phone,
        role: user.role,
        address: user.address,
        familyMembers: user.familyMembers || [],
        policyConsent: user.policyConsent,
        consentPreferences: user.consentPreferences,
      },
      healthVaultRecordsMeta: userRecords,
      medications: userMeds,
      medicationLogs: userMedLogs,
      wellnessGoals: userWellnessGoals,
      visits: userVisits,
      notifications: userNotifs,
    });
  });

  app.post('/api/account/delete', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const confirmText = sanitizeText(req.body?.confirmText, 24).toUpperCase();
    const rawScope = sanitizeText(req.body?.scope, 32);
    const scope: 'full_account' | 'health_data_only' =
      rawScope === 'health_data_only' ? 'health_data_only' : 'full_account';
    const safetyPin = sanitizeText(req.body?.safetyPin, 8);

    if (confirmText !== 'DELETE') {
      res.status(400).json({
        error: 'Type DELETE to confirm permanent data erasure.',
        code: 'CONFIRMATION_REQUIRED',
      });
      return;
    }

    if (user.walletLocked) {
      if (!safetyPin || safetyPin !== (user.walletSafetyPin || '4829')) {
        res.status(423).json({
          error: 'Enter your 4-digit Verification Safety Lock Code before deleting protected data.',
          code: 'SAFETY_PIN_REQUIRED',
        });
        return;
      }
    }

    const beforeRecords = db.records.length;
    const beforeMeds = db.medications.length;
    const beforeLogs = db.medicationLogs.length;
    const beforeGoals = db.wellnessGoals.length;
    const beforeSubs = db.pushSubscriptions.length;
    const beforeFcm = db.fcmTokens.length;

    if (scope === 'health_data_only') {
      db.records = db.records.filter((r) => r.patientId !== user.id);
      db.medications = db.medications.filter((m) => m.patientId !== user.id);
      db.medicationLogs = db.medicationLogs.filter((l) => l.patientId !== user.id);
      db.wellnessGoals = db.wellnessGoals.filter((g) => g.patientId !== user.id);
      db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.userId !== user.id);
      db.fcmTokens = db.fcmTokens.filter((t) => t.userId !== user.id);
      user.familyMembers = [];

      const deletedCounts = {
        records: beforeRecords - db.records.length,
        medications: beforeMeds - db.medications.length,
        medicationLogs: beforeLogs - db.medicationLogs.length,
        wellnessGoals: beforeGoals - db.wellnessGoals.length,
        pushSubscriptions:
          beforeSubs - db.pushSubscriptions.length + (beforeFcm - db.fcmTokens.length),
        notifications: 0,
      };
      const deletionReferenceId = `DEL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCOUNT_DATA_DELETED',
        targetId: user.id,
        outcome: 'allowed',
        detail: `Health & Medication data erased (${deletionReferenceId}): ${deletedCounts.records} vault records, ${deletedCounts.medications} plans, ${deletedCounts.medicationLogs} logs.`,
      });
      saveDatabase();

      res.json({
        deleted: true,
        scope,
        deletionReferenceId,
        deletedCounts,
        user,
        retainedFinancialNote:
          'Account sign-in and wallet ledger remain active; all Health Vault records, family profiles, and medication logs were wiped.',
      });
      return;
    }

    const hasOpenEscrowVisit = db.visits.some(
      (v) =>
        (v.patientId === user.id || (user.staffId && v.staffId === user.staffId)) &&
        (v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress'),
    );
    if (hasOpenEscrowVisit) {
      res.status(409).json({
        error:
          'You have an active scheduled/in-progress visit with held escrow. Cancel or complete open visits before deleting your full account.',
        code: 'ACTIVE_VISITS_IN_ESCROW',
      });
      return;
    }

    const beforeNotifs = db.notifications.length;
    db.records = db.records.filter((r) => r.patientId !== user.id);
    db.medications = db.medications.filter((m) => m.patientId !== user.id);
    db.medicationLogs = db.medicationLogs.filter((l) => l.patientId !== user.id);
    db.wellnessGoals = db.wellnessGoals.filter((g) => g.patientId !== user.id);
    db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.userId !== user.id);
    db.fcmTokens = db.fcmTokens.filter((t) => t.userId !== user.id);
    db.biometricCredentials = (db.biometricCredentials || []).filter(
      (c) => c.userId !== user.id,
    );
    db.notifications = db.notifications.filter((n) => n.userId !== user.id);

    for (const visit of db.visits) {
      if (visit.patientId === user.id) {
        visit.patientName = 'Deleted Account';
        visit.address = 'Redacted upon account deletion';
        visit.familyMemberName = undefined;
      }
      if (user.staffId && visit.staffId === user.staffId) {
        visit.staffName = 'Former Clinician';
      }
    }
    for (const msg of db.messages) {
      if (msg.senderId === user.id) {
        msg.senderName = 'Deleted User';
        msg.senderAvatarUrl = undefined;
        msg.text = '[Message removed upon account deletion]';
      }
    }
    if (user.staffId) {
      const staff = db.staff.find((s) => s.id === user.staffId);
      if (staff) {
        staff.dutyStatus = 'offline';
        staff.verificationStatus = 'rejected';
        staff.presentAvailabilityLabel = 'Account Deleted';
        staff.avatarUrl = undefined;
        staff.documents = [];
        staff.availableSlots = [];
      }
    }

    db.users = db.users.filter((u) => u.id !== user.id);
    const deletionReferenceId = `DEL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const deletedCounts = {
      records: beforeRecords - db.records.length,
      medications: beforeMeds - db.medications.length,
      medicationLogs: beforeLogs - db.medicationLogs.length,
      pushSubscriptions:
        beforeSubs - db.pushSubscriptions.length + (beforeFcm - db.fcmTokens.length),
      notifications: beforeNotifs - db.notifications.length,
    };

    db.deletionRequests.unshift({
      id: `dreq-${crypto.randomUUID().slice(0, 8)}`,
      referenceId: deletionReferenceId,
      contactIdentifier: `uid:${user.id}`,
      scope: 'full_account',
      status: 'completed',
      requestedAt: new Date().toISOString(),
    });

    appendAuditLog({
      actorId: 'deleted-user',
      actorName: 'Deleted Account',
      actorRole: user.role,
      action: 'ACCOUNT_DATA_DELETED',
      targetId: deletionReferenceId,
      outcome: 'allowed',
      detail: `Full account & health data deleted (${deletionReferenceId}).`,
    });
    saveDatabase();

    res.json({
      deleted: true,
      scope: 'full_account',
      deletionReferenceId,
      deletedCounts,
      retainedFinancialNote: LEGAL_POLICIES.dataDeletionPolicy.retainedStatutoryNote,
    });
  });

  // Public Web Account/Data Deletion Request fallback (Google Play Data Safety URL requirement)
  app.post('/api/privacy/deletion-request', (req, res) => {
    const contactIdentifier = sanitizeText(req.body?.contactIdentifier, 120);
    const rawScope = sanitizeText(req.body?.scope, 32);
    const scope: 'full_account' | 'health_data_only' =
      rawScope === 'health_data_only' ? 'health_data_only' : 'full_account';
    const reason = sanitizeText(req.body?.reason, 300) || undefined;

    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactIdentifier);
    const normalizedPhone = normalizePhone(contactIdentifier);
    if (!looksLikeEmail && !normalizedPhone) {
      res.status(400).json({
        error: 'Enter a valid registered 10-digit mobile number or email address.',
      });
      return;
    }

    const referenceId = `DELREQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const item: DataDeletionRequest = {
      id: `dreq-${crypto.randomUUID().slice(0, 8)}`,
      referenceId,
      contactIdentifier: normalizedPhone || contactIdentifier.toLowerCase(),
      scope,
      reason,
      status: 'received',
      requestedAt: new Date().toISOString(),
    };
    db.deletionRequests.unshift(item);

    appendAuditLog({
      actorId: 'public-privacy-portal',
      actorName: 'Privacy Web Request',
      actorRole: 'patient',
      action: 'DELETION_REQUEST_SUBMITTED',
      targetId: referenceId,
      outcome: 'allowed',
      detail: `Public DPDP ${scope} deletion request logged (${referenceId}).`,
    });
    saveDatabase();

    res.status(201).json({
      referenceId,
      status: item.status,
      scope: item.scope,
      slaHours: LEGAL_POLICIES.dataDeletionPolicy.maxProcessingSlaHours,
      grievanceOfficer: LEGAL_POLICIES.grievanceOfficer,
    });
  });

  // Wallet & Monthly Recharge Ledger
  app.get('/api/wallet', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'staff' && isStaffRestrictedFrom(user, 'view_billing')) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: 'wallet-billing',
        outcome: 'denied',
        detail: 'Blocked staff billing/wallet read due to view_billing restriction.',
      });
      res.status(403).json({
        error: 'Viewing billing and wallets is restricted for this staff account by Master Admin.',
        code: 'STAFF_RESTRICTION_DENIED',
      });
      return;
    }
    const transactions = db.walletTransactions.filter(
      (tx) =>
        user.role === 'admin' ||
        tx.userId === user.id ||
        (user.staffId && tx.staffId === user.staffId),
    );
    res.json({
      walletBalanceInr: user.walletBalanceInr ?? 0,
      walletSafetyPin: user.walletSafetyPin || '4829',
      walletLocked: Boolean(user.walletLocked),
      subscription: user.subscription,
      transactions,
      serviceFeePerSideInr: SERVICE_DEBIT_INR,
      monthlyRechargeInr: MONTHLY_RECHARGE_INR,
    });
  });

  app.post('/api/wallet/safety-code/rotate', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    user.walletSafetyPin = String(crypto.randomInt(1000, 9999));
    saveDatabase();
    res.json({ walletSafetyPin: user.walletSafetyPin, user });
  });

  app.post('/api/wallet/lock-toggle', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const safetyPin = sanitizeText(req.body?.safetyPin, 8);

    if (user.walletLocked) {
      const pinMatches = Boolean(safetyPin && safetyPin === (user.walletSafetyPin || '4829'));
      if (!pinMatches) {
        res.status(403).json({
          error: 'Enter your 4-digit Verification Safety Lock Code to unlock your wallet.',
          code: 'SAFETY_PIN_REQUIRED',
        });
        return;
      }
      user.walletLocked = false;
    } else {
      user.walletLocked = true;
    }
    saveDatabase();
    res.json({ walletLocked: user.walletLocked, user });
  });

  app.post('/api/subscription/toggle-demo', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const nextActive = user.subscription.status !== 'active';
    user.subscription = {
      ...user.subscription,
      status: nextActive ? 'active' : 'inactive',
      renewsAt: nextActive
        ? new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString()
        : null,
    };
    saveDatabase();
    res.json({ subscription: user.subscription, user });
  });
}
