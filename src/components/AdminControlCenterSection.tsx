import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BellRing,
  CalendarClock,
  Gauge,
  Gift,
  Headphones,
  LayoutGrid,
  Lock,
  RefreshCw,
  Rocket,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Stethoscope,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import { AdminGrowthModerationPanel } from './AdminGrowthModerationPanel.tsx';
import { AdminStaffAccessPanel } from './AdminStaffAccessPanel.tsx';
import { AmbulanceFleetMapSection } from './AmbulanceFleetMapSection.tsx';
import { StaggeredWordsText } from './AnimatedWords.tsx';
import { MotionCard, MotionSection } from './MotionCard.tsx';
import { AdminAutomationEngineTab } from './admin/AdminAutomationEngineTab.tsx';
import { AdminApkFeaturesTab, AdminModerationTab } from './admin/AdminModerationAndFeaturesTabs.tsx';
import { AdminFraudRiskTab } from './admin/AdminFraudRiskTab.tsx';
import { AdminOperationalIntelligenceTab } from './admin/AdminOperationalIntelligenceTab.tsx';
import { AdminRevenueIntegrityTab } from './admin/AdminRevenueIntegrityTab.tsx';
import { AdminCommandOverviewTab, AdminLaunchReadinessTab } from './admin/AdminOverviewAndReadiness.tsx';
import { AdminPushDiagnosticsTab } from './admin/AdminPushDiagnosticsTab.tsx';
import { AdminStaffTab, AdminUsersTab } from './admin/AdminUsersAndStaffTabs.tsx';
import { AdminTreasuryTab, AdminVisitsTab } from './admin/AdminVisitsAndTreasuryTabs.tsx';
import { formatInr, type AdminSubView } from './admin/adminHelpers.ts';
import type { AppTab } from './navigation/appNavigationConfig.tsx';
import {
  canAccessAdminConsole,
  getPresetLabel,
  hasAdminPermission,
  isFullAdminUser,
} from '../utils/adminPermissions.ts';
import type {
  AdminAccessPresetId,
  AdminOverviewPayload,
  AdminPermissionKey,
  AdminSanitizedUser,
  DailySettlementBatch,
  StaffMember,
  StaffRestrictionKey,
  UserProfile,
  UserRole,
  VisitRecord,
  VisitStatus,
} from '../types/grow-life.ts';

interface AdminControlCenterSectionProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  mapsApiKey?: string;
  mapsQuotaExceeded?: boolean;
  wsConnected?: boolean;
  dailySettlementBatch: DailySettlementBatch | null;
  onRunDailySettlement: () => Promise<void>;
  onToggleAutoDailySettlement: () => Promise<void>;
  onRefreshApp: () => Promise<void>;
  onSwitchWorkspace?: (tab: AppTab) => void;
  onShowToast?: (msg: string) => void;
}

export const AdminControlCenterSection: React.FC<AdminControlCenterSectionProps> = ({
  currentUser,
  authToken,
  mapsApiKey = '',
  mapsQuotaExceeded = false,
  wsConnected = false,
  dailySettlementBatch,
  onRunDailySettlement,
  onToggleAutoDailySettlement,
  onRefreshApp,
  onSwitchWorkspace,
  onShowToast,
}) => {
  const [subView, setSubView] = useState<AdminSubView>('overview');
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffCategoryFilter, setStaffCategoryFilter] = useState<
    'all' | 'ambulance' | 'clinicians' | 'pending'
  >('all');
  const [visitStatusFilter, setVisitStatusFilter] = useState<'all' | VisitStatus>('all');
  const [visitSearch, setVisitSearch] = useState('');

  // Inline editors
  const [walletEditUserId, setWalletEditUserId] = useState<string | null>(null);
  const [walletDeltaInput, setWalletDeltaInput] = useState<string>('100');
  const [walletReasonInput, setWalletReasonInput] = useState<string>('Admin operational adjustment');

  const [staffFeeDrafts, setStaffFeeDrafts] = useState<
    Record<string, { homeFee: string; videoRate: string }>
  >({});

  const [visitReassignDrafts, setVisitReassignDrafts] = useState<Record<string, string>>({});
  const [ticketReplyDrafts, setTicketReplyDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastTargetRole, setBroadcastTargetRole] = useState<'all' | 'patient' | 'staff'>('all');
  const [broadcastCategory, setBroadcastCategory] = useState<
    'reminder' | 'tracking' | 'verification' | 'payment' | 'support' | 'medication'
  >('reminder');

  const notify = useCallback(
    (msg: string) => {
      onShowToast?.(msg);
    },
    [onShowToast],
  );

  const fetchOverview = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const body = (await res.json().catch(() => ({}))) as Partial<AdminOverviewPayload> & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Unable to load Admin Control Center.');
      }
      setData(body as AdminOverviewPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch admin data.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  const fullAdmin = isFullAdminUser(currentUser);
  const canOpenConsole = canAccessAdminConsole(currentUser);
  const canViewPerm = useCallback(
    (perm: AdminPermissionKey) => hasAdminPermission(currentUser, perm),
    [currentUser],
  );

  useEffect(() => {
    if (canOpenConsole && authToken) {
      void fetchOverview();
    }
  }, [authToken, canOpenConsole, fetchOverview]);

  const runAdminMutation = useCallback(
    async (
      key: string,
      url: string,
      method: 'POST' | 'PATCH' | 'DELETE',
      payload?: unknown,
      okToast?: string,
    ) => {
      if (!authToken) return;
      setBusyKey(key);
      setErrorMsg(null);
      try {
        const res = await fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${authToken}`,
            ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          body: payload !== undefined ? JSON.stringify(payload) : undefined,
        });
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          overview?: AdminOverviewPayload;
        };
        if (!res.ok) {
          throw new Error(body.error || 'Admin action failed.');
        }
        if (body.overview) {
          setData(body.overview);
        } else {
          await fetchOverview();
        }
        await onRefreshApp();
        if (okToast) notify(okToast);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Admin request failed.');
      } finally {
        setBusyKey(null);
      }
    },
    [authToken, fetchOverview, notify, onRefreshApp],
  );

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    return data.users.filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        (u.growLifeUserId || '').toLowerCase().includes(q) ||
        u.address.toLowerCase().includes(q)
      );
    });
  }, [data, userRoleFilter, userSearch]);

  const filteredStaff = useMemo(() => {
    if (!data) return [];
    const q = staffSearch.trim().toLowerCase();
    return data.staff.filter((s) => {
      if (staffCategoryFilter === 'ambulance' && s.discipline !== 'ambulance') return false;
      if (staffCategoryFilter === 'clinicians' && s.discipline === 'ambulance') return false;
      if (staffCategoryFilter === 'pending' && s.verificationStatus !== 'pending') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.roleTitle.toLowerCase().includes(q) ||
        s.registrationNumber.toLowerCase().includes(q) ||
        (s.growLifeUserId || '').toLowerCase().includes(q)
      );
    });
  }, [data, staffCategoryFilter, staffSearch]);

  const filteredVisits = useMemo(() => {
    if (!data) return [];
    const q = visitSearch.trim().toLowerCase();
    return data.visits.filter((v) => {
      if (visitStatusFilter !== 'all' && v.status !== visitStatusFilter) return false;
      if (!q) return true;
      return (
        v.patientName.toLowerCase().includes(q) ||
        v.staffName.toLowerCase().includes(q) ||
        v.serviceName.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q)
      );
    });
  }, [data, visitSearch, visitStatusFilter]);

  const verifiedStaffOptions = useMemo(
    () => (data?.staff || []).filter((s) => s.verificationStatus === 'verified'),
    [data?.staff],
  );

  const allNavItems: Array<{
    id: AdminSubView;
    label: string;
    icon: React.ReactNode;
    count?: number;
    allowed: boolean;
  }> = useMemo(
    () => [
      {
        id: 'overview',
        label: 'Command Overview',
        icon: <Activity className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('overview'),
      },
      {
        id: 'intelligence',
        label: 'Operational Intelligence',
        icon: <Gauge className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('overview'),
      },
      {
        id: 'automation',
        label: 'Automation Engine',
        icon: <Workflow className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('overview') || canViewPerm('visits') || canViewPerm('moderation'),
      },
      {
        id: 'revenue-integrity',
        label: 'Revenue & Fee Integrity',
        icon: <Scale className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('treasury') || canViewPerm('overview'),
      },
      {
        id: 'fraud-risk',
        label: 'Fraud & Risk Engine',
        icon: <ShieldAlert className="w-4 h-4" />,
        allowed:
          fullAdmin ||
          canViewPerm('moderation') ||
          canViewPerm('users') ||
          canViewPerm('treasury') ||
          canViewPerm('overview'),
      },
      {
        id: 'apk-features',
        label: 'All Portals & Editor',
        icon: <LayoutGrid className="w-4 h-4" />,
        count: data?.services?.length ?? 8,
        allowed: fullAdmin || canViewPerm('readiness'),
      },
      {
        id: 'users',
        label: 'Users & Wallets',
        icon: <Users className="w-4 h-4" />,
        count: data?.stats.totalUsers,
        allowed: fullAdmin || canViewPerm('users'),
      },
      {
        id: 'staff',
        label: 'Clinicians & KYC',
        icon: <Stethoscope className="w-4 h-4" />,
        count: data?.stats.pendingVerificationCount,
        allowed: fullAdmin || canViewPerm('staff'),
      },
      {
        id: 'staff-access',
        label: 'Staff Access',
        icon: <Lock className="w-4 h-4" />,
        count: data?.users.filter(
          (u) => u.role === 'staff' && Array.isArray(u.adminPermissions) && u.adminPermissions.length > 0,
        ).length,
        allowed: fullAdmin,
      },
      {
        id: 'visits',
        label: 'All Visits & Dispatch',
        icon: <CalendarClock className="w-4 h-4" />,
        count: data?.stats.activeVisitsCount,
        allowed: fullAdmin || canViewPerm('visits'),
      },
      {
        id: 'fleet',
        label: 'Live Ambulance Fleet',
        icon: <Siren className="w-4 h-4" />,
        count: data?.visits.filter(
          (v) =>
            v.serviceId === 'ambulance-service' &&
            v.status !== 'completed' &&
            v.status !== 'cancelled',
        ).length,
        allowed: fullAdmin || canViewPerm('fleet'),
      },
      {
        id: 'treasury',
        label: 'Treasury & Payouts',
        icon: <Wallet className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('treasury'),
      },
      {
        id: 'moderation',
        label: 'Support & Moderation',
        icon: <Headphones className="w-4 h-4" />,
        count: data?.stats.openSupportTicketsCount,
        allowed: fullAdmin || canViewPerm('moderation'),
      },
      {
        id: 'growth',
        label: 'Referrals & Q&A',
        icon: <Gift className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('growth'),
      },
      {
        id: 'push-diagnostics',
        label: 'Push Diagnostics',
        icon: <BellRing className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('readiness'),
      },
      {
        id: 'readiness',
        label: 'APK Launch Audit',
        icon: <Rocket className="w-4 h-4" />,
        allowed: fullAdmin || canViewPerm('readiness'),
      },
    ],
    [canViewPerm, data, fullAdmin],
  );

  const navItems = useMemo(
    () => allNavItems.filter((item) => item.allowed),
    [allNavItems],
  );

  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((item) => item.id === subView)) {
      setSubView(navItems[0].id);
    }
  }, [navItems, subView]);

  if (!currentUser || !canOpenConsole) {
    return (
      <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Admin or Delegated Staff Access Required
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Sign in with the Verification Officer (Admin) account or a working staff account with delegated permissions granted by the Master Admin.
        </p>
      </section>
    );
  }

  const handleSaveStaffAccess = async (
    user: AdminSanitizedUser,
    permissions: AdminPermissionKey[],
    presetId: AdminAccessPresetId,
    restrictions?: StaffRestrictionKey[],
  ) => {
    const payload: Record<string, unknown> =
      presetId !== 'custom' ? { presetId, permissions } : { permissions };
    if (Array.isArray(restrictions)) {
      payload.restrictions = restrictions;
    }
    await runAdminMutation(
      `access-${user.id}`,
      `/api/admin/staff-access/${encodeURIComponent(user.id)}`,
      'PATCH',
      payload,
      restrictions && restrictions.length > 0
        ? `Updated permissions & ${restrictions.length} restriction(s) for ${user.name}`
        : permissions.length === 0
          ? `Updated permissions for ${user.name}`
          : `Updated access for ${user.name} (${getPresetLabel(presetId)})`,
    );
  };

  const handleRevokeStaffAccess = async (user: AdminSanitizedUser) => {
    await runAdminMutation(
      `access-${user.id}`,
      `/api/admin/staff-access/${encodeURIComponent(user.id)}`,
      'DELETE',
      undefined,
      `Revoked all Admin Console access for ${user.name}`,
    );
  };

  const handleSaveUserPatch = async (user: AdminSanitizedUser, patch: Record<string, unknown>, label: string) => {
    await runAdminMutation(
      `user-${user.id}`,
      `/api/admin/users/${encodeURIComponent(user.id)}`,
      'PATCH',
      patch,
      label,
    );
  };

  const handleSaveStaffPatch = async (staff: StaffMember, patch: Record<string, unknown>, label: string) => {
    await runAdminMutation(
      `staff-${staff.id}`,
      `/api/admin/staff/${encodeURIComponent(staff.id)}`,
      'PATCH',
      patch,
      label,
    );
  };

  const handleReviewStaffDocument = async (
    staff: StaffMember,
    docId: string,
    decision: 'verified' | 'rejected',
  ) => {
    await runAdminMutation(
      `staff-doc-${staff.id}-${docId}`,
      `/api/staff/${encodeURIComponent(staff.id)}/documents/${encodeURIComponent(docId)}/review`,
      'POST',
      {
        decision,
        notes:
          decision === 'verified'
            ? 'Verified by Admin Control Center.'
            : 'Document unclear or expired — partner notified to re-upload.',
      },
      `${staff.name} document marked ${decision}`,
    );
  };

  const handleSaveVisitOverride = async (visit: VisitRecord, patch: Record<string, unknown>, label: string) => {
    await runAdminMutation(
      `visit-${visit.id}`,
      `/api/admin/visits/${encodeURIComponent(visit.id)}`,
      'PATCH',
      patch,
      label,
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Admin Command Header */}
      <MotionCard className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {fullAdmin
                  ? 'Full-Access Operations Control Center'
                  : `Limited Staff Access · ${getPresetLabel(currentUser.adminAccessPreset)} (${currentUser.adminPermissions?.length || 0} sections)`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{currentUser.growLifeUserId || currentUser.name}</span>
            </div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
              <StaggeredWordsText
                text={fullAdmin ? 'Grow-Life Master Admin Console' : 'Staff Operations Console'}
                highlightTailCount={2}
              />
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {fullAdmin
                ? 'Complete platform governance across patients, clinicians, bookings, escrow wallets, content moderation, staff access permissions, DPDP requests, and live APK release health.'
                : 'Showing only the Admin Console sections assigned to your staff account by the Master Admin. Unassigned areas and role controls stay protected.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {fullAdmin && (
              <button
                type="button"
                data-testid="admin-header-staff-access-btn"
                onClick={() => setSubView('staff-access')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
                  subView === 'staff-access'
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Staff Access
              </button>
            )}
            {(fullAdmin || canViewPerm('readiness')) && (
              <button
                type="button"
                onClick={() => setSubView('apk-features')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
                  subView === 'apk-features'
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                All Portals &amp; Editor
              </button>
            )}
            {onSwitchWorkspace && (
              <>
                <button
                  type="button"
                  onClick={() => onSwitchWorkspace('overview')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  User App Home
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchWorkspace('verify')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2 text-xs font-semibold text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  Clinician Dispatch Portal
                </button>
              </>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchOverview()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 px-4 py-2.5 text-xs font-medium text-rose-900 dark:text-rose-200">
            {errorMsg}
          </div>
        )}
      </MotionCard>

      {/* Main Split Workspace: Left Sidebar + Operational Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 lg:sticky lg:top-[84px]">
          <nav
            aria-label="Admin control sections"
            className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar"
          >
            {navItems.map((item) => {
              const active = subView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setSubView(item.id)}
                  className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-colors ${
                    active
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {data && (fullAdmin || canViewPerm('treasury') || canViewPerm('readiness')) && (
            <div className="hidden lg:block mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 px-2 space-y-2 text-[11px] text-slate-600 dark:text-slate-400">
              {(fullAdmin || canViewPerm('readiness')) && (
                <div className="flex items-center justify-between">
                  <span>Launch Checks Ready</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {data.launchReadiness.readyCount}/{data.launchReadiness.totalChecks}
                  </span>
                </div>
              )}
              {(fullAdmin || canViewPerm('treasury') || canViewPerm('users')) && (
                <div className="flex items-center justify-between">
                  <span>Total Wallet Float</span>
                  <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatInr(data.stats.totalWalletFloatInr)}
                  </span>
                </div>
              )}
              {(fullAdmin || canViewPerm('readiness')) && (
                <div className="flex items-center justify-between">
                  <span>DPDP Pending</span>
                  <span className="font-mono font-bold tabular-nums">
                    {data.stats.pendingDeletionRequestsCount}
                  </span>
                </div>
              )}
            </div>
          )}
        </aside>

        <div className="lg:col-span-9 space-y-5 min-w-0">
          {!data && loading ? (
            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading full platform telemetry…
            </div>
          ) : !data ? null : (
            <>
              {subView === 'overview' && (
                <AdminCommandOverviewTab
                  data={data}
                  onSelectSubView={setSubView}
                  onSwitchWorkspace={onSwitchWorkspace}
                />
              )}

              {subView === 'intelligence' && (
                <AdminOperationalIntelligenceTab
                  authToken={authToken}
                  onSelectSubView={setSubView}
                  onShowToast={notify}
                />
              )}

              {subView === 'automation' && (
                <AdminAutomationEngineTab
                  authToken={authToken}
                  onShowToast={notify}
                />
              )}

              {subView === 'revenue-integrity' && (
                <AdminRevenueIntegrityTab
                  authToken={authToken}
                  onSelectSubView={setSubView}
                  onShowToast={notify}
                />
              )}

              {subView === 'fraud-risk' && (
                <AdminFraudRiskTab
                  authToken={authToken}
                  onSelectSubView={setSubView}
                  onShowToast={notify}
                />
              )}

              {subView === 'users' && (
                <AdminUsersTab
                  currentUserId={currentUser.id}
                  filteredUsers={filteredUsers}
                  busyKey={busyKey}
                  userSearch={userSearch}
                  onUserSearchChange={setUserSearch}
                  userRoleFilter={userRoleFilter}
                  onUserRoleFilterChange={setUserRoleFilter}
                  walletEditUserId={walletEditUserId}
                  onToggleWalletEditUser={(id) =>
                    setWalletEditUserId((prev) => (prev === id ? null : id))
                  }
                  onClearWalletEditUser={() => setWalletEditUserId(null)}
                  walletDeltaInput={walletDeltaInput}
                  onWalletDeltaInputChange={setWalletDeltaInput}
                  walletReasonInput={walletReasonInput}
                  onWalletReasonInputChange={setWalletReasonInput}
                  onSaveUserPatch={handleSaveUserPatch}
                />
              )}

              {subView === 'staff' && (
                <AdminStaffTab
                  filteredStaff={filteredStaff}
                  busyKey={busyKey}
                  staffSearch={staffSearch}
                  onStaffSearchChange={setStaffSearch}
                  staffCategoryFilter={staffCategoryFilter}
                  onStaffCategoryFilterChange={setStaffCategoryFilter}
                  staffFeeDrafts={staffFeeDrafts}
                  onUpdateStaffFeeDraft={(staffId, next) =>
                    setStaffFeeDrafts((prev) => ({ ...prev, [staffId]: next }))
                  }
                  onSaveStaffPatch={handleSaveStaffPatch}
                  onReviewStaffDocument={handleReviewStaffDocument}
                />
              )}

              {subView === 'visits' && (
                <AdminVisitsTab
                  filteredVisits={filteredVisits}
                  verifiedStaffOptions={verifiedStaffOptions}
                  busyKey={busyKey}
                  visitSearch={visitSearch}
                  onVisitSearchChange={setVisitSearch}
                  visitStatusFilter={visitStatusFilter}
                  onVisitStatusFilterChange={setVisitStatusFilter}
                  visitReassignDrafts={visitReassignDrafts}
                  onUpdateVisitReassignDraft={(visitId, staffId) =>
                    setVisitReassignDrafts((prev) => ({ ...prev, [visitId]: staffId }))
                  }
                  onSaveVisitOverride={handleSaveVisitOverride}
                />
              )}

              {subView === 'fleet' && (
                <AmbulanceFleetMapSection
                  currentUser={currentUser}
                  authToken={authToken}
                  mapsApiKey={mapsApiKey}
                  quotaExceeded={mapsQuotaExceeded}
                  wsConnected={wsConnected}
                  staffList={data.staff}
                  visits={data.visits}
                  onRefreshParent={async () => {
                    await fetchOverview();
                    await onRefreshApp();
                  }}
                  onShowToast={notify}
                />
              )}

              {subView === 'apk-features' && (
                <AdminApkFeaturesTab
                  fullAdmin={fullAdmin}
                  data={data}
                  busyKey={busyKey}
                  broadcastTitle={broadcastTitle}
                  onBroadcastTitleChange={setBroadcastTitle}
                  broadcastBody={broadcastBody}
                  onBroadcastBodyChange={setBroadcastBody}
                  broadcastTargetRole={broadcastTargetRole}
                  onBroadcastTargetRoleChange={setBroadcastTargetRole}
                  broadcastCategory={broadcastCategory}
                  onBroadcastCategoryChange={setBroadcastCategory}
                  onRunMutation={runAdminMutation}
                  onSwitchWorkspace={onSwitchWorkspace}
                />
              )}

              {subView === 'treasury' && (
                <AdminTreasuryTab
                  data={data}
                  dailySettlementBatch={dailySettlementBatch}
                  onRunDailySettlement={onRunDailySettlement}
                  onToggleAutoDailySettlement={onToggleAutoDailySettlement}
                />
              )}

              {subView === 'moderation' && (
                <AdminModerationTab
                  data={data}
                  busyKey={busyKey}
                  ticketReplyDrafts={ticketReplyDrafts}
                  onUpdateTicketReplyDraft={(ticketId, text) =>
                    setTicketReplyDrafts((prev) => ({ ...prev, [ticketId]: text }))
                  }
                  confirmDeleteKey={confirmDeleteKey}
                  onSetConfirmDeleteKey={setConfirmDeleteKey}
                  onRunMutation={runAdminMutation}
                />
              )}

              {subView === 'push-diagnostics' && (
                <AdminPushDiagnosticsTab
                  authToken={authToken}
                  currentUser={currentUser}
                  canRunActions={fullAdmin || canViewPerm('readiness')}
                  onShowToast={onShowToast}
                />
              )}

              {subView === 'readiness' && (
                <AdminLaunchReadinessTab
                  data={data}
                  onOpenPushDiagnostics={() => setSubView('push-diagnostics')}
                />
              )}

              {subView === 'staff-access' && fullAdmin && (
                <MotionSection>
                  <AdminStaffAccessPanel
                    users={data.users}
                    busyKey={busyKey}
                    onSaveStaffAccess={handleSaveStaffAccess}
                    onRevokeStaffAccess={handleRevokeStaffAccess}
                  />
                </MotionSection>
              )}

              {subView === 'growth' && (
                <MotionSection>
                  <AdminGrowthModerationPanel
                    authToken={authToken}
                    onShowToast={onShowToast}
                    onRefreshApp={onRefreshApp}
                  />
                </MotionSection>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
