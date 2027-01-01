import crypto from 'node:crypto';
import type express from 'express';
import { WebSocket } from 'ws';

import type {
  AppNotification,
  ChatMessage,
  ConsentKey,
  DecryptedMedicalRecord,
  FcmDeviceTokenRecord,
  MedicationFrequency,
  MedicationIntakeLog,
  MedicationIntakeStatus,
  MedicationMealTiming,
  MedicationPlan,
  PushSubscriptionRecord,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  WellnessGoal,
  WellnessGoalCategory,
  WellnessGoalProgressLog,
  WellnessGoalStatus,
} from '../../src/types/grow-life.ts';
import { decryptPHI, encryptPHI } from '../crypto.ts';
import { isStaffRestrictedFrom } from '../../src/utils/adminPermissions.ts';
import { getFcmPushConfigStatus } from '../fcmPush.ts';
import {
  createDefaultConsents,
  db,
  HUMAN_SUPPORT_DESK_AGENTS,
  saveDatabase,
  screenConductLanguage,
  SUPPORTED_LANGUAGES,
  type StoredMedicalRecord,
} from '../store.ts';
import { getPublicVapidConfig } from '../webPush.ts';
import {
  appendAuditLog,
  createNotification,
  dispatchWebPushForNotification,
  getStaffAuthorizedPatientIds,
  isValidWebPushEndpoint,
  requireActiveMonthlyRecharge,
  requireAuth,
  resolveOwnedFamilyMember,
  sanitizeText,
  toRecordMeta,
  type AuthenticatedRequest,
  type BroadcastFn,
  type WsClientMeta,
} from '../shared.ts';

function validateMedicationPhotoDataUrl(
  raw: unknown,
): { ok: true; value?: string } | { ok: false; status: number; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== 'string') {
    return { ok: false, status: 400, error: 'Medication packaging photo must be an image data URL.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }
  const validPattern = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  if (!validPattern.test(trimmed)) {
    return {
      ok: false,
      status: 400,
      error: 'Upload or snap a valid JPEG, PNG, or WebP medication packaging photo.',
    };
  }
  if (trimmed.length > 620_000) {
    return {
      ok: false,
      status: 413,
      error: 'Medication packaging photo exceeds 450 KB limit. Please retake or compress image.',
    };
  }
  return { ok: true, value: trimmed };
}

export function registerVaultCareAndPushRoutes(
  app: express.Express,
  broadcastEvent: BroadcastFn,
  wsClients: Set<WsClientMeta>,
  enableSchedulers: boolean,
): ReturnType<typeof setInterval> | null {
  // HIPAA Encrypted Medical Records & Audit Log
  app.get('/api/records', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'staff' && isStaffRestrictedFrom(user, 'access_medical_vaults')) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: 'medical-vault',
        outcome: 'denied',
        detail: 'Blocked medical vault listing due to access_medical_vaults restriction.',
      });
      res.status(403).json({
        error: 'Access to patient medical vaults is restricted for this staff account by Master Admin.',
        code: 'STAFF_RESTRICTION_DENIED',
      });
      return;
    }
    let visible: StoredMedicalRecord[];
    if (user.role === 'admin') {
      visible = db.records;
    } else if (user.role === 'staff') {
      const assignedPatientIds = getStaffAuthorizedPatientIds(user.staffId);
      visible = db.records.filter(
        (r) => r.patientId === user.id || assignedPatientIds.has(r.patientId),
      );
    } else {
      visible = db.records.filter((r) => r.patientId === user.id);
    }
    res.json({ records: visible.map(toRecordMeta) });
  });

  app.post('/api/records', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'staff' && isStaffRestrictedFrom(user, 'access_medical_vaults')) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: 'medical-vault',
        outcome: 'denied',
        detail: 'Blocked medical vault write due to access_medical_vaults restriction.',
      });
      res.status(403).json({
        error: 'Access to patient medical vaults is restricted for this staff account by Master Admin.',
        code: 'STAFF_RESTRICTION_DENIED',
      });
      return;
    }
    if (!requireActiveMonthlyRecharge(user, res)) return;
    let targetPatientId = user.id;
    if (user.role === 'staff' || user.role === 'admin') {
      const requestedPatientId = sanitizeText(req.body?.patientId, 64);
      if (requestedPatientId && requestedPatientId !== user.id) {
        if (user.role === 'staff') {
          const assignedIds = getStaffAuthorizedPatientIds(user.staffId);
          if (!assignedIds.has(requestedPatientId)) {
            res.status(403).json({ error: 'Not authorized to store records for this patient.' });
            return;
          }
        }
        const targetUser = db.users.find((u) => u.id === requestedPatientId);
        if (!targetUser) {
          res.status(404).json({ error: 'Patient account not found.' });
          return;
        }
        targetPatientId = targetUser.id;
      }
    }

    const recordOwnerUser = db.users.find((u) => u.id === targetPatientId) || user;
    const recordFamilyCheck = resolveOwnedFamilyMember(recordOwnerUser, req.body?.familyMemberId);
    if (!recordFamilyCheck.ok) {
      res.status(recordFamilyCheck.status).json({ error: recordFamilyCheck.error });
      return;
    }
    const recordFamily = recordFamilyCheck.member;

    const recordType = sanitizeText(req.body?.recordType, 48) as StoredMedicalRecord['recordType'];
    const title = sanitizeText(req.body?.title, 120);
    const summary = sanitizeText(req.body?.summary, 600);
    const diagnosisOrFindings = sanitizeText(req.body?.diagnosisOrFindings, 500);
    const vitals = sanitizeText(req.body?.vitals, 160);
    const rawMeds = Array.isArray(req.body?.medicationsOrProtocol)
      ? req.body.medicationsOrProtocol.map((m: unknown) => sanitizeText(m, 140)).filter(Boolean).slice(0, 12)
      : [];

    if (!title || !summary) {
      res.status(400).json({ error: 'Record title and clinical summary are required.' });
      return;
    }

    const encrypted = encryptPHI(
      JSON.stringify({
        summary,
        diagnosisOrFindings: diagnosisOrFindings || 'Recorded by patient/clinician.',
        medicationsOrProtocol: rawMeds,
        vitals: vitals || undefined,
      }),
    );

    const newRec: StoredMedicalRecord = {
      id: `rec-${crypto.randomInt(200, 9999)}`,
      patientId: targetPatientId,
      familyMemberId: recordFamily?.id,
      familyMemberName: recordFamily?.name,
      familyRelationship: recordFamily?.relationship,
      recordType: recordType || 'Vitals Log',
      title,
      clinicianName: user.role === 'patient' ? `Self-Uploaded (${user.name})` : user.name,
      createdAt: new Date().toISOString(),
      algorithm: encrypted.algorithm,
      ivHex: encrypted.ivHex,
      authTagHex: encrypted.authTagHex,
      keyFingerprint: encrypted.keyFingerprint,
      ciphertextPreview: `${encrypted.ciphertext.slice(0, 28)}…`,
      ciphertext: encrypted.ciphertext,
    };

    db.records.unshift(newRec);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'RECORD_ENCRYPT_CREATE',
      targetId: newRec.id,
      outcome: 'allowed',
      detail: `Encrypted ${newRec.recordType} stored using AES-256-GCM (IV ${newRec.ivHex.slice(0, 8)}).`,
    });

    res.status(201).json({ record: toRecordMeta(newRec) });
  });

  app.get('/api/records/:id/decrypt', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const rec = db.records.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Encrypted medical record not found.' });
      return;
    }

    if (user.role === 'staff' && isStaffRestrictedFrom(user, 'access_medical_vaults')) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: rec.id,
        outcome: 'denied',
        detail: 'Blocked PHI decryption due to access_medical_vaults restriction.',
      });
      res.status(403).json({
        error: 'Access to patient medical vaults is restricted for this staff account by Master Admin.',
        code: 'STAFF_RESTRICTION_DENIED',
      });
      return;
    }

    const isPatientOwner = rec.patientId === user.id;
    const isAssignedClinician =
      user.role === 'staff' && getStaffAuthorizedPatientIds(user.staffId).has(rec.patientId);
    const isAdmin = user.role === 'admin';

    if (!isPatientOwner && !isAssignedClinician && !isAdmin) {
      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'ACCESS_DENIED',
        targetId: rec.id,
        outcome: 'denied',
        detail: 'Unauthorized PHI decryption attempt blocked by HIPAA access gate.',
      });
      res.status(403).json({ error: 'HIPAA access denied: you are not authorized to decrypt this record.' });
      return;
    }

    try {
      const plaintext = decryptPHI({
        ciphertext: rec.ciphertext,
        ivHex: rec.ivHex,
        authTagHex: rec.authTagHex,
      });
      const parsed = JSON.parse(plaintext) as {
        summary: string;
        diagnosisOrFindings: string;
        medicationsOrProtocol: string[];
        vitals?: string;
      };

      appendAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'RECORD_DECRYPT_READ',
        targetId: rec.id,
        outcome: 'allowed',
        detail: `Decrypted ${rec.recordType} under HIPAA session audit.`,
      });

      const decrypted: DecryptedMedicalRecord = {
        ...toRecordMeta(rec),
        ...parsed,
      };
      res.json({ record: decrypted });
    } catch {
      res.status(500).json({ error: 'Failed to decrypt PHI payload.' });
    }
  });

  app.get('/api/audit-logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.json({ auditLogs: db.auditLogs });
      return;
    }
    const ownedRecordIds = new Set(db.records.filter((r) => r.patientId === user.id).map((r) => r.id));
    const filtered = db.auditLogs.filter(
      (log) => log.actorId === user.id || ownedRecordIds.has(log.targetId),
    );
    res.json({ auditLogs: filtered });
  });

  // Direct Patient-Doctor Chat
  app.get('/api/chat/:roomId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const roomId = sanitizeText(req.params.roomId, 128);
    const [patientId, staffId] = roomId.split('_');
    const canAccess =
      user.role === 'admin' ||
      user.id === patientId ||
      (user.role === 'staff' && user.staffId === staffId);
    if (!canAccess) {
      res.status(403).json({ error: 'Access denied to this clinical chat room.' });
      return;
    }
    const messages = db.messages.filter((m) => m.roomId === roomId);
    res.json({ messages });
  });

  app.post('/api/chat/:roomId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!requireActiveMonthlyRecharge(user, res)) return;
    const roomId = sanitizeText(req.params.roomId, 128);
    const [patientId, staffId] = roomId.split('_');
    const canAccess =
      user.role === 'admin' ||
      user.id === patientId ||
      (user.role === 'staff' && user.staffId === staffId);
    if (!canAccess) {
      res.status(403).json({ error: 'Access denied to this clinical chat room.' });
      return;
    }

    const text = sanitizeText(req.body?.text, 800);
    if (!text) {
      res.status(400).json({ error: 'Message text cannot be empty.' });
      return;
    }

    const conductCheck = screenConductLanguage(text);
    if (!conductCheck.ok) {
      db.auditLogs.unshift({
        id: `aud-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'CONDUCT_FLAG_BLOCKED',
        targetId: roomId,
        outcome: 'denied',
        detail: `Chat message blocked by Conduct & Language verification: ${conductCheck.reason}`,
      });
      saveDatabase();
      res.status(422).json({
        error: conductCheck.reason || 'Message blocked by Conduct & Respectful Language verification.',
        code: 'CONDUCT_VIOLATION',
      });
      return;
    }

    const requestedVisitId = sanitizeText(req.body?.visitId, 64) || undefined;
    const matchedVisit =
      (requestedVisitId ? db.visits.find((v) => v.id === requestedVisitId) : undefined) ||
      db.visits.find((v) => v.patientId === patientId && v.staffId === staffId);
    const resolvedServiceName =
      sanitizeText(req.body?.serviceName, 100) || matchedVisit?.serviceName || undefined;
    const senderStaff = user.staffId ? db.staff.find((s) => s.id === user.staffId) : undefined;

    const message: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      roomId,
      senderId: user.role === 'staff' && user.staffId ? user.staffId : user.id,
      senderName: user.name,
      senderRole: user.role,
      senderAvatarUrl: user.avatarUrl || senderStaff?.avatarUrl,
      visitId: matchedVisit?.id || requestedVisitId,
      serviceName: resolvedServiceName,
      text,
      createdAt: new Date().toISOString(),
    };

    db.messages.push(message);

    const staffPartnerUser = db.users.find((u) => u.staffId === staffId);
    const recipientUserId =
      user.id === patientId
        ? staffPartnerUser?.id
        : patientId;

    if (recipientUserId && recipientUserId !== user.id) {
      createNotification({
        userId: recipientUserId,
        title: `Message from ${user.name}`,
        body: resolvedServiceName ? `${resolvedServiceName}: "${text.slice(0, 110)}"` : text.slice(0, 120),
        category: 'chat',
        visitId: matchedVisit?.id || requestedVisitId,
        staffId,
        roomId,
      });
    } else {
      saveDatabase();
    }

    const participantIds = new Set<string>([patientId]);
    if (staffPartnerUser) participantIds.add(staffPartnerUser.id);
    const serialized = JSON.stringify({ type: 'chat:message', payload: message });
    for (const client of wsClients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (participantIds.has(client.userId) || client.rooms.includes(roomId)) {
        client.ws.send(serialized);
      }
    }

    res.status(201).json({ message });
  });

  // Real Human Customer Support Desk
  app.get('/api/support/tickets', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const tickets =
      user.role === 'admin'
        ? db.supportTickets
        : db.supportTickets.filter((t) => t.userId === user.id);
    res.json({
      tickets,
      humanAgents: HUMAN_SUPPORT_DESK_AGENTS,
    });
  });

  app.post('/api/support/tickets', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const subject = sanitizeText(req.body?.subject, 140);
    const messageText = sanitizeText(req.body?.message, 800);
    const visitId = sanitizeText(req.body?.visitId, 64) || undefined;
    const callbackRequested = Boolean(req.body?.callbackRequested);
    const validCategories: SupportTicketCategory[] = [
      'delay_alert',
      'backup_request',
      'refund_dispute',
      'cancellation_appeal',
      'conduct_language',
      'general_care',
    ];
    const category: SupportTicketCategory = validCategories.includes(req.body?.category)
      ? req.body.category
      : 'general_care';

    if (!subject || !messageText) {
      res.status(400).json({ error: 'Please include both a support subject and message for our human coordinator.' });
      return;
    }

    const conductCheck = screenConductLanguage(`${subject} ${messageText}`);
    if (!conductCheck.ok) {
      res.status(422).json({
        error: conductCheck.reason || 'Please use respectful language when messaging our human care team.',
        code: 'CONDUCT_VIOLATION',
      });
      return;
    }

    const agent =
      category === 'delay_alert' || category === 'backup_request'
        ? HUMAN_SUPPORT_DESK_AGENTS[1]
        : category === 'refund_dispute' || category === 'cancellation_appeal' || category === 'conduct_language'
          ? HUMAN_SUPPORT_DESK_AGENTS[2]
          : HUMAN_SUPPORT_DESK_AGENTS[0];

    const nowIso = new Date().toISOString();
    const ticketId = `SUP-${crypto.randomInt(2000, 9999)}`;
    const ticket: SupportTicket = {
      id: ticketId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      visitId,
      category,
      subject,
      status: 'assigned_to_human',
      assignedHumanAgentName: agent.name,
      assignedHumanAgentRole: agent.role,
      directHelplinePhone: agent.phone,
      callbackRequested,
      messages: [
        {
          id: `sup-msg-${crypto.randomUUID().slice(0, 6)}`,
          senderId: user.id,
          senderName: user.name,
          senderRole: user.role,
          text: messageText,
          createdAt: nowIso,
        },
        {
          id: `sup-msg-${crypto.randomUUID().slice(0, 6)}`,
          senderId: `human-${agent.name.toLowerCase().split(' ')[0]}`,
          senderName: `${agent.name} (Human Support)`,
          senderRole: 'support_coordinator',
          text: `Ticket ${ticketId} is assigned directly to ${agent.name} (${agent.role}). No automated bots—you can reply right here or call ${agent.phone}${callbackRequested ? ' (Phone callback queued within 5 mins).' : '.'}`,
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.supportTickets.unshift(ticket);
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'HUMAN_SUPPORT_ESCALATION',
      targetId: ticket.id,
      outcome: 'allowed',
      detail: `Human support ticket assigned to ${agent.name} (${category}).`,
    });

    const notif = createNotification({
      userId: user.id,
      title: `Human Coordinator Assigned: ${agent.name}`,
      body: `Ticket ${ticket.id} opened (${agent.role}). Direct helpline: ${agent.phone}.`,
      category: 'support',
      visitId,
    });
    saveDatabase();
    broadcastEvent({ type: 'notification:reminder', payload: notif }, [user.id]);
    res.status(201).json({ ticket });
  });

  app.post('/api/support/tickets/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const ticket = db.supportTickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    if (ticket.userId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Access denied to this support ticket.' });
      return;
    }

    const text = sanitizeText(req.body?.text, 800);
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const conductCheck = screenConductLanguage(text);
    if (!conductCheck.ok) {
      res.status(422).json({
        error: conductCheck.reason || 'Message blocked by Conduct & Respectful Language policy.',
        code: 'CONDUCT_VIOLATION',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const isCoordinatorReply = user.role === 'admin';
    ticket.messages.push({
      id: `sup-msg-${crypto.randomUUID().slice(0, 6)}`,
      senderId: user.id,
      senderName: isCoordinatorReply
        ? `${ticket.assignedHumanAgentName} · ${user.name}`
        : user.name,
      senderRole: isCoordinatorReply ? 'support_coordinator' : user.role,
      text,
      createdAt: nowIso,
    });
    if (ticket.status === 'assigned_to_human') {
      ticket.status = 'in_progress';
    }
    ticket.updatedAt = nowIso;
    saveDatabase();
    res.status(201).json({ ticket });
  });

  app.patch('/api/support/tickets/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const ticket = db.supportTickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    if (ticket.userId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to update ticket status.' });
      return;
    }
    const nextStatus = sanitizeText(req.body?.status, 32) as SupportTicketStatus;
    if (!['assigned_to_human', 'in_progress', 'resolved'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid ticket status.' });
      return;
    }
    ticket.status = nextStatus;
    ticket.updatedAt = new Date().toISOString();
    saveDatabase();
    res.json({ ticket });
  });

  // Granular Consent Management
  app.get('/api/consents', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!user.consentPreferences) {
      user.consentPreferences = createDefaultConsents();
    }
    res.json({
      consentPreferences: user.consentPreferences,
      policyConsent: user.policyConsent || null,
    });
  });

  app.post('/api/consents', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const current = user.consentPreferences || createDefaultConsents();
    const keys: ConsentKey[] = [
      'clinicalTreatmentConsent',
      'telehealthConsent',
      'healthVaultEncryptionConsent',
      'gpsTrackingConsent',
      'smsDelayAlertsConsent',
    ];
    for (const k of keys) {
      if (typeof req.body?.[k] === 'boolean') {
        current[k] = req.body[k];
      }
    }
    const nowIso = new Date().toISOString();
    current.updatedAt = nowIso;
    user.consentPreferences = current;

    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: nowIso,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'CONSENT_UPDATED',
      targetId: user.id,
      outcome: 'allowed',
      detail: `Consent preferences updated (Treatment: ${current.clinicalTreatmentConsent}, Telehealth: ${current.telehealthConsent}, Vault: ${current.healthVaultEncryptionConsent}, GPS: ${current.gpsTrackingConsent}, Delay Alerts: ${current.smsDelayAlertsConsent}).`,
    });
    saveDatabase();
    res.json({ consentPreferences: current, user });
  });

  // Conduct & Language Verification
  app.get('/api/conduct/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.json({
      preferredLanguage: user.preferredLanguage || 'English',
      conductVerifiedAt: user.conductVerifiedAt || null,
      conductStrikes: user.conductStrikes ?? 0,
      supportedLanguages: SUPPORTED_LANGUAGES,
      staffConductDirectory: db.staff
        .filter((s) => s.verificationStatus === 'verified')
        .map((s) => ({
          id: s.id,
          name: s.name,
          roleTitle: s.roleTitle,
          languagesSpoken: s.languagesSpoken || ['English', 'Hindi'],
          conductVerified: s.conductVerified !== false,
          conductStrikes: s.conductStrikes ?? 0,
          rating: s.rating,
        })),
    });
  });

  app.post('/api/conduct/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const langInput = sanitizeText(req.body?.preferredLanguage, 32);
    const pledgeAck = Boolean(req.body?.conductPledgeAck);
    const sampleText = sanitizeText(req.body?.sampleText, 400);

    if (sampleText) {
      const check = screenConductLanguage(sampleText);
      if (!check.ok) {
        db.auditLogs.unshift({
          id: `aud-${crypto.randomUUID().slice(0, 8)}`,
          timestamp: new Date().toISOString(),
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'CONDUCT_FLAG_BLOCKED',
          targetId: user.id,
          outcome: 'denied',
          detail: `Conduct verification screener flagged phrase: ${check.reason}`,
        });
        saveDatabase();
        res.status(422).json({
          passed: false,
          error: check.reason,
          flaggedTerm: check.flaggedTerm,
        });
        return;
      }
    }

    if (langInput && (SUPPORTED_LANGUAGES as readonly string[]).includes(langInput)) {
      user.preferredLanguage = langInput;
    }
    if (pledgeAck) {
      user.conductVerifiedAt = new Date().toISOString();
    }
    saveDatabase();

    res.json({
      passed: true,
      preferredLanguage: user.preferredLanguage || 'English',
      conductVerifiedAt: user.conductVerifiedAt || null,
      conductStrikes: user.conductStrikes ?? 0,
      user,
    });
  });

  // Notifications
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const items = db.notifications.filter((n) => n.userId === user.id || user.role === 'admin');
    res.json({ notifications: items });
  });

  app.post('/api/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    for (const n of db.notifications) {
      if (n.userId === user.id || user.role === 'admin') {
        n.read = true;
      }
    }
    saveDatabase();
    res.json({ ok: true });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const item = db.notifications.find(
      (n) => n.id === req.params.id && (n.userId === user.id || user.role === 'admin'),
    );
    if (!item) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    item.read = true;
    saveDatabase();
    res.json({ notification: item });
  });

  app.delete('/api/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    db.notifications = db.notifications.filter((n) => {
      const canManage = n.userId === user.id || user.role === 'admin';
      return !(canManage && n.read);
    });
    saveDatabase();
    res.json({ ok: true });
  });

  // Web Push (VAPID) Lock-Screen & Background Notification Endpoints
  app.get('/api/push/vapid-public-key', (_req, res) => {
    const config = getPublicVapidConfig();
    res.json({
      publicKey: config.publicKey,
      configuredFromEnv: config.configuredFromEnv,
    });
  });

  app.get('/api/push/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const webDevices = db.pushSubscriptions
      .filter((s) => s.userId === user.id)
      .map((s) => ({
        id: s.id,
        channel: 'webpush' as const,
        deviceLabel: s.deviceLabel || 'Android / Browser Device',
        createdAt: s.createdAt,
        lastDeliveredAt: s.lastDeliveredAt,
      }));
    const fcmDevices = db.fcmTokens
      .filter((t) => t.userId === user.id)
      .map((t) => ({
        id: t.id,
        channel: 'fcm' as const,
        deviceLabel: t.deviceLabel || 'Android Native APK (FCM)',
        createdAt: t.createdAt,
        lastDeliveredAt: t.lastDeliveredAt,
      }));
    const devices = [...fcmDevices, ...webDevices];
    const fcmStatus = getFcmPushConfigStatus();
    res.json({
      subscribedDeviceCount: devices.length,
      webPushDeviceCount: webDevices.length,
      fcmDeviceCount: fcmDevices.length,
      fcmConfigured: fcmStatus.fcmConfigured,
      googleServicesJsonPresent: fcmStatus.googleServicesJsonPresent,
      devices,
    });
  });

  app.post('/api/push/subscribe', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const rawSub = req.body?.subscription ?? req.body;
    const endpoint = rawSub?.endpoint;
    const p256dh = typeof rawSub?.keys?.p256dh === 'string' ? rawSub.keys.p256dh.trim() : '';
    const auth = typeof rawSub?.keys?.auth === 'string' ? rawSub.keys.auth.trim() : '';
    const deviceLabel =
      sanitizeText(req.body?.deviceLabel, 80) ||
      sanitizeText(req.headers['user-agent'], 80) ||
      'Android / Browser Device';

    if (!isValidWebPushEndpoint(endpoint)) {
      res.status(400).json({ error: 'Valid HTTPS Web Push endpoint URL is required.' });
      return;
    }
    if (p256dh.length < 32 || p256dh.length > 256 || auth.length < 16 || auth.length > 128) {
      res.status(400).json({ error: 'Valid Web Push encryption keys (p256dh & auth) are required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const existing = db.pushSubscriptions.find(
      (s) => s.userId === user.id && s.endpoint === endpoint.trim(),
    );
    if (existing) {
      existing.keys = { p256dh, auth };
      existing.deviceLabel = deviceLabel;
    } else {
      const record: PushSubscriptionRecord = {
        id: `push-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        endpoint: endpoint.trim(),
        keys: { p256dh, auth },
        deviceLabel,
        createdAt: nowIso,
      };
      db.pushSubscriptions.unshift(record);
      const userDeviceIds = db.pushSubscriptions
        .filter((s) => s.userId === user.id)
        .map((s) => s.id);
      if (userDeviceIds.length > 10) {
        const dropSet = new Set(userDeviceIds.slice(10));
        db.pushSubscriptions = db.pushSubscriptions.filter((s) => !dropSet.has(s.id));
      }
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'BACKGROUND_PUSH_UPDATED',
      targetId: user.id,
      outcome: 'allowed',
      detail: `Registered device "${deviceLabel}" for background lock-screen alerts.`,
    });
    saveDatabase();

    const deviceCount = db.pushSubscriptions.filter((s) => s.userId === user.id).length;
    res.status(201).json({
      subscribed: true,
      deviceCount,
    });
  });

  app.delete('/api/push/subscribe', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const removeAll = req.body?.all === true;
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';

    if (removeAll || !endpoint) {
      db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.userId !== user.id);
    } else {
      db.pushSubscriptions = db.pushSubscriptions.filter(
        (s) => !(s.userId === user.id && s.endpoint === endpoint),
      );
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'BACKGROUND_PUSH_UPDATED',
      targetId: user.id,
      outcome: 'allowed',
      detail: 'Disabled background lock-screen alerts on device.',
    });
    saveDatabase();

    const webPushDeviceCount = db.pushSubscriptions.filter((s) => s.userId === user.id).length;
    const fcmDeviceCount = db.fcmTokens.filter((t) => t.userId === user.id).length;
    const deviceCount = webPushDeviceCount + fcmDeviceCount;
    res.json({
      subscribed: deviceCount > 0,
      deviceCount,
      webPushDeviceCount,
      fcmDeviceCount,
    });
  });

  // Native Capacitor Android Firebase Cloud Messaging (FCM) Device Token Registration
  app.post('/api/push/fcm/subscribe', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const deviceLabel =
      sanitizeText(req.body?.deviceLabel, 80) ||
      sanitizeText(req.headers['user-agent'], 80) ||
      'Android Native APK (FCM)';

    if (!rawToken || rawToken.length < 24 || rawToken.length > 4096 || /\s/.test(rawToken)) {
      res.status(400).json({ error: 'Valid Firebase Cloud Messaging registration token is required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    // Reassign token ownership if another account previously used the same physical Android device
    db.fcmTokens = db.fcmTokens.filter((t) => !(t.token === rawToken && t.userId !== user.id));

    const existing = db.fcmTokens.find(
      (t) => t.userId === user.id && t.token === rawToken,
    );
    if (existing) {
      existing.deviceLabel = deviceLabel;
      existing.updatedAt = nowIso;
    } else {
      const record: FcmDeviceTokenRecord = {
        id: `fcm-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        token: rawToken,
        platform: 'android',
        deviceLabel,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.fcmTokens.unshift(record);
      const userTokenIds = db.fcmTokens
        .filter((t) => t.userId === user.id)
        .map((t) => t.id);
      if (userTokenIds.length > 10) {
        const dropSet = new Set(userTokenIds.slice(10));
        db.fcmTokens = db.fcmTokens.filter((t) => !dropSet.has(t.id));
      }
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'BACKGROUND_PUSH_UPDATED',
      targetId: user.id,
      outcome: 'allowed',
      detail: `Registered Android FCM device token (${deviceLabel}) for native lock-screen alerts.`,
    });
    saveDatabase();

    const fcmDeviceCount = db.fcmTokens.filter((t) => t.userId === user.id).length;
    const webPushDeviceCount = db.pushSubscriptions.filter((s) => s.userId === user.id).length;
    const fcmStatus = getFcmPushConfigStatus();

    res.status(201).json({
      subscribed: true,
      platform: 'android',
      deviceCount: fcmDeviceCount + webPushDeviceCount,
      fcmDeviceCount,
      webPushDeviceCount,
      fcmConfigured: fcmStatus.fcmConfigured,
    });
  });

  app.delete('/api/push/fcm/subscribe', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const removeAll = req.body?.all === true;
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';

    if (removeAll || !token) {
      db.fcmTokens = db.fcmTokens.filter((t) => t.userId !== user.id);
    } else {
      db.fcmTokens = db.fcmTokens.filter(
        (t) => !(t.userId === user.id && t.token === token),
      );
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'BACKGROUND_PUSH_UPDATED',
      targetId: user.id,
      outcome: 'allowed',
      detail: 'Disabled native Android FCM lock-screen alerts on device.',
    });
    saveDatabase();

    const fcmDeviceCount = db.fcmTokens.filter((t) => t.userId === user.id).length;
    const webPushDeviceCount = db.pushSubscriptions.filter((s) => s.userId === user.id).length;
    const deviceCount = fcmDeviceCount + webPushDeviceCount;

    res.json({
      subscribed: deviceCount > 0,
      deviceCount,
      fcmDeviceCount,
      webPushDeviceCount,
    });
  });

  app.post('/api/push/test-lockscreen', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const kind =
      req.body?.kind === 'arrival'
        ? 'arrival'
        : req.body?.kind === 'chat'
          ? 'chat'
          : 'medication';

    const activeVisit = db.visits.find(
      (v) =>
        (v.patientId === user.id || v.staffId === user.staffId) &&
        v.status !== 'completed' &&
        v.status !== 'cancelled',
    );
    const activeMed = db.medications.find((m) => m.patientId === user.id && m.active);

    let title = 'Gentle Dose Reminder';
    let body = 'Time for your scheduled medicine dose. Open Medication Tracker to log intake.';
    let category: AppNotification['category'] = 'medication';
    let visitId: string | undefined;
    let staffId: string | undefined;
    let roomId: string | undefined;

    if (kind === 'medication') {
      title = activeMed
        ? `Dose Alarm: ${activeMed.medicineName}`
        : 'Dose Alarm: Azithromycin 500mg';
      body = activeMed
        ? `Scheduled ${activeMed.dosage} (${activeMed.mealTiming.replace('_', ' ')}). Tap to log intake on your lock screen.`
        : 'Scheduled 1 tablet (after food). Tap to mark dose taken in Medication Tracker.';
      category = 'medication';
    } else if (kind === 'arrival') {
      title = activeVisit
        ? `${activeVisit.staffName} Has Arrived!`
        : 'Dr. Meera Nair Has Arrived!';
      body = activeVisit
        ? `${activeVisit.staffName} arrived at your doorstep for ${activeVisit.serviceName}. Tap to verify ID QR.`
        : 'Your verified home-visit clinician is at the door. Tap to open Live Tracking.';
      category = 'tracking';
      visitId = activeVisit?.id;
      staffId = activeVisit?.staffId || 'staff-doc-1';
    } else {
      title = activeVisit
        ? `Message from ${activeVisit.staffName}`
        : 'Message from Dr. Meera Nair, MD';
      body = 'Hello — I am 4 minutes away with your vitals & starter medication kit.';
      category = 'chat';
      visitId = activeVisit?.id;
      staffId = activeVisit?.staffId || 'staff-doc-1';
      roomId = `${user.id}_${staffId}`;
    }

    const item: AppNotification = {
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      title,
      body,
      category,
      createdAt: new Date().toISOString(),
      read: false,
      visitId,
      staffId,
      roomId,
    };
    db.notifications.unshift(item);
    if (db.notifications.length > 100) {
      db.notifications.length = 100;
    }
    saveDatabase();

    broadcastEvent({ type: 'notification:reminder', payload: item }, [user.id]);
    const userSubs = db.pushSubscriptions.filter((s) => s.userId === user.id);
    const userFcm = db.fcmTokens.filter((t) => t.userId === user.id);
    const pushResult = await dispatchWebPushForNotification(item);
    const fcmStatus = getFcmPushConfigStatus();
    const remainingTotal =
      db.pushSubscriptions.filter((s) => s.userId === user.id).length +
      db.fcmTokens.filter((t) => t.userId === user.id).length;

    res.json({
      ok: true,
      notification: item,
      sentCount: pushResult.sentCount,
      failedCount: pushResult.failedCount,
      webPushSentCount: pushResult.webPushSentCount,
      fcmSentCount: pushResult.fcmSentCount,
      fcmConfigured: fcmStatus.fcmConfigured,
      deviceCount: remainingTotal,
      registeredOnStartCount: userSubs.length + userFcm.length,
    });
  });

  // Medication Tracker & Daily Dosage Push Reminders
  app.get('/api/medications', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    let visibleMeds: MedicationPlan[];
    let visibleLogs: MedicationIntakeLog[];

    if (user.role === 'admin') {
      visibleMeds = db.medications;
      visibleLogs = db.medicationLogs;
    } else if (user.role === 'staff') {
      const restrictedVault = isStaffRestrictedFrom(user, 'access_medical_vaults');
      const assignedIds = restrictedVault
        ? new Set<string>()
        : getStaffAuthorizedPatientIds(user.staffId);
      visibleMeds = db.medications.filter(
        (m) => m.patientId === user.id || assignedIds.has(m.patientId),
      );
      visibleLogs = db.medicationLogs.filter(
        (l) => l.patientId === user.id || assignedIds.has(l.patientId),
      );
    } else {
      visibleMeds = db.medications.filter((m) => m.patientId === user.id);
      visibleLogs = db.medicationLogs.filter((l) => l.patientId === user.id);
    }

    res.json({
      medications: visibleMeds,
      logs: visibleLogs,
    });
  });

  app.post('/api/medications', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const medicineName = sanitizeText(req.body?.medicineName, 120);
    const dosage = sanitizeText(req.body?.dosage, 80);
    const rawFreq = sanitizeText(req.body?.frequency, 24) as MedicationFrequency;
    const frequency: MedicationFrequency = (
      ['once_daily', 'twice_daily', 'thrice_daily', 'as_needed'] as const
    ).includes(rawFreq)
      ? rawFreq
      : 'once_daily';
    const rawMeal = sanitizeText(req.body?.mealTiming, 24) as MedicationMealTiming;
    const mealTiming: MedicationMealTiming = (
      ['before_food', 'after_food', 'with_food', 'anytime'] as const
    ).includes(rawMeal)
      ? rawMeal
      : 'after_food';

    if (!medicineName || !dosage) {
      res.status(400).json({ error: 'Medicine name and dosage strength are required.' });
      return;
    }

    const photoCheck = validateMedicationPhotoDataUrl(req.body?.packagingPhotoUrl);
    if (!photoCheck.ok) {
      res.status(photoCheck.status).json({ error: photoCheck.error });
      return;
    }

    let targetPatientId = user.id;
    let targetPatientName = user.name;
    let targetOwnerUser = user;
    if (user.role === 'staff' || user.role === 'admin') {
      const requestedPatientId = sanitizeText(req.body?.patientId, 64);
      if (requestedPatientId && requestedPatientId !== user.id) {
        if (user.role === 'staff') {
          const assignedIds = getStaffAuthorizedPatientIds(user.staffId);
          if (!assignedIds.has(requestedPatientId)) {
            res.status(403).json({ error: 'Not authorized to prescribe medication for this patient.' });
            return;
          }
        }
        const pat = db.users.find((u) => u.id === requestedPatientId);
        if (!pat) {
          res.status(404).json({ error: 'Patient account not found.' });
          return;
        }
        targetPatientId = pat.id;
        targetPatientName = pat.name;
        targetOwnerUser = pat;
      }
    }

    const medFamilyCheck = resolveOwnedFamilyMember(targetOwnerUser, req.body?.familyMemberId);
    if (!medFamilyCheck.ok) {
      res.status(medFamilyCheck.status).json({ error: medFamilyCheck.error });
      return;
    }
    const medFamily = medFamilyCheck.member;

    const rawTimes = Array.isArray(req.body?.reminderTimes)
      ? req.body.reminderTimes
          .map((t: unknown) => sanitizeText(t, 8))
          .filter((t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))
          .slice(0, 4)
      : [];
    const reminderTimes: string[] =
      rawTimes.length > 0
        ? Array.from(new Set<string>(rawTimes)).sort()
        : frequency === 'as_needed'
          ? []
          : ['09:00'];

    const pushEnabled = typeof req.body?.pushEnabled === 'boolean' ? req.body.pushEnabled : true;
    const prescribedBy =
      sanitizeText(req.body?.prescribedBy, 100) ||
      (user.role === 'staff' ? user.name : 'Self-Tracked / Care Plan');
    const instructions = sanitizeText(req.body?.instructions, 240);
    const nowIso = new Date().toISOString();

    const newMed: MedicationPlan = {
      id: `med-${crypto.randomInt(200, 9999)}`,
      patientId: targetPatientId,
      patientName: targetPatientName,
      familyMemberId: medFamily?.id,
      familyMemberName: medFamily?.name,
      familyRelationship: medFamily?.relationship,
      medicineName,
      dosage,
      frequency,
      mealTiming,
      reminderTimes,
      pushEnabled,
      prescribedBy,
      instructions: instructions || undefined,
      packagingPhotoUrl: photoCheck.value,
      packagingPhotoUpdatedAt: photoCheck.value ? nowIso : undefined,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.medications.unshift(newMed);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'MEDICATION_SCHEDULE_ADDED',
      targetId: newMed.id,
      outcome: 'allowed',
      detail: `Added daily medication ${newMed.medicineName} (${newMed.dosage}) with ${newMed.reminderTimes.join(', ') || 'PRN'} push reminder(s)${newMed.packagingPhotoUrl ? ' and packaging photo' : ''}.`,
    });
    saveDatabase();

    res.status(201).json({ medication: newMed });
  });

  app.patch('/api/medications/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const med = db.medications.find((m) => m.id === req.params.id);
    if (!med) {
      res.status(404).json({ error: 'Medication plan not found.' });
      return;
    }

    const isOwner = med.patientId === user.id;
    const isAssignedStaff =
      user.role === 'staff' && getStaffAuthorizedPatientIds(user.staffId).has(med.patientId);
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to modify this medication schedule.' });
      return;
    }

    const nowIso = new Date().toISOString();

    if ('packagingPhotoUrl' in (req.body || {})) {
      if (req.body.packagingPhotoUrl === null || req.body.packagingPhotoUrl === '') {
        med.packagingPhotoUrl = undefined;
        med.packagingPhotoUpdatedAt = undefined;
        appendAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'MEDICATION_PACKAGING_UPDATED',
          targetId: med.id,
          outcome: 'allowed',
          detail: `Removed packaging photo for ${med.medicineName}.`,
        });
      } else {
        const photoCheck = validateMedicationPhotoDataUrl(req.body.packagingPhotoUrl);
        if (!photoCheck.ok) {
          res.status(photoCheck.status).json({ error: photoCheck.error });
          return;
        }
        if (photoCheck.value) {
          med.packagingPhotoUrl = photoCheck.value;
          med.packagingPhotoUpdatedAt = nowIso;
          appendAuditLog({
            actorId: user.id,
            actorName: user.name,
            actorRole: user.role,
            action: 'MEDICATION_PACKAGING_UPDATED',
            targetId: med.id,
            outcome: 'allowed',
            detail: `Updated medication packaging photo for ${med.medicineName} (${med.dosage}).`,
          });
        }
      }
    }

    if (typeof req.body?.medicineName === 'string') {
      const nextName = sanitizeText(req.body.medicineName, 120);
      if (!nextName) {
        res.status(400).json({ error: 'Medicine name cannot be empty.' });
        return;
      }
      med.medicineName = nextName;
    }
    if (typeof req.body?.dosage === 'string') {
      const nextDosage = sanitizeText(req.body.dosage, 80);
      if (!nextDosage) {
        res.status(400).json({ error: 'Dosage cannot be empty.' });
        return;
      }
      med.dosage = nextDosage;
    }
    if (typeof req.body?.frequency === 'string') {
      const rawFreq = sanitizeText(req.body.frequency, 24) as MedicationFrequency;
      if (
        (['once_daily', 'twice_daily', 'thrice_daily', 'as_needed'] as const).includes(rawFreq)
      ) {
        med.frequency = rawFreq;
      }
    }
    if (typeof req.body?.mealTiming === 'string') {
      const rawMeal = sanitizeText(req.body.mealTiming, 24) as MedicationMealTiming;
      if ((['before_food', 'after_food', 'with_food', 'anytime'] as const).includes(rawMeal)) {
        med.mealTiming = rawMeal;
      }
    }
    if ('prescribedBy' in (req.body || {})) {
      med.prescribedBy = sanitizeText(req.body?.prescribedBy, 100) || undefined;
    }
    if ('instructions' in (req.body || {})) {
      med.instructions = sanitizeText(req.body?.instructions, 240) || undefined;
    }
    if (typeof req.body?.pushEnabled === 'boolean') {
      med.pushEnabled = req.body.pushEnabled;
    }
    if (typeof req.body?.active === 'boolean') {
      med.active = req.body.active;
    }
    if (Array.isArray(req.body?.reminderTimes)) {
      const cleaned = req.body.reminderTimes
        .map((t: unknown) => sanitizeText(t, 8))
        .filter((t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))
        .slice(0, 4);
      if (cleaned.length > 0) {
        med.reminderTimes = Array.from(new Set<string>(cleaned)).sort();
      } else if (med.frequency === 'as_needed') {
        med.reminderTimes = [];
      }
    }
    med.updatedAt = nowIso;
    saveDatabase();
    res.json({ medication: med });
  });

  app.delete('/api/medications/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const idx = db.medications.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Medication plan not found.' });
      return;
    }
    const med = db.medications[idx];
    const isOwner = med.patientId === user.id;
    const isAssignedStaff =
      user.role === 'staff' && getStaffAuthorizedPatientIds(user.staffId).has(med.patientId);
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to remove this medication schedule.' });
      return;
    }
    db.medications.splice(idx, 1);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'MEDICATION_SCHEDULE_REMOVED',
      targetId: med.id,
      outcome: 'allowed',
      detail: `Removed daily medication ${med.medicineName} (${med.dosage}).`,
    });
    saveDatabase();
    res.json({ ok: true, deletedId: med.id });
  });

  app.post('/api/medications/:id/intake', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const med = db.medications.find((m) => m.id === req.params.id);
    if (!med) {
      res.status(404).json({ error: 'Medication schedule not found.' });
      return;
    }

    const isOwner = med.patientId === user.id;
    const isAssignedStaff =
      user.role === 'staff' && getStaffAuthorizedPatientIds(user.staffId).has(med.patientId);
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to log intake for this medication.' });
      return;
    }

    const status: MedicationIntakeStatus = req.body?.status === 'skipped' ? 'skipped' : 'taken';
    const scheduledTime = sanitizeText(req.body?.scheduledTime, 8) || med.reminderTimes[0] || undefined;
    const note = sanitizeText(req.body?.note, 200) || undefined;
    const nowIso = new Date().toISOString();

    const logEntry: MedicationIntakeLog = {
      id: `mlog-${crypto.randomUUID().slice(0, 8)}`,
      medicationId: med.id,
      patientId: med.patientId,
      familyMemberId: med.familyMemberId,
      familyMemberName: med.familyMemberName,
      familyRelationship: med.familyRelationship,
      medicineName: med.medicineName,
      dosage: med.dosage,
      scheduledTime,
      status,
      takenAt: nowIso,
      note,
      loggedByName: user.name,
    };

    db.medicationLogs.unshift(logEntry);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'MEDICATION_INTAKE_LOGGED',
      targetId: med.id,
      outcome: 'allowed',
      detail: `Logged ${status} for ${med.medicineName} (${med.dosage})${scheduledTime ? ` at ${scheduledTime}` : ''}.`,
    });
    saveDatabase();

    res.status(201).json({ log: logEntry });
  });

  app.post('/api/medications/:id/test-push', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const med = db.medications.find((m) => m.id === req.params.id);
    if (!med) {
      res.status(404).json({ error: 'Medication plan not found.' });
      return;
    }
    const isOwner = med.patientId === user.id;
    const isAssignedStaff =
      user.role === 'staff' && getStaffAuthorizedPatientIds(user.staffId).has(med.patientId);
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to trigger dose reminder.' });
      return;
    }

    const mealLabel = med.mealTiming.replace('_', ' ');
    const notif = createNotification({
      userId: med.patientId,
      title: `Gentle Dose Reminder: ${med.medicineName}`,
      body: `Scheduled for ${med.dosage} (${mealLabel}). Log intake in Health Vault → Medication Tracker whenever convenient.`,
      category: 'medication',
    });

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'MEDICATION_PUSH_TRIGGERED',
      targetId: med.id,
      outcome: 'allowed',
      detail: `Push dosage notification sent for ${med.medicineName} (${med.dosage}).`,
    });
    saveDatabase();
    broadcastEvent({ type: 'notification:reminder', payload: notif }, [med.patientId]);
    res.json({ notification: notif, medication: med });
  });

  // Weekly Wellness Goals & Milestone Progress Tracking
  const VALID_GOAL_CATEGORIES: readonly WellnessGoalCategory[] = [
    'movement',
    'hydration',
    'sleep',
    'nutrition',
    'mindfulness',
    'vitals',
  ];
  const VALID_GOAL_STATUSES: readonly WellnessGoalStatus[] = [
    'not_started',
    'on_track',
    'at_risk',
    'completed',
  ];

  app.get('/api/wellness-goals', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    let visibleGoals: WellnessGoal[];
    if (user.role === 'admin') {
      visibleGoals = db.wellnessGoals;
    } else if (user.role === 'staff') {
      const assignedIds = getStaffAuthorizedPatientIds(user.staffId);
      visibleGoals = db.wellnessGoals.filter(
        (g) => g.patientId === user.id || assignedIds.has(g.patientId),
      );
    } else {
      visibleGoals = db.wellnessGoals.filter((g) => g.patientId === user.id);
    }
    res.json({ wellnessGoals: visibleGoals });
  });

  app.post('/api/wellness-goals', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const title = sanitizeText(req.body?.title, 120);
    if (!title || title.length < 3) {
      res.status(400).json({ error: 'Wellness goal milestone title must be at least 3 characters.' });
      return;
    }

    const rawCategory = sanitizeText(req.body?.category, 24) as WellnessGoalCategory;
    const category: WellnessGoalCategory = VALID_GOAL_CATEGORIES.includes(rawCategory)
      ? rawCategory
      : 'movement';

    const unitLabel = sanitizeText(req.body?.unitLabel, 24) || 'days';
    const weekLabel = sanitizeText(req.body?.weekLabel, 48) || 'This Week (Mon–Sun)';

    const parsedTarget = Number(req.body?.targetValue ?? 7);
    if (!Number.isFinite(parsedTarget) || parsedTarget < 1 || parsedTarget > 100_000) {
      res.status(400).json({ error: 'Weekly target value must be between 1 and 100,000.' });
      return;
    }
    const targetValue = Math.round(parsedTarget * 10) / 10;

    const rawCurrent = req.body?.currentValue !== undefined ? Number(req.body.currentValue) : 0;
    const currentValue = Number.isFinite(rawCurrent)
      ? Math.max(0, Math.min(targetValue * 2, Math.round(rawCurrent * 10) / 10))
      : 0;

    const rawStatus = sanitizeText(req.body?.status, 24) as WellnessGoalStatus;
    let status: WellnessGoalStatus = VALID_GOAL_STATUSES.includes(rawStatus)
      ? rawStatus
      : currentValue >= targetValue
        ? 'completed'
        : currentValue > 0
          ? 'on_track'
          : 'not_started';
    if (currentValue >= targetValue) {
      status = 'completed';
    }

    let targetPatientId = user.id;
    let targetPatientName = user.name;
    let targetOwnerUser = user;
    if (user.role === 'staff' || user.role === 'admin') {
      const requestedPatientId = sanitizeText(req.body?.patientId, 64);
      if (requestedPatientId && requestedPatientId !== user.id) {
        if (user.role === 'staff') {
          const assignedIds = getStaffAuthorizedPatientIds(user.staffId);
          if (!assignedIds.has(requestedPatientId)) {
            res.status(403).json({ error: 'Not authorized to set wellness goals for this patient.' });
            return;
          }
        }
        const pat = db.users.find((u) => u.id === requestedPatientId);
        if (!pat) {
          res.status(404).json({ error: 'Patient account not found.' });
          return;
        }
        targetPatientId = pat.id;
        targetPatientName = pat.name;
        targetOwnerUser = pat;
      }
    }

    const goalFamilyCheck = resolveOwnedFamilyMember(targetOwnerUser, req.body?.familyMemberId);
    if (!goalFamilyCheck.ok) {
      res.status(goalFamilyCheck.status).json({ error: goalFamilyCheck.error });
      return;
    }
    const goalFamily = goalFamilyCheck.member;

    const nowIso = new Date().toISOString();
    const initialLogs: WellnessGoalProgressLog[] =
      currentValue > 0
        ? [
            {
              id: `wlog-${crypto.randomUUID().slice(0, 8)}`,
              delta: currentValue,
              newValue: currentValue,
              statusAfter: status,
              note: 'Initial baseline logged',
              loggedAt: nowIso,
              loggedByName: user.name,
            },
          ]
        : [];

    const newGoal: WellnessGoal = {
      id: `wgoal-${crypto.randomUUID().slice(0, 8)}`,
      patientId: targetPatientId,
      patientName: targetPatientName,
      familyMemberId: goalFamily?.id,
      familyMemberName: goalFamily?.name,
      familyRelationship: goalFamily?.relationship,
      title,
      category,
      unitLabel,
      targetValue,
      currentValue,
      weekLabel,
      status,
      progressLogs: initialLogs,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.wellnessGoals.unshift(newGoal);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'WELLNESS_GOAL_CREATED',
      targetId: newGoal.id,
      outcome: 'allowed',
      detail: `Created weekly wellness milestone "${newGoal.title}" (${newGoal.targetValue} ${newGoal.unitLabel}).`,
    });
    saveDatabase();

    res.status(201).json({ goal: newGoal });
  });

  app.patch('/api/wellness-goals/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const goal = db.wellnessGoals.find((g) => g.id === req.params.id);
    if (!goal) {
      res.status(404).json({ error: 'Wellness goal not found.' });
      return;
    }

    const isOwner = goal.patientId === user.id;
    const isAssignedStaff =
      user.role === 'staff' && getStaffAuthorizedPatientIds(user.staffId).has(goal.patientId);
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAssignedStaff && !isAdmin) {
      res.status(403).json({ error: 'Not authorized to update this wellness goal.' });
      return;
    }

    const prevValue = goal.currentValue;
    const prevStatus = goal.status;
    let nextValue = prevValue;

    if (req.body?.resetWeek === true) {
      nextValue = 0;
    } else if (req.body?.incrementBy !== undefined) {
      const inc = Number(req.body.incrementBy);
      if (!Number.isFinite(inc) || Math.abs(inc) > goal.targetValue * 2) {
        res.status(400).json({ error: 'Invalid progress increment value.' });
        return;
      }
      nextValue = Math.max(0, Math.min(goal.targetValue * 2, Math.round((prevValue + inc) * 10) / 10));
    } else if (req.body?.currentValue !== undefined) {
      const setVal = Number(req.body.currentValue);
      if (!Number.isFinite(setVal) || setVal < 0 || setVal > goal.targetValue * 2) {
        res.status(400).json({ error: 'Progress value is outside valid range.' });
        return;
      }
      nextValue = Math.round(setVal * 10) / 10;
    }

    if (typeof req.body?.title === 'string') {
      const cleanTitle = sanitizeText(req.body.title, 120);
      if (cleanTitle.length >= 3) {
        goal.title = cleanTitle;
      }
    }
    if (req.body?.targetValue !== undefined) {
      const nextTarget = Number(req.body.targetValue);
      if (Number.isFinite(nextTarget) && nextTarget >= 1 && nextTarget <= 100_000) {
        goal.targetValue = Math.round(nextTarget * 10) / 10;
      }
    }
    if (typeof req.body?.unitLabel === 'string') {
      const cleanUnit = sanitizeText(req.body.unitLabel, 24);
      if (cleanUnit) goal.unitLabel = cleanUnit;
    }

    const rawStatus = sanitizeText(req.body?.status, 24) as WellnessGoalStatus;
    let nextStatus: WellnessGoalStatus = goal.status;
    if (req.body?.resetWeek === true) {
      nextStatus = 'not_started';
    } else if (VALID_GOAL_STATUSES.includes(rawStatus)) {
      nextStatus = rawStatus;
    } else if (nextValue >= goal.targetValue) {
      nextStatus = 'completed';
    } else if (nextValue <= 0) {
      nextStatus = 'not_started';
    } else if (goal.status === 'not_started' || goal.status === 'completed') {
      nextStatus = 'on_track';
    }

    const note = sanitizeText(req.body?.note, 180) || undefined;
    const nowIso = new Date().toISOString();
    const delta = Math.round((nextValue - prevValue) * 10) / 10;

    goal.currentValue = nextValue;
    goal.status = nextStatus;
    goal.updatedAt = nowIso;

    if (delta !== 0 || nextStatus !== prevStatus || Boolean(note) || req.body?.resetWeek === true) {
      const logEntry: WellnessGoalProgressLog = {
        id: `wlog-${crypto.randomUUID().slice(0, 8)}`,
        delta,
        newValue: nextValue,
        statusAfter: nextStatus,
        note:
          note ||
          (req.body?.resetWeek === true
            ? 'Weekly milestone reset for new week'
            : nextStatus !== prevStatus && delta === 0
              ? `Status updated to ${nextStatus.replace('_', ' ')}`
              : undefined),
        loggedAt: nowIso,
        loggedByName: user.name,
      };
      goal.progressLogs = [logEntry, ...(goal.progressLogs || [])].slice(0, 20);
    }

    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: delta !== 0 ? 'WELLNESS_GOAL_PROGRESS_LOGGED' : 'WELLNESS_GOAL_UPDATED',
      targetId: goal.id,
      outcome: 'allowed',
      detail: `Updated "${goal.title}" to ${goal.currentValue}/${goal.targetValue} ${goal.unitLabel} (${goal.status}).`,
    });
    saveDatabase();

    res.json({ goal });
  });

  app.delete('/api/wellness-goals/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const idx = db.wellnessGoals.findIndex((g) => g.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Wellness goal not found.' });
      return;
    }
    const goal = db.wellnessGoals[idx];
    if (goal.patientId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to remove this wellness goal.' });
      return;
    }

    db.wellnessGoals.splice(idx, 1);
    appendAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'WELLNESS_GOAL_DELETED',
      targetId: goal.id,
      outcome: 'allowed',
      detail: `Removed weekly wellness goal "${goal.title}".`,
    });
    saveDatabase();

    res.json({ deleted: true, id: goal.id });
  });

  const medReminderTimer = enableSchedulers
    ? setInterval(() => {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const currentHm = `${hh}:${mm}`;
        const todayKey = now.toISOString().slice(0, 10);
        const slotKey = `${todayKey}|${currentHm}`;
        let changed = false;

        for (const med of db.medications) {
          if (!med.active || !med.pushEnabled) continue;
          if (!med.reminderTimes.includes(currentHm)) continue;
          if (med.lastNotifiedSlotKey === slotKey) continue;

          med.lastNotifiedSlotKey = slotKey;
          const mealLabel = med.mealTiming.replace('_', ' ');
          const notif = createNotification({
            userId: med.patientId,
            title: `Medicine Reminder (${currentHm}): ${med.medicineName}`,
            body: `Scheduled ${med.dosage} (${mealLabel}). Log intake in Health Vault so your doctor can review your routine.`,
            category: 'medication',
          });
          broadcastEvent({ type: 'notification:reminder', payload: notif }, [med.patientId]);
          changed = true;
        }

        if (changed) {
          saveDatabase();
        }
      }, 30_000)
    : null;

  return medReminderTimer;
}
