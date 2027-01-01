import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Bell, Home, MapPin } from 'lucide-react';
import { triggerHapticTap } from '../utils/haptics.ts';

export const WELCOME_TOUR_STORAGE_KEY = 'grow_life_welcome_tour_seen_v1';

export interface WelcomeTourSlide {
  id: 'doorstep' | 'tracking' | 'medications';
  label: string;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  fallbackIcon: 'home' | 'map' | 'bell';
}

export const WELCOME_TOUR_SLIDES: readonly WelcomeTourSlide[] = [
  {
    id: 'doorstep',
    label: 'Doorstep care',
    title: 'Trusted care at your doorstep',
    description:
      'Book verified doctors, home nurses, lab checks, and holistic specialists to visit you at home—calmly and on your schedule.',
    imageSrc: '/src/assets/images/welcome_doorstep_care_1798809289736.jpg',
    imageAlt: 'Calm doctor welcoming at an arched green home doorway with a warm lantern',
    fallbackIcon: 'home',
  },
  {
    id: 'tracking',
    label: 'Live tracking',
    title: 'Follow every arrival live',
    description:
      'See your clinician approach on the live map with clear arrival estimates, and share a private tracking link with family.',
    imageSrc: '/src/assets/images/welcome_live_tracking_1798809291174.jpg',
    imageAlt: 'Soft folded neighborhood map with a dotted route leading to a home pin and shield',
    fallbackIcon: 'map',
  },
  {
    id: 'medications',
    label: 'Medication reminders',
    title: 'Stay steady with daily doses',
    description:
      'Keep family prescriptions together, get gentle chimes when a dose is due, and mark each tablet taken in one calm tap.',
    imageSrc: '/src/assets/images/welcome_medication_reminders_1798809290450.jpg',
    imageAlt: 'Weekly pill organizer, warm ceramic cup, medicine bottle, and gentle chime bell',
    fallbackIcon: 'bell',
  },
];

export function hasSeenWelcomeTour(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(WELCOME_TOUR_STORAGE_KEY) === 'true';
  } catch {
    return true;
  }
}

export function markWelcomeTourSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WELCOME_TOUR_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage quota or restricted WebView errors
  }
}

export function shouldAutoOpenWelcomeTour(): boolean {
  if (typeof window === 'undefined') return false;
  if (hasSeenWelcomeTour()) return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (
      params.has('etaShare') ||
      params.has('ref') ||
      params.has('tab') ||
      params.has('action')
    ) {
      return false;
    }
    const hash = window.location.hash.toLowerCase();
    if (
      hash.includes('privacy') ||
      hash.includes('delete-account') ||
      hash.includes('grievance') ||
      hash.includes('policies') ||
      hash.includes('doctor-portal')
    ) {
      return false;
    }
  } catch {
    // Proceed with welcome tour if URL inspection fails
  }
  return true;
}

const SLIDE_EASE = [0.22, 1, 0.36, 1] as const;
const SWIPE_THRESHOLD_PX = 48;

interface WelcomeTourModalProps {
  open: boolean;
  onComplete: () => void;
}

export const WelcomeTourModal: React.FC<WelcomeTourModalProps> = ({
  open,
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'backward' | 'none'>('none');
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const gestureLockedRef = useRef<'horizontal' | 'vertical' | null>(null);

  const totalSlides = WELCOME_TOUR_SLIDES.length;
  const activeSlide = WELCOME_TOUR_SLIDES[stepIndex] || WELCOME_TOUR_SLIDES[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSlides - 1;

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    setDirection('none');
    setDragOffsetX(0);
    setIsDragging(false);
  }, [open]);

  const finishTour = useCallback(
    (haptic: 'selection' | 'success') => {
      markWelcomeTourSeen();
      triggerHapticTap(haptic);
      onComplete();
    },
    [onComplete],
  );

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(totalSlides - 1, nextIndex));
      if (clamped === stepIndex) return;
      setDirection(clamped > stepIndex ? 'forward' : 'backward');
      setStepIndex(clamped);
      triggerHapticTap('selection');
    },
    [stepIndex, totalSlides],
  );

  const handleNext = useCallback(() => {
    if (isLast) {
      finishTour('success');
      return;
    }
    goToSlide(stepIndex + 1);
  }, [finishTour, goToSlide, isLast, stepIndex]);

  const handlePrev = useCallback(() => {
    if (isFirst) return;
    goToSlide(stepIndex - 1);
  }, [goToSlide, isFirst, stepIndex]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        finishTour('selection');
      } else if (event.key === 'ArrowRight') {
        handleNext();
      } else if (event.key === 'ArrowLeft') {
        handlePrev();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [finishTour, handleNext, handlePrev, open]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
    gestureLockedRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null || e.touches.length !== 1) {
      return;
    }
    const dx = e.touches[0].clientX - touchStartXRef.current;
    const dy = e.touches[0].clientY - touchStartYRef.current;

    if (!gestureLockedRef.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      gestureLockedRef.current = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
    }
    if (gestureLockedRef.current !== 'horizontal') return;

    const atStartPullingRight = isFirst && dx > 0;
    const atEndPullingLeft = isLast && dx < 0;
    const damped = atStartPullingRight || atEndPullingLeft ? dx * 0.22 : dx * 0.65;
    setIsDragging(true);
    setDragOffsetX(Math.max(-92, Math.min(92, damped)));
  };

  const handleTouchEnd = () => {
    const finalOffset = dragOffsetX;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    gestureLockedRef.current = null;
    setIsDragging(false);
    setDragOffsetX(0);

    if (finalOffset <= -SWIPE_THRESHOLD_PX && !isLast) {
      goToSlide(stepIndex + 1);
    } else if (finalOffset >= SWIPE_THRESHOLD_PX && !isFirst) {
      goToSlide(stepIndex - 1);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const slideInitialX =
    prefersReducedMotion || direction === 'none'
      ? 0
      : direction === 'forward'
        ? 30
        : -30;

  const renderFallbackArt = (kind: WelcomeTourSlide['fallbackIcon']) => {
    const Icon = kind === 'home' ? Home : kind === 'map' ? MapPin : Bell;
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F4F8F5] dark:bg-slate-800/80 text-emerald-700 dark:text-emerald-300">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/80 dark:bg-slate-900/70 shadow-xs">
          <Icon className="h-9 w-9" aria-hidden="true" />
        </div>
      </div>
    );
  };

  const markup = (
    <div
      data-testid="welcome-tour-modal"
      data-active-slide={activeSlide.id}
      data-slide-index={stepIndex}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Grow-Life"
      className="fixed inset-0 z-[80] flex items-stretch sm:items-center justify-center sm:p-6 bg-[#F5F8F6] dark:bg-[#070B12] sm:bg-slate-950/50 sm:dark:bg-slate-950/70 sm:backdrop-blur-xs"
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0.01, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: SLIDE_EASE }}
        className="relative flex w-full sm:max-w-[460px] min-h-[100dvh] sm:min-h-0 sm:max-h-[90dvh] flex-col justify-between bg-[#F5F8F6] dark:bg-[#0D1523] sm:rounded-[2rem] sm:shadow-2xl sm:ring-1 sm:ring-emerald-950/8 dark:sm:ring-white/10 pt-safe pb-safe pl-safe pr-safe overflow-y-auto overscroll-contain"
      >
        {/* Calm Header */}
        <div className="flex items-center justify-between px-5 sm:px-7 pt-3 pb-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon.svg"
              alt=""
              aria-hidden="true"
              decoding="async"
              className="h-8 w-8 rounded-xl shrink-0"
            />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Grow-Life
            </span>
          </div>
          <button
            type="button"
            data-testid="welcome-tour-skip"
            data-ripple="neutral"
            onClick={() => finishTour('selection')}
            className="grow-life-ripple min-h-[44px] px-3 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-emerald-900/5 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 grow-life-press"
          >
            Skip
          </button>
        </div>

        {/* Swipeable Illustrated Stage */}
        <div
          data-testid="welcome-tour-stage"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex-1 flex flex-col items-center justify-center px-5 sm:px-7 py-4 sm:py-6 select-none overflow-x-clip"
        >
          <div
            style={{
              transform: `translate3d(${dragOffsetX}px, 0, 0)`,
              transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="w-full"
          >
            <motion.div
              key={activeSlide.id}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0.01, x: slideInitialX }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: SLIDE_EASE }}
              className="flex flex-col items-center text-center"
            >
              <div className="relative w-full max-w-[360px] aspect-[4/3] overflow-hidden rounded-3xl bg-[#F4F8F5] dark:bg-slate-800/70 ring-1 ring-inset ring-emerald-900/5 dark:ring-white/10">
                {brokenImages[activeSlide.id] ? (
                  renderFallbackArt(activeSlide.fallbackIcon)
                ) : (
                  <img
                    src={activeSlide.imageSrc}
                    alt={activeSlide.imageAlt}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    draggable={false}
                    onError={() =>
                      setBrokenImages((prev) => ({ ...prev, [activeSlide.id]: true }))
                    }
                    className="h-full w-full object-cover dark:brightness-90 dark:contrast-105"
                  />
                )}
              </div>

              <div className="mt-7 sm:mt-8 max-w-sm space-y-2.5">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <span>{activeSlide.label}</span>
                  <span aria-hidden="true" className="mx-1.5 text-slate-400 dark:text-slate-500">
                    ·
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {stepIndex + 1} of {totalSlides}
                  </span>
                </p>
                <h2 className="font-display text-[26px] sm:text-[28px] font-bold tracking-tight leading-[1.18] text-slate-900 dark:text-white [text-wrap:balance]">
                  {activeSlide.title}
                </h2>
                <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeSlide.description}
                </p>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Calm Footer Controls */}
        <div className="shrink-0 bg-white/85 dark:bg-[#0B121E]/90 px-5 sm:px-7 pt-4 pb-5 sm:pb-6 sm:rounded-b-[2rem] border-t border-emerald-950/6 dark:border-white/8 space-y-4">
          {/* Interactive Progress Indicators */}
          <div
            role="tablist"
            aria-label="Welcome tour slides"
            className="flex items-center justify-center gap-1"
          >
            {WELCOME_TOUR_SLIDES.map((slide, idx) => {
              const isActive = idx === stepIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${idx + 1}: ${slide.label}`}
                  data-testid={`welcome-tour-dot-${idx}`}
                  onClick={() => goToSlide(idx)}
                  className="flex min-h-[44px] min-w-[36px] items-center justify-center px-1 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  <motion.span
                    layout={!prefersReducedMotion}
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className={`block h-2 rounded-full transition-colors duration-200 ${
                      isActive
                        ? 'w-7 bg-emerald-700 dark:bg-emerald-400'
                        : 'w-2 bg-emerald-900/20 dark:bg-slate-600 hover:bg-emerald-900/35 dark:hover:bg-slate-500'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            {!isFirst && (
              <button
                type="button"
                data-testid="welcome-tour-back"
                data-ripple="neutral"
                onClick={handlePrev}
                className="grow-life-ripple inline-flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#ECF2EE] dark:bg-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#DFE9E2] dark:hover:bg-slate-700 transition-colors shrink-0 grow-life-press"
                aria-label="Previous slide"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              data-testid={isLast ? 'welcome-tour-get-started' : 'welcome-tour-next'}
              data-ripple="emerald"
              onClick={handleNext}
              className="grow-life-ripple flex-1 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-5 text-[15px] font-semibold text-white shadow-xs transition-colors grow-life-press"
            >
              <span>{isLast ? 'Get Started' : 'Next'}</span>
              {!isLast && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );

  return createPortal(markup, document.body);
};
