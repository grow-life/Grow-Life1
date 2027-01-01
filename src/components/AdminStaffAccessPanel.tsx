import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Grid3X3,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AdminAccessPresetId,
  AdminPermissionKey,
  AdminSanitizedUser,
  StaffRestrictionKey,
} from '../types/grow-life.ts';
import {
  ADMIN_ACCESS_PRESETS,
  ADMIN_PERMISSION_DEFINITIONS,
  getPresetLabel,
  normalizeStaffRestrictions,
  resolvePresetIdFromPermissions,
  STAFF_RESTRICTION_DEFINITIONS,
} from '../utils/adminPermissions.ts';

interface AdminStaffAccessPanelProps {
  users: AdminSanitizedUser[];
  busyKey: string | null;
  onSaveStaffAccess: (
    user: AdminSanitizedUser,
    permissions: AdminPermissionKey[],
    presetId: AdminAccessPresetId,
    restrictions?: StaffRestrictionKey[],
  ) => Promise<void>;
  onRevokeStaffAccess: (user: AdminSanitizedUser) => Promise<void>;
}

const GROUPS = [
  'Operations',
  'Care & Dispatch',
  'Trust & Growth',
  'Finance & System',
] as const;

const MATRIX_CONSOLE_COLUMNS: Array<{ key: AdminPermissionKey; short: string }> = [
  { key: 'overview', short: 'Overview' },
  { key: 'moderation', short: 'Support' },
  { key: 'growth', short: 'Q&A' },
  { key: 'visits', short: 'Visits' },
  { key: 'fleet', short: 'Fleet' },
  { key: 'staff', short: 'KYC' },
  { key: 'users', short: 'Users' },
  { key: 'treasury', short: 'Treasury' },
];

export const AdminStaffAccessPanel: React.FC<AdminStaffAccessPanelProps> = ({
  users,
  busyKey,
  onSaveStaffAccess,
  onRevokeStaffAccess,
}) => {
  const staffAccounts = useMemo(
    () => users.filter((u) => u.role === 'staff'),
    [users],
  );
  const [viewMode, setViewMode] = useState<'matrix' | 'detail'>('matrix');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'delegated' | 'restricted' | 'standard'>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    () => staffAccounts[0]?.id || null,
  );
  const [draftPermissions, setDraftPermissions] = useState<AdminPermissionKey[]>([]);
  const [draftRestrictions, setDraftRestrictions] = useState<StaffRestrictionKey[]>([]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffAccounts.filter((u) => {
      const hasAccess = Boolean(u.adminPermissions && u.adminPermissions.length > 0);
      const hasRestrictions = Boolean(u.staffRestrictions && u.staffRestrictions.length > 0);
      if (filterMode === 'delegated' && !hasAccess) return false;
      if (filterMode === 'restricted' && !hasRestrictions) return false;
      if (filterMode === 'standard' && (hasAccess || hasRestrictions)) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        (u.growLifeUserId || '').toLowerCase().includes(q) ||
        (u.specialty || '').toLowerCase().includes(q)
      );
    });
  }, [staffAccounts, search, filterMode]);

  const selectedStaff = useMemo(() => {
    if (selectedUserId) {
      const found = staffAccounts.find((u) => u.id === selectedUserId);
      if (found) return found;
    }
    return filteredStaff[0] || staffAccounts[0] || null;
  }, [selectedUserId, staffAccounts, filteredStaff]);

  useEffect(() => {
    if (!selectedStaff) {
      setDraftPermissions([]);
      setDraftRestrictions([]);
      return;
    }
    setDraftPermissions(selectedStaff.adminPermissions ? [...selectedStaff.adminPermissions] : []);
    setDraftRestrictions(normalizeStaffRestrictions(selectedStaff.staffRestrictions));
  }, [selectedStaff]);

  const delegatedCount = useMemo(
    () =>
      staffAccounts.filter(
        (u) => Array.isArray(u.adminPermissions) && u.adminPermissions.length > 0,
      ).length,
    [staffAccounts],
  );
  const restrictedCount = useMemo(
    () =>
      staffAccounts.filter(
        (u) => Array.isArray(u.staffRestrictions) && u.staffRestrictions.length > 0,
      ).length,
    [staffAccounts],
  );

  const savedPermsSorted = useMemo(
    () => [...new Set(selectedStaff?.adminPermissions || [])].sort().join(','),
    [selectedStaff?.adminPermissions],
  );
  const draftPermsSorted = useMemo(
    () => [...new Set(draftPermissions)].sort().join(','),
    [draftPermissions],
  );
  const savedRestSorted = useMemo(
    () => [...new Set(normalizeStaffRestrictions(selectedStaff?.staffRestrictions))].sort().join(','),
    [selectedStaff?.staffRestrictions],
  );
  const draftRestSorted = useMemo(
    () => [...new Set(draftRestrictions)].sort().join(','),
    [draftRestrictions],
  );

  const hasUnsavedChanges = Boolean(
    selectedStaff && (savedPermsSorted !== draftPermsSorted || savedRestSorted !== draftRestSorted),
  );
  const draftPresetId = useMemo(
    () => resolvePresetIdFromPermissions(draftPermissions),
    [draftPermissions],
  );

  const togglePermission = (key: AdminPermissionKey) => {
    setDraftPermissions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const toggleRestriction = (key: StaffRestrictionKey) => {
    setDraftRestrictions((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      // If restricting billing, also remove treasury console permission in draft
      if (key === 'view_billing' && next.includes('view_billing')) {
        setDraftPermissions((p) => p.filter((perm) => perm !== 'treasury'));
      }
      return next;
    });
  };

  const handleMatrixToggleRestriction = (
    staff: AdminSanitizedUser,
    key: StaffRestrictionKey,
  ) => {
    const currentRest = normalizeStaffRestrictions(staff.staffRestrictions);
    const isCurrentlyRestricted = currentRest.includes(key);
    const nextRest = isCurrentlyRestricted
      ? currentRest.filter((r) => r !== key)
      : [...currentRest, key];
    let nextPerms = staff.adminPermissions ? [...staff.adminPermissions] : [];
    if (key === 'view_billing' && !isCurrentlyRestricted) {
      nextPerms = nextPerms.filter((p) => p !== 'treasury');
    }
    const nextPreset = resolvePresetIdFromPermissions(nextPerms);
    void onSaveStaffAccess(staff, nextPerms, nextPreset, nextRest);
  };

  const handleMatrixToggleConsoleScope = (
    staff: AdminSanitizedUser,
    perm: AdminPermissionKey,
  ) => {
    const currentPerms = staff.adminPermissions ? [...staff.adminPermissions] : [];
    const currentRest = normalizeStaffRestrictions(staff.staffRestrictions);
    const hasPerm = currentPerms.includes(perm);
    const nextPerms = hasPerm
      ? currentPerms.filter((p) => p !== perm)
      : [...currentPerms, perm];
    // Enabling treasury removes the billing restriction for consistency
    const nextRest =
      perm === 'treasury' && !hasPerm
        ? currentRest.filter((r) => r !== 'view_billing')
        : currentRest;
    const nextPreset = resolvePresetIdFromPermissions(nextPerms);
    void onSaveStaffAccess(staff, nextPerms, nextPreset, nextRest);
  };

  const applyPreset = (presetId: Exclude<AdminAccessPresetId, 'custom'>) => {
    const preset = ADMIN_ACCESS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraftPermissions([...preset.permissions]);
  };

  const isBusy = selectedStaff ? busyKey === `access-${selectedStaff.id}` : false;

  return (
    <div data-testid="admin-staff-access-panel" className="space-y-5">
      {/* Summary Header Card */}
      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Granular Role-Based Access · Master Admin Only</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Staff Permissions Matrix &amp; Access Control
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Control every working staff member&apos;s access to billing, visit schedules, patient medical vaults, and Admin Console sections. Every restriction is enforced on the server and recorded in the audit trail.
            </p>
          </div>
          <div className="flex items-center gap-4 text-right shrink-0">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Working Staff</p>
              <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {staffAccounts.length}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Console Access</p>
              <p className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {delegatedCount}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Restricted</p>
              <p className="font-mono text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {restrictedCount}
              </p>
            </div>
          </div>
        </div>

        {/* Search, Filter & View Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search working staff by name, phone, or ID…"
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[40px]"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {([
                { id: 'all', label: `All (${staffAccounts.length})` },
                { id: 'delegated', label: `Console (${delegatedCount})` },
                { id: 'restricted', label: `Restricted (${restrictedCount})` },
                { id: 'standard', label: 'Standard' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={filterMode === item.id}
                  onClick={() => setFilterMode(item.id)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
                    filterMode === item.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 p-1 shrink-0 self-start lg:self-auto">
            <button
              type="button"
              data-testid="staff-access-view-matrix"
              aria-pressed={viewMode === 'matrix'}
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'matrix'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" aria-hidden="true" />
              Permissions Matrix
            </button>
            <button
              type="button"
              data-testid="staff-access-view-detail"
              aria-pressed={viewMode === 'detail'}
              onClick={() => setViewMode('detail')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'detail'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              Detail Editor
            </button>
          </div>
        </div>
      </div>

      {staffAccounts.length === 0 ? (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
          <Users className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No working staff accounts found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            First assign a user the <span className="font-mono">staff</span> role in Users &amp; Wallets, then manage their permissions matrix here.
          </p>
        </div>
      ) : viewMode === 'matrix' ? (
        /* GRANULAR ROLE-BASED PERMISSIONS MATRIX */
        <div
          data-testid="staff-permissions-matrix"
          className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <p className="font-bold text-slate-900 dark:text-white">
                Instant Role-Based Restrictions &amp; Scope Matrix
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Toggle switches save immediately. Green = allowed · Grey/Off = restricted on the server.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                Allowed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" aria-hidden="true" />
                Restricted
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <th className="sticky left-0 z-10 bg-[#F9FBFA] dark:bg-slate-800/95 px-4 py-3 min-w-[200px]">
                    Working Staff
                  </th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">
                    <span className="block">View Billing</span>
                    <span className="text-[10px] font-normal text-slate-400">Wallets &amp; Payouts</span>
                  </th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">
                    <span className="block">Visit Schedules</span>
                    <span className="text-[10px] font-normal text-slate-400">Duty &amp; Dispatch</span>
                  </th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">
                    <span className="block">Medical Vaults</span>
                    <span className="text-[10px] font-normal text-slate-400">Patient Records</span>
                  </th>
                  {MATRIX_CONSOLE_COLUMNS.map((col) => (
                    <th key={col.key} className="px-2 py-3 text-center whitespace-nowrap">
                      <span className="block">{col.short}</span>
                      <span className="text-[10px] font-normal text-slate-400">Console</span>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right whitespace-nowrap">Presets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5 + MATRIX_CONSOLE_COLUMNS.length}
                      className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No working staff match your current search or filter.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((staff) => {
                    const rowBusy = busyKey === `access-${staff.id}`;
                    const rest = normalizeStaffRestrictions(staff.staffRestrictions);
                    const perms = staff.adminPermissions || [];
                    return (
                      <tr
                        key={staff.id}
                        data-testid={`matrix-row-${staff.id}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-4 py-3 border-r border-slate-100 dark:border-slate-800">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white truncate">
                              {staff.name}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                              {staff.growLifeUserId || staff.phone}
                            </p>
                            <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {perms.length > 0 ? getPresetLabel(staff.adminAccessPreset) : 'Standard Staff'}
                              </span>
                              {rest.length > 0 && (
                                <span className="font-bold text-rose-600 dark:text-rose-400">
                                  · {rest.length} restricted
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 3 Sensitive Capability Switches (ON = Allowed, OFF = Restricted) */}
                        {STAFF_RESTRICTION_DEFINITIONS.map((def) => {
                          const isAllowed = !rest.includes(def.key);
                          return (
                            <td key={def.key} className="px-3 py-3 text-center">
                              <div className="inline-flex flex-col items-center gap-1">
                                <button
                                  type="button"
                                  role="switch"
                                  disabled={rowBusy}
                                  data-testid={`matrix-switch-${staff.id}-${def.key}`}
                                  aria-checked={isAllowed}
                                  aria-label={`${def.label} for ${staff.name}: ${isAllowed ? 'Allowed' : 'Restricted'}`}
                                  onClick={() => handleMatrixToggleRestriction(staff, def.key)}
                                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ${
                                    isAllowed
                                      ? 'bg-emerald-600'
                                      : 'bg-rose-500 dark:bg-rose-600'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                      isAllowed ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                  />
                                </button>
                                <span
                                  className={`text-[10px] font-semibold ${
                                    isAllowed
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {isAllowed ? 'Allowed' : 'Blocked'}
                                </span>
                              </div>
                            </td>
                          );
                        })}

                        {/* Admin Console Scope Toggles */}
                        {MATRIX_CONSOLE_COLUMNS.map((col) => {
                          const enabled = perms.includes(col.key);
                          const blockedByBilling =
                            col.key === 'treasury' && rest.includes('view_billing');
                          return (
                            <td key={col.key} className="px-2 py-3 text-center">
                              <button
                                type="button"
                                disabled={rowBusy}
                                data-testid={`matrix-perm-${staff.id}-${col.key}`}
                                aria-pressed={enabled && !blockedByBilling}
                                aria-label={`Toggle ${col.short} console access for ${staff.name}`}
                                onClick={() => handleMatrixToggleConsoleScope(staff, col.key)}
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-50 ${
                                  enabled && !blockedByBilling
                                    ? 'border-sky-600 bg-sky-600 text-white'
                                    : blockedByBilling
                                      ? 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-500'
                                      : 'border-[#DCE5DF] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400 hover:border-slate-400'
                                }`}
                              >
                                {enabled && !blockedByBilling ? '✓' : blockedByBilling ? '×' : ''}
                              </button>
                            </td>
                          );
                        })}

                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUserId(staff.id);
                              setViewMode('detail');
                            }}
                            className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-emerald-50 hover:border-emerald-400 dark:hover:bg-slate-700 whitespace-nowrap"
                          >
                            {rowBusy ? 'Saving…' : 'Customize'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50/50 dark:bg-amber-950/20">
            <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              <strong>Master Admin Guardrail:</strong> Blocking <em>View Billing</em> automatically removes <em>Treasury</em> console access. Working staff can never modify roles or override their own restrictions.
            </span>
          </div>
        </div>
      ) : (
        /* DETAIL EDITOR */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Working Staff List */}
          <div className="xl:col-span-5 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
            {filteredStaff.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No staff accounts match your search.
              </p>
            ) : (
              filteredStaff.map((staff) => {
                const active = selectedStaff?.id === staff.id;
                const count = staff.adminPermissions?.length || 0;
                const rCount = staff.staffRestrictions?.length || 0;
                return (
                  <button
                    key={staff.id}
                    type="button"
                    data-testid={`staff-access-select-${staff.id}`}
                    aria-pressed={active}
                    onClick={() => setSelectedUserId(staff.id)}
                    className={`w-full text-left rounded-xl p-3.5 transition-colors border ${
                      active
                        ? 'border-emerald-600 bg-emerald-50/90 dark:border-emerald-500/70 dark:bg-emerald-950/45'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {staff.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {staff.growLifeUserId || staff.phone}
                          {staff.specialty ? ` · ${staff.specialty}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          rCount > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : count > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {rCount > 0 ? `${rCount} blocked` : count > 0 ? `${count} scopes` : 'Standard'}
                      </span>
                    </div>
                    {count > 0 && (
                      <p className="mt-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                        {getPresetLabel(staff.adminAccessPreset)}
                        {staff.adminAccessGrantedBy ? ` · by ${staff.adminAccessGrantedBy}` : ''}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Permission & Restriction Editor for Selected Staff */}
          {selectedStaff && (
            <div className="xl:col-span-7 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Configuring Staff Access</span>
                  </div>
                  <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white truncate">
                    {selectedStaff.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedStaff.phone}
                    {selectedStaff.growLifeUserId ? ` · ID ${selectedStaff.growLifeUserId}` : ''}
                    {selectedStaff.adminAccessUpdatedAt
                      ? ` · Updated ${new Date(selectedStaff.adminAccessUpdatedAt).toLocaleDateString('en-IN')}`
                      : ''}
                  </p>
                </div>

                {selectedStaff.adminPermissions && selectedStaff.adminPermissions.length > 0 && (
                  <button
                    type="button"
                    data-testid="staff-access-revoke-btn"
                    disabled={isBusy}
                    onClick={() => void onRevokeStaffAccess(selectedStaff)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-50"
                  >
                    <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                    Revoke All Access
                  </button>
                )}
              </div>

              {/* Sensitive Data & Operational Restrictions */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Portal Data &amp; Schedule Restrictions
                  </p>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA]/60 dark:bg-slate-800/35">
                  {STAFF_RESTRICTION_DEFINITIONS.map((def) => {
                    const isAllowed = !draftRestrictions.includes(def.key);
                    return (
                      <div
                        key={def.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {def.label}
                            </p>
                            <span
                              className={`text-[10px] font-bold ${
                                isAllowed
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isAllowed ? 'Allowed' : 'Restricted'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            {def.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          data-testid={`staff-restriction-switch-${def.key}`}
                          aria-checked={isAllowed}
                          aria-label={`${def.label}: ${isAllowed ? 'Allowed' : 'Restricted'}`}
                          onClick={() => toggleRestriction(def.key)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            isAllowed
                              ? 'bg-emerald-600'
                              : 'bg-rose-500 dark:bg-rose-600'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              isAllowed ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 1-Click Role Presets */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Quick Role Presets
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ADMIN_ACCESS_PRESETS.map((preset) => {
                    const isActive = draftPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`staff-access-preset-${preset.id}`}
                        aria-pressed={isActive}
                        onClick={() => applyPreset(preset.id)}
                        className={`grow-life-backlit-sky rounded-xl border p-3 text-left transition-colors ${
                          isActive
                            ? 'border-sky-600 bg-sky-50 dark:border-sky-500 dark:bg-sky-950/50'
                            : 'border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {preset.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {preset.summary}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Granular Console Permission Toggles */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Admin Console Section Permissions ({draftPermissions.length} enabled)
                  </p>
                  <button
                    type="button"
                    onClick={() => setDraftPermissions([])}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  >
                    Clear all
                  </button>
                </div>

                {GROUPS.map((groupName) => {
                  const items = ADMIN_PERMISSION_DEFINITIONS.filter((d) => d.group === groupName);
                  return (
                    <div key={groupName} className="space-y-2">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {groupName}
                      </p>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA]/60 dark:bg-slate-800/35">
                        {items.map((def) => {
                          const enabled = draftPermissions.includes(def.key);
                          return (
                            <div
                              key={def.key}
                              className="flex items-center justify-between gap-3 px-3.5 py-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {def.label}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                  {def.description}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                data-testid={`staff-access-switch-${def.key}`}
                                aria-checked={enabled}
                                aria-label={`Toggle ${def.label}`}
                                onClick={() => togglePermission(def.key)}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                  enabled
                                    ? 'bg-emerald-600'
                                    : 'bg-slate-300 dark:bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                    enabled ? 'translate-x-6' : 'translate-x-1'
                                  }`}
                                />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Locked Master-Admin-Only Notice */}
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-3 text-xs text-amber-950 dark:text-amber-100">
                  <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    <strong>Protected Setting:</strong> Delegated staff can never change user roles, promote themselves to Admin, or edit another staff member&apos;s permissions or restrictions.
                  </p>
                </div>
              </div>

              {/* Save Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  Preset: <strong>{draftPermissions.length === 0 ? 'No Admin Access' : getPresetLabel(draftPresetId)}</strong>
                  {draftRestrictions.length > 0 && ` · ${draftRestrictions.length} restriction(s)`}
                  {hasUnsavedChanges && ' · Unsaved changes'}
                </p>
                <button
                  type="button"
                  data-testid="staff-access-save-btn"
                  disabled={isBusy || !hasUnsavedChanges}
                  onClick={() =>
                    void onSaveStaffAccess(
                      selectedStaff,
                      draftPermissions,
                      draftPresetId,
                      draftRestrictions,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[42px] disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {isBusy ? 'Saving…' : 'Save Access Permissions'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
