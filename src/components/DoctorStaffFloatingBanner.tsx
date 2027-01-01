import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Ambulance,
  ArrowRight,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Eye,
  Navigation,
  Pause,
  Pill,
  Play,
  Stethoscope,
  Video,
  X,
} from 'lucide-react';
import { triggerHapticTap } from '../utils/haptics.ts';
import { ENTRANCE_EASE } from './MotionCard.tsx';

export type StaffPortalBannerTarget =
  | 'monitor'
  | 'book-self'
  | 'medications'
  | 'navigation'
  | 'fleet'
  | 'credentials'
  | 'sign-in';

interface StaffFloatingSlide {
  id: string;
  kicker: string;
  headline: string;
  subtitle: string;
  statLabel: string;
  statValue: string;
  imageUrl: string;
  imageAlt: string;
  fallbackGradient: string;
  auroraGlow: string;
  accentText: string;
  ctaBg: string;
  ctaLabel: string;
  icon: React.ReactNode;
  target: StaffPortalBannerTarget;
}

interface DoctorStaffFloatingBannerProps {
  mode: 'signed-in' | 'signed-out';
  clinicianName?: string | null;
  totalVisits?: number;
  pendingDecisions?: number;
  activeNavVisits?: number;
  medicationsCount?: number;
  personalBookingsCount?: number;
  verifiedStaffCount?: number;
  showFleet?: boolean;
  onNavigate: (target: StaffPortalBannerTarget) => void;
}

const AUTO_ADVANCE_MS = 5600;
const DISMISS_KEY = 'grow_life_staff_floating_banner_dismissed';

export const DoctorStaffFloatingBanner: React.FC<DoctorStaffFloatingBannerProps> = ({
  mode,
  clinicianName,
  totalVisits = 0,
  pendingDecisions = 0,
  activeNavVisits = 0,
  medicationsCount = 0,
  personalBookingsCount = 0,
  verifiedStaffCount = 0,
  showFleet = false,
  onNavigate,
}) => {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  const firstName = useMemo(() => {
    if (!clinicianName) return null;
    const cleaned = clinicianName.replace(/^(Dr\.|Vaidya|Nurse|Mr\.|Ms\.|Mrs\.)\s+/i, '').trim();
    return cleaned.split(/\s+/)[0] || null;
  }, [clinicianName]);

  const slides = useMemo<StaffFloatingSlide[]>(() => {
    const isSignedIn = mode === 'signed-in';
    return [
      {
        id: 'staff-banner-zero-comm',
        kicker:
          isSignedIn && firstName
            ? `Welcome, ${firstName} · 0% Commission`
            : 'Clinician Operations · 0% Commission',
        headline: isSignedIn
          ? pendingDecisions > 0
            ? `${pendingDecisions} Patient Visit${pendingDecisions === 1 ? '' : 's'} Waiting for Confirmation`
            : 'Keep 100% of Every Home Visit & Consultation Fee'
          : 'Earn 100% Payouts on Every Verified Home Visit',
        subtitle:
          'Direct UPI & wallet escrow payouts settle cleanly after doorstep Consent QR verification — zero platform commission deducted.',
        statLabel: isSignedIn ? 'Assigned Visits' : 'Verified Network',
        statValue: isSignedIn ? `${totalVisits} Total` : `${verifiedStaffCount || 12} Active`,
        imageUrl: '/src/assets/images/banner_doorstep_doctor_1797330278007.jpg',
        imageAlt: 'Doctor arriving at a patient home for a doorstep visit',
        fallbackGradient: 'from-emerald-950 via-teal-900 to-slate-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_16%_24%,rgba(16,185,129,0.34),transparent_52%),radial-gradient(circle_at_84%_80%,rgba(20,184,166,0.26),transparent_48%)]',
        accentText: 'text-emerald-300',
        ctaBg: 'bg-emerald-400 hover:bg-emerald-300 text-slate-950',
        ctaLabel: isSignedIn
          ? pendingDecisions > 0
            ? 'Review Pending Visits'
            : 'Open Visit Queue'
          : 'Sign In to Portal',
        icon: <Stethoscope className="w-4 h-4" aria-hidden="true" />,
        target: isSignedIn ? 'monitor' : 'sign-in',
      },
      {
        id: 'staff-banner-medications',
        kicker: 'Prescriptions · Dose Adherence & Reminders',
        headline: 'Prescribe & Track Patient Medications in Real Time',
        subtitle:
          'Create daily schedules, monitor taken vs. skipped doses, and share clear refill guidance directly inside the patient portal.',
        statLabel: 'Tracked Plans',
        statValue: isSignedIn ? `${medicationsCount} Active` : 'Live Sync',
        imageUrl: '/src/assets/images/banner_home_nursing_1797330278866.jpg',
        imageAlt: 'Nurse coordinating medication schedules with a recovering patient at home',
        fallbackGradient: 'from-teal-950 via-emerald-900 to-slate-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_20%_28%,rgba(20,184,166,0.34),transparent_52%),radial-gradient(circle_at_82%_76%,rgba(56,189,248,0.24),transparent_48%)]',
        accentText: 'text-teal-200',
        ctaBg: 'bg-teal-300 hover:bg-teal-200 text-slate-950',
        ctaLabel: isSignedIn ? 'Open Medication Tracker' : 'Explore Staff Sign-In',
        icon: <Pill className="w-4 h-4" aria-hidden="true" />,
        target: isSignedIn ? 'medications' : 'sign-in',
      },
      {
        id: 'staff-banner-gps-nav',
        kicker: 'Live Routing · Consent QR Doorstep Settlement',
        headline: 'Turn-by-Turn Patient GPS & Instant ETA Updates',
        subtitle:
          'Share live arrival status with families, beat peak traffic, and unlock instant payout verification the moment care concludes.',
        statLabel: 'Live Routes',
        statValue: isSignedIn ? `${activeNavVisits} En Route` : '24×7 GPS',
        imageUrl: '/src/assets/images/banner_lab_home_check_1797330278517.jpg',
        imageAlt: 'Healthcare clinician preparing a sterile home care kit before departure',
        fallbackGradient: 'from-slate-900 via-sky-950 to-emerald-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_18%_28%,rgba(14,165,233,0.32),transparent_52%),radial-gradient(circle_at_85%_75%,rgba(16,185,129,0.24),transparent_48%)]',
        accentText: 'text-sky-200',
        ctaBg: 'bg-sky-400 hover:bg-sky-300 text-slate-950',
        ctaLabel: isSignedIn ? 'Open Live GPS Map' : 'Sign In for Dispatch',
        icon: <Navigation className="w-4 h-4" aria-hidden="true" />,
        target: isSignedIn ? 'navigation' : 'sign-in',
      },
      {
        id: 'staff-banner-video-consult',
        kicker: 'Tele-Consult · Encrypted HD & Audio Fallback',
        headline: 'Smooth Video Consults With Automatic Low-Bandwidth Audio',
        subtitle:
          'Run quick 5-second camera, mic & signal checks before joining and save consultation summaries directly to patient Health Vaults.',
        statLabel: 'Check Mode',
        statValue: '5s Pre-Check',
        imageUrl: '/src/assets/images/banner_video_consult_1797330279230.jpg',
        imageAlt: 'Specialist physician conducting an encrypted video consultation',
        fallbackGradient: 'from-indigo-950 via-slate-900 to-emerald-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_16%_30%,rgba(99,102,241,0.34),transparent_52%),radial-gradient(circle_at_85%_75%,rgba(52,211,153,0.24),transparent_48%)]',
        accentText: 'text-indigo-200',
        ctaBg: 'bg-indigo-300 hover:bg-indigo-200 text-slate-950',
        ctaLabel: isSignedIn ? 'View Flow & Credentials' : 'Sign In to Consult',
        icon: <Video className="w-4 h-4" aria-hidden="true" />,
        target: isSignedIn ? 'credentials' : 'sign-in',
      },
      {
        id: 'staff-banner-fleet-ems',
        kicker: '24×7 Emergency Dispatch · BLS & ICU Units',
        headline: 'Rapid Ambulance Alerting & Live Fleet Coordination',
        subtitle:
          'Receive loud priority emergency call banners, review hospital handoff routes, and accept or reassign units in a single tap.',
        statLabel: 'Commission',
        statValue: '0% Partner Fee',
        imageUrl: '/src/assets/images/banner_ambulance_dispatch_1797331426987.jpg',
        imageAlt: 'Emergency ambulance unit prepared for rapid patient transport',
        fallbackGradient: 'from-rose-950 via-slate-900 to-amber-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_18%_28%,rgba(244,63,94,0.34),transparent_52%),radial-gradient(circle_at_84%_76%,rgba(245,158,11,0.24),transparent_48%)]',
        accentText: 'text-rose-200',
        ctaBg: 'bg-rose-500 hover:bg-rose-400 text-white',
        ctaLabel: isSignedIn
          ? showFleet
            ? 'Open Live Fleet Map'
            : 'View Partner Details'
          : 'Partner Sign-In',
        icon: <Ambulance className="w-4 h-4" aria-hidden="true" />,
        target: isSignedIn ? (showFleet ? 'fleet' : 'credentials') : 'sign-in',
      },
      {
        id: 'staff-banner-book-self',
        kicker: 'Dual-Side Clinician Benefit · Family Care',
        headline: 'Book Verified Peer Doctors & Home Care for Yourself',
        subtitle:
          'Access the same doorstep doctors, lab checks, physiotherapy & holistic Ayurveda cards for your own family right inside this portal.',
        statLabel: 'Your Bookings',
        statValue: isSignedIn ? `${personalBookingsCount} Visit${personalBookingsCount === 1 ? '' : 's'}` : 'Same Login',
        imageUrl: '/src/assets/images/banner_holistic_sanctuary_1797330280297.jpg',
        imageAlt: 'Calm sunlit wellness setting representing doorstep care for clinician families',
        fallbackGradient: 'from-amber-950 via-stone-900 to-emerald-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_18%_28%,rgba(245,158,11,0.3),transparent_52%),radial-gradient(circle_at_85%_75%,rgba(16,185,129,0.24),transparent_48%)]',
        accentText: 'text-amber-200',
        ctaBg: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
        ctaLabel: isSignedIn ? 'Book Care for Myself' : 'Sign In to Book',
        icon: <CalendarPlus className="w-4 h-4" aria-hidden="true" />,
        target: isSignedIn ? 'book-self' : 'sign-in',
      },
    ];
  }, [
    mode,
    firstName,
    totalVisits,
    pendingDecisions,
    activeNavVisits,
    medicationsCount,
    personalBookingsCount,
    verifiedStaffCount,
    showFleet,
  ]);

  const safeIndex = activeIndex % slides.length;
  const activeSlide = slides[safeIndex];
  const effectivePaused = isPaused || userPaused || dismissed;

  const goToSlide = useCallback(
    (targetIdx: number) => {
      triggerHapticTap('light');
      setActiveIndex(((targetIdx % slides.length) + slides.length) % slides.length);
    },
    [slides.length],
  );

  const goNext = useCallback(() => {
    goToSlide(safeIndex + 1);
  }, [goToSlide, safeIndex]);

  const goPrev = useCallback(() => {
    goToSlide(safeIndex - 1);
  }, [goToSlide, safeIndex]);

  const handleSetDismissed = useCallback((next: boolean) => {
    triggerHapticTap('light');
    setDismissed(next);
    try {
      window.localStorage.setItem(DISMISS_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (effectivePaused || slides.length <= 1) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [effectivePaused, slides.length, safeIndex]);

  if (dismissed) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          data-testid="staff-floating-banner-restore"
          onClick={() => handleSetDismissed(false)}
          className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm min-h-[40px]"
        >
          <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          Show Portal Highlights Banner
        </button>
      </div>
    );
  }

  return (
    <section
      data-testid="staff-floating-banner"
      aria-roledescription="carousel"
      aria-label="Doctor and staff portal highlights"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
        const delta = endX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(delta) >= 40) {
          if (delta < 0) goNext();
          else goPrev();
        }
      }}
      className="relative px-0.5 pt-1 pb-2"
    >
      {/* Subtle grounded shadow beneath the floating banner */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 bottom-0 h-5 rounded-full bg-emerald-950/20 dark:bg-black/55 blur-xl"
      />

      <div className="grow-life-banner-float relative overflow-hidden rounded-3xl border border-white/25 dark:border-slate-600/45 bg-slate-950 shadow-[0_20px_42px_-18px_rgba(15,118,110,0.42)] dark:shadow-[0_24px_48px_-18px_rgba(0,0,0,0.82)]">
        {/* Top Animated Progress Bar Segments */}
        <div
          aria-label="Banner slide progress"
          className="absolute top-3 inset-x-4 z-20 flex items-center gap-1.5"
        >
          {slides.map((slide, idx) => {
            const isCurrent = idx === safeIndex;
            const isCompleted = idx < safeIndex;
            return (
              <button
                key={`staff-progress-${slide.id}`}
                type="button"
                onClick={() => goToSlide(idx)}
                aria-label={`Show banner ${idx + 1} of ${slides.length}: ${slide.headline}`}
                aria-current={isCurrent ? 'true' : undefined}
                className="group relative flex-1 py-2 -my-1.5 cursor-pointer focus-visible:outline-none"
              >
                <span className="block h-1 w-full overflow-hidden rounded-full bg-white/30 backdrop-blur-xs">
                  {isCurrent ? (
                    <span
                      key={`staff-bar-active-${safeIndex}-${effectivePaused ? 'paused' : 'play'}`}
                      style={{ ['--banner-duration' as string]: `${AUTO_ADVANCE_MS}ms` }}
                      className={`block h-full w-full rounded-full bg-white grow-life-banner-progress ${
                        effectivePaused ? 'grow-life-banner-progress-paused' : ''
                      }`}
                    />
                  ) : (
                    <span
                      className={`block h-full w-full rounded-full transition-opacity duration-200 ${
                        isCompleted ? 'bg-white/90' : 'bg-transparent group-hover:bg-white/40'
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Animated Photography Stage */}
        <div className="relative min-h-[196px] sm:min-h-[214px] lg:min-h-[224px] w-full">
          <AnimatePresence mode="sync" initial={false}>
            <motion.div
              key={activeSlide.id}
              data-testid={`staff-banner-slide-${activeSlide.id}`}
              initial={{ opacity: 0, scale: 1.035 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: ENTRANCE_EASE }}
              className="absolute inset-0"
            >
              {!failedImages[activeSlide.id] ? (
                <img
                  src={activeSlide.imageUrl}
                  alt={activeSlide.imageAlt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [activeSlide.id]: true }))
                  }
                  className="h-full w-full object-cover grow-life-banner-kenburns"
                />
              ) : (
                <div
                  className={`flex h-full w-full items-center justify-end bg-gradient-to-br ${activeSlide.fallbackGradient} p-8 text-white/20`}
                  aria-hidden="true"
                >
                  <Activity className="w-24 h-24" />
                </div>
              )}

              <div
                aria-hidden="true"
                className={`grow-life-banner-aurora pointer-events-none absolute inset-0 ${activeSlide.auroraGlow}`}
              />
              <div aria-hidden="true" className="grow-life-banner-glint" />

              {/* High-contrast editorial scrim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/72 to-slate-950/28"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/88 via-slate-950/32 to-transparent"
              />
            </motion.div>
          </AnimatePresence>

          {/* Foreground Content */}
          <div className="relative z-10 flex min-h-[196px] sm:min-h-[214px] lg:min-h-[224px] flex-col justify-between px-4 pt-8 pb-4 sm:px-6 sm:pt-9 sm:pb-5 text-white">
            <div className="flex items-start justify-between gap-4">
              <motion.div
                key={`staff-copy-${activeSlide.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, ease: ENTRANCE_EASE }}
                className="max-w-2xl space-y-1.5"
              >
                <div className="flex items-center gap-2 text-[11px] font-semibold tracking-tight">
                  <span className={`inline-flex items-center gap-1.5 ${activeSlide.accentText}`}>
                    {activeSlide.icon}
                    <span className="tabular-nums">
                      {String(safeIndex + 1).padStart(2, '0')} /{' '}
                      {String(slides.length).padStart(2, '0')}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-white/40">
                    ·
                  </span>
                  <span className="text-white/90 truncate">{activeSlide.kicker}</span>
                </div>

                <h2 className="font-display text-lg sm:text-2xl lg:text-[26px] font-bold tracking-tight leading-[1.16] text-white [text-wrap:balance] drop-shadow-xs">
                  {activeSlide.headline}
                </h2>

                <p className="max-w-xl text-xs sm:text-sm leading-relaxed text-slate-100/90 line-clamp-2">
                  {activeSlide.subtitle}
                </p>
              </motion.div>

              {/* Floating glass live stat + hide toggle */}
              <div className="flex items-start gap-2 shrink-0">
                <div className="hidden md:flex flex-col items-end rounded-2xl border border-white/20 bg-slate-950/55 px-3.5 py-2 backdrop-blur-md shadow-lg">
                  <span className="text-[11px] font-medium text-white/75 whitespace-nowrap">
                    {activeSlide.statLabel}
                  </span>
                  <span className="font-mono text-sm font-bold text-white tabular-nums whitespace-nowrap">
                    {activeSlide.statValue}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="staff-floating-banner-dismiss"
                  onClick={() => handleSetDismissed(true)}
                  aria-label="Hide portal highlights banner"
                  title="Hide banner"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/55 text-white/85 backdrop-blur-md hover:bg-white/20 transition-colors grow-life-press"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Bottom Floating Controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  data-testid="staff-banner-cta"
                  onClick={() => {
                    triggerHapticTap('medium');
                    onNavigate(activeSlide.target);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold shadow-lg shadow-black/25 transition-all whitespace-nowrap shrink-0 min-h-[44px] grow-life-press ${activeSlide.ctaBg}`}
                >
                  <span>{activeSlide.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <span className="md:hidden text-xs font-medium text-white/85 tabular-nums whitespace-nowrap">
                  {activeSlide.statLabel}:{' '}
                  <strong className="font-mono text-white">{activeSlide.statValue}</strong>
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-pressed={!userPaused}
                  onClick={() => {
                    triggerHapticTap('light');
                    setUserPaused((p) => !p);
                  }}
                  aria-label={
                    userPaused ? 'Resume auto banner rotation' : 'Pause auto banner rotation'
                  }
                  title={userPaused ? 'Resume auto slide' : 'Pause auto slide'}
                  className="grow-life-backlit-sky inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-slate-950/55 text-white/90 backdrop-blur-md hover:bg-white/20 transition-colors grow-life-press"
                >
                  {userPaused ? (
                    <Play className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Pause className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="staff-banner-prev"
                  onClick={goPrev}
                  aria-label="Previous banner"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-slate-950/55 text-white backdrop-blur-md hover:bg-white/20 transition-colors grow-life-press"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid="staff-banner-next"
                  onClick={goNext}
                  aria-label="Next banner"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-slate-950/55 text-white backdrop-blur-md hover:bg-white/20 transition-colors grow-life-press"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
