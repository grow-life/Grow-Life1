import type {
  AdminAccessPresetId,
  AdminPermissionKey,
  StaffRestrictionKey,
  UserProfile,
} from '../types/grow-life.ts';

export interface StaffRestrictionDefinition {
  key: StaffRestrictionKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const ALL_STAFF_RESTRICTION_KEYS: readonly StaffRestrictionKey[] = [
  'view_billing',
  'modify_visit_schedules',
  'access_medical_vaults',
] as const;

export const STAFF_RESTRICTION_DEFINITIONS: readonly StaffRestrictionDefinition[] = [
  {
    key: 'view_billing',
    label: 'View Billing & Wallets',
    shortLabel: 'Billing',
    description: 'Allows viewing wallet ledgers, payouts, treasury totals, and pricing summaries.',
  },
  {
    key: 'modify_visit_schedules',
    label: 'Modify Visit Schedules',
    shortLabel: 'Schedules',
    description: 'Allows changing duty hours, time slots, visit statuses, dispatch decisions, or reassignments.',
  },
  {
    key: 'access_medical_vaults',
    label: 'Access Patient Medical Vaults',
    shortLabel: 'Med Vaults',
    description: 'Allows listing, creating, or decrypting patient medical vault records and assigned medication plans.',
  },
] as const;

export interface AdminPermissionDefinition {
  key: AdminPermissionKey;
  label: string;
  shortLabel: string;
  description: string;
  group: 'Operations' | 'Care & Dispatch' | 'Trust & Growth' | 'Finance & System';
}

export interface AdminAccessPreset {
  id: Exclude<AdminAccessPresetId, 'custom'>;
  label: string;
  summary: string;
  permissions: AdminPermissionKey[];
}

export const ALL_DELEGABLE_ADMIN_PERMISSIONS: readonly AdminPermissionKey[] = [
  'overview',
  'users',
  'staff',
  'visits',
  'fleet',
  'treasury',
  'moderation',
  'growth',
  'broadcast',
  'readiness',
] as const;

export const ADMIN_PERMISSION_DEFINITIONS: readonly AdminPermissionDefinition[] = [
  {
    key: 'overview',
    label: 'Command Overview & Metrics',
    shortLabel: 'Overview',
    description: 'View high-level visit, ticket, and operations summaries without exposing private wallets.',
    group: 'Operations',
  },
  {
    key: 'moderation',
    label: 'Support Tickets & Content Moderation',
    shortLabel: 'Support & Moderation',
    description: 'Reply to and resolve support tickets and remove flagged reels or community posts.',
    group: 'Trust & Growth',
  },
  {
    key: 'growth',
    label: 'Referrals & Ask-a-Doctor Q&A',
    shortLabel: 'Referrals & Q&A',
    description: 'Review ₹100 referral payouts, pin Q&A answers, remove spam, and assign questions to doctors.',
    group: 'Trust & Growth',
  },
  {
    key: 'visits',
    label: 'All Visits & Reassignments',
    shortLabel: 'Visits & Dispatch',
    description: 'Monitor bookings, update visit status, reassign clinicians, and oversee video sessions.',
    group: 'Care & Dispatch',
  },
  {
    key: 'fleet',
    label: 'Live Ambulance Fleet Map',
    shortLabel: 'Fleet Map',
    description: 'View active emergency ambulance calls and live dispatch routes across the fleet.',
    group: 'Care & Dispatch',
  },
  {
    key: 'staff',
    label: 'Clinicians & KYC Verification',
    shortLabel: 'Clinicians & KYC',
    description: 'Verify or reject clinician and ambulance documents, update duty status, and set visit fees.',
    group: 'Care & Dispatch',
  },
  {
    key: 'users',
    label: 'Users, Subscriptions & Wallets',
    shortLabel: 'Users & Wallets',
    description: 'Manage patient/staff Care Pass status, wallet locks, conduct strikes, and balance adjustments.',
    group: 'Operations',
  },
  {
    key: 'treasury',
    label: 'Treasury, Pricing & Daily Settlement',
    shortLabel: 'Treasury & Pricing',
    description: 'Review wallet float, payout batches, service catalog pricing, and sponsorship plans.',
    group: 'Finance & System',
  },
  {
    key: 'broadcast',
    label: 'Platform Broadcast Alerts',
    shortLabel: 'Broadcast Alerts',
    description: 'Send urgent announcements or care reminders to patients or working staff.',
    group: 'Finance & System',
  },
  {
    key: 'readiness',
    label: 'APK Features & Launch Readiness',
    shortLabel: 'Launch Audit',
    description: 'Inspect APK feature directory, DPDP deletion requests, and production launch checks.',
    group: 'Finance & System',
  },
] as const;

export const ADMIN_ACCESS_PRESETS: readonly AdminAccessPreset[] = [
  {
    id: 'support_agent',
    label: 'Support Agent',
    summary: 'Tickets, content moderation & overview summaries',
    permissions: ['overview', 'moderation'],
  },
  {
    id: 'dispatch_coordinator',
    label: 'Dispatch Coordinator',
    summary: 'All visits, live ambulance fleet & clinician reassignment',
    permissions: ['overview', 'visits', 'fleet', 'broadcast'],
  },
  {
    id: 'verification_officer',
    label: 'Verification Officer',
    summary: 'Clinician & ambulance KYC review and onboarding',
    permissions: ['overview', 'staff'],
  },
  {
    id: 'growth_moderator',
    label: 'Growth & Q&A Moderator',
    summary: '₹100 referral bursts, Q&A pinning & spam cleanup',
    permissions: ['overview', 'growth', 'moderation'],
  },
  {
    id: 'finance_ops',
    label: 'Finance & Pricing Ops',
    summary: 'Treasury payouts, service pricing & user wallet ops',
    permissions: ['overview', 'treasury', 'users'],
  },
] as const;

const VALID_PERM_SET = new Set<string>(ALL_DELEGABLE_ADMIN_PERMISSIONS);

export function normalizeDelegablePermissions(raw: unknown): AdminPermissionKey[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<AdminPermissionKey>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_PERM_SET.has(item)) {
      seen.add(item as AdminPermissionKey);
    }
  }
  return Array.from(seen);
}

export function resolvePresetIdFromPermissions(
  permissions: readonly AdminPermissionKey[],
): AdminAccessPresetId {
  const sorted = [...new Set(permissions)].sort().join(',');
  for (const preset of ADMIN_ACCESS_PRESETS) {
    const presetSorted = [...preset.permissions].sort().join(',');
    if (sorted === presetSorted) {
      return preset.id;
    }
  }
  return 'custom';
}

export function getPresetLabel(presetId?: AdminAccessPresetId): string {
  if (!presetId || presetId === 'custom') return 'Custom Access';
  return ADMIN_ACCESS_PRESETS.find((p) => p.id === presetId)?.label || 'Custom Access';
}

export function isFullAdminUser(
  user: Pick<UserProfile, 'role'> | null | undefined,
): boolean {
  return Boolean(user && user.role === 'admin');
}

const VALID_RESTRICTION_SET = new Set<string>(ALL_STAFF_RESTRICTION_KEYS);

export function normalizeStaffRestrictions(raw: unknown): StaffRestrictionKey[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<StaffRestrictionKey>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_RESTRICTION_SET.has(item)) {
      seen.add(item as StaffRestrictionKey);
    }
  }
  return Array.from(seen);
}

export function isStaffRestrictedFrom(
  user: Pick<UserProfile, 'role' | 'staffRestrictions'> | null | undefined,
  restriction: StaffRestrictionKey,
): boolean {
  if (!user || user.role !== 'staff') return false;
  return Array.isArray(user.staffRestrictions) && user.staffRestrictions.includes(restriction);
}

export function canStaffViewBilling(
  user: Pick<UserProfile, 'role' | 'staffRestrictions'> | null | undefined,
): boolean {
  return !isStaffRestrictedFrom(user, 'view_billing');
}

export function canStaffModifyVisitSchedules(
  user: Pick<UserProfile, 'role' | 'staffRestrictions'> | null | undefined,
): boolean {
  return !isStaffRestrictedFrom(user, 'modify_visit_schedules');
}

export function canStaffAccessMedicalVaults(
  user: Pick<UserProfile, 'role' | 'staffRestrictions'> | null | undefined,
): boolean {
  return !isStaffRestrictedFrom(user, 'access_medical_vaults');
}

export function getUserEffectiveAdminPermissions(
  user: Pick<UserProfile, 'role' | 'adminPermissions' | 'staffRestrictions'> | null | undefined,
): AdminPermissionKey[] {
  if (!user) return [];
  if (user.role === 'admin') return [...ALL_DELEGABLE_ADMIN_PERMISSIONS];
  if (user.role === 'staff' && Array.isArray(user.adminPermissions)) {
    const perms = normalizeDelegablePermissions(user.adminPermissions);
    return perms.filter((perm) => {
      if (perm === 'treasury' && isStaffRestrictedFrom(user, 'view_billing')) return false;
      return true;
    });
  }
  return [];
}

export function hasAdminPermission(
  user: Pick<UserProfile, 'role' | 'adminPermissions' | 'staffRestrictions'> | null | undefined,
  permission: AdminPermissionKey,
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'staff' || !Array.isArray(user.adminPermissions)) return false;
  if (permission === 'treasury' && isStaffRestrictedFrom(user, 'view_billing')) return false;
  return user.adminPermissions.includes(permission);
}

export function canAccessAdminConsole(
  user: Pick<UserProfile, 'role' | 'adminPermissions' | 'staffRestrictions'> | null | undefined,
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return getUserEffectiveAdminPermissions(user).length > 0;
}
