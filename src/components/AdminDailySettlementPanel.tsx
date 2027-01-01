import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Play,
  Power,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { DailySettlementBatch } from '../types/grow-life.ts';

interface AdminDailySettlementPanelProps {
  batch: DailySettlementBatch;
  onRunDailySettlement: () => Promise<void>;
  onToggleAutoBatch: () => Promise<void>;
}

const formatInr = (value: number) =>
  `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;

export const AdminDailySettlementPanel: React.FC<AdminDailySettlementPanelProps> = ({
  batch,
  onRunDailySettlement,
  onToggleAutoBatch,
}) => {
  const [runningBatch, setRunningBatch] = useState(false);
  const [togglingAuto, setTogglingAuto] = useState(false);

  const handleRun = async () => {
    setRunningBatch(true);
    try {
      await onRunDailySettlement();
    } finally {
      setRunningBatch(false);
    }
  };

  const handleToggleAuto = async () => {
    setTogglingAuto(true);
    try {
      await onToggleAutoBatch();
    } finally {
      setTogglingAuto(false);
    }
  };

  const readyStaffCount = batch.staffRows.filter((row) => row.completedPendingCount > 0).length;

  return (
    <section
      aria-label="Automated Daily Settlement"
      className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 transition-colors"
    >
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-100 dark:border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>Admin Treasury &amp; Daily Payout Batch · {batch.batchDate}</span>
          </div>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Automated Daily Settlement
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
            Summarizes net pending payouts to clinical staff &amp; ambulance providers (100% service share with 0% commission, after each side&apos;s ₹5 platform fee: ₹5 patient + ₹5 provider = ₹10 total) alongside total wallet balances across Patient, Provider, and Admin accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={togglingAuto}
            onClick={() => void handleToggleAuto()}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] disabled:opacity-60 ${
              batch.autoBatchEnabled
                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                : 'border-amber-200 dark:border-amber-700 bg-amber-50/75 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/50'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>
              Auto-Run 23:59: {batch.autoBatchEnabled ? 'Enabled' : 'Paused'}
            </span>
          </button>

          <button
            type="button"
            disabled={runningBatch || batch.pendingStaffPayoutsTotalInr <= 0}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 transition-colors whitespace-nowrap min-h-[42px] disabled:opacity-50 shadow-xs"
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {runningBatch
                ? 'Disbursing Batch…'
                : batch.pendingStaffPayoutsTotalInr > 0
                  ? `Run Daily Settlement Now (${formatInr(batch.pendingStaffPayoutsTotalInr)})`
                  : 'All Pending Payouts Disbursed'}
            </span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-sky-200 dark:border-sky-700/70 bg-gradient-to-br from-sky-50/80 to-white dark:from-sky-950/40 dark:to-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-sky-900 dark:text-sky-200">
            <span>Total Platform Wallet Balance</span>
            <Wallet className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatInr(batch.totalPlatformWalletBalanceInr)}
          </div>
          <p className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Patients {formatInr(batch.patientWalletsTotalInr)} · Staff {formatInr(batch.staffWalletsTotalInr)} · Admin {formatInr(batch.adminWalletsTotalInr)}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/50 p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-900 dark:text-emerald-200">
            <span>Pending Staff Payouts (Net)</span>
            <IndianRupee className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-950 dark:text-emerald-100">
            {formatInr(batch.pendingStaffPayoutsTotalInr)}
          </div>
          <p className="mt-1.5 text-[11px] text-emerald-800 dark:text-emerald-300">
            {readyStaffCount > 0
              ? `${readyStaffCount} clinician${readyStaffCount === 1 ? '' : 's'} queued · after ₹5 platform fee`
              : 'No un-disbursed completed visits'}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-700/70 bg-gradient-to-br from-amber-50/75 to-white dark:from-amber-950/35 dark:to-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-amber-900 dark:text-amber-200">
            <span>₹5 Staff Platform Fees Deducted</span>
            <CheckCircle2 className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatInr(batch.totalStaffFeeDeductedInr)}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            ₹5 per pending completed visit deducted before disbursement
          </p>
        </div>

        <div className="rounded-2xl border border-teal-200 dark:border-teal-700/70 bg-gradient-to-br from-teal-50/75 to-white dark:from-teal-950/40 dark:to-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-teal-900 dark:text-teal-200">
            <span>Disbursed Today</span>
            <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatInr(batch.disbursedTodayTotalInr)}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {batch.lastRunAt
              ? `Last batch ${new Date(batch.lastRunAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
              : `Next auto run ${new Date(batch.nextAutoRunAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`}
          </p>
        </div>
      </div>

      {/* Per-Staff Pending Payout Breakdown Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Clinician Daily Payout Ledger
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Formula: Gross Visit Fee (0% Comm.) − ₹5/visit platform fee
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[#DCE5DF] dark:border-slate-800">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <th className="px-4 py-3">Specialist &amp; Reg No.</th>
                <th className="px-3 py-3 text-right">Pending / Escrow</th>
                <th className="px-3 py-3 text-right">Gross Visits (100%)</th>
                <th className="px-3 py-3 text-right">₹5 Staff Fee</th>
                <th className="px-3 py-3 text-right">Net Payable</th>
                <th className="px-3 py-3 text-right">Staff Wallet</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
              {batch.staffRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    No staff payout records available yet.
                  </td>
                </tr>
              ) : (
                batch.staffRows.map((row) => (
                  <tr key={row.staffId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900 dark:text-white">{row.staffName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.roleTitle} · {row.registrationNumber}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-white">{row.completedPendingCount}</span>
                      <span className="text-slate-400"> / </span>
                      <span>{row.escrowInProgressCount}</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {formatInr(row.grossEarningsInr)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-amber-800 dark:text-amber-300">
                      {row.staffFeeDeductedInr > 0 ? `-${formatInr(row.staffFeeDeductedInr)}` : '₹0'}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums font-bold text-emerald-800 dark:text-emerald-400">
                      {formatInr(row.netPayableToStaffInr)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                      {formatInr(row.staffWalletBalanceInr)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap">
                      {row.payoutStatus === 'ready' ? (
                        <span className="text-emerald-700 dark:text-emerald-400">Ready for Batch</span>
                      ) : row.payoutStatus === 'disbursed' ? (
                        <span className="text-sky-700 dark:text-sky-300">Disbursed</span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400">Escrow Only</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
