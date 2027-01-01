import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { triggerHapticTap } from '../../utils/haptics.ts';
import {
  SHARED_CARD_EXPAND_SPRING,
  computeSharedCardOffset,
  consumeCardOrigin,
  type SharedCardOffset,
} from '../../utils/sharedCardOrigin.ts';

const openSwipeSheetClosers: Array<() => void> = [];

export function closeTopSwipeDismissSheet(): boolean {
  const topCloser = openSwipeSheetClosers[openSwipeSheetClosers.length - 1];
  if (!topCloser) return false;
  topCloser();
  return true;
}

interface SwipeDismissSheetProps {
  onClose: () => void;
  variant?: 'bottom' | 'drawer-right';
  className?: string;
  backdropClassName?: string;
  wrapperClassName?: string;
  dialogRole?: 'dialog';
  ariaLabel?: string;
  testId?: string;
  handleTestId?: string;
  handleBgClassName?: string;
  showHandleOnDesktop?: boolean;
  children: React.ReactNode;
}

const DISMISS_OFFSET_PX = 88;
const DISMISS_FLICK_MIN_PX = 52;
const DISMISS_FLICK_VELOCITY = 0.65;
const MAX_UPWARD_RESISTANCE = -18;

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.76,
};

const SNAP_BACK_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 36,
  mass: 0.7,
};

function isInteractiveDragTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, [role="switch"], [role="slider"], [contenteditable="true"], [data-no-sheet-drag="true"]',
    ),
  );
}

function findScrollableAncestor(target: EventTarget | null, boundary: HTMLElement): HTMLElement | null {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const canScroll =
      (overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2;
    if (canScroll) return node;
    node = node.parentElement;
  }
  return null;
}

export const SwipeDismissSheet: React.FC<SwipeDismissSheetProps> = ({
  onClose,
  variant = 'bottom',
  className = '',
  backdropClassName = 'bg-slate-950/55',
  wrapperClassName,
  dialogRole = 'dialog',
  ariaLabel,
  testId,
  handleTestId,
  handleBgClassName = 'bg-white dark:bg-slate-900',
  showHandleOnDesktop = false,
  children,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const lastYRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const draggingRef = useRef(false);
  const rejectedRef = useRef(false);
  const fromHandleRef = useRef(false);
  const offsetRef = useRef(0);
  const armedHapticRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const closer = () => onCloseRef.current();
    openSwipeSheetClosers.push(closer);
    return () => {
      const idx = openSwipeSheetClosers.lastIndexOf(closer);
      if (idx !== -1) openSwipeSheetClosers.splice(idx, 1);
    };
  }, []);

  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const originExpand = useMemo<SharedCardOffset | null>(() => {
    if (prefersReducedMotion || typeof window === 'undefined') return null;
    const source = consumeCardOrigin();
    if (!source) return null;
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    const isBottom = variant !== 'drawer-right';
    return computeSharedCardOffset(
      source,
      {
        cx: variant === 'drawer-right' ? vw - Math.min(vw, 420) / 2 : vw / 2,
        cy: isBottom ? vh - Math.min(vh * 0.45, 320) : vh / 2,
        width: Math.min(vw - 16, 480),
        height: Math.min(vh * 0.85, 620),
      },
      {
        maxX: variant === 'drawer-right' ? 96 : 120,
        maxY: 160,
        minScale: 0.78,
        maxScale: 0.94,
      },
    );
  }, [prefersReducedMotion, variant]);

  const resetGesture = useCallback(() => {
    startYRef.current = null;
    startXRef.current = null;
    draggingRef.current = false;
    rejectedRef.current = false;
    fromHandleRef.current = false;
    armedHapticRef.current = false;
    offsetRef.current = 0;
    setIsDragging(false);
    setDragOffset(0);
  }, []);

  useEffect(() => {
    const node = sheetRef.current;
    if (!node) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target;
      const startedOnHandle =
        target instanceof Element && Boolean(target.closest('[data-sheet-drag-handle="true"]'));

      if (!startedOnHandle && isInteractiveDragTarget(target)) {
        rejectedRef.current = true;
        return;
      }

      const touch = e.touches[0];
      startYRef.current = touch.clientY;
      startXRef.current = touch.clientX;
      startTimeRef.current = Date.now();
      lastYRef.current = touch.clientY;
      lastTimeRef.current = startTimeRef.current;
      draggingRef.current = false;
      rejectedRef.current = false;
      fromHandleRef.current = startedOnHandle;
      armedHapticRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (
        rejectedRef.current ||
        startYRef.current === null ||
        startXRef.current === null ||
        e.touches.length !== 1
      ) {
        return;
      }

      const touch = e.touches[0];
      const deltaY = touch.clientY - startYRef.current;
      const deltaX = touch.clientX - startXRef.current;

      if (!draggingRef.current) {
        if (!fromHandleRef.current && Math.abs(deltaX) > 10 && Math.abs(deltaX) > Math.abs(deltaY)) {
          rejectedRef.current = true;
          return;
        }
        if (Math.abs(deltaY) < 6) return;

        if (!fromHandleRef.current) {
          if (deltaY < 0) {
            rejectedRef.current = true;
            return;
          }
          const scrollParent = findScrollableAncestor(e.target, node);
          if (scrollParent && scrollParent.scrollTop > 2) {
            rejectedRef.current = true;
            return;
          }
          // If the sheet itself is scrollable and scrolled down, let user scroll back up first
          if (node.scrollTop > 2) {
            rejectedRef.current = true;
            return;
          }
        }

        draggingRef.current = true;
        setIsDragging(true);
      }

      const nextOffset =
        deltaY >= 0 ? deltaY : Math.max(MAX_UPWARD_RESISTANCE, deltaY * 0.16);
      offsetRef.current = nextOffset;
      setDragOffset(nextOffset);

      lastYRef.current = touch.clientY;
      lastTimeRef.current = Date.now();

      if (nextOffset >= DISMISS_OFFSET_PX && !armedHapticRef.current) {
        armedHapticRef.current = true;
        triggerHapticTap('light');
      } else if (nextOffset < DISMISS_OFFSET_PX && armedHapticRef.current) {
        armedHapticRef.current = false;
      }
    };

    const finishGesture = () => {
      if (!draggingRef.current) {
        startYRef.current = null;
        startXRef.current = null;
        rejectedRef.current = false;
        fromHandleRef.current = false;
        return;
      }

      const currentOffset = offsetRef.current;
      const totalElapsed = Math.max(16, Date.now() - startTimeRef.current);
      const velocity = currentOffset / totalElapsed;
      const shouldDismiss =
        currentOffset >= DISMISS_OFFSET_PX ||
        (currentOffset >= DISMISS_FLICK_MIN_PX && velocity >= DISMISS_FLICK_VELOCITY);

      resetGesture();
      if (shouldDismiss) {
        triggerHapticTap('light');
        onCloseRef.current();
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
  }, [resetGesture]);

  const dismissProgress = Math.max(0, Math.min(1, dragOffset / 240));
  const isDismissArmed = dragOffset >= DISMISS_OFFSET_PX;
  const backdropOpacity = Math.max(0.28, 1 - dismissProgress * 0.72);

  const defaultWrapper =
    variant === 'drawer-right'
      ? 'fixed inset-0 z-50 flex items-end sm:items-stretch justify-end'
      : 'fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4';

  return (
    <div
      className={wrapperClassName || defaultWrapper}
      role={dialogRole}
      aria-modal="true"
      aria-label={ariaLabel}
      data-testid={testId}
    >
      <motion.div
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: backdropOpacity }}
        transition={isDragging ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
        className={`fixed inset-0 ${backdropClassName}`}
      />

      <motion.div
        ref={sheetRef}
        data-drag-state={isDragging ? 'dragging' : 'idle'}
        data-dismiss-armed={isDismissArmed ? 'true' : 'false'}
        data-shared-card-expand={originExpand ? 'true' : 'false'}
        initial={
          prefersReducedMotion
            ? { x: 0, y: 0, opacity: 1, scale: 1 }
            : originExpand
              ? {
                  x: originExpand.x,
                  y: originExpand.y,
                  opacity: 0.14,
                  scale: originExpand.scale,
                }
              : { x: 0, y: variant === 'drawer-right' ? 32 : 48, opacity: 0.01, scale: 0.985 }
        }
        animate={{ x: 0, y: dragOffset, opacity: 1, scale: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : isDragging
              ? { duration: 0 }
              : dragOffset === 0
                ? originExpand
                  ? SHARED_CARD_EXPAND_SPRING
                  : SNAP_BACK_SPRING
                : SHEET_SPRING
        }
        className={`relative z-10 ${className}`}
      >
        <div
          data-sheet-drag-handle="true"
          data-testid={handleTestId}
          aria-hidden="true"
          className={`${showHandleOnDesktop ? 'flex' : 'flex sm:hidden'} shrink-0 items-center justify-center pt-2.5 pb-1.5 touch-none cursor-grab active:cursor-grabbing ${handleBgClassName}`}
        >
          <span
            className={`h-1.5 w-11 rounded-full transition-[background-color,width] duration-150 ${
              isDismissArmed
                ? 'w-14 bg-emerald-600 dark:bg-emerald-400'
                : 'bg-slate-300 dark:bg-slate-600'
            }`}
          />
        </div>

        {children}
      </motion.div>
    </div>
  );
};
