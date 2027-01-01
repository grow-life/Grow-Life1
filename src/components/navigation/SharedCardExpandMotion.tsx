import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  SHARED_CARD_EXPAND_SPRING,
  computeSharedCardOffset,
  consumeCardOrigin,
  type SharedCardOffset,
} from '../../utils/sharedCardOrigin.ts';

interface SharedCardExpandMotionProps {
  children: React.ReactNode;
  className?: string;
  /** Approximate resting size of the opening surface (used to calculate smooth FLIP offset). */
  targetWidth?: number;
  targetHeight?: number;
  /** Vertical alignment of the resting modal on screen (center or bottom sheet). */
  placement?: 'center' | 'bottom' | 'inline';
  /** When false, falls back to a calm subtle zoom without consuming a tap origin. */
  consumeOrigin?: boolean;
  /** Optional custom click/pointer handler passthrough. */
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  testId?: string;
  role?: string;
  'aria-modal'?: boolean;
  'aria-label'?: string;
}

export const SharedCardExpandMotion: React.FC<SharedCardExpandMotionProps> = ({
  children,
  className = '',
  targetWidth = 440,
  targetHeight = 520,
  placement = 'center',
  consumeOrigin = true,
  onClick,
  testId,
  role,
  'aria-modal': ariaModal,
  'aria-label': ariaLabel,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const initialOffset = useMemo<SharedCardOffset | null>(() => {
    if (prefersReducedMotion || !consumeOrigin || typeof window === 'undefined') {
      return null;
    }
    const source = consumeCardOrigin();
    if (!source) return null;

    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    const targetCx = vw / 2;
    const targetCy = placement === 'bottom' ? vh - Math.min(vh * 0.45, targetHeight / 2) : vh / 2;

    if (placement === 'inline') {
      return {
        x: 0,
        y: 16,
        scale: 0.94,
      };
    }

    return computeSharedCardOffset(
      source,
      {
        cx: targetCx,
        cy: targetCy,
        width: Math.min(vw - 24, targetWidth),
        height: Math.min(vh - 32, targetHeight),
      },
      {
        maxX: placement === 'bottom' ? 110 : 180,
        maxY: placement === 'bottom' ? 140 : 220,
        minScale: 0.72,
        maxScale: 0.92,
      },
    );
  }, [consumeOrigin, placement, prefersReducedMotion, targetHeight, targetWidth]);

  const hasOrigin = initialOffset !== null;

  return (
    <motion.div
      data-testid={testId}
      data-shared-card-expand={hasOrigin ? 'true' : 'false'}
      role={role}
      aria-modal={ariaModal}
      aria-label={ariaLabel}
      onClick={onClick}
      initial={
        prefersReducedMotion
          ? { opacity: 1, x: 0, y: 0, scale: 1 }
          : initialOffset
            ? {
                opacity: 0.12,
                x: initialOffset.x,
                y: initialOffset.y,
                scale: initialOffset.scale,
              }
            : {
                opacity: 0.01,
                x: 0,
                y: placement === 'bottom' ? 28 : 14,
                scale: 0.955,
              }
      }
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : SHARED_CARD_EXPAND_SPRING
      }
      className={className}
    >
      {children}
    </motion.div>
  );
};
