import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, RefreshCw } from 'lucide-react';
import { triggerHapticTap } from '../../utils/haptics.ts';

interface PullToRefreshProps {
  enabled: boolean;
  isRefreshing?: boolean;
  onRefresh: () => Promise<void> | void;
  refreshingLabel?: string;
  children: React.ReactNode;
}

const PULL_THRESHOLD = 58;
const MAX_PULL_DISTANCE = 88;
const DAMPING_FACTOR = 0.46;
const MIN_SPIN_MS = 420;

const SNAP_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
  mass: 0.78,
};

function hasScrolledVerticalAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    if (node.scrollTop > 2) {
      const style = window.getComputedStyle(node);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

function isExcludedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (
    target.closest(
      'input, textarea, select, [contenteditable="true"], [data-no-ptr="true"], [role="dialog"]',
    )
  ) {
    return true;
  }
  return false;
}

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  enabled,
  isRefreshing = false,
  onRefresh,
  refreshingLabel = 'Refreshing…',
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullActiveRef = useRef(false);
  const gestureRejectedRef = useRef(false);
  const crossedThresholdRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const mountedRef = useRef(true);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const [pullDistance, setPullDistance] = useState(0);
  const [isLocalRefreshing, setIsLocalRefreshing] = useState(false);

  const refreshing = isRefreshing || isLocalRefreshing;
  const refreshingRef = useRef(refreshing);
  refreshingRef.current = refreshing;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const triggerRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    setIsLocalRefreshing(true);
    setPullDistance(PULL_THRESHOLD - 8);
    pullDistanceRef.current = PULL_THRESHOLD - 8;
    const startedAt = Date.now();
    try {
      await Promise.resolve(onRefreshRef.current());
    } finally {
      const elapsed = Date.now() - startedAt;
      const waitMs = Math.max(0, MIN_SPIN_MS - elapsed);
      if (waitMs > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, waitMs));
      }
      if (mountedRef.current) {
        setIsLocalRefreshing(false);
        setPullDistance(0);
        pullDistanceRef.current = 0;
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      startYRef.current = null;
      startXRef.current = null;
      pullActiveRef.current = false;
      gestureRejectedRef.current = false;
      crossedThresholdRef.current = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
      return;
    }

    const node = containerRef.current;
    if (!node) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 2) return;
      if (isExcludedTarget(e.target)) return;
      if (hasScrolledVerticalAncestor(e.target, node)) return;
      const touch = e.touches[0];
      startYRef.current = touch.clientY;
      startXRef.current = touch.clientX;
      pullActiveRef.current = false;
      gestureRejectedRef.current = false;
      crossedThresholdRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (
        refreshingRef.current ||
        gestureRejectedRef.current ||
        startYRef.current === null ||
        startXRef.current === null ||
        e.touches.length !== 1
      ) {
        return;
      }

      if (window.scrollY > 2 && !pullActiveRef.current) {
        gestureRejectedRef.current = true;
        return;
      }

      const touch = e.touches[0];
      const deltaY = touch.clientY - startYRef.current;
      const deltaX = touch.clientX - startXRef.current;

      if (!pullActiveRef.current) {
        if (Math.abs(deltaX) > 10 && Math.abs(deltaX) > deltaY * 0.8) {
          gestureRejectedRef.current = true;
          return;
        }
        if (deltaY < 8) {
          if (deltaY < -6) gestureRejectedRef.current = true;
          return;
        }
        pullActiveRef.current = true;
      }

      if (deltaY <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        crossedThresholdRef.current = false;
        return;
      }

      const nextPull = Math.min(MAX_PULL_DISTANCE, deltaY * DAMPING_FACTOR);
      pullDistanceRef.current = nextPull;
      setPullDistance(nextPull);

      if (nextPull >= PULL_THRESHOLD && !crossedThresholdRef.current) {
        crossedThresholdRef.current = true;
        triggerHapticTap('light');
      } else if (nextPull < PULL_THRESHOLD && crossedThresholdRef.current) {
        crossedThresholdRef.current = false;
      }
    };

    const finishGesture = () => {
      const shouldRefresh =
        pullActiveRef.current && pullDistanceRef.current >= PULL_THRESHOLD && !refreshingRef.current;

      startYRef.current = null;
      startXRef.current = null;
      pullActiveRef.current = false;
      gestureRejectedRef.current = false;
      crossedThresholdRef.current = false;

      if (shouldRefresh) {
        void triggerRefresh();
      } else if (pullDistanceRef.current > 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    node.addEventListener('touchstart', handleTouchStart, { passive: true });
    node.addEventListener('touchmove', handleTouchMove, { passive: true });
    node.addEventListener('touchend', finishGesture, { passive: true });
    node.addEventListener('touchcancel', finishGesture, { passive: true });

    return () => {
      node.removeEventListener('touchstart', handleTouchStart);
      node.removeEventListener('touchmove', handleTouchMove);
      node.removeEventListener('touchend', finishGesture);
      node.removeEventListener('touchcancel', finishGesture);
    };
  }, [enabled, triggerRefresh]);

  const visualPull = enabled ? (refreshing ? Math.max(pullDistance, PULL_THRESHOLD - 8) : pullDistance) : 0;
  const progress = Math.min(1, visualPull / PULL_THRESHOLD);
  const armed = visualPull >= PULL_THRESHOLD;
  const stateLabel = refreshing
    ? refreshingLabel
    : armed
      ? 'Release to refresh'
      : 'Pull to refresh';
  const ptrState = refreshing
    ? 'refreshing'
    : armed
      ? 'armed'
      : visualPull > 2
        ? 'pulling'
        : 'idle';

  const indicatorVisible = enabled && (visualPull > 2 || refreshing);

  return (
    <div ref={containerRef} className="relative">
      {enabled && (
        <div
          role="status"
          aria-live="polite"
          data-testid="pull-to-refresh-indicator"
          data-ptr-state={ptrState}
          className="pointer-events-none fixed left-0 right-0 top-[calc(68px+max(env(safe-area-inset-top,0px),var(--grow-life-safe-top,0px)))] z-20 flex justify-center"
        >
          <motion.div
            initial={false}
            animate={{
              opacity: indicatorVisible ? Math.min(1, 0.25 + progress * 0.85) : 0,
              y: indicatorVisible ? Math.min(44, visualPull * 0.52) - 18 : -28,
              scale: indicatorVisible ? 0.88 + progress * 0.12 : 0.84,
            }}
            transition={SNAP_SPRING}
            className="inline-flex items-center gap-2 rounded-full border border-[#D5E2DA] bg-white/95 px-3.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-[0_10px_24px_-10px_rgba(6,78,59,0.28)] dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:shadow-[0_10px_26px_-10px_rgba(0,0,0,0.65)]"
          >
            {refreshing ? (
              <RefreshCw
                className="h-3.5 w-3.5 animate-spin text-emerald-700 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <motion.span
                aria-hidden="true"
                animate={{ rotate: armed ? 180 : progress * 140 }}
                transition={{ duration: 0.16 }}
                className="inline-flex"
              >
                <ArrowDown
                  className={`h-3.5 w-3.5 shrink-0 ${
                    armed
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
              </motion.span>
            )}
            <span className="whitespace-nowrap">{stateLabel}</span>
          </motion.div>
        </div>
      )}

      <motion.div
        initial={false}
        animate={{ y: enabled ? visualPull * 0.42 : 0 }}
        transition={pullDistance > 0 && !refreshing ? { duration: 0 } : SNAP_SPRING}
      >
        {children}
      </motion.div>
    </div>
  );
};
