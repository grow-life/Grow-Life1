import React from 'react';
import {
  Activity,
  ClipboardList,
  FileLock2,
  Film,
  Headphones,
  MapPin,
  MessageSquare,
  Pill,
  Scale,
  ShieldCheck,
  Stethoscope,
  Video,
} from 'lucide-react';
import type { CareAppTab } from '../../hooks/useRealtimeCareSync.ts';
import type { TranslationDictionary } from '../../utils/i18n.ts';

export type AppTab = CareAppTab;

export interface AppNavItem {
  id: AppTab;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
  activeGradient: string;
  dotColor: string;
}

export function buildAppNavItems(t: TranslationDictionary): AppNavItem[] {
  return [
    {
      id: 'overview',
      label: t.nav.overview.label,
      subtitle: t.nav.overview.subtitle,
      icon: <Activity className="w-4 h-4" />,
      iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
      activeGradient: 'from-emerald-600 via-teal-600 to-emerald-500',
      dotColor: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'track',
      label: t.nav.track.label,
      subtitle: t.nav.track.subtitle,
      icon: <MapPin className="w-4 h-4" />,
      iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
      activeGradient: 'from-sky-600 via-cyan-600 to-blue-600',
      dotColor: 'text-sky-600 dark:text-sky-400',
    },
    {
      id: 'facilities',
      label: t.nav.facilities.label,
      subtitle: t.nav.facilities.subtitle,
      icon: <ClipboardList className="w-4 h-4" />,
      iconBg: 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
      activeGradient: 'from-teal-600 to-emerald-600',
      dotColor: 'text-teal-600 dark:text-teal-400',
    },
    {
      id: 'video',
      label: t.nav.video.label,
      subtitle: t.nav.video.subtitle,
      icon: <Video className="w-4 h-4" />,
      iconBg: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300',
      activeGradient: 'from-cyan-600 to-sky-600',
      dotColor: 'text-cyan-600 dark:text-cyan-400',
    },
    {
      id: 'reels',
      label: t.nav.reels.label,
      subtitle: t.nav.reels.subtitle,
      icon: <Film className="w-4 h-4" />,
      iconBg: 'bg-rose-100 text-rose-600 dark:bg-rose-950/70 dark:text-rose-300',
      activeGradient: 'from-rose-600 via-pink-600 to-orange-500',
      dotColor: 'text-rose-600 dark:text-rose-400',
    },
    {
      id: 'chat',
      label: t.nav.chat.label,
      subtitle: t.nav.chat.subtitle,
      icon: <MessageSquare className="w-4 h-4" />,
      iconBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
      activeGradient: 'from-indigo-600 to-blue-600',
      dotColor: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      id: 'support',
      label: t.nav.support.label,
      subtitle: t.nav.support.subtitle,
      icon: <Headphones className="w-4 h-4" />,
      iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
      activeGradient: 'from-amber-600 to-orange-600',
      dotColor: 'text-amber-600 dark:text-amber-400',
    },
    {
      id: 'vault',
      label: t.nav.vault.label,
      subtitle: t.nav.vault.subtitle,
      icon: <FileLock2 className="w-4 h-4" />,
      iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
      activeGradient: 'from-violet-600 to-indigo-600',
      dotColor: 'text-violet-600 dark:text-violet-400',
    },
    {
      id: 'medications',
      label: t.nav.medications.label,
      subtitle: t.nav.medications.subtitle,
      icon: <Pill className="w-4 h-4" />,
      iconBg: 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
      activeGradient: 'from-teal-600 via-emerald-600 to-cyan-600',
      dotColor: 'text-teal-600 dark:text-teal-400',
    },
    {
      id: 'verify',
      label: t.nav.verify.label,
      subtitle: t.nav.verify.subtitle,
      icon: <Stethoscope className="w-4 h-4" />,
      iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
      activeGradient: 'from-sky-600 via-cyan-600 to-emerald-600',
      dotColor: 'text-sky-600 dark:text-sky-400',
    },
    {
      id: 'admin',
      label: 'Admin Control Center',
      subtitle: 'All-Access Platform Governance & Launch Audit',
      icon: <ShieldCheck className="w-4 h-4" />,
      iconBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
      activeGradient: 'from-emerald-700 via-teal-700 to-slate-800',
      dotColor: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      id: 'policies',
      label: t.nav.policies.label,
      subtitle: t.nav.policies.subtitle,
      icon: <Scale className="w-4 h-4" />,
      iconBg: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
      activeGradient: 'from-amber-600 to-emerald-600',
      dotColor: 'text-amber-700 dark:text-amber-400',
    },
  ];
}

export function filterNavItemsForRole(opts: {
  allNavItems: AppNavItem[];
  isAdminSignedIn: boolean;
  seniorMode: boolean;
  canShowDoctorStaffUi: boolean;
}): AppNavItem[] {
  const { allNavItems, isAdminSignedIn, seniorMode, canShowDoctorStaffUi } = opts;
  if (isAdminSignedIn && !seniorMode) {
    return allNavItems;
  }
  return allNavItems.filter((item) => {
    if (item.id === 'admin') return false;
    if (item.id === 'verify') return canShowDoctorStaffUi;
    return true;
  });
}
