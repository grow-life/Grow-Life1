import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Gauge,
  IndianRupee,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminAutoBackupPanel } from './AdminAutoBackupPanel.tsx';
import { formatInr, type AdminSubView } from './adminHelpers.ts';
import type {
  OperationalAnomalySeverity,
  OperationalIntelligenceSnapshot,
  OperationalTargetView,
  OperationalWindow,
} from '../../types/operationalIntelligence.ts';

interface AdminOperationalIntelligenceTabProps {
  authToken: string | null;
  onSelectSubView: (view: AdminSubView) => void;
  onShowToast?: (msg: string) => void;
}

const WINDOW_OPTIONS: Array<{ id: OperationalWindow; label: string }> = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
];

const SEVERITY_FILTERS: Array<{ id: 'all' | OperationalAnomalySeverity; label: string }> = [
  { id: 'all', label: 'All Signals' },
  { id: 'critical', label: 'Critical' },
  { id: 'warning', label: 'Warnings' },
  { id: 'info', label: 'Info' },
];

function scoreToneClass(score: number): string {
  if (score >= 82) return 'text-emerald-700 dark:text-emerald-400';
  if (score >= 60) return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function barFillClass(score: number): string {
  if (score >= 82) return 'bg-emerald-600 dark:bg-emerald-500';
  if (score >= 60) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-rose-500 dark:bg-rose-400';
}

function severityAccentClass(severity: OperationalAnomalySeverity): string {
  if (severity === 'critical') return 'border-l-rose-500 bg-rose-50/45 dark:bg-rose-950/20';
  if (severity === 'warning') return 'border-l-amber-500 bg-amber-50/40 dark:bg-amber-950/15';
  return 'border-l-sky-500 bg-sky-50/35 dark:bg-sky-950/15';
}

function severityTextClass(severity: OperationalAnomalySeverity): string {
  if (severity === 'critical') return 'text-rose-700 dark:text-rose-400';
  if (severity === 'warning') return 'text-amber-700 dark:text-amber-400';
  return 'text-sky-700 dark:text-sky-400';
}

export const AdminOperationalIntelligenceTab: React.FC<AdminOperationalIntelligenceTabProps> = ({
  authToken,
  onSelectSubView,
  onShowToast,
}) => {
  const [windowKey, setWindowKey] = useState<OperationalWindow>('30d');
  const [snapshot, setSnapshot] = useState<OperationalIntelligenceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<'all' | OperationalAnomalySeverity>('all');

  const fetchIntelligence = useCallback(
    async (win: OperationalWindow) => {
      if (!authToken) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/admin/operational-intelligence?window=${encodeURIComponent(win)}`,
          { headers: { Authorization: `Bearer ${authToken}` } },
        );
        const body = (await res.json().catch(() => ({}))) as Partial<OperationalIntelligenceSnapshot> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(body.error || 'Unable to compute operational intelligence.');
        }
        setSnapshot(body as OperationalIntelligenceSnapshot);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load intelligence snapshot.');
      } finally {
        setLoading(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    void fetchIntelligence(windowKey);
  }, [fetchIntelligence, windowKey]);

  const filteredAnomalies = useMemo(() => {
    if (!snapshot) return [];
    if (severityFilter === 'all') return snapshot.anomalies;
    return snapshot.anomalies.filter((a) => a.severity === severityFilter);
  }, [severityFilter, snapshot]);

  const topServiceBars = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.byService.slice(0, 6).map((s) => ({
      name: s.shortName,
      visits: s.totalVisits,
      revenue: s.grossVolumeInr,
      fees: s.dualFeesCollectedInr,
    }));
  }, [snapshot]);

  const handleExportReport = () => {
    if (!snapshot) return;
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grow-life-operational-intelligence-${snapshot.window}-${snapshot.generatedAt.slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onShowToast?.('Operational intelligence report exported.');
  };

  const navigateTarget = (target: OperationalTargetView) => {
    onSelectSubView(target);
  };

  return (
    <div className="space-y-5" data-testid="admin-operational-intelligence">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Gauge className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Operational Intelligence</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                Live Dispatch, Fleet, SLA &amp; ₹5+₹5 Fee Telemetry
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              System Health &amp; Anomaly Command
            </h2>
            {snapshot && (
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Updated {new Date(snapshot.generatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                {' · '}
                {snapshot.dispatchSla.totalVisits} bookings in window
                {' · '}
                {snapshot.anomalies.length} active signal{snapshot.anomalies.length === 1 ? '' : 's'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Intelligence time window"
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
            >
              {WINDOW_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={windowKey === opt.id}
                  onClick={() => setWindowKey(opt.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[34px] ${
                    windowKey === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!snapshot}
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchIntelligence(windowKey)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white min-h-[40px] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Recompute</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 px-4 py-2.5 text-xs font-medium text-rose-900 dark:text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>

      {!snapshot && loading ? (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Computing live operational intelligence…
        </div>
      ) : !snapshot ? null : (
        <>
          {/* Composite Health Score & Weighted Sub-scores */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-4 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Composite Operations Score
                </p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span
                    data-testid="oi-overall-score"
                    className={`text-5xl font-bold font-mono tabular-nums tracking-tight ${scoreToneClass(snapshot.health.overallScore)}`}
                  >
                    {snapshot.health.overallScore}
                  </span>
                  <span className="text-sm font-medium text-slate-400">/ 100</span>
                </div>
                <p className="mt-2 text-xs font-semibold capitalize text-slate-800 dark:text-slate-100">
                  Status: {snapshot.health.status}
                  <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    Weighted across 5 live operational pillars
                  </span>
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">On-Time Rate</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white text-base">
                    {snapshot.dispatchSla.onTimeRatePct}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">₹5+₹5 Fee Integrity</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white text-base">
                    {snapshot.feeReconciliation.reconciliationRatePct}%
                  </span>
                </div>
              </div>
            </div>

            <div className="xl:col-span-8 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pillar Breakdown
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Live rule-weighted telemetry
                </span>
              </div>
              <div className="space-y-3">
                {snapshot.health.components.map((comp) => (
                  <div key={comp.id} className="space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {comp.label}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {comp.summary}
                        </span>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                        {comp.score}%
                        <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                          ({comp.weightPct}% wt)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${barFillClass(comp.score)}`}
                        style={{ width: `${comp.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Key Operational KPI Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Completion Rate</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {snapshot.dispatchSla.completionRatePct}%
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {snapshot.dispatchSla.completedVisits} completed · {snapshot.dispatchSla.activeVisits} active
              </p>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Avg ETA / Delay</span>
                <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {snapshot.dispatchSla.avgEtaMinutes > 0 ? `${snapshot.dispatchSla.avgEtaMinutes}m` : '—'}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {snapshot.dispatchSla.delayedVisits} delayed · {snapshot.dispatchSla.reassignedCount} backup shifted
              </p>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>₹5+₹5 Fees Collected</span>
                <IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatInr(snapshot.feeReconciliation.actualTotalFeesInr)}
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Expected {formatInr(snapshot.feeReconciliation.expectedTotalFeesInr)}
                {snapshot.feeReconciliation.shortfallInr > 0
                  ? ` · Short ${formatInr(snapshot.feeReconciliation.shortfallInr)}`
                  : ' · Balanced'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Support Resolution</span>
                <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {snapshot.supportSla.resolutionRatePct}%
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {snapshot.supportSla.openTickets} open · {snapshot.supportSla.callbackRequestsOpen} callbacks
              </p>
            </div>
          </div>

          {/* Anomaly & Risk Queue */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  Live Anomaly &amp; Risk Signals
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Automatically prioritized from dispatch queues, ambulance coverage, wallet minimums, and support tickets.
                </p>
              </div>
              <div
                role="group"
                aria-label="Filter anomaly severity"
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
              >
                {SEVERITY_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={severityFilter === f.id}
                    onClick={() => setSeverityFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[32px] ${
                      severityFilter === f.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAnomalies.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D5E0D9] dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No active operational signals in this severity filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredAnomalies.map((anom) => (
                  <div
                    key={anom.id}
                    className={`rounded-xl border border-[#E3ECE6] dark:border-slate-800 border-l-4 p-4 flex flex-col justify-between gap-3 ${severityAccentClass(anom.severity)}`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className={`font-bold uppercase tracking-wide ${severityTextClass(anom.severity)}`}>
                          {anom.severity}
                          <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-slate-500 dark:text-slate-400 capitalize font-medium normal-case">
                            {anom.category}
                          </span>
                        </span>
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {anom.metricValue}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {anom.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {anom.detail}
                      </p>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => navigateTarget(anom.targetView)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline min-h-[32px]"
                      >
                        <span>{anom.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Auto-Backup Dispatch & Proximity Matching Engine */}
          {snapshot.autoBackup && (
            <AdminAutoBackupPanel
              autoBackup={snapshot.autoBackup}
              authToken={authToken}
              windowKey={windowKey}
              onSnapshotUpdated={setSnapshot}
              onShowToast={onShowToast}
            />
          )}

          {/* Charts: Daily Demand Trend + Service Line Revenue */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Daily Fulfillment &amp; ₹5+₹5 Fee Trend
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Bookings vs. completed visits across the recent window
                </p>
              </div>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={snapshot.dailyTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #d5e2da',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="bookings"
                      name="Bookings"
                      stroke="#0ea5e9"
                      fill="#0ea5e9"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed"
                      stroke="#059669"
                      fill="#059669"
                      fillOpacity={0.2}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Service Line Volume (Gross ₹)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Top services ranked by completed gross value
                </p>
              </div>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topServiceBars} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      formatter={(val) => formatInr(Number(val))}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #d5e2da',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="revenue" name="Gross Volume" fill="#059669" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Dual-Side ₹5+₹5 Reconciliation + Actionable Recommendations */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-6 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    ₹5 + ₹5 Per-Side Fee Reconciliation
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every completed visit, video consult, and ambulance trip charges ₹5 from patient + ₹5 from provider.
                  </p>
                </div>
                <span className={`text-xs font-mono font-bold tabular-nums ${scoreToneClass(snapshot.feeReconciliation.reconciliationRatePct)}`}>
                  {snapshot.feeReconciliation.reconciliationRatePct}%
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
                  <dt className="text-slate-500 dark:text-slate-400">Patient ₹5 Fees</dt>
                  <dd className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatInr(snapshot.feeReconciliation.patientFeesCollectedInr)}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
                  <dt className="text-slate-500 dark:text-slate-400">Provider/Amb ₹5 Fees</dt>
                  <dd className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatInr(snapshot.feeReconciliation.providerFeesCollectedInr)}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
                  <dt className="text-slate-500 dark:text-slate-400">Ambulance Trips Fees</dt>
                  <dd className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatInr(snapshot.feeReconciliation.ambulanceFeesCollectedInr)}
                  </dd>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {snapshot.feeReconciliation.ambulanceCompletedCount} completed
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
                  <dt className="text-slate-500 dark:text-slate-400">Care Pass MRR</dt>
                  <dd className="mt-1 text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatInr(snapshot.feeReconciliation.monthlyCarePassMrrInr)}
                  </dd>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {snapshot.feeReconciliation.activeCarePassesCount} active ₹49 plans
                  </p>
                </div>
              </dl>
            </div>

            <div className="xl:col-span-6 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Recommended Actions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Prioritized interventions derived from current live thresholds
                </p>
              </div>
              <div className="space-y-2.5">
                {snapshot.recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-[#E3ECE6] dark:border-slate-800 p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`font-bold uppercase ${
                            rec.priority === 'high'
                              ? 'text-rose-700 dark:text-rose-400'
                              : rec.priority === 'medium'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {rec.priority}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-slate-500 dark:text-slate-400">{rec.impactLabel}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{rec.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{rec.action}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTarget(rec.targetView)}
                      className="shrink-0 rounded-lg border border-[#D5E0D9] dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-800 min-h-[34px]"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Fleet & Discipline Capacity Matrix */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Fleet &amp; Clinical Capacity Matrix
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live duty availability, KYC backlog, ratings, and wallet readiness across every discipline
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTarget('staff')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <span>Manage Providers</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse min-w-[620px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3">Discipline</th>
                    <th className="py-2.5 px-2 text-right">Available</th>
                    <th className="py-2.5 px-2 text-right">Busy</th>
                    <th className="py-2.5 px-2 text-right">Offline</th>
                    <th className="py-2.5 px-2 text-right">Pending KYC</th>
                    <th className="py-2.5 px-2 text-right">Low Wallet</th>
                    <th className="py-2.5 px-2 text-right">Avg Rating</th>
                    <th className="py-2.5 pl-2 text-right">Avg Wallet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {snapshot.byDiscipline.map((row) => (
                    <tr key={row.discipline} className="hover:bg-[#F5F8F6]/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                        {row.label}
                        <span className="ml-1.5 text-[11px] font-normal text-slate-400 tabular-nums">
                          ({row.verifiedCount}/{row.totalProviders})
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.availableCount}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                        {row.busyCount}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {row.offlineCount}
                      </td>
                      <td className={`py-2.5 px-2 text-right font-mono tabular-nums ${row.pendingKycCount > 0 ? 'font-bold text-amber-700 dark:text-amber-400' : 'text-slate-400'}`}>
                        {row.pendingKycCount}
                      </td>
                      <td className={`py-2.5 px-2 text-right font-mono tabular-nums ${row.lowWalletCount > 0 ? 'font-bold text-rose-700 dark:text-rose-400' : 'text-slate-400'}`}>
                        {row.lowWalletCount}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {row.avgRating > 0 ? row.avgRating.toFixed(1) : '—'}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {formatInr(row.avgWalletBalanceInr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Risk Watchlist */}
          {snapshot.riskProviders.length > 0 && (
            <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                Provider &amp; Ambulance Risk Watchlist
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {snapshot.riskProviders.map((p) => (
                  <div key={p.staffId} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-white">{p.name}</span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-slate-500 dark:text-slate-400">{p.roleTitle}</span>
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        {p.riskReasons.join(' · ')}
                      </p>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200">
                      {formatInr(p.walletBalanceInr)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
