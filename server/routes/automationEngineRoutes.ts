import crypto from 'node:crypto';
import type express from 'express';

import type {
  AdminPermissionKey,
  UserProfile,
} from '../../src/types/grow-life.ts';
import type {
  AutomationEngineOverview,
  AutomationModuleId,
  AutomationModuleRunSummary,
  AutomationModuleStatus,
  AutomationPolicyConfig,
  AutomationQueuePreviewItem,
  AutomationRunLogEntry,
} from '../../src/types/automationEngine.ts';
import { isStaffRestrictedFrom } from '../../src/utils/adminPermissions.ts';
import {
  appendAuditLog,
  createNotification,
  requireAuth,
  sanitizeText,
  type AuthenticatedRequest,
  type BroadcastFn,
} from '../shared.ts';
import { db, getActiveAutomationPolicy, saveDatabase } from '../store.ts';
import { applyAutoBackupAssignment } from './autoBackupEngine.ts';

const ALL_MODULES: AutomationModuleId[] = [
  'bookingManagement',
  'notifications',
  'membershipVerification',
  'reminders',
  'complaintEscalation',
];

const ALLOWED_MODULES = new Set<AutomationModuleId>(ALL_MODULES);

function hasRecentNotification(
  userId: string,
  titleFragment: string,
  cooldownMinutes: number,
  nowMs: number,
  visitId?: string,
): boolean {
  const cutoffMs = nowMs - cooldownMinutes * 60_000;
  const needle = titleFragment.toLowerCase();
  return db.notifications.some((n) => {
    if (n.userId !== userId) return false;
    if (visitId && n.visitId && n.visitId !== visitId) return false;
    const ts = Date.parse(n.createdAt || '');
    if (!Number.isFinite(ts) || ts < cutoffMs) return false;
    return n.title.toLowerCase().includes(needle);
  });
}

function getAdminUserIds(): string[] {
  return db.users.filter((u) => u.role === 'admin').map((u) => u.id);
}

function findStalledBookings(policy: AutomationPolicyConfig, nowMs: number) {
  return db.visits.filter((v) => {
    if (v.status === 'completed' || v.status === 'cancelled') return false;
    const delayMins = Number(v.delayMinutes ?? 0);
    const isDelayed =
      v.fulfillmentStatus === 'delayed' || delayMins >= policy.bookingManagement.delayFlagMinutes;
    const isPendingAccept =
      v.status === 'scheduled' && (!v.dispatchDecision || v.dispatchDecision === 'pending');
    const createdMs = Date.parse(v.createdAt || v.scheduledAt || '');
    const ageMins = Number.isFinite(createdMs) ? (nowMs - createdMs) / 60_000 : 0;
    const pendingTooLong =
      isPendingAccept && ageMins >= policy.bookingManagement.pendingAcceptAlertMinutes;
    return isDelayed || pendingTooLong;
  });
}

function findNotificationTargets(policy: AutomationPolicyConfig, nowMs: number) {
  const items: Array<{
    userId: string;
    name: string;
    role: 'patient' | 'provider';
    balance: number;
    kind: 'low_wallet';
  }> = [];
  const minBal = policy.notifications.minWalletInr;
  const cooldown = policy.notifications.cooldownMinutes;

  if (policy.notifications.notifyLowWalletUsers) {
    for (const u of db.users) {
      if (u.role !== 'patient') continue;
      const bal = Number(u.walletBalanceInr ?? 0);
      if (bal >= minBal) continue;
      if (hasRecentNotification(u.id, 'wallet top-up', cooldown, nowMs)) continue;
      items.push({
        userId: u.id,
        name: u.name,
        role: 'patient',
        balance: bal,
        kind: 'low_wallet',
      });
    }
  }

  if (policy.notifications.notifyLowWalletProviders) {
    for (const s of db.staff) {
      if (s.verificationStatus !== 'verified') continue;
      const bal = Number(s.walletBalanceInr ?? 200);
      if (bal >= minBal) continue;
      const staffUser = db.users.find((u) => u.staffId === s.id);
      if (!staffUser) continue;
      if (hasRecentNotification(staffUser.id, 'wallet top-up', cooldown, nowMs)) continue;
      items.push({
        userId: staffUser.id,
        name: s.name,
        role: 'provider',
        balance: bal,
        kind: 'low_wallet',
      });
    }
  }

  return items;
}

function findMembershipIssues(policy: AutomationPolicyConfig, nowMs: number) {
  const soonMs = nowMs + policy.membershipVerification.notifyExpiringSoonDays * 86_400_000;
  const expired: UserProfile[] = [];
  const expiringSoon: UserProfile[] = [];
  const inactiveWithBookings: UserProfile[] = [];

  for (const u of db.users) {
    if (u.role !== 'patient') continue;
    const sub = u.subscription;
    if (sub?.status === 'active' && sub.renewsAt) {
      const renewsMs = Date.parse(sub.renewsAt);
      if (Number.isFinite(renewsMs)) {
        if (renewsMs < nowMs) {
          expired.push(u);
        } else if (renewsMs <= soonMs) {
          expiringSoon.push(u);
        }
      }
    } else if (policy.membershipVerification.flagInactiveWithActiveBookings) {
      const hasActiveVisit = db.visits.some(
        (v) =>
          v.patientId === u.id &&
          (v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress'),
      );
      if (hasActiveVisit) {
        inactiveWithBookings.push(u);
      }
    }
  }

  return { expired, expiringSoon, inactiveWithBookings };
}

function findDueReminders(policy: AutomationPolicyConfig, nowMs: number) {
  const leadMs = policy.reminders.visitLeadHours * 3_600_000;
  const cooldown = policy.reminders.cooldownMinutes;

  const visitReminders = db.visits.filter((v) => {
    if (v.status !== 'scheduled') return false;
    const schedMs = Date.parse(v.scheduledAt || '');
    if (Number.isFinite(schedMs) && schedMs - nowMs > leadMs) return false;
    return !hasRecentNotification(v.patientId, 'upcoming visit reminder', cooldown, nowMs, v.id);
  });

  const medReminders = policy.reminders.includeMedicationReminders
    ? db.medications.filter((m) => {
        if (!m.active || !m.pushEnabled) return false;
        const todayKey = new Date(nowMs).toISOString().slice(0, 10);
        if (m.lastNotifiedSlotKey && m.lastNotifiedSlotKey.startsWith(todayKey)) return false;
        return !hasRecentNotification(m.patientId, `medication reminder: ${m.medicineName}`, cooldown, nowMs);
      })
    : [];

  return { visitReminders, medReminders };
}

function findEscalationTickets(policy: AutomationPolicyConfig, nowMs: number) {
  return db.supportTickets.filter((t) => {
    if (t.status === 'resolved') return false;
    const alreadyEscalated = t.messages.some((m) => m.text.includes('[Auto-Escalated]'));
    if (alreadyEscalated) return false;
    if (policy.complaintEscalation.autoEscalateCallbacks && t.callbackRequested) {
      return true;
    }
    if (t.status !== 'assigned_to_human') return false;
    const createdMs = Date.parse(t.createdAt || '');
    const ageMins = Number.isFinite(createdMs) ? (nowMs - createdMs) / 60_000 : 0;
    return ageMins >= policy.complaintEscalation.escalateAfterMinutes;
  });
}

function buildAutomationOverview(): AutomationEngineOverview {
  const nowMs = Date.now();
  const policy = getActiveAutomationPolicy();

  const stalledBookings = findStalledBookings(policy, nowMs);
  const notifTargets = findNotificationTargets(policy, nowMs);
  const membershipIssues = findMembershipIssues(policy, nowMs);
  const reminders = findDueReminders(policy, nowMs);
  const escalations = findEscalationTickets(policy, nowMs);

  const membershipTotal =
    membershipIssues.expired.length +
    membershipIssues.expiringSoon.length +
    membershipIssues.inactiveWithBookings.length;
  const remindersTotal = reminders.visitReminders.length + reminders.medReminders.length;

  const bookingItems: AutomationQueuePreviewItem[] = stalledBookings.slice(0, 5).map((v) => ({
    id: `bk-${v.id}`,
    title: `${v.serviceName} · ${v.patientName}`,
    detail:
      (v.delayMinutes ?? 0) >= policy.bookingManagement.delayFlagMinutes
        ? `Delayed ${v.delayMinutes}m (${v.staffName})`
        : `Pending accept (${v.staffName})`,
    severity: v.serviceId === 'ambulance-service' ? 'critical' : 'warning',
    targetId: v.id,
  }));

  const notifItems: AutomationQueuePreviewItem[] = notifTargets.slice(0, 5).map((t) => ({
    id: `nt-${t.userId}`,
    title: `${t.name} (${t.role === 'provider' ? 'Provider' : 'Patient'})`,
    detail: `Wallet ₹${t.balance} below ₹${policy.notifications.minWalletInr} minimum`,
    severity: t.role === 'provider' ? 'warning' : 'info',
    targetId: t.userId,
  }));

  const membershipItems: AutomationQueuePreviewItem[] = [
    ...membershipIssues.expired.map((u) => ({
      id: `mb-exp-${u.id}`,
      title: `${u.name} — Expired Care Pass`,
      detail: `Renew date ${u.subscription.renewsAt?.slice(0, 10) || 'past due'}`,
      severity: 'critical' as const,
      targetId: u.id,
    })),
    ...membershipIssues.expiringSoon.map((u) => ({
      id: `mb-soon-${u.id}`,
      title: `${u.name} — Renewing Soon`,
      detail: `Care Pass renews ${u.subscription.renewsAt?.slice(0, 10) || 'soon'}`,
      severity: 'info' as const,
      targetId: u.id,
    })),
    ...membershipIssues.inactiveWithBookings.map((u) => ({
      id: `mb-inact-${u.id}`,
      title: `${u.name} — Inactive Pass w/ Active Visit`,
      detail: 'Active booking detected while Care Pass status is inactive',
      severity: 'warning' as const,
      targetId: u.id,
    })),
  ].slice(0, 5);

  const reminderItems: AutomationQueuePreviewItem[] = [
    ...reminders.visitReminders.map((v) => ({
      id: `rm-v-${v.id}`,
      title: `Visit Reminder · ${v.patientName}`,
      detail: `${v.serviceName} with ${v.staffName}`,
      severity: 'info' as const,
      targetId: v.id,
    })),
    ...reminders.medReminders.map((m) => ({
      id: `rm-m-${m.id}`,
      title: `Medication · ${m.patientName}`,
      detail: `${m.medicineName} (${m.dosage})`,
      severity: 'info' as const,
      targetId: m.id,
    })),
  ].slice(0, 5);

  const escalationItems: AutomationQueuePreviewItem[] = escalations.slice(0, 5).map((t) => ({
    id: `esc-${t.id}`,
    title: `${t.subject} (${t.userName})`,
    detail: t.callbackRequested
      ? 'Urgent callback requested — ready for escalation lead'
      : `Unresolved past ${policy.complaintEscalation.escalateAfterMinutes}m SLA`,
    severity: t.callbackRequested ? 'critical' : 'warning',
    targetId: t.id,
  }));

  const modules: AutomationModuleStatus[] = [
    {
      id: 'bookingManagement',
      label: 'Booking Management',
      description:
        'Flags unaccepted or delayed bookings, alerts dispatch, and optionally triggers strict qualification-matched auto-backup.',
      enabled: policy.bookingManagement.enabled,
      eligibleCount: stalledBookings.length,
      statusLabel:
        stalledBookings.length === 0 ? 'All bookings on track' : `${stalledBookings.length} stalled`,
      items: bookingItems,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      description:
        'Dispatches cooldown-guarded alerts for low ₹5 wallet balances and stalled dispatch updates without spamming users.',
      enabled: policy.notifications.enabled,
      eligibleCount: notifTargets.length,
      statusLabel: notifTargets.length === 0 ? 'Queue clear' : `${notifTargets.length} alert(s) ready`,
      items: notifItems,
    },
    {
      id: 'membershipVerification',
      label: 'Membership Verification',
      description:
        'Audits ₹49/mo Care Pass renewals, marks past-due passes inactive, reminds renewing members, and flags active visits on inactive passes.',
      enabled: policy.membershipVerification.enabled,
      eligibleCount: membershipTotal,
      statusLabel: membershipTotal === 0 ? 'All passes verified' : `${membershipTotal} pass check(s)`,
      items: membershipItems,
    },
    {
      id: 'reminders',
      label: 'Reminders',
      description:
        'Sends deduplicated reminders for upcoming scheduled visits and active daily medication plans.',
      enabled: policy.reminders.enabled,
      eligibleCount: remindersTotal,
      statusLabel: remindersTotal === 0 ? 'No reminders due' : `${remindersTotal} due now`,
      items: reminderItems,
    },
    {
      id: 'complaintEscalation',
      label: 'Complaint Escalation',
      description:
        'Auto-escalates aged open tickets and urgent callback requests to the Escalation Lead with audit logs and user confirmation.',
      enabled: policy.complaintEscalation.enabled,
      eligibleCount: escalations.length,
      statusLabel:
        escalations.length === 0 ? 'SLA healthy' : `${escalations.length} to escalate`,
      items: escalationItems,
    },
  ];

  const recentRuns = (db.automationRuns || []).slice(0, 20);
  const enabledModulesCount = modules.filter((m) => m.enabled).length;
  const totalEligibleActions = modules.reduce((sum, m) => sum + (m.enabled ? m.eligibleCount : 0), 0);

  return {
    generatedAt: new Date(nowMs).toISOString(),
    policy,
    summary: {
      totalEligibleActions,
      enabledModulesCount,
      bookingActionsDue: stalledBookings.length,
      notificationsDue: notifTargets.length,
      membershipIssuesDue: membershipTotal,
      remindersDue: remindersTotal,
      escalationsDue: escalations.length,
      totalRunsRecorded: (db.automationRuns || []).length,
    },
    modules,
    recentRuns,
  };
}

function executeAutomationRun(params: {
  actor: UserProfile;
  modulesRequested: AutomationModuleId[];
  dryRun: boolean;
  broadcastEvent?: BroadcastFn;
}): AutomationRunLogEntry {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const policy = getActiveAutomationPolicy();
  const requestedSet = new Set(params.modulesRequested);
  const results: AutomationModuleRunSummary[] = [];
  const adminIds = getAdminUserIds();

  // 1. Booking Management
  if (requestedSet.has('bookingManagement')) {
    const stalled = findStalledBookings(policy, nowMs);
    const notes: string[] = [];
    let actions = 0;
    let skipped = 0;

    if (!policy.bookingManagement.enabled) {
      results.push({
        moduleId: 'bookingManagement',
        executed: false,
        actionsTaken: 0,
        skippedCount: stalled.length,
        notes: ['Module disabled in policy.'],
      });
    } else if (params.dryRun) {
      results.push({
        moduleId: 'bookingManagement',
        executed: false,
        actionsTaken: stalled.length,
        skippedCount: 0,
        notes: [`Preview: ${stalled.length} stalled/delayed booking(s) detected.`],
      });
    } else {
      for (const visit of stalled) {
        if (policy.bookingManagement.triggerStrictAutoBackup && !visit.backupStaffId) {
          const backupRes = applyAutoBackupAssignment({
            visitId: visit.id,
            actor: params.actor,
            reason: 'Automation engine strict qualification backup',
            broadcastEvent: params.broadcastEvent,
          });
          if (backupRes.ok) {
            actions += 1;
            notes.push(`Auto-backed up ${visit.serviceName} (${visit.patientName}) to ${backupRes.backupStaff.name}.`);
            continue;
          }
          notes.push(`No same-stream backup for ${visit.serviceName}: alerted dispatch.`);
        }
        if (
          hasRecentNotification(
            visit.patientId,
            'booking status check',
            policy.notifications.cooldownMinutes,
            nowMs,
            visit.id,
          )
        ) {
          skipped += 1;
          continue;
        }
        const patNotif = createNotification({
          userId: visit.patientId,
          title: `Booking Status Check: ${visit.serviceName}`,
          body: `Our dispatch desk is actively following up with ${visit.staffName} so your visit stays on schedule.`,
          category: 'tracking',
          visitId: visit.id,
        });
        params.broadcastEvent?.({ type: 'notification:reminder', payload: patNotif }, [
          visit.patientId,
        ]);
        actions += 1;
      }
      results.push({
        moduleId: 'bookingManagement',
        executed: true,
        actionsTaken: actions,
        skippedCount: skipped,
        notes: notes.slice(0, 6),
      });
    }
  }

  // 2. Notifications
  if (requestedSet.has('notifications')) {
    const targets = findNotificationTargets(policy, nowMs);
    if (!policy.notifications.enabled) {
      results.push({
        moduleId: 'notifications',
        executed: false,
        actionsTaken: 0,
        skippedCount: targets.length,
        notes: ['Module disabled in policy.'],
      });
    } else if (params.dryRun) {
      results.push({
        moduleId: 'notifications',
        executed: false,
        actionsTaken: targets.length,
        skippedCount: 0,
        notes: [`Preview: ${targets.length} low-wallet alert(s) ready.`],
      });
    } else {
      let actions = 0;
      for (const target of targets) {
        const notif = createNotification({
          userId: target.userId,
          title: 'Wallet Top-Up Reminder',
          body: `Your wallet balance (₹${target.balance}) is below the ₹${policy.notifications.minWalletInr} platform fee minimum. Please recharge to avoid interruption.`,
          category: 'payment',
        });
        params.broadcastEvent?.({ type: 'notification:reminder', payload: notif }, [
          target.userId,
        ]);
        actions += 1;
      }
      results.push({
        moduleId: 'notifications',
        executed: true,
        actionsTaken: actions,
        skippedCount: 0,
        notes: actions > 0 ? [`Sent ${actions} cooldown-guarded wallet alert(s).`] : ['No alerts due.'],
      });
    }
  }

  // 3. Membership Verification
  if (requestedSet.has('membershipVerification')) {
    const { expired, expiringSoon, inactiveWithBookings } = findMembershipIssues(policy, nowMs);
    const total = expired.length + expiringSoon.length + inactiveWithBookings.length;

    if (!policy.membershipVerification.enabled) {
      results.push({
        moduleId: 'membershipVerification',
        executed: false,
        actionsTaken: 0,
        skippedCount: total,
        notes: ['Module disabled in policy.'],
      });
    } else if (params.dryRun) {
      results.push({
        moduleId: 'membershipVerification',
        executed: false,
        actionsTaken: total,
        skippedCount: 0,
        notes: [
          `Preview: ${expired.length} expired, ${expiringSoon.length} expiring soon, ${inactiveWithBookings.length} inactive w/ active booking.`,
        ],
      });
    } else {
      let actions = 0;
      let skipped = 0;
      const notes: string[] = [];

      for (const u of expired) {
        if (policy.membershipVerification.autoExpirePastDue) {
          u.subscription.status = 'inactive';
        }
        const notif = createNotification({
          userId: u.id,
          title: 'Care Pass Renewal Required',
          body: 'Your ₹49/mo Care Pass has expired. Renew from your Wallet to keep priority doorstep bookings active.',
          category: 'payment',
        });
        params.broadcastEvent?.({ type: 'notification:reminder', payload: notif }, [u.id]);
        actions += 1;
        notes.push(`Expired pass processed for ${u.name}.`);
      }

      for (const u of expiringSoon) {
        if (hasRecentNotification(u.id, 'care pass renews soon', 720, nowMs)) {
          skipped += 1;
          continue;
        }
        const notif = createNotification({
          userId: u.id,
          title: 'Care Pass Renews Soon',
          body: `Your ₹49/mo Care Pass is scheduled to renew on ${u.subscription.renewsAt?.slice(0, 10) || 'shortly'}.`,
          category: 'reminder',
        });
        params.broadcastEvent?.({ type: 'notification:reminder', payload: notif }, [u.id]);
        actions += 1;
      }

      for (const u of inactiveWithBookings) {
        if (adminIds.length > 0 && !hasRecentNotification(adminIds[0], 'membership mismatch', 180, nowMs)) {
          const alert = createNotification({
            userId: adminIds[0],
            title: `Membership Mismatch: ${u.name}`,
            body: `${u.name} has an active booking while Care Pass status is inactive.`,
            category: 'verification',
          });
          params.broadcastEvent?.({ type: 'notification:reminder', payload: alert }, [adminIds[0]]);
        }
        actions += 1;
        notes.push(`Flagged inactive Care Pass w/ active visit: ${u.name}.`);
      }

      results.push({
        moduleId: 'membershipVerification',
        executed: true,
        actionsTaken: actions,
        skippedCount: skipped,
        notes: notes.length > 0 ? notes.slice(0, 6) : ['All Care Passes verified cleanly.'],
      });
    }
  }

  // 4. Reminders
  if (requestedSet.has('reminders')) {
    const { visitReminders, medReminders } = findDueReminders(policy, nowMs);
    const total = visitReminders.length + medReminders.length;

    if (!policy.reminders.enabled) {
      results.push({
        moduleId: 'reminders',
        executed: false,
        actionsTaken: 0,
        skippedCount: total,
        notes: ['Module disabled in policy.'],
      });
    } else if (params.dryRun) {
      results.push({
        moduleId: 'reminders',
        executed: false,
        actionsTaken: total,
        skippedCount: 0,
        notes: [
          `Preview: ${visitReminders.length} visit reminder(s), ${medReminders.length} medication reminder(s).`,
        ],
      });
    } else {
      let actions = 0;
      const todayKey = new Date(nowMs).toISOString().slice(0, 10);

      for (const visit of visitReminders) {
        const notif = createNotification({
          userId: visit.patientId,
          title: `Upcoming Visit Reminder: ${visit.serviceName}`,
          body: `Your booking with ${visit.staffName} is scheduled${visit.selectedSlotLabel ? ` for ${visit.selectedSlotLabel}` : ''}. Please keep your app notifications enabled.`,
          category: 'reminder',
          visitId: visit.id,
        });
        params.broadcastEvent?.({ type: 'notification:reminder', payload: notif }, [
          visit.patientId,
        ]);
        actions += 1;
      }

      for (const med of medReminders) {
        const notif = createNotification({
          userId: med.patientId,
          title: `Medication Reminder: ${med.medicineName}`,
          body: `Time for your ${med.dosage} dose (${med.mealTiming.replace(/_/g, ' ')}). Log intake inside Medication Tracker.`,
          category: 'medication',
        });
        med.lastNotifiedSlotKey = `${todayKey}-auto`;
        params.broadcastEvent?.({ type: 'notification:reminder', payload: notif }, [
          med.patientId,
        ]);
        actions += 1;
      }

      results.push({
        moduleId: 'reminders',
        executed: true,
        actionsTaken: actions,
        skippedCount: 0,
        notes: [
          `Dispatched ${visitReminders.length} visit and ${medReminders.length} medication reminder(s).`,
        ],
      });
    }
  }

  // 5. Complaint Escalation
  if (requestedSet.has('complaintEscalation')) {
    const tickets = findEscalationTickets(policy, nowMs);
    if (!policy.complaintEscalation.enabled) {
      results.push({
        moduleId: 'complaintEscalation',
        executed: false,
        actionsTaken: 0,
        skippedCount: tickets.length,
        notes: ['Module disabled in policy.'],
      });
    } else if (params.dryRun) {
      results.push({
        moduleId: 'complaintEscalation',
        executed: false,
        actionsTaken: tickets.length,
        skippedCount: 0,
        notes: [`Preview: ${tickets.length} complaint(s) eligible for escalation.`],
      });
    } else {
      let actions = 0;
      const notes: string[] = [];

      for (const ticket of tickets) {
        ticket.status = 'in_progress';
        ticket.assignedHumanAgentName = policy.complaintEscalation.escalationLeadName;
        ticket.assignedHumanAgentRole = 'Senior Escalation Lead';
        ticket.updatedAt = nowIso;
        ticket.messages.push({
          id: `msg-${crypto.randomUUID().slice(0, 8)}`,
          senderId: params.actor.id,
          senderName: policy.complaintEscalation.escalationLeadName,
          senderRole: 'support_coordinator',
          text: `[Auto-Escalated] Ticket prioritized by Automation Engine${ticket.callbackRequested ? ' (urgent callback requested)' : ` (exceeded ${policy.complaintEscalation.escalateAfterMinutes}m SLA)`}. A senior coordinator is actively handling this complaint.`,
          createdAt: nowIso,
        });

        const userNotif = createNotification({
          userId: ticket.userId,
          title: `Complaint Escalated: ${ticket.subject}`,
          body: `Assigned to ${policy.complaintEscalation.escalationLeadName} for priority resolution.`,
          category: 'support',
          visitId: ticket.visitId,
        });
        params.broadcastEvent?.({ type: 'notification:reminder', payload: userNotif }, [
          ticket.userId,
        ]);

        appendAuditLog({
          actorId: params.actor.id,
          actorName: params.actor.name,
          actorRole: params.actor.role,
          action: 'HUMAN_SUPPORT_ESCALATION',
          targetId: ticket.id,
          outcome: 'allowed',
          detail: `Auto-escalated ticket "${ticket.subject}" for ${ticket.userName} to ${policy.complaintEscalation.escalationLeadName}.`,
        });

        actions += 1;
        notes.push(`Escalated ticket ${ticket.id} (${ticket.userName}).`);
      }

      results.push({
        moduleId: 'complaintEscalation',
        executed: true,
        actionsTaken: actions,
        skippedCount: 0,
        notes: notes.length > 0 ? notes.slice(0, 6) : ['No complaints breached escalation SLA.'],
      });
    }
  }

  const totalActionsTaken = results.reduce((sum, r) => sum + r.actionsTaken, 0);
  const entry: AutomationRunLogEntry = {
    id: `auto-${crypto.randomUUID().slice(0, 8)}`,
    ranAt: nowIso,
    actorId: params.actor.id,
    actorName: params.actor.name,
    dryRun: params.dryRun,
    modulesRequested: params.modulesRequested,
    totalActionsTaken,
    results,
  };

  if (!params.dryRun) {
    db.automationRuns = [entry, ...(db.automationRuns || [])].slice(0, 20);
    appendAuditLog({
      actorId: params.actor.id,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'AUTOMATION_ENGINE_RUN',
      targetId: entry.id,
      outcome: 'allowed',
      detail: `Executed automation modules [${params.modulesRequested.join(', ')}] with ${totalActionsTaken} action(s).`,
    });
    saveDatabase();
  }

  return entry;
}

export function registerAutomationEngineRoutes(
  app: express.Express,
  requireAdminPermission: (
    ...requiredAny: AdminPermissionKey[]
  ) => (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => void,
  broadcastEvent?: BroadcastFn,
): void {
  app.get(
    '/api/admin/automation-engine',
    requireAuth,
    requireAdminPermission('overview', 'visits', 'moderation', 'users'),
    (_req, res) => {
      res.json(buildAutomationOverview());
    },
  );

  app.patch(
    '/api/admin/automation-engine/policy',
    requireAuth,
    requireAdminPermission('overview'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.authUser!;
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const current = getActiveAutomationPolicy();

      const num = (val: unknown, fallback: number, min: number, max: number) => {
        const parsed = Number(val);
        if (!Number.isFinite(parsed)) return fallback;
        return Math.max(min, Math.min(max, Math.round(parsed)));
      };
      const bool = (val: unknown, fallback: boolean) =>
        typeof val === 'boolean' ? val : fallback;

      const nextPolicy: AutomationPolicyConfig = {
        enabled: bool(body.enabled, current.enabled),
        bookingManagement: {
          enabled: bool(body.bookingManagement?.enabled, current.bookingManagement.enabled),
          pendingAcceptAlertMinutes: num(
            body.bookingManagement?.pendingAcceptAlertMinutes,
            current.bookingManagement.pendingAcceptAlertMinutes,
            2,
            180,
          ),
          delayFlagMinutes: num(
            body.bookingManagement?.delayFlagMinutes,
            current.bookingManagement.delayFlagMinutes,
            5,
            120,
          ),
          triggerStrictAutoBackup: bool(
            body.bookingManagement?.triggerStrictAutoBackup,
            current.bookingManagement.triggerStrictAutoBackup,
          ),
        },
        notifications: {
          enabled: bool(body.notifications?.enabled, current.notifications.enabled),
          cooldownMinutes: num(
            body.notifications?.cooldownMinutes,
            current.notifications.cooldownMinutes,
            15,
            1440,
          ),
          notifyLowWalletUsers: bool(
            body.notifications?.notifyLowWalletUsers,
            current.notifications.notifyLowWalletUsers,
          ),
          notifyLowWalletProviders: bool(
            body.notifications?.notifyLowWalletProviders,
            current.notifications.notifyLowWalletProviders,
          ),
          minWalletInr: num(
            body.notifications?.minWalletInr,
            current.notifications.minWalletInr,
            5,
            500,
          ),
        },
        membershipVerification: {
          enabled: bool(
            body.membershipVerification?.enabled,
            current.membershipVerification.enabled,
          ),
          autoExpirePastDue: bool(
            body.membershipVerification?.autoExpirePastDue,
            current.membershipVerification.autoExpirePastDue,
          ),
          notifyExpiringSoonDays: num(
            body.membershipVerification?.notifyExpiringSoonDays,
            current.membershipVerification.notifyExpiringSoonDays,
            1,
            14,
          ),
          flagInactiveWithActiveBookings: bool(
            body.membershipVerification?.flagInactiveWithActiveBookings,
            current.membershipVerification.flagInactiveWithActiveBookings,
          ),
        },
        reminders: {
          enabled: bool(body.reminders?.enabled, current.reminders.enabled),
          visitLeadHours: num(
            body.reminders?.visitLeadHours,
            current.reminders.visitLeadHours,
            1,
            72,
          ),
          includeMedicationReminders: bool(
            body.reminders?.includeMedicationReminders,
            current.reminders.includeMedicationReminders,
          ),
          cooldownMinutes: num(
            body.reminders?.cooldownMinutes,
            current.reminders.cooldownMinutes,
            15,
            1440,
          ),
        },
        complaintEscalation: {
          enabled: bool(
            body.complaintEscalation?.enabled,
            current.complaintEscalation.enabled,
          ),
          escalateAfterMinutes: num(
            body.complaintEscalation?.escalateAfterMinutes,
            current.complaintEscalation.escalateAfterMinutes,
            5,
            720,
          ),
          autoEscalateCallbacks: bool(
            body.complaintEscalation?.autoEscalateCallbacks,
            current.complaintEscalation.autoEscalateCallbacks,
          ),
          escalationLeadName:
            typeof body.complaintEscalation?.escalationLeadName === 'string' &&
            body.complaintEscalation.escalationLeadName.trim()
              ? sanitizeText(body.complaintEscalation.escalationLeadName, 80)
              : current.complaintEscalation.escalationLeadName,
        },
        updatedAt: new Date().toISOString(),
        updatedBy: actor.name,
      };

      db.automationPolicy = nextPolicy;
      appendAuditLog({
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUTOMATION_POLICY_UPDATED',
        targetId: 'automation-policy',
        outcome: 'allowed',
        detail: `Updated Automation Engine rules (enabled=${nextPolicy.enabled}).`,
      });
      saveDatabase();

      res.json({
        policy: nextPolicy,
        overview: buildAutomationOverview(),
      });
    },
  );

  app.post(
    '/api/admin/automation-engine/run',
    requireAuth,
    requireAdminPermission('overview', 'visits', 'moderation', 'users'),
    (req: AuthenticatedRequest, res) => {
      const actor = req.authUser!;
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const dryRun = Boolean(body.dryRun);

      const rawModules: unknown[] = Array.isArray(body.modules) ? body.modules : ALL_MODULES;
      const modulesRequested: AutomationModuleId[] = Array.from(
        new Set(
          rawModules.filter(
            (m): m is AutomationModuleId =>
              typeof m === 'string' && ALLOWED_MODULES.has(m as AutomationModuleId),
          ),
        ),
      );
      if (modulesRequested.length === 0) {
        res.status(400).json({ error: 'Select at least one valid automation module to run.' });
        return;
      }

      if (
        !dryRun &&
        modulesRequested.includes('bookingManagement') &&
        getActiveAutomationPolicy().bookingManagement.triggerStrictAutoBackup &&
        isStaffRestrictedFrom(actor, 'modify_visit_schedules')
      ) {
        res.status(403).json({
          error: 'Your staff account is restricted from modifying visit schedules via auto-backup.',
          code: 'STAFF_RESTRICTION_DENIED',
        });
        return;
      }

      const run = executeAutomationRun({
        actor,
        modulesRequested,
        dryRun,
        broadcastEvent,
      });

      res.json({
        run,
        overview: buildAutomationOverview(),
      });
    },
  );
}
