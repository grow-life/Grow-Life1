import React, { useMemo } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import {
  Film,
  Headphones,
  Home,
  MapPin,
  MessageSquare,
  Pill,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import { LivePulseIndicator } from '../MotionCard.tsx';
import type { AppTab } from './appNavigationConfig.tsx';
import { prefetchTabChunk } from './appTabLoaders.ts';

interface AppBottomNavProps {
  activeTab: AppTab;
  isAdminSignedIn: boolean;
  canShowDoctorStaffUi: boolean;
  activeEnRouteVisitsCount?: number;
  pendingMedsCount?: number;
  unreadAlertsCount?: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenChatFromBottom: () => void;
  onOpenMedicationsFromBottom: () => void;
}

interface BottomNavSlot {
  tab: AppTab;
  ariaLabel: string;
  title: string;
  label: string;
  icon: React.ReactNode;
  warmOnIntent?: boolean;
  action: 'tab' | 'chat' | 'medications';
  liveDot?: boolean;
  liveDotTestId?: string;
  badgeCount?: number;
  badgeTestId?: string;
  badgeTone?: 'rose' | 'emerald';
}

const SLIDE_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.72,
};

const ICON_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 30,
};

export const AppBottomNav: React.FC<AppBottomNavProps> = React.memo(({
  activeTab,
  isAdminSignedIn,
  canShowDoctorStaffUi,
  activeEnRouteVisitsCount = 0,
  pendingMedsCount = 0,
  unreadAlertsCount = 0,
  onSelectTab,
  onOpenChatFromBottom,
  onOpenMedicationsFromBottom,
}) => {
  const { t } = useLanguage();

  const roleKey = isAdminSignedIn ? 'admin' : canShowDoctorStaffUi ? 'staff' : 'patient';

  const slots = useMemo<BottomNavSlot[]>(() => {
    if (isAdminSignedIn) {
      return [
        {
          tab: 'admin',
          ariaLabel: 'Admin Control',
          title: 'Admin Control Center',
          label: 'Admin',
          icon: <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'tab',
        },
        {
          tab: 'verify',
          ariaLabel: t.nav.verify.label,
          title: t.nav.verify.label,
          label: t.nav.verify.bottomLabel,
          icon: <Stethoscope className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'tab',
        },
        {
          tab: 'overview',
          ariaLabel: t.nav.overview.bottomLabel,
          title: 'Patient Home View',
          label: t.nav.overview.bottomLabel,
          icon: <Home className="w-5 h-5 shrink-0" aria-hidden="true" />,
          action: 'tab',
        },
        {
          tab: 'chat',
          ariaLabel: t.nav.chat.label,
          title: t.nav.chat.label,
          label: t.nav.chat.bottomLabel,
          icon: <MessageSquare className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'chat',
        },
        {
          tab: 'support',
          ariaLabel: t.nav.support.label,
          title: t.nav.support.label,
          label: t.nav.support.bottomLabel,
          icon: <Headphones className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'tab',
          badgeCount: unreadAlertsCount,
          badgeTestId: 'bottom-nav-alerts-badge',
          badgeTone: 'rose',
        },
      ];
    }

    if (canShowDoctorStaffUi) {
      return [
        {
          tab: 'overview',
          ariaLabel: t.nav.overview.bottomLabel,
          title: t.nav.overview.label,
          label: t.nav.overview.bottomLabel,
          icon: <Home className="w-5 h-5 shrink-0" aria-hidden="true" />,
          action: 'tab',
        },
        {
          tab: 'track',
          ariaLabel: t.nav.track.bottomLabel,
          title: t.nav.track.label,
          label: t.nav.track.bottomLabel,
          icon: <MapPin className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'tab',
          liveDot: activeEnRouteVisitsCount > 0,
          liveDotTestId: 'bottom-nav-track-live-dot',
        },
        {
          tab: 'reels',
          ariaLabel: t.nav.reels.bottomLabel,
          title: t.nav.reels.label,
          label: t.nav.reels.bottomLabel,
          icon: <Film className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'tab',
        },
        {
          tab: 'medications',
          ariaLabel: t.nav.medications.bottomLabel,
          title: t.nav.medications.label,
          label: t.nav.medications.bottomLabel,
          icon: <Pill className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'medications',
          badgeCount: pendingMedsCount,
          badgeTestId: 'bottom-nav-meds-badge',
          badgeTone: 'emerald',
        },
        {
          tab: 'verify',
          ariaLabel: t.nav.verify.label,
          title: t.nav.verify.label,
          label: t.nav.verify.bottomLabel,
          icon: <Stethoscope className="w-5 h-5 shrink-0" aria-hidden="true" />,
          warmOnIntent: true,
          action: 'tab',
          liveDot: activeEnRouteVisitsCount > 0,
        },
      ];
    }

    return [
      {
        tab: 'overview',
        ariaLabel: t.nav.overview.bottomLabel,
        title: t.nav.overview.label,
        label: t.nav.overview.bottomLabel,
        icon: <Home className="w-5 h-5 shrink-0" aria-hidden="true" />,
        action: 'tab',
      },
      {
        tab: 'track',
        ariaLabel: t.nav.track.bottomLabel,
        title: t.nav.track.label,
        label: t.nav.track.bottomLabel,
        icon: <MapPin className="w-5 h-5 shrink-0" aria-hidden="true" />,
        warmOnIntent: true,
        action: 'tab',
        liveDot: activeEnRouteVisitsCount > 0,
        liveDotTestId: 'bottom-nav-track-live-dot',
      },
      {
        tab: 'reels',
        ariaLabel: t.nav.reels.bottomLabel,
        title: t.nav.reels.label,
        label: t.nav.reels.bottomLabel,
        icon: <Film className="w-5 h-5 shrink-0" aria-hidden="true" />,
        warmOnIntent: true,
        action: 'tab',
      },
      {
        tab: 'chat',
        ariaLabel: t.nav.chat.bottomLabel,
        title: t.nav.chat.label,
        label: t.nav.chat.bottomLabel,
        icon: <MessageSquare className="w-5 h-5 shrink-0" aria-hidden="true" />,
        warmOnIntent: true,
        action: 'chat',
      },
      {
        tab: 'medications',
        ariaLabel: t.nav.medications.bottomLabel,
        title: t.nav.medications.label,
        label: t.nav.medications.bottomLabel,
        icon: <Pill className="w-5 h-5 shrink-0" aria-hidden="true" />,
        warmOnIntent: true,
        action: 'medications',
        badgeCount: pendingMedsCount,
        badgeTestId: 'bottom-nav-meds-badge',
        badgeTone: 'emerald',
      },
    ];
  }, [
    isAdminSignedIn,
    canShowDoctorStaffUi,
    activeEnRouteVisitsCount,
    pendingMedsCount,
    unreadAlertsCount,
    t,
  ]);

  const handleSlotClick = (slot: BottomNavSlot) => {
    triggerHapticTap('light');
    if (slot.action === 'chat') {
      onOpenChatFromBottom();
      return;
    }
    if (slot.action === 'medications') {
      onOpenMedicationsFromBottom();
      return;
    }
    onSelectTab(slot.tab);
  };

  return (
    <nav
      aria-label="Bottom navigation toggle"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#D5E2DA]/85 grow-life-glass-chrome pb-safe dark:border-slate-800/90 shadow-[0_-8px_28px_-10px_rgba(6,78,59,0.12)]"
    >
      <LayoutGroup id={`bottom-nav-${roleKey}`}>
        <div className="mx-auto grid h-16 max-w-5xl grid-cols-5 items-center gap-1 px-2 sm:px-4">
          {slots.map((slot) => {
            const isActive = activeTab === slot.tab;
            const hasBadge = (slot.badgeCount ?? 0) > 0;

            return (
              <button
                key={slot.tab}
                type="button"
                data-sliding-nav="true"
                aria-label={slot.ariaLabel}
                title={slot.title}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSlotClick(slot)}
                onPointerEnter={slot.warmOnIntent ? () => prefetchTabChunk(slot.tab) : undefined}
                onTouchStart={slot.warmOnIntent ? () => prefetchTabChunk(slot.tab) : undefined}
                className={`relative flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 rounded-2xl px-1.5 sm:px-3 py-1.5 min-h-[48px] transition-colors duration-200 select-none grow-life-press ${
                  isActive
                    ? 'text-emerald-800 font-bold dark:text-emerald-300'
                    : 'text-slate-600 hover:bg-slate-100/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white font-medium'
                }`}
              >
                {isActive && (
                  <>
                    <motion.span
                      layoutId="grow-life-bottom-nav-pill"
                      data-testid="bottom-nav-active-pill"
                      aria-hidden="true"
                      transition={SLIDE_SPRING}
                      className="pointer-events-none absolute inset-0 rounded-2xl border border-emerald-200/90 bg-gradient-to-b from-emerald-50 to-emerald-100/75 shadow-[0_4px_14px_-4px_rgba(5,150,105,0.22),inset_0_1px_0_rgba(255,255,255,0.92)] dark:border-emerald-500/35 dark:from-emerald-950/90 dark:to-emerald-900/50 dark:shadow-[0_4px_16px_-4px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.08)]"
                    />
                    <motion.span
                      layoutId="grow-life-bottom-nav-bar"
                      data-testid="bottom-nav-active-bar"
                      aria-hidden="true"
                      transition={SLIDE_SPRING}
                      className="pointer-events-none absolute top-0.5 h-[3px] w-7 rounded-full bg-gradient-to-r from-emerald-700 via-emerald-500 to-teal-500 shadow-[0_2px_8px_rgba(5,150,105,0.42)] dark:from-emerald-400 dark:via-emerald-300 dark:to-teal-400 dark:shadow-[0_2px_10px_rgba(52,211,153,0.48)]"
                    />
                  </>
                )}

                <motion.span
                  aria-hidden="true"
                  animate={{
                    y: isActive ? -1 : 0,
                    scale: isActive ? 1.08 : 1,
                  }}
                  transition={ICON_SPRING}
                  className="relative z-10 inline-flex items-center justify-center"
                >
                  {slot.icon}
                  {slot.liveDot && (
                    <LivePulseIndicator
                      testId={slot.liveDotTestId}
                      tone="live"
                      size="sm"
                      className="absolute -top-1 -right-1.5"
                    />
                  )}
                  {hasBadge && (
                    <span
                      data-testid={slot.badgeTestId}
                      className={`absolute -top-1 -right-2 min-w-[16px] h-4 rounded-full px-1 text-[9px] font-bold text-white flex items-center justify-center tabular-nums shadow-xs ${
                        slot.badgeTone === 'rose'
                          ? 'bg-rose-600'
                          : 'bg-emerald-700 dark:bg-emerald-500'
                      }`}
                    >
                      {(slot.badgeCount ?? 0) > 9 ? '9+' : slot.badgeCount}
                    </span>
                  )}
                </motion.span>

                <span className="relative z-10 max-w-full truncate text-[10px] sm:text-xs leading-tight whitespace-nowrap">
                  {slot.label}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </nav>
  );
});
