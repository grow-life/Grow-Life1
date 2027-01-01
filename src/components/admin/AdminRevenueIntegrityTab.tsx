import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Coins,
  IndianRupee,
  RefreshCw,
  Scale,
  ScanSearch,
  ShieldCheck,
  TrendingUp,
  Video,
  Wallet,
} from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatInr, type AdminSubView } from './adminHelpers.ts';
import type {
  RevenueHealthBand,
  RevenueIntegrityOverview,
  RevenueIntegrityPolicyConfig,
  RevenueIntegrityWindow,
  RevenueLeakageItem,
  RevenueRemediationAction,
} from '../../types/revenueIntegrity.ts';

interface AdminRevenueIntegrityTabProps {
  authToken: string | null;
  onSelectSubView?: (view: AdminSubView) => void;
  onShowToast?: (msg: string) => void;
}

const WINDOW_OPTIONS: Array<{ id: RevenueIntegrityWindow; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All Time' },
];

type IssueFilter = 'all' | 'fees' | 'escrow' | 'mismatch';

function healthBandStyle(band: RevenueHealthBand): string {
  if (band === 'excellent') return 'text-emerald-700 dark:text-emerald-400';
  if (band === 'healthy') return 'text-teal-700 dark:text-teal-400';
  if (band === 'watch') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function severityStyle(severity: 'critical' | 'warning' | 'info'): string {
  if (severity === 'critical') {
    return 'border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/25 text-rose-800 dark:text-rose-300';
  }
  if (severity === 'warning') {
    return 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300';
  }
  return 'border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/25 text-sky-800 dark:text-sky-300';
}

function streamIcon(streamId: 'homeCare' | 'ambulance' | 'videoConsult') {
  if (streamId === 'ambulance') {
    return <Ambulance className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />;
  }
  if (streamId === 'videoConsult') {
    return <Video className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />;
  }
  return <Coins className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />;
}

export const AdminRevenueIntegrityTab: React.FC<AdminRevenueIntegrityTabProps> = ({
  authToken,
  onSelectSubView,
  onShowToast,
}) => {
  const [windowKey, setWindowKey] = useState<RevenueIntegrityWindow>('30d');
  const [data, setData] = useState<RevenueIntegrityOverview | null>(null);
  const [policyDraft, setPolicyDraft] = useState<RevenueIntegrityPolicyConfig | null>(null);
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('all');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(
    async (win: RevenueIntegrityWindow) => {
      if (!authToken) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/admin/revenue-integrity?window=${encodeURIComponent(win)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const body = (await res.json().catch(() => ({}))) as Partial<RevenueIntegrityOverview> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(body.error || 'Unable to load Revenue & Fee Integrity Engine.');
        }
        const overview = body as RevenueIntegrityOverview;
        setData(overview);
        setPolicyDraft(overview.policy);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch revenue integrity telemetry.');
      } finally {
        setLoading(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    void loadData(windowKey);
  }, [loadData, windowKey]);

  const handleRunAuditScan = async () => {
    if (!authToken) return;
    setScanning(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/revenue-integrity/audit-run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ window: windowKey }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        overview?: RevenueIntegrityOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Integrity audit scan failed.');
      if (body.overview) {
        setData(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      const msg = `Integrity scan saved (${body.overview?.kpis.integrityScore ?? 0}/100).`;
      setStatusMsg(msg);
      onShowToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audit scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleRemediate = async (
    action: RevenueRemediationAction,
    referenceId?: string,
    key?: string,
  ) => {
    if (!authToken) return;
    const busyKey = key || `${action}-${referenceId || 'bulk'}`;
    setBusyActionKey(busyKey);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/revenue-integrity/remediate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ action, referenceId, window: windowKey }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
        overview?: RevenueIntegrityOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Remediation action failed.');
      if (body.overview) {
        setData(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      const msg = body.message || 'Remediation completed.';
      setStatusMsg(msg);
      onShowToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete remediation.');
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleSavePolicy = async () => {
    if (!authToken || !policyDraft) return;
    setSavingPolicy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/revenue-integrity/policy?window=${encodeURIComponent(windowKey)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(policyDraft),
      });
      const body = (await res.json().catch(() => ({}))) as {
        overview?: RevenueIntegrityOverview;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Failed to save integrity policy.');
      if (body.overview) {
        setData(body.overview);
        setPolicyDraft(body.overview.policy);
      }
      const msg = 'Fee Integrity thresholds updated.';
      setStatusMsg(msg);
      onShowToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const filteredIssues = useMemo<RevenueLeakageItem[]>(() => {
    if (!data) return [];
    return data.leakageItems.filter((item) => {
      if (issueFilter === 'all') return true;
      if (issueFilter === 'fees') {
        return (
          item.kind === 'missed_patient_fee' ||
          item.kind === 'missed_provider_fee' ||
          item.kind === 'missed_both_fees' ||
          item.kind === 'video_fee_missing'
        );
      }
      if (issueFilter === 'escrow') return item.kind === 'stuck_escrow';
      return item.kind === 'payout_mismatch';
    });
  }, [data, issueFilter]);

  if (loading && !data) {
    return (
      <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Analyzing per-side ₹5 fees, escrows, refund velocity, and revenue projections…
      </section>
    );
  }

  return (
    <div className="space-y-5" data-testid="admin-revenue-integrity-tab">
      {/* Header */}
      <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Revenue, Leakage &amp; Fee Integrity Engine</span>
              {data && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={`font-mono font-bold uppercase ${healthBandStyle(data.kpis.healthBand)}`}>
                    Score {data.kpis.integrityScore}/100 ({data.kpis.healthBand})
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Dual-Side ₹{data?.policy.perSideFeeInr ?? 5} Platform Fee &amp; Net Revenue Audit
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Audits every patient, provider, and ambulance wallet debit, catches missed fees, stuck escrows, refund spikes, and payout mismatches, and projects daily/monthly net revenue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Revenue integrity time window"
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
              onClick={() => void handleRunAuditScan()}
              disabled={scanning}
              data-testid="revenue-run-audit-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[38px]"
            >
              <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" />
              {scanning ? 'Scanning…' : 'Run Audit Scan'}
            </button>

            <button
              type="button"
              onClick={() => void loadData(windowKey)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap min-h-[38px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        {data?.lastAuditRun && (
          <p className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            Last saved snapshot: {new Date(data.lastAuditRun.ranAt).toLocaleString('en-IN')} by{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-300">{data.lastAuditRun.actorName}</span> ·{' '}
            {data.lastAuditRun.issuesFound} issue(s) · {formatInr(data.lastAuditRun.totalLeakageInr)} leakage/delta ({data.lastAuditRun.window.toUpperCase()}).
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
                Dual-Side Fee Capture
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {data.kpis.feeCaptureRatePct}%
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {formatInr(data.kpis.collectedDualFeesInr)} / {formatInr(data.kpis.expectedDualFeesInr)}
              </span>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Fee Leakage Found
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-rose-700 dark:text-rose-400">
                {formatInr(data.kpis.totalLeakageInr)}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {data.kpis.missedFeeCount} short fee event(s)
              </span>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Stuck Escrows
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                {data.kpis.stuckEscrowCount}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {formatInr(data.kpis.stuckEscrowInr)} held &gt;{data.policy.stuckEscrowHours}h
              </span>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Refund Rate &amp; Spike
              </span>
              <span
                className={`mt-1 block font-mono text-xl font-bold tabular-nums ${
                  data.kpis.isRefundSpike
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {data.kpis.refundRatePct}%
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {data.kpis.isRefundSpike ? 'Spike detected' : `Normal (limit ${data.policy.refundSpikeRatePct}%)`}
              </span>
            </div>

            <div className="col-span-2 lg:col-span-1 rounded-2xl border border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/35 p-4">
              <span className="block text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                Projected Monthly Net
              </span>
              <span className="mt-1 block font-mono text-xl font-bold tabular-nums text-emerald-900 dark:text-emerald-200">
                {formatInr(data.kpis.projectedMonthlyNetInr)}
              </span>
              <span className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 tabular-nums">
                {formatInr(data.kpis.projectedDailyNetInr)} / day run-rate
              </span>
            </div>
          </div>

          {/* Per-Side ₹5 Fee Matrix */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Per-Side ₹{data.policy.perSideFeeInr} Fee Matrix by Revenue Stream
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Verifies ₹{data.policy.perSideFeeInr} from patient wallet AND ₹{data.policy.perSideFeeInr} from provider/ambulance wallet on every completed booking.
                </p>
              </div>
              <button
                type="button"
                disabled={busyActionKey === 'notify_low_wallet_fees-bulk'}
                onClick={() => void handleRemediate('notify_low_wallet_fees')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 whitespace-nowrap min-h-[36px]"
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                {busyActionKey === 'notify_low_wallet_fees-bulk'
                  ? 'Sending…'
                  : 'Notify Low-Balance Wallets'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-semibold">Stream</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Completed</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Patient ₹{data.policy.perSideFeeInr}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Provider ₹{data.policy.perSideFeeInr}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Leakage</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Capture</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {data.streams.map((s) => (
                    <tr key={s.streamId} className="text-slate-800 dark:text-slate-200">
                      <td className="py-3 pr-3 font-semibold">
                        <span className="inline-flex items-center gap-2">
                          {streamIcon(s.streamId)}
                          {s.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{s.completedCount}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatInr(s.collectedPatientFeesInr)}{' '}
                        <span className="text-slate-400">/ {formatInr(s.expectedPatientFeesInr)}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatInr(s.collectedProviderFeesInr)}{' '}
                        <span className="text-slate-400">/ {formatInr(s.expectedProviderFeesInr)}</span>
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-bold tabular-nums ${
                          s.leakageInr > 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatInr(s.leakageInr)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono font-bold tabular-nums">
                        {s.captureRatePct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Daily & Monthly Net Revenue Projection Chart */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    Daily Net Revenue &amp; Refund Activity
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Dual-side platform fees + Care Pass MRR share minus estimated 2% payment gateway overhead.
                  </p>
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Confidence: {data.projection.confidenceLabel.replace('_', ' ')}
                </span>
              </div>

              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.dailySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#64748b" />
                    <YAxis tick={{ fontSize: 11 }} stroke="#64748b" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="refundsInr" name="Refunds (₹)" fill="#f43f5e" opacity={0.65} radius={[4, 4, 0, 0]} />
                    <Area
                      type="monotone"
                      dataKey="netRevenueInr"
                      name="Net Revenue (₹)"
                      stroke="#059669"
                      strokeWidth={2}
                      fill="#10b981"
                      fillOpacity={0.18}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-4 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                30-Day Run-Rate Projection
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Home Care ₹{data.policy.perSideFeeInr}+₹{data.policy.perSideFeeInr} Fees</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatInr(data.projection.monthlyBreakdown.homeCareDualFeesInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Ambulance ₹{data.policy.perSideFeeInr}+₹{data.policy.perSideFeeInr} Fees</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatInr(data.projection.monthlyBreakdown.ambulanceDualFeesInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Video Consult Fees</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatInr(data.projection.monthlyBreakdown.videoDualFeesInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">
                    Care Pass MRR ({data.projection.activeCarePassesCount})
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatInr(data.projection.monthlyBreakdown.carePassMrrInr)}
                  </span>
                </div>
                <div className="flex justify-between text-rose-700 dark:text-rose-400">
                  <span>Gateway Overhead (est. 2%)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    -{formatInr(data.projection.monthlyBreakdown.estimatedGatewayDragInr)}
                  </span>
                </div>
                <div className="flex justify-between text-rose-700 dark:text-rose-400">
                  <span>Refund Friction Drag</span>
                  <span className="font-mono font-semibold tabular-nums">
                    -{formatInr(data.projection.monthlyBreakdown.projectedRefundDragInr)}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-between items-baseline">
                  <span className="font-bold text-slate-900 dark:text-white">Projected Monthly Net</span>
                  <span className="font-mono text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatInr(data.projection.projectedMonthlyNetInr)}
                  </span>
                </div>
                {data.projection.projectedRecoverableUpsideInr > 0 && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-[11px] text-emerald-900 dark:text-emerald-200">
                    Fixing detected leakage adds up to{' '}
                    <span className="font-mono font-bold">
                      +{formatInr(data.projection.projectedRecoverableUpsideInr)}/mo
                    </span>{' '}
                    in net fee recovery.
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Refund Spike + Wallet Fee Exposure */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <AlertTriangle
                    className={`w-4 h-4 ${
                      data.refundSpike.isSpike
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  Refund Spike Monitor
                </h3>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums">
                  {data.refundSpike.weekOverWeekPct >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  )}
                  {data.refundSpike.weekOverWeekPct}% WoW
                </span>
              </div>

              {data.refundSpike.spikeReason ? (
                <p className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                  {data.refundSpike.spikeReason}
                </p>
              ) : (
                <p className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Refund velocity is within normal operating limits ({data.refundSpike.refundRatePct}% vs {data.refundSpike.thresholdRatePct}%).
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <span className="text-slate-500 dark:text-slate-400 block">Last 7 Days</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatInr(data.refundSpike.recent7dInr)} ({data.refundSpike.recent7dCount})
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <span className="text-slate-500 dark:text-slate-400 block">Previous 7 Days</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatInr(data.refundSpike.prev7dInr)} ({data.refundSpike.prev7dCount})
                  </span>
                </div>
              </div>

              {data.refundSpike.topReasons.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Top Refund Drivers</span>
                  {data.refundSpike.topReasons.map((r) => (
                    <div key={r.reason} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                      <span className="truncate capitalize">{r.reason}</span>
                      <span className="font-mono tabular-nums whitespace-nowrap">
                        {r.count} · {formatInr(r.totalInr)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  Wallet Fee Exposure &amp; Ledger
                </h3>
                {onSelectSubView && (
                  <button
                    type="button"
                    onClick={() => onSelectSubView('treasury')}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Open Treasury →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Patients &lt;₹{data.policy.lowWalletThresholdInr}</span>
                  <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {data.walletExposure.patientsBelowFeeCount}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Providers &lt;₹{data.policy.lowWalletThresholdInr}</span>
                  <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {data.walletExposure.providersBelowFeeCount}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Ambulances &lt;₹{data.policy.lowWalletThresholdInr}</span>
                  <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {data.walletExposure.ambulancesBelowFeeCount}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Ledger Fee Debits Recorded</span>
                  <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatInr(data.walletExposure.ledgerFeeCreditsRecordedInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Ledger Payouts Disbursed</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatInr(data.walletExposure.ledgerPayoutsDisbursedInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Open Escrow Float</span>
                  <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    {formatInr(data.walletExposure.totalEscrowHeldInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Patient + Provider Wallet Float</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatInr(data.walletExposure.patientWalletsTotalInr + data.walletExposure.staffWalletsTotalInr)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Leakage, Stuck Escrows & Payout Mismatches Queue */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Leakage, Stuck Escrow &amp; Payout Mismatch Queue ({filteredIssues.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  1-click auditable remediation to recover missed ₹{data.policy.perSideFeeInr} fees, release stuck completed escrows, and reconcile settlement math.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'all', label: 'All Issues' },
                  { id: 'fees', label: 'Missed Fees' },
                  { id: 'escrow', label: 'Stuck Escrows' },
                  { id: 'mismatch', label: 'Mismatches' },
                ] as Array<{ id: IssueFilter; label: string }>).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={issueFilter === tab.id}
                    onClick={() => setIssueFilter(tab.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                      issueFilter === tab.id
                        ? 'bg-emerald-700 text-white'
                        : 'border border-[#D5E0D9] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredIssues.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25 p-6 text-center text-xs text-emerald-900 dark:text-emerald-200">
                <ShieldCheck className="w-6 h-6 mx-auto mb-1.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Zero revenue integrity issues detected in this view. All per-side ₹{data.policy.perSideFeeInr} fees, escrows, and payouts look reconciled.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredIssues.map((item) => {
                  const recoverBusy = busyActionKey === `recover_visit_fee-${item.referenceId}`;
                  const escrowBusy = busyActionKey === `release_stuck_escrow-${item.referenceId}`;
                  const mismatchBusy = busyActionKey === `reconcile_mismatch-${item.referenceId}`;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between ${severityStyle(item.severity)}`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                          <span className="uppercase">{item.severity}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{item.referenceId}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.serviceName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Δ {formatInr(item.deltaInr)}</span>
                        </div>
                        <p className="text-xs opacity-90">{item.reason}</p>
                        <p className="text-[11px] opacity-75">
                          Patient: {item.patientName} · Provider: {item.staffName} · Age: {item.ageHours}h
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {item.canRecoverFee && (
                          <button
                            type="button"
                            disabled={recoverBusy}
                            onClick={() => void handleRemediate('recover_visit_fee', item.referenceId)}
                            className="rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap min-h-[34px]"
                          >
                            {recoverBusy ? 'Recovering…' : 'Recover Fee'}
                          </button>
                        )}
                        {item.canReleaseEscrow && (
                          <button
                            type="button"
                            disabled={escrowBusy}
                            onClick={() => void handleRemediate('release_stuck_escrow', item.referenceId)}
                            className="rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap min-h-[34px]"
                          >
                            {escrowBusy ? 'Releasing…' : 'Release Escrow'}
                          </button>
                        )}
                        {item.canReconcileMismatch && (
                          <button
                            type="button"
                            disabled={mismatchBusy}
                            onClick={() => void handleRemediate('reconcile_mismatch', item.referenceId)}
                            className="rounded-lg bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap min-h-[34px]"
                          >
                            {mismatchBusy ? 'Reconciling…' : 'Reconcile Payout'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Threshold Policy Controls */}
          {policyDraft && (
            <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Fee Integrity &amp; Alert Thresholds
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Controls how aggressively the engine flags stuck escrows, refund spikes, payout mismatches, and low-balance wallets.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={() => void handleSavePolicy()}
                  data-testid="revenue-save-policy-btn"
                  className="rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[38px]"
                >
                  {savingPolicy ? 'Saving…' : 'Save Thresholds'}
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Per-Side Fee (₹)</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={policyDraft.perSideFeeInr}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, perSideFeeInr: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Stuck Escrow Hours</span>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={policyDraft.stuckEscrowHours}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, stuckEscrowHours: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Refund Spike Rate (%)</span>
                  <input
                    type="number"
                    min={2}
                    max={80}
                    value={policyDraft.refundSpikeRatePct}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, refundSpikeRatePct: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Payout Tolerance (₹)</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={policyDraft.payoutMismatchToleranceInr}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        payoutMismatchToleranceInr: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Low Wallet Alert (₹)</span>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={policyDraft.lowWalletThresholdInr}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        lowWalletThresholdInr: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Care Pass MRR / User (₹)</span>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={policyDraft.carePassMonthlyFeeInr}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        carePassMonthlyFeeInr: Number(e.target.value),
                      })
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
