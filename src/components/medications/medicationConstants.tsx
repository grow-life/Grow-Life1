import React from 'react';
import { Clock, Coffee, Moon, Pill, Sun, Sunrise, Sunset, Utensils } from 'lucide-react';
import type {
  MedicationFrequency,
  MedicationIntakeLog,
  MedicationMealTiming,
  MedicationPlan,
} from '../../types/grow-life.ts';

export const DEFAULT_TIMES_BY_FREQ: Record<MedicationFrequency, string[]> = {
  once_daily: ['09:00'],
  twice_daily: ['08:00', '20:00'],
  thrice_daily: ['08:00', '14:00', '20:00'],
  as_needed: [],
};

export const MEAL_META: Record<
  MedicationMealTiming,
  {
    label: string;
    textClass: string;
    icon: React.ReactNode;
  }
> = {
  before_food: {
    label: 'Before Food',
    textClass: 'text-teal-700 dark:text-teal-300',
    icon: <Coffee className="w-3.5 h-3.5 shrink-0" />,
  },
  with_food: {
    label: 'With Food',
    textClass: 'text-amber-700 dark:text-amber-300',
    icon: <Utensils className="w-3.5 h-3.5 shrink-0" />,
  },
  after_food: {
    label: 'After Food',
    textClass: 'text-sky-700 dark:text-sky-300',
    icon: <Sun className="w-3.5 h-3.5 shrink-0" />,
  },
  anytime: {
    label: 'Anytime',
    textClass: 'text-slate-600 dark:text-slate-300',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
};

export const FREQ_LABELS: Record<MedicationFrequency, string> = {
  once_daily: 'Once Daily',
  twice_daily: 'Twice Daily',
  thrice_daily: 'Thrice Daily',
  as_needed: 'As Needed (PRN)',
};

export type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night' | 'prn';

export const DAY_PERIOD_META: Record<
  DayPeriod,
  { label: string; timeRange: string; icon: React.ReactNode; textClass: string }
> = {
  morning: {
    label: 'Morning',
    timeRange: '5:00 AM – 11:59 AM',
    icon: <Sunrise className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
    textClass: 'text-slate-900 dark:text-white',
  },
  afternoon: {
    label: 'Afternoon',
    timeRange: '12:00 PM – 4:59 PM',
    icon: <Sun className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
    textClass: 'text-slate-900 dark:text-white',
  },
  evening: {
    label: 'Evening',
    timeRange: '5:00 PM – 8:59 PM',
    icon: <Sunset className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
    textClass: 'text-slate-900 dark:text-white',
  },
  night: {
    label: 'Night',
    timeRange: '9:00 PM – 4:59 AM',
    icon: <Moon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
    textClass: 'text-slate-900 dark:text-white',
  },
  prn: {
    label: 'As Needed (PRN)',
    timeRange: 'When advised',
    icon: <Pill className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
    textClass: 'text-slate-900 dark:text-white',
  },
};

export interface DayChecklistItem {
  key: string;
  med: MedicationPlan;
  slot: string;
  slotTime?: string;
  period: DayPeriod;
  log?: MedicationIntakeLog;
  isFirstForMed: boolean;
}

export function toLocalDateKey(input: string | Date): string {
  const dt = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayPeriod(slot: string): DayPeriod {
  if (slot === 'PRN') return 'prn';
  const hour = Number.parseInt(slot.split(':')[0] || '', 10);
  if (Number.isNaN(hour)) return 'prn';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function buildLastSevenDays(): Array<{ key: string; weekday: string; dayNum: number; label: string; isToday: boolean }> {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const days: Array<{ key: string; weekday: string; dayNum: number; label: string; isToday: boolean }> = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - offset);
    const key = toLocalDateKey(dt);
    days.push({
      key,
      weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
      dayNum: dt.getDate(),
      label:
        offset === 0
          ? 'Today'
          : dt.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' }),
      isToday: offset === 0,
    });
  }
  return days;
}

export function formatCsvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}
