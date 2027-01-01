import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type {
  SettlementStatus,
  SettlementSummary,
  UserProfile,
  VisitRecord,
} from '../types/grow-life.ts';

interface PaymentSettlementSectionProps {
  currentUser: UserProfile | null;
  summary: SettlementSummary | null;
  visits: VisitRecord[];
  onUpdateVisitStatus: (visitId: string, status: VisitRecord['status']) => Promise<void>;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
}

type FilterTab = 'all' | SettlementStatus;

function fallbackSettlement(v: VisitRecord) {
  if (v.settlement) return v.settlement;
  if (v.status === 'cancelled') {
    return {
      grossVisitInr: v.amountPaidInr,
      gatewayFeeInr: 0,
      platformCommissionInr: 0,
      patientWalletFeeInr: 0,
      staffWalletFeeInr: 0,
      platformNetProfitInr: 0,
      staffNetPayoutInr: 0,
      settlementStatus: 'refunded' as const,
      settledAt: null,
    };
  }
  const gatewayFeeInr = Number((v.amountPaidInr * 0.02).toFixed(2));
  const platformCommissionInr = 0;
  const staffNetPayoutInr = Number(v.amountPaidInr.toFixed(2));
  const platformNetProfitInr = Number((10 - gatewayFeeInr).toFixed(2));
  return {
    grossVisitInr: v.amountPaidInr,
    gatewayFeeInr,
    platformCommissionInr,
    patientWalletFeeInr: 5,
    staffWalletFeeInr: 5,
    platformNetProfitInr,
    staffNetPayoutInr,
    settlementStatus: (v.status === 'completed' ? 'settled' : 'escrow_held') as SettlementStatus,
    settledAt: v.status === 'completed' ? v.createdAt : null,
  };
}

export const PaymentSettlementSection: React.FC<PaymentSettlementSectionProps> = ({
  currentUser,
  summary,
  visits,
  onUpdateVisitStatus,
  onOpenAuth,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const enrichedVisits = useMemo(
    () =>
      visits.map((v) => ({
        visit: v,
        settlement: fallbackSettlement(v),
      })),
    [visits],
  );

  const filteredVisits = useMemo(
    () =>
      filter === 'all'
        ? enrichedVisits
        : enrichedVisits.filter((item) => item.settlement.settlementStatus === filter),
    [enrichedVisits, filter],
  );

  const handleStatusChange = async (visitId: string, nextStatus: VisitRecord['status']) => {
    setBusyId(visitId);
    try {
      await onUpdateVisitStatus(visitId, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  if (!currentUser || !summary) {
    return (
      <section className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 transition-colors">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              3-Sided Payment & Settlement Tracker
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              Escrow, ₹5+₹5 Platform Fees, Staff Payouts &amp; Revenue
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Sign in as a Patient, Doctor/Staff, Ambulance Provider, or Verification Admin to inspect live escrow holds, 100% provider payouts (0% commission), ₹49/mo recharge revenue, and ₹5 from patient + ₹5 from provider wallet fees (₹10 total per service).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('patient')}
              className="rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[36px] shadow-xs"
            >
              Patient Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('staff')}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[36px]"
            >
              Doctor Sign In
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Payments and Settlement Ledger"
      className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 transition-colors"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Live Payment & Settlement Ledger · All 3 Sides
          </p>
          <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
            Escrow, Staff Payouts &amp; Platform Revenue
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tracks Patient payments, 100% Provider/Ambulance escrow releases (0% commission), ₹5 patient + ₹5 provider fees (₹10 total), gateway deductions (~2%), and ₹49/mo recharges.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          {(
            [
              { id: 'all', label: `All (${enrichedVisits.length})` },
              {
                id: 'escrow_held',
                label: `In Escrow (${enrichedVisits.filter((i) => i.settlement.settlementStatus === 'escrow_held').length})`,
              },
              {
                id: 'settled',
                label: `Settled (${enrichedVisits.filter((i) => i.settlement.settlementStatus === 'settled').length})`,
              },
              {
                id: 'refunded',
                label: `Refunded (${enrichedVisits.filter((i) => i.settlement.settlementStatus === 'refunded').length})`,
              },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[34px] ${
                filter === tab.id
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Settlement KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-sky-200 dark:border-sky-700/70 bg-gradient-to-br from-sky-50/75 to-white dark:from-sky-950/35 dark:to-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-sky-900 dark:text-sky-200">
            <span>Gross Visit Volume</span>
            <IndianRupee className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            ₹{summary.totalGrossInr.toFixed(0)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Gateway fees: ₹{summary.gatewayFeesInr.toFixed(2)} (2%)
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-700/70 bg-gradient-to-br from-amber-50/75 to-white dark:from-amber-950/35 dark:to-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-amber-900 dark:text-amber-200">
            <span>Held in Escrow</span>
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-800 dark:text-amber-300">
            ₹{summary.escrowHeldInr.toFixed(0)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Releases on 4-digit PIN & completion
          </p>
        </div>

        <div className="rounded-2xl border border-teal-200 dark:border-teal-700/70 bg-gradient-to-br from-teal-50/75 to-white dark:from-teal-950/35 dark:to-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-teal-900 dark:text-teal-200">
            <span>Settled to Staff (100%)</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
            ₹{summary.settledToStaffInr.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            0% commission — full visit fee released
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <span>Platform Net Revenue</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-950 dark:text-emerald-100">
            ₹{summary.netPlatformProfitInr.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-300 tabular-nums">
            ₹{summary.dualWalletFeesInr} dual fees + ₹{summary.monthlyRechargeRevenueInr} plans (0% comm.)
          </p>
        </div>
      </div>

      {/* 3-Sided Flow Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            1. Patient Side
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
            Pays Visit Fee + ₹5 Wallet Fee
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Protected by your Wallet Safety Lock Code until clinician arrival. Cancelled visits refund automatically.
          </p>
        </div>

        <div className="rounded-2xl border border-sky-200 dark:border-sky-700/70 bg-sky-50/45 dark:bg-slate-800/50 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            2. Doctor / Service Staff Side
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
            ₹5 Provider Fee → 100% Payout
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            ₹5 is debited from the provider/ambulance wallet on confirmed delivery with zero commission taken. 100% of the visit, ambulance &amp; video fee settles to the provider.
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-700/70 bg-indigo-50/45 dark:bg-slate-800/50 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
            3. Grow-Life Platform Settlement
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
            ₹10 Total (₹5+₹5) + ₹49/mo Plans
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Zero-commission healthcare: sustained purely by ₹49/mo recharges and ₹5 from patient + ₹5 from provider/ambulance wallets per service.
          </p>
        </div>
      </div>

      {/* Per-Visit Settlement Rows */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Per-Visit Escrow & Split Breakdown
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            HMAC Verified Ledger
          </span>
        </div>

        {filteredVisits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCE5DF] dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No settlement records in this filter yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-[#DCE5DF] dark:border-slate-800 overflow-hidden">
            {filteredVisits.map(({ visit, settlement }) => {
              const isEscrow = settlement.settlementStatus === 'escrow_held';
              const isSettled = settlement.settlementStatus === 'settled';
              const isRefunded = settlement.settlementStatus === 'refunded';
              const canStaffAct =
                currentUser.role === 'admin' ||
                (currentUser.role === 'staff' && currentUser.staffId === visit.staffId);
              const canPatientCancel =
                visit.patientId === currentUser.id &&
                visit.status === 'scheduled' &&
                !canStaffAct;

              return (
                <div
                  key={visit.id}
                  className="bg-white dark:bg-slate-900 p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{visit.id}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span
                        className={`font-semibold ${
                          isSettled
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isRefunded
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {isSettled
                          ? 'Settled to Staff'
                          : isRefunded
                            ? 'Refunded to Patient'
                            : 'Held in Escrow'}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">{visit.paymentMethod}</span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {visit.serviceName}
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      Patient: <span className="font-medium text-slate-900 dark:text-white">{visit.patientName}</span>
                      {' → '}
                      Staff: <span className="font-medium text-slate-900 dark:text-white">{visit.staffName}</span>
                    </div>
                  </div>

                  {/* Numeric 3-Sided Split + Actions */}
                  <div className="flex flex-wrap items-center gap-4 lg:justify-end">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#F9FBFA] dark:bg-slate-800 rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-3.5 py-2.5">
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Patient Paid</span>
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          ₹{settlement.grossVisitInr}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Dual ₹5 Fee</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                          ₹{settlement.patientWalletFeeInr}+₹{settlement.staffWalletFeeInr}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Staff (100%)</span>
                        <span className="font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-400">
                          ₹{settlement.staffNetPayoutInr}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Platform Net</span>
                        <span className="font-mono font-bold tabular-nums text-emerald-950 dark:text-emerald-300">
                          ₹{settlement.platformNetProfitInr}
                        </span>
                      </div>
                    </div>

                    {isEscrow && canStaffAct && (
                      <button
                        type="button"
                        disabled={busyId === visit.id}
                        onClick={() =>
                          void handleStatusChange(
                            visit.id,
                            visit.status === 'scheduled'
                              ? 'en_route'
                              : visit.status === 'en_route'
                                ? 'in_progress'
                                : 'completed',
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 whitespace-nowrap min-h-[38px] shadow-xs"
                      >
                        {busyId === visit.id ? (
                          'Updating…'
                        ) : visit.status === 'in_progress' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Complete & Settle
                          </>
                        ) : (
                          <>
                            <ArrowRight className="w-3.5 h-3.5" />
                            {visit.status === 'scheduled' ? 'Dispatch' : 'Mark Arrived'}
                          </>
                        )}
                      </button>
                    )}

                    {isEscrow && canPatientCancel && (
                      <button
                        type="button"
                        disabled={busyId === visit.id}
                        onClick={() => void handleStatusChange(visit.id, 'cancelled')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-700/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-60 whitespace-nowrap min-h-[38px]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {busyId === visit.id ? 'Refunding…' : 'Cancel & Refund'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
