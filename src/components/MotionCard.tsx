import React from 'react';
import { motion, type HTMLMotionProps, type Variants } from 'motion/react';

export const ENTRANCE_EASE = [0.16, 1, 0.3, 1] as const;

export function getCardEntranceProps(delayIndex = 0) {
  const clampedDelay = Math.max(0, Math.min(delayIndex, 5)) * 0.025;
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: 0.2,
      delay: clampedDelay,
      ease: ENTRANCE_EASE,
    },
  };
}

export function createStaggerContainerVariants(
  staggerInterval = 0.025,
  delayChildren = 0.01,
): Variants {
  return {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        duration: 0.16,
        ease: ENTRANCE_EASE,
        staggerChildren: staggerInterval,
        delayChildren,
      },
    },
    exit: {
      opacity: 0,
      transition: {
        duration: 0.12,
        ease: ENTRANCE_EASE,
      },
    },
  };
}

export const staggerItemVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 8,
    scale: 0.99,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.2,
      ease: ENTRANCE_EASE,
    },
  },
};

export const SKELETON_EXIT_VARIANTS = {
  initial: { opacity: 0.92 },
  animate: {
    opacity: 1,
    transition: { duration: 0.16, ease: ENTRANCE_EASE },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.16, ease: ENTRANCE_EASE },
  },
};

interface MotionWrapperExtras {
  delayIndex?: number;
}

interface MotionStaggerGridExtras {
  staggerInterval?: number;
  delayChildren?: number;
}

export const MotionStaggerGrid: React.FC<
  HTMLMotionProps<'div'> & MotionStaggerGridExtras
> = ({ staggerInterval = 0.025, delayChildren = 0.01, children, ...rest }) => {
  const variants = React.useMemo(
    () => createStaggerContainerVariants(staggerInterval, delayChildren),
    [staggerInterval, delayChildren],
  );
  return (
    <motion.div
      variants={variants}
      initial="hidden"
      animate="visible"
      exit="exit"
      {...rest}
    >
      {children}
    </motion.div>
  );
};

export const MotionStaggerCard: React.FC<HTMLMotionProps<'div'>> = ({
  children,
  ...rest
}) => (
  <motion.div variants={staggerItemVariants} {...rest}>
    {children}
  </motion.div>
);

export const MotionStaggerArticle: React.FC<HTMLMotionProps<'article'>> = ({
  children,
  ...rest
}) => (
  <motion.article variants={staggerItemVariants} {...rest}>
    {children}
  </motion.article>
);

export const serviceCardItemVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 22,
    scale: 0.94,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 320,
      damping: 26,
      mass: 0.85,
    },
  },
  exit: {
    opacity: 0,
    y: 10,
    scale: 0.96,
    transition: {
      duration: 0.16,
      ease: ENTRANCE_EASE,
    },
  },
};

export const SERVICE_CARD_HOVER = {
  y: -6,
  scale: 1.022,
  transition: {
    type: 'spring' as const,
    stiffness: 420,
    damping: 24,
    mass: 0.75,
  },
};

export const SERVICE_CARD_TAP = {
  y: -1,
  scale: 0.972,
  transition: {
    type: 'spring' as const,
    stiffness: 520,
    damping: 28,
    mass: 0.65,
  },
};

export const SERVICE_BUTTON_HOVER = {
  y: -3,
  scale: 1.025,
  transition: {
    type: 'spring' as const,
    stiffness: 440,
    damping: 24,
  },
};

export const SERVICE_BUTTON_TAP = {
  y: 0,
  scale: 0.96,
  transition: {
    type: 'spring' as const,
    stiffness: 560,
    damping: 28,
  },
};

export const MotionServiceGrid: React.FC<
  HTMLMotionProps<'div'> & MotionStaggerGridExtras
> = ({ staggerInterval = 0.055, delayChildren = 0.04, children, ...rest }) => {
  const variants = React.useMemo(
    () => createStaggerContainerVariants(staggerInterval, delayChildren),
    [staggerInterval, delayChildren],
  );
  return (
    <motion.div
      variants={variants}
      initial="hidden"
      animate="visible"
      exit="exit"
      {...rest}
    >
      {children}
    </motion.div>
  );
};

export const MotionServiceCard: React.FC<HTMLMotionProps<'article'>> = ({
  children,
  ...rest
}) => (
  <motion.article
    data-motion-depth="true"
    variants={serviceCardItemVariants}
    whileHover={SERVICE_CARD_HOVER}
    whileTap={SERVICE_CARD_TAP}
    {...rest}
  >
    {children}
  </motion.article>
);

export const MotionServiceButton: React.FC<HTMLMotionProps<'button'>> = ({
  children,
  ...rest
}) => (
  <motion.button
    data-motion-depth="true"
    variants={serviceCardItemVariants}
    whileHover={SERVICE_BUTTON_HOVER}
    whileTap={SERVICE_BUTTON_TAP}
    {...rest}
  >
    {children}
  </motion.button>
);

export const MotionCard: React.FC<HTMLMotionProps<'div'> & MotionWrapperExtras> = ({
  delayIndex = 0,
  children,
  ...rest
}) => {
  const entrance = getCardEntranceProps(delayIndex);
  return (
    <motion.div
      initial={entrance.initial}
      animate={entrance.animate}
      transition={entrance.transition}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

export const MotionSection: React.FC<HTMLMotionProps<'section'> & MotionWrapperExtras> = ({
  delayIndex = 0,
  children,
  ...rest
}) => {
  const entrance = getCardEntranceProps(delayIndex);
  return (
    <motion.section
      initial={entrance.initial}
      animate={entrance.animate}
      transition={entrance.transition}
      {...rest}
    >
      {children}
    </motion.section>
  );
};

export const MotionArticle: React.FC<HTMLMotionProps<'article'> & MotionWrapperExtras> = ({
  delayIndex = 0,
  children,
  ...rest
}) => {
  const entrance = getCardEntranceProps(delayIndex);
  return (
    <motion.article
      initial={entrance.initial}
      animate={entrance.animate}
      transition={entrance.transition}
      {...rest}
    >
      {children}
    </motion.article>
  );
};

export interface AnimatedStatusLabelProps {
  statusKey: string | number;
  children: React.ReactNode;
  className?: string;
}

export const AnimatedStatusLabel: React.FC<AnimatedStatusLabelProps> = ({
  statusKey,
  children,
  className = '',
}) => (
  <motion.span
    key={statusKey}
    initial={{ opacity: 0.35, y: 4 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.18, ease: ENTRANCE_EASE }}
    className={`inline-flex items-center ${className}`}
  >
    {children}
  </motion.span>
);

export type LivePulseTone = 'live' | 'arrived' | 'scheduled' | 'break' | 'offline';

export interface LivePulseIndicatorProps {
  tone: LivePulseTone;
  size?: 'xs' | 'sm' | 'md';
  bright?: boolean;
  testId?: string;
  className?: string;
}

export const LivePulseIndicator: React.FC<LivePulseIndicatorProps> = ({
  tone,
  size = 'sm',
  bright = false,
  testId,
  className = '',
}) => {
  const outerSize =
    size === 'xs' ? 'h-2.5 w-2.5' : size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3';
  const dotSize =
    size === 'xs' ? 'h-1.5 w-1.5' : size === 'md' ? 'h-2 w-2' : 'h-1.5 w-1.5';

  const isRippling = tone === 'live' || tone === 'arrived';
  const isHalo = tone === 'scheduled';

  const dotClass =
    tone === 'arrived'
      ? bright
        ? 'bg-teal-200'
        : 'bg-teal-500 dark:bg-teal-400'
      : tone === 'live'
        ? bright
          ? 'bg-emerald-200'
          : 'bg-emerald-500 dark:bg-emerald-400'
        : tone === 'scheduled'
          ? 'bg-amber-400'
          : tone === 'break'
            ? 'bg-amber-500'
            : 'bg-rose-500';

  const ringBorderClass =
    tone === 'arrived'
      ? bright
        ? 'border-teal-200/85'
        : 'border-teal-500/75 dark:border-teal-400/75'
      : bright
        ? 'border-emerald-200/85'
        : 'border-emerald-500/75 dark:border-emerald-400/75';

  return (
    <span
      data-testid={testId}
      aria-hidden="true"
      className={`relative inline-flex items-center justify-center shrink-0 ${outerSize} ${className}`}
    >
      {isRippling && (
        <>
          <span className={`grow-life-eta-ripple absolute inset-0 rounded-full border ${ringBorderClass}`} />
          <span className={`grow-life-eta-ripple-delayed absolute inset-0 rounded-full border ${ringBorderClass}`} />
        </>
      )}
      {isHalo && (
        <span className="grow-life-eta-halo absolute inset-0 rounded-full bg-amber-400/45" />
      )}
      <span
        className={`relative rounded-full ${dotSize} ${dotClass} ${
          isRippling ? 'grow-life-beacon-breathe' : ''
        }`}
      />
    </span>
  );
};

export type DoorstepBadgeStatus =
  | 'scheduled'
  | 'en_route'
  | 'arriving_now'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface DoorstepVisitStatusBadgeProps {
  status: DoorstepBadgeStatus;
  label?: string;
  variant?: 'surface' | 'dark-banner';
  size?: 'xs' | 'sm';
  testId?: string;
  pulseTestId?: string;
  className?: string;
}

const DEFAULT_DOORSTEP_LABELS: Record<DoorstepBadgeStatus, string> = {
  scheduled: 'Confirmed',
  en_route: 'Doctor Dispatched · En Route',
  arriving_now: 'Arriving at Doorstep',
  in_progress: 'Clinician Arrived · Live Care',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const DoorstepVisitStatusBadge: React.FC<DoorstepVisitStatusBadgeProps> = ({
  status,
  label,
  variant = 'surface',
  size = 'sm',
  testId,
  pulseTestId,
  className = '',
}) => {
  const isArrived = status === 'in_progress' || status === 'arriving_now';
  const isEnRoute = status === 'en_route';
  const isScheduled = status === 'scheduled';
  const isActiveLive = isArrived || isEnRoute;

  const pulseTone: LivePulseTone = isArrived
    ? 'arrived'
    : isEnRoute
      ? 'live'
      : isScheduled
        ? 'scheduled'
        : 'offline';

  const containerStyle =
    variant === 'dark-banner'
      ? isArrived
        ? 'border-teal-200/55 bg-teal-400/20 text-white'
        : 'border-emerald-200/45 bg-white/12 text-emerald-50'
      : isArrived
        ? 'border-teal-300/90 bg-teal-50/90 text-teal-900 dark:border-teal-600/75 dark:bg-teal-950/60 dark:text-teal-200'
        : isEnRoute
          ? 'border-emerald-300/85 bg-emerald-50/90 text-emerald-900 dark:border-emerald-700/75 dark:bg-emerald-950/55 dark:text-emerald-200'
          : isScheduled
            ? 'border-amber-200/90 bg-amber-50/85 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/45 dark:text-amber-200'
            : status === 'completed'
              ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50/80 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300';

  const haloClass = isArrived
    ? 'bg-teal-400/30 dark:bg-teal-400/20'
    : 'bg-emerald-400/28 dark:bg-emerald-400/18';

  const sizeStyle =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px] rounded-md gap-1.5'
      : 'px-2.5 py-0.5 text-[11px] rounded-lg gap-1.5';

  const displayLabel = label ?? DEFAULT_DOORSTEP_LABELS[status];

  return (
    <span
      data-testid={testId}
      className={`relative inline-flex items-center border font-semibold whitespace-nowrap shrink-0 tabular-nums transition-colors duration-200 ${sizeStyle} ${containerStyle} ${className}`}
    >
      {isActiveLive && (
        <span
          aria-hidden="true"
          className={`grow-life-eta-halo pointer-events-none absolute -inset-0.5 rounded-[inherit] ${haloClass}`}
        />
      )}
      {(isActiveLive || isScheduled) && (
        <LivePulseIndicator
          tone={pulseTone}
          size="xs"
          bright={variant === 'dark-banner'}
          testId={pulseTestId}
          className="relative"
        />
      )}
      <AnimatedStatusLabel statusKey={`badge-${status}-${displayLabel}`} className="relative">
        {displayLabel}
      </AnimatedStatusLabel>
    </span>
  );
};
