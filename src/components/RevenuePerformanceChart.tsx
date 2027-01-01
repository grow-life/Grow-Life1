import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, IndianRupee, TrendingUp } from 'lucide-react';
import type { DailyPerformancePoint } from '../types/grow-life.ts';

interface RevenuePerformanceChartProps {
  data: DailyPerformancePoint[];
}

type ChartViewMode = 'combined' | 'fees' | 'visits';

export const RevenuePerformanceChart: React.FC<RevenuePerformanceChartProps> = ({ data }) => {
  const [viewMode, setViewMode] = useState<ChartViewMode>('combined');

  const stats = useMemo(() => {
    const totalFees = data.reduce((acc, d) => acc + d.platformFeesInr, 0);
    const totalVisits = data.reduce((acc, d) => acc + d.completedVisits, 0);
    const activeDays = data.filter((d) => d.platformFeesInr > 0 || d.completedVisits > 0).length;
    const avgDailyFee = data.length > 0 ? totalFees / data.length : 0;
    const peakDay = data.reduce<DailyPerformancePoint | null>(
      (best, cur) => (!best || cur.platformFeesInr > best.platformFeesInr ? cur : best),
      null,
    );
    return {
      totalFees: Number(totalFees.toFixed(2)),
      totalVisits,
      activeDays,
      avgDailyFee: Number(avgDailyFee.toFixed(2)),
      peakDay,
    };
  }, [data]);

  return (
    <section
      aria-label="Revenue Performance"
      className="w-full min-w-0 overflow-hidden rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4 sm:space-y-5 transition-colors"
    >
      {/* Header & Mode Switcher */}
      <div className="flex flex-col gap-3.5 sm:gap-4 border-b border-slate-100 dark:border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
            <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>Last 30 Days · 0% Commission Model</span>
          </div>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Revenue Performance
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Daily completed services vs. total platform fees collected (₹5 patient + ₹5 provider/ambulance wallet fees = ₹10/service + ₹49 monthly recharges).
          </p>
        </div>

        <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 lg:w-auto lg:inline-flex shrink-0">
          {(
            [
              { id: 'combined', label: 'Combined Trend', mobileLabel: 'Combined' },
              { id: 'fees', label: 'Platform Fees (₹)', mobileLabel: 'Fees (₹)' },
              { id: 'visits', label: 'Completed Visits', mobileLabel: 'Visits' },
            ] as { id: ChartViewMode; label: string; mobileLabel: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`rounded-lg px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap truncate min-h-[38px] sm:min-h-[34px] text-center ${
                viewMode === tab.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="sm:hidden">{tab.mobileLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 30-Day Summary KPI Row */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
        <div className="min-w-0 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/80 p-3 sm:p-4">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">30-Day Platform Fees</span>
            <IndianRupee className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold font-mono tabular-nums text-emerald-900 dark:text-emerald-400 truncate">
            ₹{stats.totalFees.toLocaleString('en-IN')}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">Collected across 30 days</p>
        </div>

        <div className="min-w-0 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/80 p-3 sm:p-4">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">30-Day Visits</span>
            <Activity className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate">
            {stats.totalVisits}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
            Across {stats.activeDays} active care days
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/80 p-3 sm:p-4">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
            Daily Fee Average
          </span>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate">
            ₹{stats.avgDailyFee}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">Per day across 30 days</p>
        </div>

        <div className="min-w-0 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/80 p-3 sm:p-4">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
            Peak Collection Day
          </span>
          <div className="mt-1.5 text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate">
            {stats.peakDay ? `₹${stats.peakDay.platformFeesInr}` : '₹0'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {stats.peakDay
              ? `${stats.peakDay.label} (${stats.peakDay.completedVisits} visits)`
              : 'No completed activity yet'}
          </p>
        </div>
      </div>

      {/* Smooth Animated Recharts Line & Bar Chart */}
      {data.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-6 sm:p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No 30-day performance history available yet. Complete visits or monthly recharges to populate the trend.
        </div>
      ) : (
        <div className="h-[230px] sm:h-[290px] w-full min-w-0 overflow-hidden pt-2 rounded-2xl bg-[#F9FBFA] dark:bg-slate-800/60 px-1.5 sm:px-2 pb-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 10, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="growLifeFeeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.25} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickLine={false}
                axisLine={{ stroke: '#CBD5E1', strokeOpacity: 0.45 }}
                minTickGap={22}
                interval="preserveStartEnd"
              />
              <YAxis
                yAxisId="fees"
                width={38}
                tick={{ fontSize: 10, fill: '#10B981' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) => `₹${val}`}
                hide={viewMode === 'visits'}
              />
              <YAxis
                yAxisId="visits"
                width={24}
                orientation="right"
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickLine={false}
                axisLine={false}
                hide={viewMode === 'fees'}
              />
              <Tooltip
                wrapperStyle={{ maxWidth: '220px', pointerEvents: 'none' }}
                contentStyle={{
                  backgroundColor: '#0F172A',
                  borderColor: '#334155',
                  borderRadius: '14px',
                  color: '#F8FAFC',
                  fontSize: '12px',
                  boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.45)',
                }}
                labelStyle={{ color: '#94A3B8', fontWeight: 600 }}
                itemStyle={{ color: '#F8FAFC' }}
                formatter={(value, name) => {
                  if (name === 'Platform Fees (₹)') return [`₹${Number(value)}`, name];
                  return [`${Number(value)} visits`, name];
                }}
                labelFormatter={(label) => `Date: ${label}`}
              />

              {(viewMode === 'combined' || viewMode === 'visits') && (
                <Bar
                  yAxisId="visits"
                  dataKey="completedVisits"
                  name="Completed Visits"
                  fill="#6EE7B7"
                  stroke="#10B981"
                  strokeWidth={1}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={12}
                  isAnimationActive={true}
                  animationBegin={80}
                  animationDuration={900}
                  animationEasing="ease-out"
                />
              )}

              {(viewMode === 'combined' || viewMode === 'fees') && (
                <>
                  <Area
                    yAxisId="fees"
                    type="monotone"
                    dataKey="platformFeesInr"
                    fill="url(#growLifeFeeGradient)"
                    stroke="none"
                    isAnimationActive={true}
                    animationBegin={120}
                    animationDuration={1100}
                    animationEasing="ease-out"
                    tooltipType="none"
                  />
                  <Line
                    yAxisId="fees"
                    type="monotone"
                    dataKey="platformFeesInr"
                    name="Platform Fees (₹)"
                    stroke="#059669"
                    strokeWidth={2.5}
                    dot={{ r: 2, fill: '#10B981', strokeWidth: 0 }}
                    activeDot={{ r: 4.5, fill: '#059669', stroke: '#FFFFFF', strokeWidth: 2 }}
                    isAnimationActive={true}
                    animationBegin={120}
                    animationDuration={1200}
                    animationEasing="ease-out"
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600 inline-block" aria-hidden="true" />
            <span>Platform Fees Collected (₹)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-300 border border-emerald-500 inline-block" aria-hidden="true" />
            <span>Daily Completed Visits</span>
          </span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          0% Commission · Clinicians retain 100% visit &amp; video call fees
        </span>
      </div>
    </section>
  );
};
