import React from 'react';
import { Search } from 'lucide-react';
import { AdminDailySettlementPanel } from '../AdminDailySettlementPanel.tsx';
import { MotionSection } from '../MotionCard.tsx';
import type {
  AdminOverviewPayload,
  DailySettlementBatch,
  StaffMember,
  VisitRecord,
  VisitStatus,
} from '../../types/grow-life.ts';
import { formatInr } from './adminHelpers.ts';

interface AdminVisitsTabProps {
  filteredVisits: VisitRecord[];
  verifiedStaffOptions: StaffMember[];
  busyKey: string | null;
  visitSearch: string;
  onVisitSearchChange: (val: string) => void;
  visitStatusFilter: 'all' | VisitStatus;
  onVisitStatusFilterChange: (val: 'all' | VisitStatus) => void;
  visitReassignDrafts: Record<string, string>;
  onUpdateVisitReassignDraft: (visitId: string, staffId: string) => void;
  onSaveVisitOverride: (
    visit: VisitRecord,
    patch: Record<string, unknown>,
    label: string,
  ) => Promise<void>;
}

export const AdminVisitsTab: React.FC<AdminVisitsTabProps> = ({
  filteredVisits,
  verifiedStaffOptions,
  busyKey,
  visitSearch,
  onVisitSearchChange,
  visitStatusFilter,
  onVisitStatusFilterChange,
  visitReassignDrafts,
  onUpdateVisitReassignDraft,
  onSaveVisitOverride,
}) => (
  <MotionSection className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Live Platform Visits &amp; Dispatch Overrides
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Inspect every patient booking, reassign clinicians, or force status transitions.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={visitSearch}
            onChange={(e) => onVisitSearchChange(e.target.value)}
            placeholder="Patient, clinician, visit ID…"
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[38px]"
          />
        </div>
        <select
          aria-label="Filter visits by status"
          value={visitStatusFilter}
          onChange={(e) => onVisitStatusFilterChange(e.target.value as 'all' | VisitStatus)}
          className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 min-h-[38px]"
        >
          <option value="all">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="en_route">En Route</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>
    </div>

    <div className="space-y-3">
      {filteredVisits.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No visits match the active filter.
        </p>
      ) : (
        filteredVisits.map((v) => {
          const isBusy = busyKey === `visit-${v.id}`;
          const reassignId = visitReassignDrafts[v.id] ?? v.staffId;
          return (
            <div
              key={v.id}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {v.serviceName} · {v.patientName}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Clinician: <span className="font-semibold">{v.staffName}</span> ·{' '}
                    <span className="font-mono">{v.id}</span> ·{' '}
                    <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatInr(v.amountPaidInr)}
                    </span>{' '}
                    ({v.settlement?.settlementStatus || 'escrow_held'})
                  </div>
                </div>

                <select
                  aria-label={`Status override for visit ${v.id}`}
                  disabled={isBusy}
                  value={v.status}
                  onChange={(e) =>
                    void onSaveVisitOverride(
                      v,
                      { status: e.target.value as VisitStatus },
                      `Visit ${v.id} status set to ${e.target.value}`,
                    )
                  }
                  className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="scheduled">scheduled</option>
                  <option value="en_route">en_route</option>
                  <option value="in_progress">in_progress</option>
                  <option value="completed">completed</option>
                  <option value="cancelled">cancelled</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Reassign clinician:
                </span>
                <select
                  aria-label={`Reassign clinician for ${v.id}`}
                  value={reassignId}
                  onChange={(e) => onUpdateVisitReassignDraft(v.id, e.target.value)}
                  className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                >
                  {verifiedStaffOptions.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.roleTitle})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isBusy || reassignId === v.staffId}
                  onClick={() =>
                    void onSaveVisitOverride(
                      v,
                      { staffId: reassignId, reason: 'Admin dispatch reassignment' },
                      `Reassigned visit ${v.id}`,
                    )
                  }
                  className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50 whitespace-nowrap"
                >
                  Apply Reassign
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  </MotionSection>
);

interface AdminTreasuryTabProps {
  data: AdminOverviewPayload;
  dailySettlementBatch: DailySettlementBatch | null;
  onRunDailySettlement: () => Promise<void>;
  onToggleAutoDailySettlement: () => Promise<void>;
}

export const AdminTreasuryTab: React.FC<AdminTreasuryTabProps> = ({
  data,
  dailySettlementBatch,
  onRunDailySettlement,
  onToggleAutoDailySettlement,
}) => (
  <MotionSection className="space-y-5">
    {dailySettlementBatch && (
      <AdminDailySettlementPanel
        batch={dailySettlementBatch}
        onRunDailySettlement={onRunDailySettlement}
        onToggleAutoBatch={onToggleAutoDailySettlement}
      />
    )}

    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
        Platform Wallet Ledger (Recent {data.walletTransactions.length} Transactions)
      </h2>
      <div className="overflow-x-auto rounded-xl border border-[#DCE5DF] dark:border-slate-800">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <th className="px-3 py-2.5">Actor</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Description</th>
              <th className="px-3 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.walletTransactions.slice(0, 35).map((tx) => (
              <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                  {tx.actorName} ({tx.actorRole})
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {tx.category}
                </td>
                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                  {tx.description}
                </td>
                <td
                  className={`px-3 py-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                    tx.type === 'credit'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {tx.type === 'credit' ? '+' : '-'}
                  {formatInr(tx.amountInr)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </MotionSection>
);
