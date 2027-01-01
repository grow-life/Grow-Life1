import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Lock,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatInr, type AdminSubView } from './adminHelpers.ts';
import type {
  FraudDispositionStatus,
  FraudRiskActionType,
  FraudRiskAlertItem,
  FraudRiskBand,
  FraudRiskCategory,
  FraudRiskOverview,
  FraudRiskPolicyConfig,
  FraudRiskSeverity,
  FraudRiskWindow,
} from '../../types/fraudRisk.ts';

interface AdminFraudRiskTabProps {
  authToken: string | null;
  onSelectSubView?: (view: AdminSubView) => void;
  onShowToast?: (msg: string) => void;
}

const WINDOW_OPTIONS: Array<{ id: FraudRiskWindow; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All Time' },
];

type StatusFilter = 'active' | 'all' | 'escalated' | 'reviewed' | 'dismissed';

function riskBandText(band: FraudRiskBand): string {
  if (band === 'safe') return 'text-emerald-700 dark:text-emerald-400';
  if (band === 'guarded') return 'text-teal-700 dark:text-teal-400';
  if (band === 'elevated') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function severityCardClass(severity: FraudRiskSeverity, status: FraudDispositionStatus): string {
  if (status === 'dismissed' || status === 'reviewed') {
    return 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300';
  }
  if (severity === 'critical') {
    return 'border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/25 text-rose-900 dark:text-rose-200';
  }
  if (severity === 'high') {
    return 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200';
  }
  return 'border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/25 text-sky-900 dark:text-sky-200';
}

export const AdminFraudRiskTab: React.FC<AdminFraudRiskTabProps> = ({
  authToken,
  onSelectSubView,
  onShowToast,
}) => {
  const [windowKey, setWindowKey] = useState<FraudRiskWindow>('30d');
  const [data, setData] = useState<FraudRiskOverview | null>(null);
  const [policyDraft, setPolicyDraft] = useState<FraudRiskPolicyConfig | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | FraudRiskCategory>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(
    async (win: FraudRiskWindow) => {
      if (!authToken) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/admin/fraud-risk?window=${encodeURIComponent(win)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const body = (await res.json().catch(() => ({}))) as Partial<FraudRiskOverview> & {
          error?: string;
        };
        if (!res.ok) throw new Error(body.error || 'Unable to load Fraud & Risk Engine.');
        const overview = body as FraudRiskOverview;
        setData(overview);
        setPolicyDraft(overview.policy);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch fraud & risk signals.');
      } finally {
        setLoading(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    void loadData(windowKey);
  }, [loadData, windowKey]);

  const handleRunScan = async () => {
    if (!authToken) return;
    setScanning(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/fraud-risk/scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ window: windowKey }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        overview?: FraudRiskOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Risk scan failed.');
      if (body.overview) {
        setData(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      const msg = `Risk scan completed (Score ${body.overview?.kpis.platformRiskScore ?? 0}/100).`;
      setStatusMsg(msg);
      onShowToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run risk scan.');
    } finally {
      setScanning(false);
    }
  };

  const handleAction = async (
    action: FraudRiskActionType,
    opts: { alertId?: string; userId?: string; note?: string },
  ) => {
    if (!authToken) return;
    const key = `${action}-${opts.alertId || opts.userId || 'x'}`;
    setBusyKey(key);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/fraud-risk/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ action, ...opts, window: windowKey }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
        overview?: FraudRiskOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Risk action failed.');
      if (body.overview) {
        setData(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      const msg = body.message || 'Risk action completed.';
      setStatusMsg(msg);
      onShowToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not execute risk action.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSavePolicy = async () => {
    if (!authToken || !policyDraft) return;
    setSavingPolicy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/fraud-risk/policy?window=${encodeURIComponent(windowKey)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(policyDraft),
      });
      const body = (await res.json().catch(() => ({}))) as {
        overview?: FraudRiskOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Failed to save risk thresholds.');
      if (body.overview) {
        setData(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      const msg = 'Fraud & Risk thresholds updated.';
      setStatusMsg(msg);
      onShowToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const filteredAlerts = useMemo<FraudRiskAlertItem[]>(() => {
    if (!data) return [];
    return data.alerts.filter((alert) => {
      if (categoryFilter !== 'all' && alert.category !== categoryFilter) return false;
      if (statusFilter === 'active') return alert.status === 'open' || alert.status === 'escalated';
      if (statusFilter === 'all') return true;
      return alert.status === statusFilter;
    });
  }, [categoryFilter, data, statusFilter]);

  if (loading && !data) {
    return (
      <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Scanning wallets, cancellations, referrals, GPS speeds, and audit events…
      </section>
    );
  }

  return (
    <div className="space-y-5" data-testid="admin-fraud-risk-tab">
      {/* Header */}
      <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Fraud, Abuse &amp; Risk Intelligence Engine</span>
              {data && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={`font-mono font-bold uppercase ${riskBandText(data.kpis.riskBand)}`}>
                    Risk {data.kpis.platformRiskScore}/100 ({data.kpis.riskBand})
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Real-Time Threat Scoring, Wallet Holds &amp; Abuse Detection
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Detects wallet top-up bursts, cancellation abuse, referral/device collisions, conduct &amp; off-platform bypass blocks, mock GPS spikes, and unverified provider duty activity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Fraud risk time window"
              className="inline-flex items-center rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-1"
            >
              {WINDOW_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={windowKey === opt.id}
                  onClick={() => setWindowKey(opt.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    windowKey === opt.id
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleRunScan()}
              data-testid="fraud-run-scan-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[38px]"
            >
              <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" />
              {scanning ? 'Scanning…' : 'Run Risk Scan'}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadData(windowKey)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap min-h-[38px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        {data?.lastScan && (
          <p className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            Last scan: {new Date(data.lastScan.ranAt).toLocaleString('en-IN')} by{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-300">{data.lastScan.actorName}</span> ·{' '}
            {data.lastScan.openAlertsCount} open alert(s) · {data.lastScan.highRiskEntitiesCount} high-risk account(s) ({data.lastScan.window.toUpperCase()}).
          </p>
        )}
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      {data && (
        <>
          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Platform Risk Score
              </span>
              <span className={`mt-1 block font-mono text-xl font-bold tabular-nums ${riskBandText(data.kpis.riskBand)}`}>
                {data.kpis.platformRiskScore}/100
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                {data.kpis.riskBand} posture
              </span>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Open Risk Alerts
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                {data.kpis.openAlertsCount}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {data.kpis.criticalAlertsCount} critical severity
              </span>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                High-Risk Accounts
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-rose-700 dark:text-rose-400">
                {data.kpis.highRiskEntitiesCount}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Cutoff ≥ {data.policy.highRiskScoreCutoff}
              </span>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Wallets Held / Locked
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {data.kpis.walletsLockedCount}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {data.kpis.flaggedReferralsCount} flagged referral(s)
              </span>
            </div>

            <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Blocked Security Events
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-sky-700 dark:text-sky-400">
                {data.kpis.blockedSecurityEventsCount}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {data.kpis.dismissedCount} dismissed
              </span>
            </div>
          </div>

          {/* Risk Category Chart + High-Risk Entity Leaderboard */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                    <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    Active Risk Signals by Category
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click a category chip below to isolate specific fraud vectors.
                  </p>
                </div>
              </div>
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.categories} margin={{ top: 8, right: 8, left: -16, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10 }}
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      stroke="#64748b"
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748b" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="openCount" name="Open Alerts" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="criticalCount" name="Critical" fill="#e11d48" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-5 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  High-Risk Entities ({data.highRiskEntities.length})
                </h3>
                {onSelectSubView && (
                  <button
                    type="button"
                    onClick={() => onSelectSubView('users')}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Manage Users →
                  </button>
                )}
              </div>

              {data.highRiskEntities.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25 p-5 text-center text-xs text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  No high-risk accounts flagged in this window.
                </div>
              ) : (
                <div className="space-y-2 max-h-[245px] overflow-y-auto pr-1">
                  {data.highRiskEntities.slice(0, 8).map((entity) => {
                    const targetId = entity.userIdForLock || entity.entityId;
                    const lockBusy =
                      busyKey === `lock_wallet-${targetId}` || busyKey === `unlock_wallet-${targetId}`;
                    return (
                      <div
                        key={`${entity.entityType}-${entity.entityId}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white truncate">
                            <span className="truncate">{entity.name}</span>
                            <span className={`font-mono text-[11px] font-bold shrink-0 ${riskBandText(entity.riskBand)}`}>
                              {entity.riskScore}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {entity.role} · {entity.alertCount} alert(s) · {formatInr(entity.walletBalanceInr)}
                            {entity.walletLocked ? ' · LOCKED' : ''}
                          </p>
                        </div>

                        {entity.canLockWallet && entity.userIdForLock && (
                          <button
                            type="button"
                            disabled={lockBusy}
                            onClick={() =>
                              void handleAction(
                                entity.walletLocked ? 'unlock_wallet' : 'lock_wallet',
                                { userId: entity.userIdForLock },
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                              entity.walletLocked
                                ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                : 'bg-rose-600 hover:bg-rose-700 text-white'
                            }`}
                          >
                            {entity.walletLocked ? (
                              <>
                                <Unlock className="w-3 h-3" aria-hidden="true" />
                                Unlock
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" aria-hidden="true" />
                                Hold Wallet
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Interactive Risk Alerts Queue */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Risk Investigation Queue ({filteredAlerts.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Review evidence, escalate suspicious actors, dismiss false positives, or hold wallets in one click.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['active', 'escalated', 'reviewed', 'dismissed', 'all'] as StatusFilter[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={statusFilter === st}
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold capitalize whitespace-nowrap ${
                      statusFilter === st
                        ? 'bg-emerald-700 text-white'
                        : 'border border-[#D5E0D9] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={categoryFilter === 'all'}
                onClick={() => setCategoryFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  categoryFilter === 'all'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                All Categories
              </button>
              {data.categories.map((cat) => (
                <button
                  key={cat.category}
                  type="button"
                  aria-pressed={categoryFilter === cat.category}
                  onClick={() => setCategoryFilter(cat.category)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    categoryFilter === cat.category
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat.label} ({cat.openCount})
                </button>
              ))}
            </div>

            {filteredAlerts.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25 p-6 text-center text-xs text-emerald-900 dark:text-emerald-200">
                <ShieldCheck className="w-6 h-6 mx-auto mb-1.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                No fraud or risk alerts match this filter. Platform activity looks healthy.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredAlerts.map((alert) => {
                  const isBusy = busyKey?.endsWith(alert.id) || (alert.userIdForLock ? busyKey?.endsWith(alert.userIdForLock) : false);
                  return (
                    <div
                      key={alert.id}
                      className={`rounded-xl border p-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between ${severityCardClass(alert.severity, alert.status)}`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                          <span className="uppercase">{alert.severity}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">Score {alert.score}</span>
                          <span aria-hidden="true">·</span>
                          <span>{alert.title}</span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase text-[10px] opacity-75">{alert.status}</span>
                        </div>
                        <p className="text-xs opacity-90">{alert.evidence}</p>
                        <p className="text-[11px] opacity-75">
                          Entity: <span className="font-semibold">{alert.entityName}</span> ({alert.entityRole}) · {alert.recommendedAction}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {alert.canLockWallet && alert.userIdForLock && (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() =>
                              void handleAction(
                                alert.walletLocked ? 'unlock_wallet' : 'lock_wallet',
                                { userId: alert.userIdForLock, alertId: alert.id },
                              )
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap min-h-[34px] ${
                              alert.walletLocked
                                ? 'bg-emerald-700 hover:bg-emerald-800'
                                : 'bg-rose-600 hover:bg-rose-700'
                            }`}
                          >
                            {alert.walletLocked ? 'Unlock Wallet' : 'Lock Wallet'}
                          </button>
                        )}
                        {alert.status !== 'escalated' && alert.status !== 'dismissed' && (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleAction('escalate_alert', { alertId: alert.id })}
                            className="rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap min-h-[34px]"
                          >
                            Escalate
                          </button>
                        )}
                        {alert.status !== 'reviewed' && alert.status !== 'dismissed' && (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleAction('mark_reviewed', { alertId: alert.id })}
                            className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap min-h-[34px]"
                          >
                            Mark Reviewed
                          </button>
                        )}
                        {alert.status !== 'dismissed' ? (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleAction('dismiss_alert', { alertId: alert.id })}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap min-h-[34px]"
                          >
                            Dismiss
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleAction('reopen_alert', { alertId: alert.id })}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap min-h-[34px]"
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Policy Controls */}
          {policyDraft && (
            <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Risk Detection Thresholds
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tune sensitivity for wallet velocity, cancellation rates, referral bursts, mock GPS speed, and conduct strikes.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={() => void handleSavePolicy()}
                  data-testid="fraud-save-policy-btn"
                  className="rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[38px]"
                >
                  {savingPolicy ? 'Saving…' : 'Save Rules'}
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Max Top-Ups / 24h</span>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={policyDraft.walletTopup24hMaxCount}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, walletTopup24hMaxCount: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Max Credit Volume / 24h (₹)</span>
                  <input
                    type="number"
                    min={500}
                    max={100000}
                    value={policyDraft.walletTopup24hMaxInr}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, walletTopup24hMaxInr: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Cancellation Abuse (%)</span>
                  <input
                    type="number"
                    min={10}
                    max={95}
                    value={policyDraft.cancellationAbuseRatePct}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, cancellationAbuseRatePct: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Referral Burst Limit</span>
                  <input
                    type="number"
                    min={2}
                    max={25}
                    value={policyDraft.referralBurstCount}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, referralBurstCount: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Max GPS Speed (km/h)</span>
                  <input
                    type="number"
                    min={60}
                    max={300}
                    value={policyDraft.gpsMaxSpeedKmh}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, gpsMaxSpeedKmh: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">High-Risk Score Cutoff</span>
                  <input
                    type="number"
                    min={25}
                    max={95}
                    value={policyDraft.highRiskScoreCutoff}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, highRiskScoreCutoff: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
