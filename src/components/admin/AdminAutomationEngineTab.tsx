import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Workflow,
} from 'lucide-react';
import type {
  AutomationEngineOverview,
  AutomationModuleId,
  AutomationPolicyConfig,
  AutomationRunLogEntry,
} from '../../types/automationEngine.ts';

interface AdminAutomationEngineTabProps {
  authToken: string | null;
  onShowToast?: (msg: string) => void;
}

const MODULE_META: Record<
  AutomationModuleId,
  { icon: React.ReactNode; shortLabel: string }
> = {
  bookingManagement: {
    icon: <CalendarClock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />,
    shortLabel: 'Bookings',
  },
  notifications: {
    icon: <Bell className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />,
    shortLabel: 'Alerts',
  },
  membershipVerification: {
    icon: <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />,
    shortLabel: 'Care Pass',
  },
  reminders: {
    icon: <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />,
    shortLabel: 'Reminders',
  },
  complaintEscalation: {
    icon: <ShieldAlert className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" aria-hidden="true" />,
    shortLabel: 'Escalation',
  },
};

function severityTextClass(severity: 'critical' | 'warning' | 'info'): string {
  if (severity === 'critical') return 'text-rose-700 dark:text-rose-400';
  if (severity === 'warning') return 'text-amber-700 dark:text-amber-400';
  return 'text-sky-700 dark:text-sky-400';
}

export const AdminAutomationEngineTab: React.FC<AdminAutomationEngineTabProps> = ({
  authToken,
  onShowToast,
}) => {
  const [overview, setOverview] = useState<AutomationEngineOverview | null>(null);
  const [policyDraft, setPolicyDraft] = useState<AutomationPolicyConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [confirmRunAll, setConfirmRunAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lastPreviewRun, setLastPreviewRun] = useState<AutomationRunLogEntry | null>(null);

  const loadOverview = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/automation-engine', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const body = (await res.json().catch(() => ({}))) as Partial<AutomationEngineOverview> & {
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Failed to load Automation Engine.');
      const next = body as AutomationEngineOverview;
      setOverview(next);
      setPolicyDraft(next.policy);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Automation Engine.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSavePolicy = async () => {
    if (!authToken || !policyDraft) return;
    setSavingPolicy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/automation-engine/policy', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(policyDraft),
      });
      const body = (await res.json().catch(() => ({}))) as {
        overview?: AutomationEngineOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Could not save automation rules.');
      if (body.overview) {
        setOverview(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      const msg = 'Automation Engine rules saved.';
      setStatusMsg(msg);
      onShowToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save rules.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleRun = async (modules?: AutomationModuleId[], dryRun = false) => {
    if (!authToken) return;
    const key = dryRun ? 'preview' : modules?.length === 1 ? modules[0] : 'all';
    setRunningKey(key);
    setConfirmRunAll(false);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/automation-engine/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          modules,
          dryRun,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        run?: AutomationRunLogEntry;
        overview?: AutomationEngineOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Automation run failed.');
      if (body.overview) {
        setOverview(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      if (body.run) {
        if (dryRun) {
          setLastPreviewRun(body.run);
          setStatusMsg(`Dry run preview complete: ${body.run.totalActionsTaken} eligible action(s) found. No records changed.`);
        } else {
          setLastPreviewRun(null);
          const msg = `Automation completed: ${body.run.totalActionsTaken} action(s) executed.`;
          setStatusMsg(msg);
          onShowToast?.(msg);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to execute automation.');
    } finally {
      setRunningKey(null);
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-automation-engine">
      {/* Header */}
      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Workflow className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Automation Engine</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className={policyDraft?.enabled ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
                {policyDraft?.enabled ? 'Active' : 'Paused'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Automated Care Operations Control
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rule-driven orchestration for booking management, low-wallet notifications, Care Pass membership verification, visit &amp; medication reminders, and complaint escalation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              disabled={runningKey !== null || !overview}
              onClick={() => void handleRun(undefined, true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px] disabled:opacity-50"
            >
              <span>{runningKey === 'preview' ? 'Previewing…' : 'Dry Run Preview'}</span>
            </button>

            {!confirmRunAll ? (
              <button
                type="button"
                disabled={runningKey !== null || !overview || overview.summary.totalEligibleActions === 0}
                onClick={() => setConfirmRunAll(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white min-h-[40px] disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Run All Enabled ({overview?.summary.totalEligibleActions ?? 0})</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5">
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Run {overview?.summary.enabledModulesCount ?? 0} modules?
                </span>
                <button
                  type="button"
                  onClick={() => void handleRun(undefined, false)}
                  className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 min-h-[30px]"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRunAll(false)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 min-h-[30px]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-900 dark:text-rose-200">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="mt-4 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}
      </div>

      {!overview || !policyDraft ? (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Loading Automation Engine queues…
        </div>
      ) : (
        <>
          {/* 5 Queue KPI Tiles */}
          <dl className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            {[
              { label: 'Booking Actions', value: overview.summary.bookingActionsDue },
              { label: 'Alerts Queued', value: overview.summary.notificationsDue },
              { label: 'Care Pass Checks', value: overview.summary.membershipIssuesDue },
              { label: 'Reminders Due', value: overview.summary.remindersDue },
              { label: 'To Escalate', value: overview.summary.escalationsDue },
            ].map((tile) => (
              <div
                key={tile.label}
                className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <dt className="text-slate-500 dark:text-slate-400">{tile.label}</dt>
                <dd className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {tile.value}
                </dd>
              </div>
            ))}
          </dl>

          {/* Dry Run Preview Summary */}
          {lastPreviewRun && (
            <div className="rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/30 p-4 space-y-2 text-xs">
              <div className="font-bold text-sky-900 dark:text-sky-200">
                Dry Run Preview — {lastPreviewRun.totalActionsTaken} eligible action(s) across {lastPreviewRun.results.length} module(s)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {lastPreviewRun.results.map((r) => (
                  <div key={r.moduleId} className="rounded-lg bg-white/80 dark:bg-slate-900/60 p-2.5">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      {MODULE_META[r.moduleId].shortLabel}
                    </div>
                    <div className="font-mono font-bold tabular-nums text-sky-700 dark:text-sky-400">
                      {r.actionsTaken} action(s)
                    </div>
                    {r.notes[0] && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{r.notes[0]}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5 Workflow Cards with Inline Controls */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {overview.modules.map((mod) => {
              const meta = MODULE_META[mod.id];
              return (
                <section
                  key={mod.id}
                  data-testid={`automation-module-${mod.id}`}
                  className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          {meta.icon}
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{mod.label}</h3>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                            {mod.statusLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{mod.description}</p>
                      </div>

                      <button
                        type="button"
                        disabled={runningKey !== null || !mod.enabled}
                        onClick={() => void handleRun([mod.id], false)}
                        className="shrink-0 rounded-xl border border-[#D5E0D9] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-800 min-h-[34px] disabled:opacity-40"
                      >
                        {runningKey === mod.id ? 'Running…' : 'Run Now'}
                      </button>
                    </div>

                    {/* Module-specific Policy Controls */}
                    {mod.id === 'bookingManagement' && (
                      <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/60 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 sm:col-span-3">
                          <input
                            type="checkbox"
                            checked={policyDraft.bookingManagement.enabled}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p ? { ...p, bookingManagement: { ...p.bookingManagement, enabled: e.target.checked } } : p,
                              )
                            }
                          />
                          <span>Enable Booking Management Automation</span>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Pending Alert (m)</span>
                          <input
                            type="number"
                            min={2}
                            max={180}
                            value={policyDraft.bookingManagement.pendingAcceptAlertMinutes}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      bookingManagement: {
                                        ...p.bookingManagement,
                                        pendingAcceptAlertMinutes: Number(e.target.value),
                                      },
                                    }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Delay Flag (m)</span>
                          <input
                            type="number"
                            min={5}
                            max={120}
                            value={policyDraft.bookingManagement.delayFlagMinutes}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      bookingManagement: {
                                        ...p.bookingManagement,
                                        delayFlagMinutes: Number(e.target.value),
                                      },
                                    }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 self-end pb-1">
                          <input
                            type="checkbox"
                            checked={policyDraft.bookingManagement.triggerStrictAutoBackup}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      bookingManagement: {
                                        ...p.bookingManagement,
                                        triggerStrictAutoBackup: e.target.checked,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                          <span>Trigger Strict Auto-Backup</span>
                        </label>
                      </div>
                    )}

                    {mod.id === 'notifications' && (
                      <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/60 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={policyDraft.notifications.enabled}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p ? { ...p, notifications: { ...p.notifications, enabled: e.target.checked } } : p,
                              )
                            }
                          />
                          <span>Enable Notification Automation</span>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Cooldown (mins)</span>
                          <input
                            type="number"
                            min={15}
                            max={1440}
                            value={policyDraft.notifications.cooldownMinutes}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? { ...p, notifications: { ...p.notifications, cooldownMinutes: Number(e.target.value) } }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Min Wallet Alert (₹)</span>
                          <input
                            type="number"
                            min={5}
                            max={500}
                            value={policyDraft.notifications.minWalletInr}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? { ...p, notifications: { ...p.notifications, minWalletInr: Number(e.target.value) } }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={policyDraft.notifications.notifyLowWalletUsers}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      notifications: {
                                        ...p.notifications,
                                        notifyLowWalletUsers: e.target.checked,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                          <span>Notify Low-Wallet Patients</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={policyDraft.notifications.notifyLowWalletProviders}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      notifications: {
                                        ...p.notifications,
                                        notifyLowWalletProviders: e.target.checked,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                          <span>Notify Low-Wallet Providers</span>
                        </label>
                      </div>
                    )}

                    {mod.id === 'membershipVerification' && (
                      <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/60 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={policyDraft.membershipVerification.enabled}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      membershipVerification: {
                                        ...p.membershipVerification,
                                        enabled: e.target.checked,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                          <span>Enable Membership Verification</span>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Expiry Warning (days)</span>
                          <input
                            type="number"
                            min={1}
                            max={14}
                            value={policyDraft.membershipVerification.notifyExpiringSoonDays}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      membershipVerification: {
                                        ...p.membershipVerification,
                                        notifyExpiringSoonDays: Number(e.target.value),
                                      },
                                    }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <div className="space-y-1.5 self-end">
                          <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 block">
                            <input
                              type="checkbox"
                              checked={policyDraft.membershipVerification.autoExpirePastDue}
                              onChange={(e) =>
                                setPolicyDraft((p) =>
                                  p
                                    ? {
                                        ...p,
                                        membershipVerification: {
                                          ...p.membershipVerification,
                                          autoExpirePastDue: e.target.checked,
                                        },
                                      }
                                    : p,
                                )
                              }
                            />
                            <span>Auto-expire past-due passes</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 block">
                            <input
                              type="checkbox"
                              checked={policyDraft.membershipVerification.flagInactiveWithActiveBookings}
                              onChange={(e) =>
                                setPolicyDraft((p) =>
                                  p
                                    ? {
                                        ...p,
                                        membershipVerification: {
                                          ...p.membershipVerification,
                                          flagInactiveWithActiveBookings: e.target.checked,
                                        },
                                      }
                                    : p,
                                )
                              }
                            />
                            <span>Flag inactive w/ active bookings</span>
                          </label>
                        </div>
                      </div>
                    )}

                    {mod.id === 'reminders' && (
                      <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/60 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 sm:col-span-3">
                          <input
                            type="checkbox"
                            checked={policyDraft.reminders.enabled}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p ? { ...p, reminders: { ...p.reminders, enabled: e.target.checked } } : p,
                              )
                            }
                          />
                          <span>Enable Visit &amp; Medication Reminders</span>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Visit Lead (hrs)</span>
                          <input
                            type="number"
                            min={1}
                            max={72}
                            value={policyDraft.reminders.visitLeadHours}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? { ...p, reminders: { ...p.reminders, visitLeadHours: Number(e.target.value) } }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Cooldown (mins)</span>
                          <input
                            type="number"
                            min={15}
                            max={1440}
                            value={policyDraft.reminders.cooldownMinutes}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? { ...p, reminders: { ...p.reminders, cooldownMinutes: Number(e.target.value) } }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 self-end pb-1">
                          <input
                            type="checkbox"
                            checked={policyDraft.reminders.includeMedicationReminders}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      reminders: {
                                        ...p.reminders,
                                        includeMedicationReminders: e.target.checked,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                          <span>Include Medications</span>
                        </label>
                      </div>
                    )}

                    {mod.id === 'complaintEscalation' && (
                      <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/60 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100 sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={policyDraft.complaintEscalation.enabled}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      complaintEscalation: {
                                        ...p.complaintEscalation,
                                        enabled: e.target.checked,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                          <span>Enable Complaint Escalation</span>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Escalate After (mins)</span>
                          <input
                            type="number"
                            min={5}
                            max={720}
                            value={policyDraft.complaintEscalation.escalateAfterMinutes}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      complaintEscalation: {
                                        ...p.complaintEscalation,
                                        escalateAfterMinutes: Number(e.target.value),
                                      },
                                    }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Escalation Lead</span>
                          <input
                            type="text"
                            maxLength={80}
                            value={policyDraft.complaintEscalation.escalationLeadName}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      complaintEscalation: {
                                        ...p.complaintEscalation,
                                        escalationLeadName: e.target.value,
                                      },
                                    }
                                  : p,
                              )
                            }
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                          />
                        </label>
                        <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={policyDraft.complaintEscalation.autoEscalateCallbacks}
                            onChange={(e) =>
                              setPolicyDraft((p) =>
                                p
                                  ? {
                                      ...p,
                                      complaintEscalation: {
                                        ...p.complaintEscalation,
                                        autoEscalateCallbacks: e.target.checked,
                                      },
                                    }
                                  : p,
                              )
                            }
                          />
                          <span>Immediately escalate urgent human callback requests</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Eligible Queue Preview */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Live Eligible Queue ({mod.eligibleCount})
                    </div>
                    {mod.items.length === 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Nothing waiting in this automation queue.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {mod.items.map((item) => (
                          <li key={item.id} className="flex items-start justify-between gap-2 text-[11px]">
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {item.title}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 block truncate">
                                {item.detail}
                              </span>
                            </div>
                            <span className={`font-bold uppercase shrink-0 ${severityTextClass(item.severity)}`}>
                              {item.severity}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Save Rules Footer */}
          <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer">
              <input
                type="checkbox"
                checked={policyDraft.enabled}
                onChange={(e) =>
                  setPolicyDraft((p) => (p ? { ...p, enabled: e.target.checked } : p))
                }
              />
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>Master Automation Engine Enabled</span>
            </label>

            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Last updated by {overview.policy.updatedBy}</span>
              <button
                type="button"
                disabled={savingPolicy}
                onClick={() => void handleSavePolicy()}
                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white min-h-[38px] disabled:opacity-60"
              >
                {savingPolicy ? 'Saving…' : 'Save Automation Rules'}
              </button>
            </div>
          </div>

          {/* Recent Run History */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Automation Executions
            </h3>
            {overview.recentRuns.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No automation runs executed yet. Use Dry Run Preview or Run All Enabled above.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 px-2">Triggered By</th>
                      <th className="py-2 px-2">Modules</th>
                      <th className="py-2 pl-2 text-right">Actions Taken</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {overview.recentRuns.slice(0, 10).map((run) => (
                      <tr key={run.id}>
                        <td className="py-2 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {new Date(run.ranAt).toLocaleString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-2 px-2 text-slate-800 dark:text-slate-200">
                          {run.actorName}
                        </td>
                        <td className="py-2 px-2 text-slate-600 dark:text-slate-300">
                          {run.modulesRequested.map((id) => MODULE_META[id]?.shortLabel || id).join(', ')}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {run.totalActionsTaken}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
