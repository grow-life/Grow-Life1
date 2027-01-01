import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Calendar, CheckCircle2, Pill, XCircle } from 'lucide-react';
import type { MedicationIntakeLog } from '../types/grow-life.ts';

interface MonthlyAdherenceRechartsCardProps {
  medicationLogs: MedicationIntakeLog[];
  profileLabel?: string;
  onJumpToTracker?: () => void;
  onJumpToAnalytics?: () => void;
}

interface AdherenceChartPoint {
  dateKey: string;
  shortLabel: string;
  takenCount: number;
  skippedCount: number;
  totalLogged: number;
  takenPct: number;
  skippedPct: number;
}

interface TooltipPayloadItem {
  payload?: AdherenceChartPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
}

function parseLogDateKey(isoStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(isoStr)) {
    return isoStr.slice(0, 10);
  }
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return dt.toISOString().slice(0, 10);
}

const AdherenceBarTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3.5 py-2.5 shadow-md text-xs min-w-[168px]">
      <p className="font-semibold text-slate-900 dark:text-white">{pt.shortLabel}</p>
      {pt.totalLogged > 0 ? (
        <div className="mt-1.5 space-y-1 font-mono tabular-nums text-[11px]">
          <div className="flex items-center justify-between gap-4 text-emerald-700 dark:text-emerald-400 font-semibold">
            <span>Taken</span>
            <span>
              {pt.takenPct}% ({pt.takenCount})
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 text-amber-700 dark:text-amber-400 font-semibold">
            <span>Skipped</span>
            <span>
              {pt.skippedPct}% ({pt.skippedCount})
            </span>
          </div>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-1 flex items-center justify-between gap-4 text-slate-500 dark:text-slate-400">
            <span>Total</span>
            <span>{pt.totalLogged} doses</span>
          </div>
        </div>
      ) : (
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">No doses logged</p>
      )}
    </div>
  );
};

export const MonthlyAdherenceRechartsCard: React.FC<MonthlyAdherenceRechartsCardProps> = ({
  medicationLogs,
  profileLabel,
  onJumpToTracker,
  onJumpToAnalytics,
}) => {
  const [granularity, setGranularity] = useState<'daily' | 'weekly'>('daily');

  const { dailyPoints, weeklyPoints, summary } = useMemo(() => {
    const today = new Date();
    const todayUtcMidnight = Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate(),
    );

    const byDay = new Map<string, { taken: number; skipped: number }>();
    for (const log of medicationLogs) {
      const key = parseLogDateKey(log.takenAt);
      const curr = byDay.get(key) || { taken: 0, skipped: 0 };
      if (log.status === 'taken') curr.taken += 1;
      else curr.skipped += 1;
      byDay.set(key, curr);
    }

    const fmt = new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });

    const days: AdherenceChartPoint[] = [];
    let totalTaken = 0;
    let totalSkipped = 0;
    let loggedDaysCount = 0;

    for (let offset = 29; offset >= 0; offset -= 1) {
      const dt = new Date(todayUtcMidnight - offset * 86400_000);
      const dateKey = dt.toISOString().slice(0, 10);
      const counts = byDay.get(dateKey) || { taken: 0, skipped: 0 };
      const totalLogged = counts.taken + counts.skipped;
      totalTaken += counts.taken;
      totalSkipped += counts.skipped;
      if (totalLogged > 0) loggedDaysCount += 1;

      const takenPct =
        totalLogged > 0 ? Math.round((counts.taken / totalLogged) * 1000) / 10 : 0;
      const skippedPct =
        totalLogged > 0 ? Math.round((100 - takenPct) * 10) / 10 : 0;

      days.push({
        dateKey,
        shortLabel: fmt.format(dt),
        takenCount: counts.taken,
        skippedCount: counts.skipped,
        totalLogged,
        takenPct,
        skippedPct,
      });
    }

    const weeks: AdherenceChartPoint[] = [];
    for (let start = 0; start < days.length; start += 6) {
      const slice = days.slice(start, start + 6);
      const taken = slice.reduce((acc, d) => acc + d.takenCount, 0);
      const skipped = slice.reduce((acc, d) => acc + d.skippedCount, 0);
      const totalLogged = taken + skipped;
      const takenPct = totalLogged > 0 ? Math.round((taken / totalLogged) * 1000) / 10 : 0;
      const skippedPct = totalLogged > 0 ? Math.round((100 - takenPct) * 10) / 10 : 0;
      weeks.push({
        dateKey: slice[0].dateKey,
        shortLabel: `${slice[0].shortLabel}–${slice[slice.length - 1].shortLabel}`,
        takenCount: taken,
        skippedCount: skipped,
        totalLogged,
        takenPct,
        skippedPct,
      });
    }

    const totalDoses = totalTaken + totalSkipped;
    const overallTakenPct = totalDoses > 0 ? Math.round((totalTaken / totalDoses) * 100) : 0;
    const overallSkippedPct = totalDoses > 0 ? 100 - overallTakenPct : 0;

    return {
      dailyPoints: days,
      weeklyPoints: weeks,
      summary: {
        totalTaken,
        totalSkipped,
        totalDoses,
        loggedDaysCount,
        overallTakenPct,
        overallSkippedPct,
      },
    };
  }, [medicationLogs]);

  const activeData = granularity === 'daily' ? dailyPoints : weeklyPoints;

  const pieData =
    summary.totalDoses > 0
      ? [
          { name: 'Taken', value: summary.overallTakenPct, count: summary.totalTaken, color: '#059669' },
          { name: 'Skipped', value: summary.overallSkippedPct, count: summary.totalSkipped, color: '#F59E0B' },
        ]
      : [{ name: 'No Logs', value: 100, count: 0, color: '#E2E8F0' }];

  return (
    <section
      aria-label="Monthly medication adherence chart"
      className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Calendar className="w-4 h-4" />
            <span>30-Day Monthly Adherence</span>
            {profileLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-300 font-medium">{profileLabel}</span>
              </>
            )}
          </div>
          <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
            Taken vs. Skipped Doses (%) Over the Last 30 Days
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Percentage share of completed and missed medication doses across the past 30 calendar days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Monthly chart grouping"
            className="inline-flex rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 p-1"
          >
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[32px] transition-colors ${
                granularity === 'daily'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700'
              }`}
            >
              Daily (30d)
            </button>
            <button
              type="button"
              onClick={() => setGranularity('weekly')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[32px] transition-colors ${
                granularity === 'weekly'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700'
              }`}
            >
              5-Window Avg
            </button>
          </div>

          {onJumpToAnalytics && (
            <button
              type="button"
              onClick={onJumpToAnalytics}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[36px] whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Deep Analytics
            </button>
          )}
        </div>
      </div>

      {summary.totalDoses === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D4E2DA] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/60 p-6 text-center space-y-2.5">
          <Pill className="mx-auto w-7 h-7 text-emerald-600 dark:text-emerald-400" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No doses logged in the last 30 days
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Mark scheduled doses as Taken or Skipped in Medication Tracker to visualize your monthly adherence percentage.
          </p>
          {onJumpToTracker && (
            <button
              type="button"
              onClick={onJumpToTracker}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 min-h-[40px]"
            >
              <Pill className="w-3.5 h-3.5" />
              Log Today&apos;s Dose
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* 30-Day Stacked Percentage Bar Chart */}
          <div className="lg:col-span-8 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="inline-block w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Taken (%)
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="inline-block w-2.5 h-2.5 rounded-xs bg-amber-500" />
                  Skipped (%)
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="inline-block w-4 border-t-2 border-dashed border-sky-500" />
                  80% Target
                </span>
              </div>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {summary.loggedDaysCount} active days · {summary.totalDoses} logged doses
              </span>
            </div>

            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeData}
                  margin={{ top: 10, right: 8, left: -16, bottom: 4 }}
                  barCategoryGap={granularity === 'daily' ? '22%' : '28%'}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94A3B8" strokeOpacity={0.22} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#CBD5E1', strokeOpacity: 0.6 }}
                    interval={granularity === 'daily' ? 4 : 0}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.14)' }}
                    content={(props) => (
                      <AdherenceBarTooltip
                        active={props.active}
                        payload={props.payload as ReadonlyArray<TooltipPayloadItem>}
                      />
                    )}
                  />
                  <ReferenceLine
                    y={80}
                    stroke="#0EA5E9"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  <Bar
                    dataKey="takenPct"
                    name="Taken %"
                    stackId="monthlyAdherence"
                    fill="#059669"
                    radius={[0, 0, 3, 3]}
                  />
                  <Bar
                    dataKey="skippedPct"
                    name="Skipped %"
                    stackId="monthlyAdherence"
                    fill="#F59E0B"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 30-Day Overall Donut Summary */}
          <div className="lg:col-span-4 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                30-Day Overall Split
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {summary.totalDoses} doses
              </span>
            </div>

            <div className="relative h-[150px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={64}
                    paddingAngle={summary.totalTaken > 0 && summary.totalSkipped > 0 ? 3 : 0}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {summary.overallTakenPct}%
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Taken
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-slate-900 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Taken Doses
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {summary.overallTakenPct}% ({summary.totalTaken})
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-white dark:bg-slate-900 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                  <XCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Skipped Doses
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {summary.overallSkippedPct}% ({summary.totalSkipped})
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
