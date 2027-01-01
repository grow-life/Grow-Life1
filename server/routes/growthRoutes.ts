import crypto from 'node:crypto';
import type express from 'express';
import type {
  DoctorQnaAnswer,
  DoctorQnaCategory,
  DoctorQnaItem,
  ReferralSummaryPayload,
  ServiceCategoryId,
  UserProfile,
} from '../../src/types/grow-life.ts';
import {
  appendAuditLog,
  createNotification,
  recordWalletTx,
  requireAuth,
  sanitizeText,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';
import {
  containsContactDetails,
  db,
  saveDatabase,
  screenConductLanguage,
  screenMedicalHealthOnlyContent,
} from '../store.ts';

export const REFERRAL_REWARD_INR = 100;
export const MAX_REWARDED_INVITES_PER_USER = 20;

const VALID_QNA_CATEGORIES = new Set<DoctorQnaCategory>([
  'general_fever',
  'senior_care',
  'child_care',
  'physio_recovery',
  'emergency_triage',
  'lab_diagnostics',
  'mental_wellness',
]);

export const QNA_CATEGORY_META: Array<{ id: DoctorQnaCategory; label: string }> = [
  { id: 'general_fever', label: 'Fever & Infections' },
  { id: 'senior_care', label: 'Senior Care & BP' },
  { id: 'child_care', label: 'Child & Baby Care' },
  { id: 'physio_recovery', label: 'Physio & Recovery' },
  { id: 'emergency_triage', label: 'Emergency Triage' },
  { id: 'lab_diagnostics', label: 'Lab Tests' },
  { id: 'mental_wellness', label: 'Mental Wellness' },
];

const VALID_SERVICE_IDS = new Set<ServiceCategoryId>([
  'doctor-visit',
  'dental-health',
  'nursing-care',
  'physiotherapy',
  'lab-test',
  'panchakarma',
  'psychology-therapy',
  'ambulance-service',
]);

function getFirstName(fullName: string): string {
  const clean = sanitizeText(fullName, 60);
  if (!clean) return 'A friend';
  const parts = clean.split(/\s+/).filter(Boolean);
  return parts[0] || 'A friend';
}

function formatPublicDisplayName(fullName: string): string {
  const clean = sanitizeText(fullName, 60);
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Grow-Life Member';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0]?.toUpperCase() || ''}.`;
}

export function normalizeReferralCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function getOrCreateReferralCode(user: UserProfile): string {
  if (user.referralCode && /^GL-[A-Z0-9]{2,8}-[A-Z0-9]{3,6}$/.test(user.referralCode)) {
    return user.referralCode;
  }
  const slug =
    user.name
      .replace(/[^a-zA-Z]/g, '')
      .slice(0, 4)
      .toUpperCase() || 'CARE';
  const hashSuffix = crypto
    .createHash('sha256')
    .update(`growlife-ref:${user.id}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  const code = `GL-${slug}-${hashSuffix}`;
  user.referralCode = code;
  saveDatabase();
  return code;
}

function buildShareUrl(req: express.Request, code: string): string {
  const envBase = process.env.APP_URL?.trim();
  let origin = '';
  if (envBase) {
    try {
      origin = new URL(envBase).origin;
    } catch {
      origin = '';
    }
  }
  if (!origin) {
    const reqOrigin = req.headers.origin;
    if (typeof reqOrigin === 'string' && /^https?:\/\//i.test(reqOrigin)) {
      try {
        origin = new URL(reqOrigin).origin;
      } catch {
        origin = '';
      }
    }
  }
  if (!origin) {
    const host = req.get('host');
    const proto = req.protocol === 'https' ? 'https' : 'http';
    origin = host ? `${proto}://${host}` : 'https://growlife.care';
  }
  return `${origin}/?ref=${encodeURIComponent(code)}`;
}

function buildReferralSummary(req: express.Request, user: UserProfile): ReferralSummaryPayload {
  const referralCode = getOrCreateReferralCode(user);
  const invitedRecords = db.referralRewards.filter((r) => r.referrerUserId === user.id);
  const redeemedRecord = db.referralRewards.find((r) => r.refereeUserId === user.id);
  const totalReferred = invitedRecords.length;
  const totalEarnedInr = invitedRecords.reduce((sum, r) => sum + r.rewardPerPartyInr, 0);

  return {
    referralCode,
    shareUrl: buildShareUrl(req, referralCode),
    rewardPerInviteInr: REFERRAL_REWARD_INR,
    maxRewardedInvites: MAX_REWARDED_INVITES_PER_USER,
    totalReferred,
    remainingRewards: Math.max(0, MAX_REWARDED_INVITES_PER_USER - totalReferred),
    totalEarnedInr,
    alreadyRedeemedCode: redeemedRecord?.referralCode || user.referredByCode || null,
    recentInvites: invitedRecords.slice(0, 12).map((r) => ({
      id: r.id,
      refereeFirstName: r.refereeFirstName,
      rewardInr: r.rewardPerPartyInr,
      createdAt: r.createdAt,
    })),
  };
}

function findUserByReferralCode(code: string): UserProfile | undefined {
  const normalized = normalizeReferralCode(code);
  if (!normalized || normalized.length < 4) return undefined;
  return db.users.find((u) => getOrCreateReferralCode(u) === normalized);
}

export function registerGrowthRoutes(app: express.Express, broadcastEvent: BroadcastFn): void {
  // Public non-PHI check for shared ?ref=CODE links
  app.get('/api/growth/referral/validate/:code', (req, res) => {
    const code = normalizeReferralCode(req.params.code);
    if (!code || !/^[A-Z0-9-]{4,24}$/.test(code)) {
      res.json({ valid: false, bonusInr: REFERRAL_REWARD_INR });
      return;
    }
    const referrer = findUserByReferralCode(code);
    if (!referrer) {
      res.json({ valid: false, bonusInr: REFERRAL_REWARD_INR });
      return;
    }
    res.json({
      valid: true,
      referralCode: code,
      referrerFirstName: getFirstName(referrer.name),
      bonusInr: REFERRAL_REWARD_INR,
    });
  });

  // Authenticated referral dashboard summary
  app.get('/api/growth/referral', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json(buildReferralSummary(req, user));
  });

  // Redeem a friend's referral code (double-sided ₹100 + ₹100 wallet credit with anti-abuse checks)
  app.post('/api/growth/referral/apply', requireAuth, (req: AuthenticatedRequest, res) => {
    const referee = req.authUser!;
    const rawCode = (req.body as { code?: unknown } | undefined)?.code;
    const code = normalizeReferralCode(rawCode);

    if (!code || !/^[A-Z0-9-]{4,24}$/.test(code)) {
      res.status(400).json({ error: 'Please enter a valid invite code (for example, GL-AARA-1234).' });
      return;
    }

    const existingRedemption = db.referralRewards.find((r) => r.refereeUserId === referee.id);
    if (existingRedemption || referee.referredByCode) {
      res.status(409).json({
        error: 'You have already redeemed a referral code on this account.',
      });
      return;
    }

    const referrer = findUserByReferralCode(code);
    if (!referrer) {
      res.status(404).json({ error: 'Invite code not found. Double-check the code and try again.' });
      return;
    }

    if (referrer.id === referee.id) {
      res.status(400).json({ error: 'You cannot use your own referral code.' });
      return;
    }

    const referrerCount = db.referralRewards.filter((r) => r.referrerUserId === referrer.id).length;
    if (referrerCount >= MAX_REWARDED_INVITES_PER_USER) {
      res.status(429).json({
        error: 'This invite code has reached its maximum reward limit of 20 friends.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const recordId = `ref-${crypto.randomUUID().slice(0, 8)}`;

    referrer.walletBalanceInr = Number(
      ((referrer.walletBalanceInr || 0) + REFERRAL_REWARD_INR).toFixed(2),
    );
    referee.walletBalanceInr = Number(
      ((referee.walletBalanceInr || 0) + REFERRAL_REWARD_INR).toFixed(2),
    );
    referee.referredByCode = code;

    if (referrer.staffId) {
      const linkedStaff = db.staff.find((s) => s.id === referrer.staffId);
      if (linkedStaff) {
        linkedStaff.walletBalanceInr = Number(
          ((linkedStaff.walletBalanceInr || 0) + REFERRAL_REWARD_INR).toFixed(2),
        );
      }
    }
    if (referee.staffId) {
      const linkedRefereeStaff = db.staff.find((s) => s.id === referee.staffId);
      if (linkedRefereeStaff) {
        linkedRefereeStaff.walletBalanceInr = Number(
          ((linkedRefereeStaff.walletBalanceInr || 0) + REFERRAL_REWARD_INR).toFixed(2),
        );
      }
    }

    const forwardedFor = req.headers['x-forwarded-for'];
    const rawIp =
      typeof forwardedFor === 'string' && forwardedFor.trim()
        ? forwardedFor.split(',')[0].trim()
        : req.socket?.remoteAddress || 'unknown-ip';
    const rawDeviceId =
      typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'].trim() : '';
    const rawUserAgent =
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';

    const networkSignalHash = crypto
      .createHash('sha256')
      .update(`gl-net:${rawIp}`)
      .digest('hex')
      .slice(0, 12);
    const deviceSignalHash = crypto
      .createHash('sha256')
      .update(`gl-dev:${rawDeviceId || rawUserAgent || rawIp}`)
      .digest('hex')
      .slice(0, 12);

    const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
    const recentSameNet = db.referralRewards.filter(
      (r) =>
        r.networkSignalHash === networkSignalHash &&
        new Date(r.createdAt).getTime() >= dayAgoMs,
    ).length;
    const recentSameDev = db.referralRewards.filter(
      (r) =>
        r.deviceSignalHash === deviceSignalHash &&
        new Date(r.createdAt).getTime() >= dayAgoMs,
    ).length;

    const autoFlagged = recentSameNet >= 2 || recentSameDev >= 2;
    const flaggedReason = autoFlagged
      ? recentSameDev >= 2
        ? `Burst detected: ${recentSameDev + 1} redemptions from same device in 24h`
        : `Burst detected: ${recentSameNet + 1} redemptions from same network/IP in 24h`
      : undefined;

    db.referralRewards.unshift({
      id: recordId,
      referralCode: code,
      referrerUserId: referrer.id,
      referrerName: getFirstName(referrer.name),
      refereeUserId: referee.id,
      refereeFirstName: getFirstName(referee.name),
      rewardPerPartyInr: REFERRAL_REWARD_INR,
      status: autoFlagged ? 'flagged' : 'credited',
      networkSignalHash,
      deviceSignalHash,
      flaggedReason,
      createdAt: nowIso,
    });

    recordWalletTx({
      userId: referrer.id,
      staffId: referrer.staffId,
      actorName: referrer.name,
      actorRole: referrer.role,
      type: 'credit',
      amountInr: REFERRAL_REWARD_INR,
      category: 'referral_reward',
      description: `Referral bonus: ${getFirstName(referee.name)} joined with your invite code ${code}`,
    });

    recordWalletTx({
      userId: referee.id,
      staffId: referee.staffId,
      actorName: referee.name,
      actorRole: referee.role,
      type: 'credit',
      amountInr: REFERRAL_REWARD_INR,
      category: 'referral_reward',
      description: `Welcome referral credit from ${getFirstName(referrer.name)} (code ${code})`,
    });

    createNotification({
      userId: referrer.id,
      title: `You earned ₹${REFERRAL_REWARD_INR} referral credit!`,
      body: `${getFirstName(referee.name)} redeemed your invite code ${code}. ₹${REFERRAL_REWARD_INR} has been added to your Grow-Life wallet.`,
      category: 'payment',
    });

    createNotification({
      userId: referee.id,
      title: `₹${REFERRAL_REWARD_INR} welcome credit unlocked!`,
      body: `Code ${code} from ${getFirstName(referrer.name)} was applied. Enjoy ₹${REFERRAL_REWARD_INR} in your wallet toward your next care visit.`,
      category: 'payment',
    });

    appendAuditLog({
      actorId: referee.id,
      actorName: referee.name,
      actorRole: referee.role,
      action: 'REFERRAL_REWARD_CREDITED',
      targetId: recordId,
      outcome: 'allowed',
      detail: `Referral ${code} credited ₹${REFERRAL_REWARD_INR} each to referrer (${referrer.id}) and referee (${referee.id})`,
    });

    saveDatabase();

    broadcastEvent(
      {
        type: 'WALLET_UPDATED',
        payload: { userId: referrer.id, walletBalanceInr: referrer.walletBalanceInr },
      },
      [referrer.id],
    );
    broadcastEvent(
      {
        type: 'WALLET_UPDATED',
        payload: { userId: referee.id, walletBalanceInr: referee.walletBalanceInr },
      },
      [referee.id],
    );

    res.status(201).json({
      message: `₹${REFERRAL_REWARD_INR} added to both your wallet and ${getFirstName(referrer.name)}'s wallet!`,
      walletBalanceInr: referee.walletBalanceInr,
      summary: buildReferralSummary(req, referee),
    });
  });

  // Public SEO-friendly Ask-a-Doctor Q&A feed
  app.get('/api/growth/qna', (req, res) => {
    const rawCategory = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let items = [...db.doctorQna].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    if (rawCategory && rawCategory !== 'all' && VALID_QNA_CATEGORIES.has(rawCategory as DoctorQnaCategory)) {
      items = items.filter((item) => item.category === rawCategory);
    }

    if (query) {
      items = items.filter((item) => {
        const haystack = [
          item.title,
          item.question,
          item.cityTag || '',
          ...item.answers.map((a) => `${a.authorName} ${a.body}`),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(query);
      });
    }

    res.json({
      items,
      categories: QNA_CATEGORY_META,
      totalCount: db.doctorQna.length,
      totalAnswered: db.doctorQna.filter((q) => q.answers.length > 0).length,
    });
  });

  // Ask a new public health question (auth required + conduct/medical-only/contact screening)
  app.post('/api/growth/qna', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const body = (req.body || {}) as {
      title?: unknown;
      question?: unknown;
      category?: unknown;
      cityTag?: unknown;
    };

    const title = sanitizeText(body.title, 140);
    const question = sanitizeText(body.question, 800);
    const cityTag = sanitizeText(body.cityTag, 40) || 'Delhi NCR';
    const rawCat = typeof body.category === 'string' ? body.category.trim() : 'general_fever';

    if (!VALID_QNA_CATEGORIES.has(rawCat as DoctorQnaCategory)) {
      res.status(400).json({ error: 'Please select a valid health topic category.' });
      return;
    }
    if (title.length < 8) {
      res.status(400).json({ error: 'Question headline must be at least 8 characters.' });
      return;
    }
    if (question.length < 16) {
      res.status(400).json({ error: 'Please add a short description (at least 16 characters).' });
      return;
    }

    const combined = `${title} ${question}`;
    const conduct = screenConductLanguage(combined);
    if (!conduct.ok) {
      res.status(400).json({ error: conduct.reason || 'Please keep language respectful.' });
      return;
    }
    const contact = containsContactDetails(combined);
    if (contact.blocked) {
      res.status(400).json({
        error: 'For your privacy, do not include phone numbers, emails, or external links in public questions.',
      });
      return;
    }
    const medicalCheck = screenMedicalHealthOnlyContent(combined);
    if (!medicalCheck.ok) {
      res.status(400).json({
        error: medicalCheck.reason || 'Only genuine medical and health questions are permitted here.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const item: DoctorQnaItem = {
      id: `qna-${crypto.randomUUID().slice(0, 8)}`,
      authorUserId: user.id,
      authorDisplayName: formatPublicDisplayName(user.name),
      category: rawCat as DoctorQnaCategory,
      title,
      question,
      cityTag,
      helpfulUserIds: [],
      answers: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.doctorQna.unshift(item);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'QNA_QUESTION_CREATED',
      targetId: item.id,
      outcome: 'allowed',
      detail: `Posted public Ask-a-Doctor question in ${item.category}`,
    });
    saveDatabase();

    broadcastEvent({ type: 'QNA_UPDATED', payload: { itemId: item.id } });
    res.status(201).json({ item });
  });

  // Verified clinician or admin posts an answer
  app.post('/api/growth/qna/:id/answer', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'staff' && user.role !== 'admin') {
      res.status(403).json({
        error: 'Only verified clinicians and Grow-Life medical editors can answer public questions.',
      });
      return;
    }

    const item = db.doctorQna.find((q) => q.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const payload = (req.body || {}) as {
      body?: unknown;
      recommendedServiceId?: unknown;
    };
    const answerBody = sanitizeText(payload.body, 1000);
    if (answerBody.length < 16) {
      res.status(400).json({ error: 'Answer must be at least 16 characters.' });
      return;
    }

    const conduct = screenConductLanguage(answerBody);
    if (!conduct.ok) {
      res.status(400).json({ error: conduct.reason || 'Please keep language professional.' });
      return;
    }
    const contact = containsContactDetails(answerBody);
    if (contact.blocked) {
      res.status(400).json({
        error: 'Do not include direct phone numbers, emails, or external URLs in public answers.',
      });
      return;
    }
    const medicalCheck = screenMedicalHealthOnlyContent(answerBody);
    if (!medicalCheck.ok) {
      res.status(400).json({
        error: medicalCheck.reason || 'Public answers must remain focused on medical guidance.',
      });
      return;
    }

    let recommendedServiceId: ServiceCategoryId | undefined;
    if (
      typeof payload.recommendedServiceId === 'string' &&
      VALID_SERVICE_IDS.has(payload.recommendedServiceId as ServiceCategoryId)
    ) {
      recommendedServiceId = payload.recommendedServiceId as ServiceCategoryId;
    }

    const staffProfile = user.staffId
      ? db.staff.find((s) => s.id === user.staffId)
      : undefined;

    const isVerifiedStaff =
      user.role === 'admin' || staffProfile?.verificationStatus === 'verified';

    const answer: DoctorQnaAnswer = {
      id: `qna-ans-${crypto.randomUUID().slice(0, 8)}`,
      staffId: staffProfile?.id,
      authorUserId: user.id,
      authorName: staffProfile?.name || user.name,
      authorTitle:
        staffProfile?.roleTitle ||
        (user.role === 'admin' ? 'Grow-Life Medical Desk' : 'Clinician'),
      isVerifiedClinician: isVerifiedStaff,
      body: answerBody,
      recommendedServiceId,
      createdAt: new Date().toISOString(),
    };

    item.answers.push(answer);
    item.updatedAt = answer.createdAt;

    if (item.authorUserId !== user.id) {
      createNotification({
        userId: item.authorUserId,
        title: `${answer.authorName} answered your health question`,
        body: `"${item.title.slice(0, 64)}" now has a verified reply inside Ask a Doctor.`,
        category: 'support',
      });
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'QNA_ANSWER_POSTED',
      targetId: item.id,
      outcome: 'allowed',
      detail: `Clinician reply posted (${answer.id}) on Q&A ${item.id}`,
    });
    saveDatabase();

    broadcastEvent({ type: 'QNA_UPDATED', payload: { itemId: item.id } });
    res.status(201).json({ item, answer });
  });

  // Toggle helpful vote on a question
  app.post('/api/growth/qna/:id/helpful', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const item = db.doctorQna.find((q) => q.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const idx = item.helpfulUserIds.indexOf(user.id);
    let voted = false;
    if (idx >= 0) {
      item.helpfulUserIds.splice(idx, 1);
      voted = false;
    } else {
      item.helpfulUserIds.push(user.id);
      voted = true;
    }
    saveDatabase();

    res.json({
      id: item.id,
      voted,
      helpfulCount: item.helpfulUserIds.length,
      item,
    });
  });

  // Owner or admin deletes a question
  app.delete('/api/growth/qna/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const idx = db.doctorQna.findIndex((q) => q.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    const item = db.doctorQna[idx];
    if (item.authorUserId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'You can only delete your own questions.' });
      return;
    }

    db.doctorQna.splice(idx, 1);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'QNA_ITEM_DELETED',
      targetId: item.id,
      outcome: 'allowed',
      detail: `Deleted public Q&A question ${item.id}`,
    });
    saveDatabase();

    broadcastEvent({ type: 'QNA_UPDATED', payload: { itemId: item.id, deleted: true } });
    res.json({ deleted: true, id: item.id });
  });
}
