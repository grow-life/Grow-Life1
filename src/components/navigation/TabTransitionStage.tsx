import React, { useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { AppTab } from './appNavigationConfig.tsx';

export type TabSlideDirection = 'forward' | 'backward' | 'neutral';

const PATIENT_TAB_ORDER: AppTab[] = ['overview', 'track', 'reels', 'chat', 'medications'];
const STAFF_TAB_ORDER: AppTab[] = ['overview', 'track', 'reels', 'medications', 'verify'];
const ADMIN_TAB_ORDER: AppTab[] = ['admin', 'verify', 'overview', 'chat', 'support'];

const TAB_TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

export function getTabSlideDirection(
  fromTab: AppTab | null,
  toTab: AppTab,
  roleMode: 'patient' | 'staff' | 'admin' = 'patient',
): TabSlideDirection {
  if (!fromTab || fromTab === toTab) return 'neutral';
  const order =
    roleMode === 'admin'
      ? ADMIN_TAB_ORDER
      : roleMode === 'staff'
        ? STAFF_TAB_ORDER
        : PATIENT_TAB_ORDER;

  const fromIdx = order.indexOf(fromTab);
  const toIdx = order.indexOf(toTab);
  if (fromIdx === -1 || toIdx === -1) return 'neutral';
  return toIdx > fromIdx ? 'forward' : 'backward';
}

interface TabTransitionStageProps {
  activeTab: AppTab;
  roleMode: 'patient' | 'staff' | 'admin';
  children: React.ReactNode;
}

/**
 * Native-style Material Shared Axis fade-and-slide transition wrapper for main app tabs.
 * Slides horizontally based on bottom-nav order (forward/backward) and falls back to a
 * subtle vertical lift for secondary screens. Mounts the incoming tab immediately so
 * navigation stays instantaneous with zero double-DOM flash or focus loss.
 */
export const TabTransitionStage: React.FC<TabTransitionStageProps> = ({
  activeTab,
  roleMode,
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const prevTabRef = useRef<AppTab | null>(null);
  const directionRef = useRef<TabSlideDirection>('neutral');

  const isInitialMount = prevTabRef.current === null;
  if (prevTabRef.current !== activeTab) {
    directionRef.current = getTabSlideDirection(prevTabRef.current, activeTab, roleMode);
    prevTabRef.current = activeTab;
  }

  const direction = directionRef.current;

  if (prefersReducedMotion || isInitialMount) {
    return (
      <div
        key={activeTab}
        data-testid="tab-transition-stage"
        data-active-tab={activeTab}
        data-tab-direction={direction}
      >
        {children}
      </div>
    );
  }

  const initialX = direction === 'forward' ? 24 : direction === 'backward' ? -24 : 0;
  const initialY = direction === 'neutral' ? 10 : 0;

  return (
    <motion.div
      key={activeTab}
      data-testid="tab-transition-stage"
      data-active-tab={activeTab}
      data-tab-direction={direction}
      initial={{ opacity: 0.01, x: initialX, y: initialY }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.25, ease: TAB_TRANSITION_EASE }}
      className="min-w-0"
    >
      {children}
    </motion.div>
  );
};
