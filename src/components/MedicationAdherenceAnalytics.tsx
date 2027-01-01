import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Pill,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type {
  MedicationIntakeLog,
  MedicationMealTiming,
  MedicationPlan,
  UserProfile,
} from '../types/grow-life.ts';

interface MedicationAdherenceAnalyticsProps {
  currentUser: UserProfile;
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  onJumpToTracker?: () => void;
}

type RangeDays = 7 | 14 | 30;

interface DailyTrendPoint {
  dateKey: string;
  dateObj: Date;
  shortLabel: string;
  taken: number;
  skipped: number;
  totalLogged: number;
  adherencePct: number | null;
}

interface MedicineSummaryRow {
  medicationId: string;
  medicineName: string;
  dosage: string;
  mealTiming: MedicationMealTiming;
  taken: number;
  skipped: number;
  totalLogged: number;
  adherencePct: number;
}

interface MealTimingSummaryRow {
  timing: MedicationMealTiming;
  label: string;
  taken: number;
  skipped: number;
  totalLogged: number;
  adherencePct: number;
  barColor: string;
}

const MEAL_TIMING_META: Record<MedicationMealTiming, { label: string; color: string }> = {
  before_food: { label: 'Before Food', color: '#0F766E' },
  with_food: { label: 'With Food', color: '#D97706' },
  after_food: { label: 'After Food', color: '#0284C7' },
  anytime: { label: 'Anytime', color: '#059669' },
};

function toDateKeyLocal(dateInput: Date): string {
  const y = dateInput.getFullYear();
  const m = String(dateInput.getMonth() + 1).padStart(2, '0');
  const d = String(dateInput.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLogDateKey(isoStr: string): string {
  // Prefer the YYYY-MM-DD prefix when timestamps are stored in UTC calendar days so seeded/logged UTC dates align reliably
  if (/^\d{4}-\d{2}-\d{2}/.test(isoStr)) {
    return isoStr.slice(0, 10);
  }
  const dt = new Date(isoStr);
  return Number.isNaN(dt.getTime()) ? toDateKeyLocal(new Date()) : toDateKeyLocal(dt);
}

function useContainerWidth(ref: React.RefObject<HTMLDivElement | null>, fallback = 640): number {
  const [width, setWidth] = useState<number>(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

export const MedicationAdherenceAnalytics: React.FC<MedicationAdherenceAnalyticsProps> = ({
  currentUser,
  medications,
  medicationLogs,
  onJumpToTracker,
}) => {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const [selectedMedId, setSelectedMedId] = useState<string>('all');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('all');
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const isDoctorOrAdmin = currentUser.role === 'staff' || currentUser.role === 'admin';

  const patientOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of medications) {
      map.set(m.patientId, m.patientName);
    }
    for (const l of medicationLogs) {
      if (!map.has(l.patientId)) {
        map.set(l.patientId, l.loggedByName || 'Patient');
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [medications, medicationLogs]);

  const scopedMeds = useMemo(() => {
    if (!isDoctorOrAdmin || selectedPatientId === 'all') return medications;
    return medications.filter((m) => m.patientId === selectedPatientId);
  }, [medications, isDoctorOrAdmin, selectedPatientId]);

  const filteredMeds = useMemo(() => {
    if (selectedMedId === 'all') return scopedMeds;
    return scopedMeds.filter((m) => m.id === selectedMedId);
  }, [scopedMeds, selectedMedId]);

  const scopedLogs = useMemo(() => {
    return medicationLogs.filter((log) => {
      if (isDoctorOrAdmin && selectedPatientId !== 'all' && log.patientId !== selectedPatientId) {
        return false;
      }
      if (selectedMedId !== 'all' && log.medicationId !== selectedMedId) {
        return false;
      }
      return true;
    });
  }, [medicationLogs, isDoctorOrAdmin, selectedPatientId, selectedMedId]);

  // Build ordered timeline of `rangeDays` calendar days ending today (UTC calendar aligned)
  const timeline = useMemo<DailyTrendPoint[]>(() => {
    const today = new Date();
    const todayUtcMidnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    const byDay = new Map<string, { taken: number; skipped: number }>();

    for (const log of scopedLogs) {
      const key = parseLogDateKey(log.takenAt);
      const curr = byDay.get(key) || { taken: 0, skipped: 0 };
      if (log.status === 'taken') curr.taken += 1;
      else curr.skipped += 1;
      byDay.set(key, curr);
    }

    const points: DailyTrendPoint[] = [];
    const fmt = new Intl.DateTimeFormat('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
      const dt = new Date(todayUtcMidnight - offset * 86400_000);
      const dateKey = dt.toISOString().slice(0, 10);
      const counts = byDay.get(dateKey) || { taken: 0, skipped: 0 };
      const totalLogged = counts.taken + counts.skipped;
      points.push({
        dateKey,
        dateObj: dt,
        shortLabel: fmt.format(dt),
        taken: counts.taken,
        skipped: counts.skipped,
        totalLogged,
        adherencePct: totalLogged > 0 ? Math.round((counts.taken / totalLogged) * 100) : null,
      });
    }
    return points;
  }, [scopedLogs, rangeDays]);

  const windowLogs = useMemo(() => {
    const keys = new Set(timeline.map((p) => p.dateKey));
    return scopedLogs.filter((log) => keys.has(parseLogDateKey(log.takenAt)));
  }, [scopedLogs, timeline]);

  const kpis = useMemo(() => {
    const takenCount = windowLogs.filter((l) => l.status === 'taken').length;
    const skippedCount = windowLogs.filter((l) => l.status === 'skipped').length;
    const totalCount = takenCount + skippedCount;
    const adherencePct = totalCount > 0 ? Math.round((takenCount / totalCount) * 100) : 0;

    // Streak: consecutive days (backwards from today, allowing today if unlogged yet) with >= 80% adherence
    let streakDays = 0;
    for (let i = timeline.length - 1; i >= 0; i -= 1) {
      const day = timeline[i];
      if (day.totalLogged === 0) {
        if (i === timeline.length - 1) continue;
        break;
      }
      if ((day.adherencePct ?? 0) >= 80) {
        streakDays += 1;
      } else {
        break;
      }
    }

    const activeCount = filteredMeds.filter((m) => m.active).length;
    const daysWithTarget = timeline.filter((d) => d.adherencePct !== null && d.adherencePct >= 80).length;
    const loggedDays = timeline.filter((d) => d.totalLogged > 0).length;

    return {
      takenCount,
      skippedCount,
      totalCount,
      adherencePct,
      streakDays,
      activeCount,
      totalMeds: filteredMeds.length,
      daysWithTarget,
      loggedDays,
    };
  }, [windowLogs, timeline, filteredMeds]);

  const medicineBreakdown = useMemo<MedicineSummaryRow[]>(() => {
    const medMap = new Map(scopedMeds.map((m) => [m.id, m]));
    const stats = new Map<string, { name: string; dosage: string; mealTiming: MedicationMealTiming; taken: number; skipped: number }>();

    for (const m of filteredMeds) {
      stats.set(m.id, {
        name: m.medicineName,
        dosage: m.dosage,
        mealTiming: m.mealTiming,
        taken: 0,
        skipped: 0,
      });
    }

    for (const log of windowLogs) {
      const med = medMap.get(log.medicationId);
      const existing = stats.get(log.medicationId) || {
        name: log.medicineName,
        dosage: log.dosage,
        mealTiming: med?.mealTiming || 'anytime',
        taken: 0,
        skipped: 0,
      };
      if (log.status === 'taken') existing.taken += 1;
      else existing.skipped += 1;
      stats.set(log.medicationId, existing);
    }

    return Array.from(stats.entries())
      .map(([medicationId, s]) => {
        const totalLogged = s.taken + s.skipped;
        return {
          medicationId,
          medicineName: s.name,
          dosage: s.dosage,
          mealTiming: s.mealTiming,
          taken: s.taken,
          skipped: s.skipped,
          totalLogged,
          adherencePct: totalLogged > 0 ? Math.round((s.taken / totalLogged) * 100) : 0,
        };
      })
      .sort((a, b) => b.totalLogged - a.totalLogged || b.adherencePct - a.adherencePct);
  }, [scopedMeds, filteredMeds, windowLogs]);

  const mealTimingBreakdown = useMemo<MealTimingSummaryRow[]>(() => {
    const medMap = new Map(scopedMeds.map((m) => [m.id, m]));
    const counts = new Map<MedicationMealTiming, { taken: number; skipped: number }>();
    (['before_food', 'with_food', 'after_food', 'anytime'] as MedicationMealTiming[]).forEach((t) =>
      counts.set(t, { taken: 0, skipped: 0 }),
    );

    for (const log of windowLogs) {
      const timing = medMap.get(log.medicationId)?.mealTiming || 'anytime';
      const entry = counts.get(timing)!;
      if (log.status === 'taken') entry.taken += 1;
      else entry.skipped += 1;
    }

    return (['before_food', 'after_food', 'with_food', 'anytime'] as MedicationMealTiming[]).map((timing) => {
      const c = counts.get(timing)!;
      const totalLogged = c.taken + c.skipped;
      return {
        timing,
        label: MEAL_TIMING_META[timing].label,
        taken: c.taken,
        skipped: c.skipped,
        totalLogged,
        adherencePct: totalLogged > 0 ? Math.round((c.taken / totalLogged) * 100) : 0,
        barColor: MEAL_TIMING_META[timing].color,
      };
    });
  }, [scopedMeds, windowLogs]);

  // Chart 1: D3 Area + Line Chart refs & geometry
  const trendContainerRef = useRef<HTMLDivElement | null>(null);
  const trendWidth = useContainerWidth(trendContainerRef, 720);
  const trendHeight = 250;
  const trendMargin = { top: 20, right: 20, bottom: 34, left: 46 };
  const trendInnerW = Math.max(200, trendWidth - trendMargin.left - trendMargin.right);
  const trendInnerH = trendHeight - trendMargin.top - trendMargin.bottom;

  const trendXAxisRef = useRef<SVGGElement | null>(null);
  const trendYAxisRef = useRef<SVGGElement | null>(null);

  const trendScale = useMemo(() => {
    const x = d3
      .scalePoint<string>()
      .domain(timeline.map((d) => d.dateKey))
      .range([0, trendInnerW])
      .padding(0.25);

    const y = d3.scaleLinear().domain([0, 100]).nice().range([trendInnerH, 0]);

    const loggedPoints = timeline.filter((d) => d.adherencePct !== null);

    const areaPath =
      d3
        .area<DailyTrendPoint>()
        .defined((d) => d.adherencePct !== null)
        .x((d) => x(d.dateKey) ?? 0)
        .y0(trendInnerH)
        .y1((d) => y(d.adherencePct ?? 0))
        .curve(d3.curveMonotoneX)(timeline) || '';

    const linePath =
      d3
        .line<DailyTrendPoint>()
        .defined((d) => d.adherencePct !== null)
        .x((d) => x(d.dateKey) ?? 0)
        .y((d) => y(d.adherencePct ?? 0))
        .curve(d3.curveMonotoneX)(timeline) || '';

    return { x, y, areaPath, linePath, loggedPoints };
  }, [timeline, trendInnerW, trendInnerH]);

  useEffect(() => {
    if (!trendXAxisRef.current || !trendYAxisRef.current) return;
    const tickStride = rangeDays === 30 ? 4 : rangeDays === 14 ? 2 : 1;
    const tickValues = timeline
      .filter((_, idx) => idx % tickStride === 0 || idx === timeline.length - 1)
      .map((d) => d.dateKey);
    const labelMap = new Map(timeline.map((d) => [d.dateKey, d.shortLabel]));

    const xAxis = d3
      .axisBottom(trendScale.x)
      .tickValues(tickValues)
      .tickFormat((key) => labelMap.get(String(key)) || String(key));

    const yAxis = d3
      .axisLeft(trendScale.y)
      .tickValues([0, 25, 50, 75, 100])
      .tickFormat((v) => `${v}%`);

    const gx = d3.select(trendXAxisRef.current);
    gx.call(xAxis);
    gx.selectAll('path, line').attr('stroke', '#94A3B8').attr('stroke-opacity', 0.4);
    gx.selectAll('text').attr('fill', 'currentColor').style('font-size', '11px').style('font-family', 'ui-monospace, monospace');

    const gy = d3.select(trendYAxisRef.current);
    gy.call(yAxis);
    gy.selectAll('path').attr('stroke', '#94A3B8').attr('stroke-opacity', 0.4);
    gy.selectAll('line').attr('stroke', '#94A3B8').attr('stroke-opacity', 0.3);
    gy.selectAll('text').attr('fill', 'currentColor').style('font-size', '11px').style('font-family', 'ui-monospace, monospace');
  }, [trendScale, timeline, rangeDays]);

  // Chart 2: D3 Stacked Bar Chart (Taken vs. Skipped doses per day)
  const barContainerRef = useRef<HTMLDivElement | null>(null);
  const barWidth = useContainerWidth(barContainerRef, 560);
  const barHeight = 230;
  const barMargin = { top: 18, right: 16, bottom: 34, left: 36 };
  const barInnerW = Math.max(180, barWidth - barMargin.left - barMargin.right);
  const barInnerH = barHeight - barMargin.top - barMargin.bottom;

  const barXAxisRef = useRef<SVGGElement | null>(null);
  const barYAxisRef = useRef<SVGGElement | null>(null);

  const stackedBarData = useMemo(() => {
    const x = d3
      .scaleBand<string>()
      .domain(timeline.map((d) => d.dateKey))
      .range([0, barInnerW])
      .padding(rangeDays === 30 ? 0.24 : 0.32);

    const maxTotal = Math.max(2, d3.max(timeline, (d) => d.totalLogged) ?? 2);
    const y = d3.scaleLinear().domain([0, maxTotal]).nice().range([barInnerH, 0]);

    const stackGen = d3
      .stack<DailyTrendPoint>()
      .keys(['taken', 'skipped'])
      .value((d, key) => (key === 'taken' ? d.taken : d.skipped));

    const series = stackGen(timeline);
    return { x, y, series, maxTotal };
  }, [timeline, barInnerW, barInnerH, rangeDays]);

  useEffect(() => {
    if (!barXAxisRef.current || !barYAxisRef.current) return;
    const tickStride = rangeDays === 30 ? 5 : rangeDays === 14 ? 2 : 1;
    const tickValues = timeline
      .filter((_, idx) => idx % tickStride === 0 || idx === timeline.length - 1)
      .map((d) => d.dateKey);
    const labelMap = new Map(timeline.map((d) => [d.dateKey, d.shortLabel]));

    const xAxis = d3
      .axisBottom(stackedBarData.x)
      .tickValues(tickValues)
      .tickFormat((key) => labelMap.get(String(key)) || String(key));

    const yAxis = d3
      .axisLeft(stackedBarData.y)
      .ticks(Math.min(5, stackedBarData.maxTotal))
      .tickFormat((v) => (Number.isInteger(Number(v)) ? String(v) : ''));

    const gx = d3.select(barXAxisRef.current);
    gx.call(xAxis);
    gx.selectAll('path, line').attr('stroke', '#94A3B8').attr('stroke-opacity', 0.4);
    gx.selectAll('text').attr('fill', 'currentColor').style('font-size', '11px').style('font-family', 'ui-monospace, monospace');

    const gy = d3.select(barYAxisRef.current);
    gy.call(yAxis);
    gy.selectAll('path').attr('stroke', '#94A3B8').attr('stroke-opacity', 0.4);
    gy.selectAll('line').attr('stroke', '#94A3B8').attr('stroke-opacity', 0.3);
    gy.selectAll('text').attr('fill', 'currentColor').style('font-size', '11px').style('font-family', 'ui-monospace, monospace');
  }, [stackedBarData, timeline, rangeDays]);

  // Chart 3: D3 Horizontal Compliance Bar Chart by Medication
  const medBarContainerRef = useRef<HTMLDivElement | null>(null);
  const medBarWidth = useContainerWidth(medBarContainerRef, 460);
  const medBarMargin = { top: 10, right: 56, bottom: 24, left: 10 };
  const medRowHeight = 52;
  const medChartInnerH = Math.max(120, medicineBreakdown.length * medRowHeight);
  const medChartHeight = medChartInnerH + medBarMargin.top + medBarMargin.bottom;
  const medBarInnerW = Math.max(140, medBarWidth - medBarMargin.left - medBarMargin.right);
  const medXAxisRef = useRef<SVGGElement | null>(null);

  const medBarScales = useMemo(() => {
    const x = d3.scaleLinear().domain([0, 100]).range([0, medBarInnerW]);
    const y = d3
      .scaleBand<string>()
      .domain(medicineBreakdown.map((m) => m.medicationId))
      .range([0, medChartInnerH])
      .padding(0.38);
    return { x, y };
  }, [medicineBreakdown, medBarInnerW, medChartInnerH]);

  useEffect(() => {
    if (!medXAxisRef.current) return;
    const xAxis = d3
      .axisBottom(medBarScales.x)
      .tickValues([0, 25, 50, 75, 100])
      .tickFormat((v) => `${v}%`);
    const gx = d3.select(medXAxisRef.current);
    gx.call(xAxis);
    gx.selectAll('path, line').attr('stroke', '#94A3B8').attr('stroke-opacity', 0.4);
    gx.selectAll('text').attr('fill', 'currentColor').style('font-size', '10px').style('font-family', 'ui-monospace, monospace');
  }, [medBarScales]);

  const activeTrendPoint = hoveredTrendIdx !== null ? timeline[hoveredTrendIdx] : null;
  const activeBarPoint = hoveredBarIdx !== null ? timeline[hoveredBarIdx] : null;

  return (
    <div className="space-y-5">
      {/* Analytics Header & Controls */}
      <div className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6 transition-colors">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <BarChart3 className="w-4 h-4" />
              <span>D3.js Clinical Adherence Analytics</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400 font-normal">
                {isDoctorOrAdmin ? 'Doctor & Care Team View' : 'Personal Therapy Insights'}
              </span>
            </div>
            <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
              Medication Adherence Trends Over Time
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Track daily dose completion rates, missed-dose patterns, and meal-timing consistency across your active prescriptions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Time Window Selector */}
            <div
              role="group"
              aria-label="Analytics time range"
              className="inline-flex rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F4F7F5] dark:bg-slate-800/80 p-1"
            >
              {([7, 14, 30] as RangeDays[]).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors min-h-[34px] ${
                    rangeDays === days
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700'
                  }`}
                >
                  {days} Days
                </button>
              ))}
            </div>

            {isDoctorOrAdmin && patientOptions.length > 1 && (
              <select
                aria-label="Filter by patient"
                value={selectedPatientId}
                onChange={(e) => {
                  setSelectedPatientId(e.target.value);
                  setSelectedMedId('all');
                }}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white min-h-[40px]"
              >
                <option value="all">All Patients ({patientOptions.length})</option>
                {patientOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by medicine"
              value={selectedMedId}
              onChange={(e) => setSelectedMedId(e.target.value)}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white min-h-[40px] max-w-[220px]"
            >
              <option value="all">All Medicines ({scopedMeds.length})</option>
              {scopedMeds.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.medicineName}
                </option>
              ))}
            </select>

            {onJumpToTracker && (
              <button
                type="button"
                onClick={onJumpToTracker}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-emerald-50/70 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-slate-700 whitespace-nowrap min-h-[40px]"
              >
                <Pill className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Log Today&apos;s Dose
              </button>
            )}
          </div>
        </div>

        {/* KPI Strip */}
        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Overall Adherence</span>
              <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.totalCount > 0 ? `${kpis.adherencePct}%` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              {kpis.adherencePct >= 80
                ? 'On target (≥ 80% clinical goal)'
                : kpis.totalCount > 0
                  ? 'Below 80% clinical target'
                  : 'No doses logged in window'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Doses Taken / Logged</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.takenCount}
              <span className="text-sm font-medium text-slate-400 dark:text-slate-500"> / {kpis.totalCount}</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-mono tabular-nums">{kpis.skippedCount}</span> skipped in last {rangeDays} days
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Goal Streak</span>
              <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.streakDays} {kpis.streakDays === 1 ? 'day' : 'days'}
            </p>
            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-mono tabular-nums">{kpis.daysWithTarget}</span> of{' '}
              <span className="font-mono tabular-nums">{kpis.loggedDays}</span> logged days ≥ 80%
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Tracked Schedules</span>
              <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            </div>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.activeCount}
              <span className="text-sm font-medium text-slate-400 dark:text-slate-500"> / {kpis.totalMeds}</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              Active regimens synced with Health Vault
            </p>
          </div>
        </div>
      </div>

      {kpis.totalCount === 0 ? (
        <div className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-8 text-center">
          <Activity className="mx-auto w-8 h-8 text-emerald-700 dark:text-emerald-400" />
          <h4 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No intake logs recorded for this selection yet
          </h4>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Log doses as Taken or Skipped inside Medication Tracker to generate daily D3.js adherence curves and missed-dose insights.
          </p>
          {onJumpToTracker && (
            <button
              type="button"
              onClick={onJumpToTracker}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
            >
              <Pill className="w-4 h-4" />
              Open Medication Tracker
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Primary Chart: D3 Area + Line Chart (Daily Adherence % Over Time) */}
          <div className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Daily Adherence Rate (%) — Last {rangeDays} Days
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Hover or focus any day marker to inspect taken vs. skipped doses against the 80% clinical target.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 bg-emerald-600" />
                  Adherence %
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-4 border-t-2 border-dashed border-sky-500" />
                  80% Target
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Partial (&lt;80%)
                </span>
              </div>
            </div>

            <div ref={trendContainerRef} className="relative w-full">
              <svg
                width={trendWidth}
                height={trendHeight}
                viewBox={`0 0 ${trendWidth} ${trendHeight}`}
                className="overflow-visible select-none"
                role="img"
                aria-label={`Medication adherence trend line chart over ${rangeDays} days`}
              >
                <defs>
                  <linearGradient id="adherenceAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity={0.28} />
                    <stop offset="70%" stopColor="#0D9488" stopOpacity={0.1} />
                    <stop offset="100%" stopColor="#0D9488" stopOpacity={0.01} />
                  </linearGradient>
                </defs>

                <g transform={`translate(${trendMargin.left},${trendMargin.top})`}>
                  {/* Horizontal Gridlines */}
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const yPos = trendScale.y(tick);
                    return (
                      <line
                        key={tick}
                        x1={0}
                        x2={trendInnerW}
                        y1={yPos}
                        y2={yPos}
                        stroke="#CBD5E1"
                        strokeOpacity={tick === 0 ? 0.45 : 0.2}
                        strokeWidth={1}
                      />
                    );
                  })}

                  {/* 80% Clinical Target Reference Line */}
                  <line
                    x1={0}
                    x2={trendInnerW}
                    y1={trendScale.y(80)}
                    y2={trendScale.y(80)}
                    stroke="#0EA5E9"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                  />
                  <text
                    x={trendInnerW - 4}
                    y={trendScale.y(80) - 6}
                    textAnchor="end"
                    fill="#0EA5E9"
                    className="text-[10px] font-semibold font-mono"
                  >
                    80% Target
                  </text>

                  {/* D3 Area & Line */}
                  {trendScale.areaPath && (
                    <path d={trendScale.areaPath} fill="url(#adherenceAreaGrad)" />
                  )}
                  {trendScale.linePath && (
                    <path
                      d={trendScale.linePath}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* D3 Axes */}
                  <g ref={trendXAxisRef} transform={`translate(0,${trendInnerH})`} className="text-slate-500 dark:text-slate-400" />
                  <g ref={trendYAxisRef} className="text-slate-500 dark:text-slate-400" />

                  {/* Hover Guide Line */}
                  {activeTrendPoint && (
                    <line
                      x1={trendScale.x(activeTrendPoint.dateKey) ?? 0}
                      x2={trendScale.x(activeTrendPoint.dateKey) ?? 0}
                      y1={0}
                      y2={trendInnerH}
                      stroke="#CBD5E1"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                  )}

                  {/* Interactive Data Nodes */}
                  {timeline.map((pt, idx) => {
                    const cx = trendScale.x(pt.dateKey) ?? 0;
                    const isHovered = hoveredTrendIdx === idx;
                    const hasData = pt.adherencePct !== null;
                    const cy = hasData ? trendScale.y(pt.adherencePct!) : trendInnerH - 4;
                    const dotColor = !hasData
                      ? '#94A3B8'
                      : pt.adherencePct! >= 80
                        ? '#10B981'
                        : pt.adherencePct! >= 50
                          ? '#F59E0B'
                          : '#EF4444';

                    return (
                      <g key={pt.dateKey}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isHovered ? 6 : hasData ? 4.2 : 2.5}
                          fill={hasData ? dotColor : '#FFFFFF'}
                          stroke={hasData ? '#FFFFFF' : '#94A3B8'}
                          strokeWidth={hasData ? 2 : 1.5}
                        />
                        {/* Larger invisible hover/focus hit area */}
                        <rect
                          x={cx - Math.max(10, trendInnerW / Math.max(timeline.length * 2.2, 14))}
                          y={0}
                          width={Math.max(20, trendInnerW / Math.max(timeline.length * 1.1, 7))}
                          height={trendInnerH}
                          fill="transparent"
                          tabIndex={0}
                          role="button"
                          aria-label={`${pt.shortLabel}: ${
                            hasData
                              ? `${pt.adherencePct}% adherence (${pt.taken} taken, ${pt.skipped} skipped)`
                              : 'No doses logged'
                          }`}
                          onMouseEnter={() => setHoveredTrendIdx(idx)}
                          onMouseLeave={() => setHoveredTrendIdx(null)}
                          onFocus={() => setHoveredTrendIdx(idx)}
                          onBlur={() => setHoveredTrendIdx(null)}
                          className="cursor-pointer outline-none"
                        />
                      </g>
                    );
                  })}
                </g>
              </svg>

              {/* Floating Tooltip */}
              {activeTrendPoint && (
                <div
                  className="pointer-events-none absolute top-2 right-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3.5 py-2.5 shadow-md text-xs z-10 min-w-[170px]"
                  aria-live="polite"
                >
                  <p className="font-semibold text-slate-900 dark:text-white">{activeTrendPoint.shortLabel}</p>
                  {activeTrendPoint.adherencePct !== null ? (
                    <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[11px]">
                      <p className="text-emerald-800 dark:text-emerald-400 font-semibold">
                        Adherence: {activeTrendPoint.adherencePct}%
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">Taken: {activeTrendPoint.taken}</p>
                      <p className="text-amber-700 dark:text-amber-400">Skipped: {activeTrendPoint.skipped}</p>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">No intake logged</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Secondary Grid: Stacked Daily Counts + Medicine Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Chart 2: D3 Stacked Bar Chart (Taken vs. Skipped Doses) */}
            <div className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Daily Taken vs. Skipped Doses
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Stacked dose counts logged each day across selected prescriptions.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-700 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                    Taken
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-xs bg-amber-500" />
                    Skipped
                  </span>
                </div>
              </div>

              <div ref={barContainerRef} className="relative w-full">
                <svg
                  width={barWidth}
                  height={barHeight}
                  viewBox={`0 0 ${barWidth} ${barHeight}`}
                  className="overflow-visible select-none"
                  role="img"
                  aria-label="Daily taken versus skipped medication doses stacked bar chart"
                >
                  <g transform={`translate(${barMargin.left},${barMargin.top})`}>
                    {/* Gridlines */}
                    {stackedBarData.y
                      .ticks(Math.min(5, stackedBarData.maxTotal))
                      .filter((t) => Number.isInteger(t))
                      .map((tick) => (
                        <line
                          key={tick}
                          x1={0}
                          x2={barInnerW}
                          y1={stackedBarData.y(tick)}
                          y2={stackedBarData.y(tick)}
                          stroke="#CBD5E1"
                          strokeOpacity={tick === 0 ? 0.45 : 0.2}
                          strokeWidth={1}
                        />
                      ))}

                    {/* Stacked Rectangles */}
                    {stackedBarData.series.map((layer) => {
                      const fill = layer.key === 'taken' ? '#10B981' : '#F59E0B';
                      return (
                        <g key={layer.key}>
                          {layer.map((segment, idx) => {
                            const key = segment.data.dateKey;
                            const bx = stackedBarData.x(key) ?? 0;
                            const bw = stackedBarData.x.bandwidth();
                            const yTop = stackedBarData.y(segment[1]);
                            const yBottom = stackedBarData.y(segment[0]);
                            const bh = Math.max(0, yBottom - yTop);
                            if (bh <= 0) return null;
                            const isHovered = hoveredBarIdx === idx;
                            return (
                              <rect
                                key={`${layer.key}-${key}`}
                                x={bx}
                                y={yTop}
                                width={bw}
                                height={bh}
                                rx={Math.min(4, bw / 3)}
                                fill={fill}
                                opacity={hoveredBarIdx === null || isHovered ? 0.95 : 0.45}
                              />
                            );
                          })}
                        </g>
                      );
                    })}

                    {/* Hover Hit Bands */}
                    {timeline.map((pt, idx) => {
                      const bx = stackedBarData.x(pt.dateKey) ?? 0;
                      const bw = stackedBarData.x.bandwidth();
                      return (
                        <rect
                          key={`hit-${pt.dateKey}`}
                          x={bx}
                          y={0}
                          width={bw}
                          height={barInnerH}
                          fill="transparent"
                          tabIndex={0}
                          role="button"
                          aria-label={`${pt.shortLabel}: ${pt.taken} taken, ${pt.skipped} skipped`}
                          onMouseEnter={() => setHoveredBarIdx(idx)}
                          onMouseLeave={() => setHoveredBarIdx(null)}
                          onFocus={() => setHoveredBarIdx(idx)}
                          onBlur={() => setHoveredBarIdx(null)}
                          className="cursor-pointer outline-none"
                        />
                      );
                    })}

                    <g ref={barXAxisRef} transform={`translate(0,${barInnerH})`} className="text-slate-500 dark:text-slate-400" />
                    <g ref={barYAxisRef} className="text-slate-500 dark:text-slate-400" />
                  </g>
                </svg>

                {activeBarPoint && (
                  <div
                    className="pointer-events-none absolute top-1 right-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 px-3 py-2 shadow-sm text-xs"
                    aria-live="polite"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">{activeBarPoint.shortLabel}</p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-emerald-800 dark:text-emerald-400">
                      Taken: {activeBarPoint.taken} · Skipped: {activeBarPoint.skipped}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Chart 3: Medicine-by-Medicine D3 Horizontal Compliance Chart */}
            <div className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="mb-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Compliance by Medicine
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  D3 adherence comparison per prescription in the selected {rangeDays}-day window.
                </p>
              </div>

              <div ref={medBarContainerRef} className="w-full">
                {medicineBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                    No active medications found.
                  </p>
                ) : (
                  <svg
                    width={medBarWidth}
                    height={medChartHeight}
                    viewBox={`0 0 ${medBarWidth} ${medChartHeight}`}
                    className="overflow-visible select-none"
                    role="img"
                    aria-label="Medication compliance horizontal bar chart by prescription"
                  >
                    <g transform={`translate(${medBarMargin.left},${medBarMargin.top})`}>
                      {/* 80% target vertical guide */}
                      <line
                        x1={medBarScales.x(80)}
                        x2={medBarScales.x(80)}
                        y1={0}
                        y2={medChartInnerH}
                        stroke="#0EA5E9"
                        strokeWidth={1}
                        strokeDasharray="4 4"
                      />

                      {medicineBreakdown.map((row) => {
                        const yPos = medBarScales.y(row.medicationId) ?? 0;
                        const bh = Math.min(18, Math.max(12, medBarScales.y.bandwidth() * 0.52));
                        const trackY = yPos + medBarScales.y.bandwidth() - bh;
                        const fillW = medBarScales.x(row.adherencePct);
                        const barFill =
                          row.totalLogged === 0
                            ? '#94A3B8'
                            : row.adherencePct >= 80
                              ? '#10B981'
                              : row.adherencePct >= 50
                                ? '#F59E0B'
                                : '#EF4444';

                        return (
                          <g key={row.medicationId}>
                            <text
                              x={0}
                              y={Math.max(12, trackY - 6)}
                              fill="currentColor"
                              className="text-xs font-semibold text-slate-900 dark:text-white"
                            >
                              {row.medicineName}
                            </text>
                            <text
                              x={medBarInnerW}
                              y={Math.max(12, trackY - 6)}
                              textAnchor="end"
                              fill="currentColor"
                              className="text-[11px] font-mono text-slate-500 dark:text-slate-400"
                            >
                              {row.taken}/{row.totalLogged} doses
                            </text>
                            <rect
                              x={0}
                              y={trackY}
                              width={medBarInnerW}
                              height={bh}
                              rx={6}
                              fill="currentColor"
                              className="text-slate-100 dark:text-slate-800"
                            />
                            {row.adherencePct > 0 && (
                              <rect
                                x={0}
                                y={trackY}
                                width={Math.max(6, fillW)}
                                height={bh}
                                rx={6}
                                fill={barFill}
                              />
                            )}
                            <text
                              x={medBarInnerW + 8}
                              y={trackY + bh / 2 + 4}
                              fill="currentColor"
                              className="text-xs font-bold font-mono text-slate-900 dark:text-white"
                            >
                              {row.totalLogged > 0 ? `${row.adherencePct}%` : '—'}
                            </text>
                          </g>
                        );
                      })}

                      <g ref={medXAxisRef} transform={`translate(0,${medChartInnerH})`} className="text-slate-500 dark:text-slate-400" />
                    </g>
                  </svg>
                )}
              </div>
            </div>
          </div>

          {/* Meal-Timing Breakdown + Clinical Log Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                Meal-Timing Adherence
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Helps spot if before-food or bedtime doses are missed more often.
              </p>

              <div className="mt-4 space-y-3.5">
                {mealTimingBreakdown.map((slot) => (
                  <div key={slot.timing} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{slot.label}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {slot.totalLogged > 0
                          ? `${slot.adherencePct}% (${slot.taken}/${slot.totalLogged})`
                          : 'No logs'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${slot.totalLogged > 0 ? slot.adherencePct : 0}%`,
                          backgroundColor: slot.barColor,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent Intake &amp; Skipped-Dose Notes
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Patient-reported timing context shared directly with assigned clinicians.
              </p>

              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 max-h-[250px] overflow-y-auto pr-1">
                {windowLogs
                  .slice()
                  .sort((a, b) => b.takenAt.localeCompare(a.takenAt))
                  .slice(0, 8)
                  .map((log) => (
                    <div key={log.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {log.status === 'taken' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          )}
                          <span className="font-semibold text-slate-900 dark:text-white">{log.medicineName}</span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span
                            className={
                              log.status === 'taken'
                                ? 'font-medium text-emerald-800 dark:text-emerald-400'
                                : 'font-medium text-amber-800 dark:text-amber-400'
                            }
                          >
                            {log.status === 'taken' ? 'Taken' : 'Skipped'}
                          </span>
                        </div>
                        {log.note && (
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 pl-5">{log.note}</p>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        {parseLogDateKey(log.takenAt)}
                        {log.scheduledTime ? ` · ${log.scheduledTime}` : ''}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
