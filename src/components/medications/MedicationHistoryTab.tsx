import React from 'react';
import { CheckCircle2, Download, Search, XCircle } from 'lucide-react';
import type { MedicationIntakeLog } from '../../types/grow-life.ts';

interface MedicationHistoryTabProps {
  historyList: MedicationIntakeLog[];
  historySearch: string;
  onHistorySearchChange: (val: string) => void;
  historyFilter: 'all' | 'taken' | 'skipped';
  onHistoryFilterChange: (val: 'all' | 'taken' | 'skipped') => void;
  onExportCsv: () => void;
}

export const MedicationHistoryTab: React.FC<MedicationHistoryTabProps> = ({
  historyList,
  historySearch,
  onHistorySearchChange,
  historyFilter,
  onHistoryFilterChange,
  onExportCsv,
}) => (
  <section className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
    <div className="border-b border-slate-100 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Dose History &amp; Intake Log
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
          {historyList.length} recorded entr{historyList.length === 1 ? 'y' : 'ies'} synced with your Health Vault
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={historySearch}
            onChange={(e) => onHistorySearchChange(e.target.value)}
            placeholder="Filter by medicine or note…"
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none min-h-[38px]"
          />
        </div>

        <div className="flex items-center gap-1">
          {(['all', 'taken', 'skipped'] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={historyFilter === status}
              onClick={() => onHistoryFilterChange(status)}
              className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold capitalize whitespace-nowrap ${
                historyFilter === status
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {historyList.length > 0 && (
          <button
            type="button"
            onClick={onExportCsv}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        )}
      </div>
    </div>

    {historyList.length === 0 ? (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        No dose logs match your current filters.
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FBFA] dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
            <tr>
              <th className="px-5 py-3 font-semibold">Date &amp; Time</th>
              <th className="px-5 py-3 font-semibold">Medicine</th>
              <th className="px-5 py-3 font-semibold">Slot</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 font-semibold">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {historyList.slice(0, 50).map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                <td className="px-5 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {new Date(log.takenAt).toLocaleString('en-IN', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </td>
                <td className="px-5 py-3">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {log.medicineName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {log.dosage}
                  </div>
                </td>
                <td className="px-5 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {log.scheduledTime || 'PRN'}
                </td>
                <td className="px-5 py-3">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      log.status === 'taken'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {log.status === 'taken' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    {log.status === 'taken' ? 'Taken' : 'Skipped'}
                  </span>
                </td>
                <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                  {log.note || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);
