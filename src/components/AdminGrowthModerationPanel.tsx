import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Gift,
  MessageSquare,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Stethoscope,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  AdminGrowthOverviewPayload,
  DoctorQnaCategory,
  DoctorQnaItem,
  ReferralInviteRecord,
} from '../types/grow-life.ts';

interface AdminGrowthModerationPanelProps {
  authToken: string | null;
  onShowToast?: (msg: string) => void;
  onRefreshApp?: () => Promise<void>;
}

const QNA_CATEGORY_LABELS: Record<DoctorQnaCategory, string> = {
  general_fever: 'Fever & General',
  senior_care: 'Senior Care',
  child_care: 'Child Care',
  physio_recovery: 'Physio & Recovery',
  emergency_triage: 'Urgent Triage',
  lab_diagnostics: 'Labs & Diagnostics',
  mental_wellness: 'Mental Wellness',
};

const formatInr = (value: number | undefined | null) => {
  const safe = Number.isFinite(Number(value)) ? Number(value) : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatShortTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export const AdminGrowthModerationPanel: React.FC<AdminGrowthModerationPanelProps> = ({
  authToken,
  onShowToast,
  onRefreshApp,
}) => {
  const [data, setData] = useState<AdminGrowthOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [referralFilter, setReferralFilter] = useState<'all' | 'flagged' | 'credited' | 'reversed'>('all');
  const [qnaFilter, setQnaFilter] = useState<'all' | 'unanswered' | 'pinned'>('all');
  const [assignDrafts, setAssignDrafts] = useState<Record<string, string>>({});
  const [confirmReverseId, setConfirmReverseId] = useState<string | null>(null);
  const [confirmDeleteQnaId, setConfirmDeleteQnaId] = useState<string | null>(null);

  const fetchGrowth = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/growth', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const body = (await res.json().catch(() => ({}))) as Partial<AdminGrowthOverviewPayload> & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || 'Unable to load Referrals & Ask-a-Doctor data.');
      }
      setData(body as AdminGrowthOverviewPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch growth moderation data.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void fetchGrowth();
  }, [fetchGrowth]);

  const runGrowthAction = useCallback(
    async (
      key: string,
      url: string,
      method: 'PATCH' | 'DELETE',
      payload: unknown | undefined,
      okMessage: string,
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
          growth?: AdminGrowthOverviewPayload;
        };
        if (!res.ok) {
          throw new Error(body.error || 'Moderation action failed.');
        }
        if (body.growth) {
          setData(body.growth);
        } else {
          await fetchGrowth();
        }
        if (onRefreshApp) {
          await onRefreshApp();
        }
        onShowToast?.(okMessage);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Moderation request failed.');
      } finally {
        setBusyKey(null);
      }
    },
    [authToken, fetchGrowth, onRefreshApp, onShowToast],
  );

  const filteredReferrals = useMemo<ReferralInviteRecord[]>(() => {
    if (!data) return [];
    if (referralFilter === 'all') return data.referrals;
    return data.referrals.filter((r) => r.status === referralFilter);
  }, [data, referralFilter]);

  const filteredQna = useMemo<DoctorQnaItem[]>(() => {
    if (!data) return [];
    if (qnaFilter === 'unanswered') return data.qnaItems.filter((q) => q.answers.length === 0);
    if (qnaFilter === 'pinned') return data.qnaItems.filter((q) => Boolean(q.pinned));
    return data.qnaItems;
  }, [data, qnaFilter]);

  return (
    <div className="space-y-6" data-testid="admin-growth-moderation-panel">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#0F766E] dark:text-emerald-400" />
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Referrals &amp; Ask-a-Doctor Moderation
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Track ₹100 + ₹100 payouts, spot same-device or same-network invite bursts, pin helpful medical answers, remove spam, and assign unanswered questions to on-duty doctors.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchGrowth()}
          disabled={loading}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading referrals and Q&amp;A moderation queue…
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Active Referral Payouts
              </p>
              <p
                data-testid="growth-kpi-payout"
                className="text-2xl font-extrabold text-[#0F766E] dark:text-emerald-400 tabular-nums"
              >
                {formatInr(data.summary.totalPayoutInr)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {data.summary.reversedCount} reversed
              </p>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Total Invites Credited
              </p>
              <p
                data-testid="growth-kpi-referrals"
                className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums"
              >
                {data.summary.totalReferrals}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ₹100 referrer + ₹100 friend
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 p-4 space-y-1">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                Burst Alerts / Flagged
              </p>
              <p
                data-testid="growth-kpi-alerts"
                className="text-2xl font-extrabold text-amber-900 dark:text-amber-200 tabular-nums"
              >
                {data.summary.burstAlertsCount} / {data.summary.flaggedCount}
              </p>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                Shared device or IP hashes
              </p>
            </div>

            <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Unanswered Questions
              </p>
              <p
                data-testid="growth-kpi-unanswered"
                className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums"
              >
                {data.summary.unansweredCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {data.summary.totalQuestions} total · {data.summary.pinnedCount} pinned
              </p>
            </div>
          </div>

          {/* Suspicious Invite Bursts */}
          {data.burstAlerts.length > 0 && (
            <section
              data-testid="growth-burst-alerts"
              className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
                <h3 className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
                  Suspicious Invite Bursts Detected ({data.burstAlerts.length})
                </h3>
              </div>
              <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                Privacy-preserving SHA-256 hashes show multiple redemptions from the same device or network. Review matching records below and reverse payouts if abusive.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.burstAlerts.map((alert) => (
                  <div
                    key={`${alert.signalType}-${alert.signalHash}`}
                    className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-white dark:bg-slate-900 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                        {alert.signalType === 'device' ? 'Same Device' : 'Same Network / IP'} ·{' '}
                        <span className="font-mono">{alert.signalHash.slice(0, 8)}</span>
                      </span>
                      <span className="text-xs font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                        {alert.count} redemptions
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      Codes:{' '}
                      <span className="font-mono font-semibold">
                        {alert.referralCodes.join(', ')}
                      </span>
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        Active exposure: {formatInr(alert.totalPayoutExposureInr)}
                      </span>
                      <span>Latest {formatShortTime(alert.latestAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Referrals Ledger */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#0F766E] dark:text-emerald-400" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  ₹100 Referral Payout Ledger
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['all', 'flagged', 'credited', 'reversed'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setReferralFilter(status)}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-bold capitalize transition-colors ${
                      referralFilter === status
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {filteredReferrals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No referral payouts match this filter yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReferrals.map((ref) => {
                  const totalPair = ref.rewardPerPartyInr * 2;
                  const isBusy = busyKey === `ref-${ref.id}`;
                  return (
                    <article
                      key={ref.id}
                      data-testid={`admin-referral-row-${ref.id}`}
                      className={`rounded-xl border p-3.5 sm:p-4 space-y-2.5 ${
                        ref.status === 'flagged'
                          ? 'border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20'
                          : ref.status === 'reversed'
                            ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/30 dark:bg-rose-950/15'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                              {ref.referralCode}
                            </span>
                            <span
                              className={`text-xs font-bold uppercase tracking-wide ${
                                ref.status === 'flagged'
                                  ? 'text-amber-800 dark:text-amber-300'
                                  : ref.status === 'reversed'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-emerald-800 dark:text-emerald-400'
                              }`}
                            >
                              {ref.status}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700 dark:text-slate-200">
                            <strong>{ref.referrerName}</strong> invited{' '}
                            <strong>{ref.refereeFirstName}</strong> ·{' '}
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {formatShortTime(ref.createdAt)}
                            </span>
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {formatInr(totalPair)} total
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatInr(ref.rewardPerPartyInr)} + {formatInr(ref.rewardPerPartyInr)}
                          </p>
                        </div>
                      </div>

                      {(ref.networkSignalHash || ref.deviceSignalHash || ref.flaggedReason) && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                          {(ref.networkSignalHash || ref.deviceSignalHash) && (
                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {ref.networkSignalHash ? `net:${ref.networkSignalHash.slice(0, 8)}` : ''}
                              {ref.networkSignalHash && ref.deviceSignalHash ? ' · ' : ''}
                              {ref.deviceSignalHash ? `dev:${ref.deviceSignalHash.slice(0, 8)}` : ''}
                            </p>
                          )}
                          {ref.flaggedReason && (
                            <p className="font-semibold text-amber-800 dark:text-amber-300">
                              {ref.flaggedReason}
                            </p>
                          )}
                        </div>
                      )}

                      {ref.status !== 'reversed' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {ref.status === 'flagged' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runGrowthAction(
                                  `ref-${ref.id}`,
                                  `/api/admin/growth/referrals/${encodeURIComponent(ref.id)}`,
                                  'PATCH',
                                  { action: 'clear' },
                                  `Cleared flag on referral ${ref.referralCode}.`,
                                )
                              }
                              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mark Safe
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runGrowthAction(
                                  `ref-${ref.id}`,
                                  `/api/admin/growth/referrals/${encodeURIComponent(ref.id)}`,
                                  'PATCH',
                                  { action: 'flag', reason: 'Flagged by Admin for manual review.' },
                                  `Flagged referral ${ref.referralCode} for review.`,
                                )
                              }
                              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-50"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              Flag
                            </button>
                          )}

                          {confirmReverseId === ref.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                data-testid={`confirm-reverse-${ref.id}`}
                                disabled={isBusy}
                                onClick={() => {
                                  setConfirmReverseId(null);
                                  void runGrowthAction(
                                    `ref-${ref.id}`,
                                    `/api/admin/growth/referrals/${encodeURIComponent(ref.id)}`,
                                    'PATCH',
                                    { action: 'reverse' },
                                    `Reversed ${formatInr(totalPair)} payout for ${ref.referralCode}.`,
                                  );
                                }}
                                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 px-3 text-xs font-bold text-white disabled:opacity-50"
                              >
                                Confirm Reverse {formatInr(totalPair)}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmReverseId(null)}
                                className="min-h-[40px] rounded-xl px-3 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              data-testid={`reverse-referral-${ref.id}`}
                              disabled={isBusy}
                              onClick={() => setConfirmReverseId(ref.id)}
                              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Reverse Payout
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Ask-a-Doctor Q&A Moderation */}
          <section className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#0F766E] dark:text-emerald-400" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Ask-a-Doctor Q&amp;A Moderation
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['all', 'unanswered', 'pinned'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setQnaFilter(tab)}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-bold capitalize transition-colors ${
                      qnaFilter === tab
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredQna.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No Ask-a-Doctor threads match this filter.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredQna.map((item) => {
                  const isBusy = busyKey === `qna-${item.id}`;
                  const selectedDoctorId =
                    assignDrafts[item.id] ?? item.assignedStaffId ?? data.onDutyDoctors[0]?.id ?? '';

                  return (
                    <article
                      key={item.id}
                      data-testid={`admin-qna-row-${item.id}`}
                      className={`rounded-xl border p-4 space-y-3 ${
                        item.pinned
                          ? 'border-[#0F766E]/60 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-emerald-400">
                            <span>{QNA_CATEGORY_LABELS[item.category]}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {item.authorDisplayName}
                              {item.cityTag ? ` (${item.cityTag})` : ''}
                            </span>
                            {item.pinned && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="inline-flex items-center gap-1 font-bold text-[#0F766E] dark:text-emerald-300">
                                  <Pin className="w-3 h-3" />
                                  Pinned
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                            {item.title}
                          </h4>
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {item.question}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold tabular-nums shrink-0 ${
                            item.answers.length === 0
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-emerald-800 dark:text-emerald-400'
                          }`}
                        >
                          {item.answers.length === 0
                            ? 'Unanswered'
                            : `${item.answers.length} ${item.answers.length === 1 ? 'answer' : 'answers'}`}
                        </span>
                      </div>

                      {item.assignedStaffName && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300">
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Assigned to {item.assignedStaffName}</span>
                        </div>
                      )}

                      {item.answers.length > 0 && (
                        <div className="space-y-2 border-l-2 border-emerald-300 dark:border-emerald-800 pl-3">
                          {item.answers.map((ans) => (
                            <div
                              key={ans.id}
                              className="flex items-start justify-between gap-2 text-xs text-slate-700 dark:text-slate-200"
                            >
                              <div className="space-y-0.5">
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {ans.authorName}{' '}
                                  <span className="font-normal text-slate-500 dark:text-slate-400">
                                    · {ans.authorTitle}
                                  </span>
                                </p>
                                <p className="leading-relaxed">{ans.body}</p>
                              </div>
                              <button
                                type="button"
                                aria-label={`Remove answer by ${ans.authorName}`}
                                disabled={isBusy}
                                onClick={() =>
                                  void runGrowthAction(
                                    `qna-${item.id}`,
                                    `/api/admin/growth/qna/${encodeURIComponent(item.id)}/answers/${encodeURIComponent(ans.id)}`,
                                    'DELETE',
                                    undefined,
                                    'Answer removed from thread.',
                                  )
                                }
                                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="sr-only" htmlFor={`assign-doc-${item.id}`}>
                            Assign doctor for {item.title}
                          </label>
                          <div className="inline-flex items-center gap-1.5">
                            <Stethoscope className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                            <select
                              id={`assign-doc-${item.id}`}
                              data-testid={`assign-doctor-select-${item.id}`}
                              value={selectedDoctorId}
                              onChange={(e) =>
                                setAssignDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
                            >
                              {data.onDutyDoctors.length === 0 && (
                                <option value="">No verified doctors</option>
                              )}
                              {data.onDutyDoctors.map((doc) => (
                                <option key={doc.id} value={doc.id}>
                                  {doc.name}
                                  {doc.dutyStatus === 'on_duty' ? ' (On duty)' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                          <button
                            type="button"
                            data-testid={`assign-doctor-btn-${item.id}`}
                            disabled={isBusy || !selectedDoctorId}
                            onClick={() =>
                              void runGrowthAction(
                                `qna-${item.id}`,
                                `/api/admin/growth/qna/${encodeURIComponent(item.id)}`,
                                'PATCH',
                                { assignStaffId: selectedDoctorId },
                                'Question assigned to doctor.',
                              )
                            }
                            className="min-h-[44px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3.5 text-xs font-bold hover:opacity-90 disabled:opacity-50"
                          >
                            Assign
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid={`pin-qna-${item.id}`}
                            disabled={isBusy}
                            onClick={() =>
                              void runGrowthAction(
                                `qna-${item.id}`,
                                `/api/admin/growth/qna/${encodeURIComponent(item.id)}`,
                                'PATCH',
                                { pinned: !item.pinned },
                                item.pinned ? 'Question unpinned.' : 'Question pinned to top.',
                              )
                            }
                            className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                              item.pinned
                                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {item.pinned ? (
                              <>
                                <PinOff className="w-3.5 h-3.5" />
                                Unpin
                              </>
                            ) : (
                              <>
                                <Pin className="w-3.5 h-3.5" />
                                Pin
                              </>
                            )}
                          </button>

                          {confirmDeleteQnaId === item.id ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                data-testid={`confirm-delete-qna-${item.id}`}
                                disabled={isBusy}
                                onClick={() => {
                                  setConfirmDeleteQnaId(null);
                                  void runGrowthAction(
                                    `qna-${item.id}`,
                                    `/api/admin/growth/qna/${encodeURIComponent(item.id)}`,
                                    'DELETE',
                                    undefined,
                                    'Spam question removed.',
                                  );
                                }}
                                className="min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-800 px-3 text-xs font-bold text-white disabled:opacity-50"
                              >
                                Confirm Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteQnaId(null)}
                                className="min-h-[44px] rounded-xl px-3 text-xs font-bold text-slate-600 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              data-testid={`delete-qna-${item.id}`}
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteQnaId(item.id)}
                              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 px-3.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove Spam
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
};
