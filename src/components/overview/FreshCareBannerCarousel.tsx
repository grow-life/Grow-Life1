import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Ambulance,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  HeartPulse,
  Leaf,
  Pause,
  Play,
  ShieldCheck,
  Smile,
  Stethoscope,
  Video,
} from 'lucide-react';
import type { ServiceCategoryId, UserProfile } from '../../types/grow-life.ts';
import { triggerHapticTap } from '../../utils/haptics.ts';
import { ENTRANCE_EASE } from '../MotionCard.tsx';

const BANNER_ROTATION_SEED_KEY = 'grow_life_fresh_banner_seed';
const AUTO_ADVANCE_MS = 5500;

interface FreshBannerSlide {
  id: string;
  kicker: string;
  headline: string;
  subtitle: string;
  imageUrl: string;
  imageAlt: string;
  fallbackGradient: string;
  auroraGlow: string;
  accentText: string;
  ctaBg: string;
  ctaLabel: string;
  icon: React.ReactNode;
  onAction: () => void;
}

interface FreshCareBannerCarouselProps {
  currentUser: UserProfile | null;
  verifiedStaffCount: number;
  isMember: boolean;
  onBookService: (serviceId: ServiceCategoryId) => void;
  onOpenVideoConsult: () => void;
  onActivateCarePass: () => void;
}

function getNextBannerSeedIndex(total: number): number {
  if (total <= 1) return 0;
  try {
    const raw = window.localStorage.getItem(BANNER_ROTATION_SEED_KEY);
    const parsed = raw !== null ? Number.parseInt(raw, 10) : -1;
    const next = Number.isFinite(parsed) && parsed >= 0 ? (parsed + 1) % total : 0;
    window.localStorage.setItem(BANNER_ROTATION_SEED_KEY, String(next));
    return next;
  } catch {
    return 0;
  }
}

export const FreshCareBannerCarousel: React.FC<FreshCareBannerCarouselProps> = ({
  currentUser,
  verifiedStaffCount,
  isMember,
  onBookService,
  onOpenVideoConsult,
  onActivateCarePass,
}) => {
  const firstName = useMemo(() => {
    if (!currentUser?.name) return null;
    const cleaned = currentUser.name.replace(/^(Dr\.|Vaidya)\s+/i, '').trim();
    return cleaned.split(/\s+/)[0] || null;
  }, [currentUser?.name]);

  const slides = useMemo<FreshBannerSlide[]>(
    () => [
      {
        id: 'banner-doorstep-doctor',
        kicker: firstName
          ? `Welcome back, ${firstName} · Doorstep Shield`
          : 'Doorstep Doctor Shield · Live GPS Dispatch',
        headline: 'Verified Doctors at Your Doorstep in 25–35 Minutes',
        subtitle: `${verifiedStaffCount || 12} background-checked MBBS, MD, BAMS & BHMS clinicians ready with vitals & starter kits.`,
        imageUrl: '/src/assets/images/banner_doorstep_doctor_1797330278007.jpg',
        imageAlt: 'Verified Grow-Life physician arriving at a sunlit Indian home',
        fallbackGradient: 'from-emerald-900 via-teal-900 to-slate-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_18%_25%,rgba(16,185,129,0.34),transparent_52%),radial-gradient(circle_at_85%_80%,rgba(20,184,166,0.26),transparent_48%)]',
        accentText: 'text-emerald-300',
        ctaBg: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
        ctaLabel: 'Book Doctor Visit',
        icon: <Stethoscope className="w-4 h-4" aria-hidden="true" />,
        onAction: () => onBookService('doctor-visit'),
      },
      {
        id: 'banner-dental-care',
        kicker: 'DCI-Registered BDS & MDS Dentists · Home Checkup',
        headline: 'Gentle Dental Health & Toothache Relief Without Clinic Waits',
        subtitle:
          'Home oral triage, gum care, post-extraction dressing, and senior dental consults — no photo hassle, fast digital care.',
        imageUrl: '/src/assets/images/banner_dental_care_1797331427168.jpg',
        imageAlt: 'Friendly dental specialist reviewing oral care chart with family at home',
        fallbackGradient: 'from-cyan-950 via-teal-900 to-slate-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_18%_28%,rgba(6,182,212,0.34),transparent_52%),radial-gradient(circle_at_84%_76%,rgba(20,184,166,0.24),transparent_48%)]',
        accentText: 'text-cyan-200',
        ctaBg: 'bg-cyan-400 hover:bg-cyan-300 text-slate-950',
        ctaLabel: 'Book Dental Care',
        icon: <Smile className="w-4 h-4" aria-hidden="true" />,
        onAction: () => onBookService('dental-health'),
      },
      {
        id: 'banner-ambulance-dispatch',
        kicker: '24×7 Rapid EMS & ICU Transport · 0% Partner Commission',
        headline: 'Live-Tracked Ambulance & Oxygen Support in Minutes',
        subtitle:
          'Book BLS or ICU ambulances for hospital shifts & emergencies, or register your ambulance on Grow-Life to earn 100% payouts.',
        imageUrl: '/src/assets/images/banner_ambulance_dispatch_1797331426987.jpg',
        imageAlt: 'Modern equipped emergency ambulance with EMT paramedic team ready for dispatch',
        fallbackGradient: 'from-rose-950 via-slate-900 to-amber-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_18%_28%,rgba(244,63,94,0.34),transparent_52%),radial-gradient(circle_at_84%_76%,rgba(245,158,11,0.25),transparent_48%)]',
        accentText: 'text-rose-200',
        ctaBg: 'bg-rose-500 hover:bg-rose-400 text-white',
        ctaLabel: 'Request Ambulance',
        icon: <Ambulance className="w-4 h-4" aria-hidden="true" />,
        onAction: () => onBookService('ambulance-service'),
      },
      {
        id: 'banner-home-nursing',
        kicker: 'ICU-Trained Bedside Care · Flexible Shifts',
        headline: 'Compassionate Nursing Care Tailored to Your Family',
        subtitle:
          'Choose One-Time IV & dressing visits (₹399), 12-hour day/night shifts, or 24-hour continuous home care.',
        imageUrl: '/src/assets/images/banner_home_nursing_1797330278866.jpg',
        imageAlt: 'Registered nurse comforting a recovering senior patient at home',
        fallbackGradient: 'from-teal-900 via-cyan-900 to-slate-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_20%_30%,rgba(20,184,166,0.34),transparent_52%),radial-gradient(circle_at_82%_75%,rgba(56,189,248,0.25),transparent_48%)]',
        accentText: 'text-teal-200',
        ctaBg: 'bg-white hover:bg-teal-50 text-slate-950',
        ctaLabel: 'Explore Nursing Plans',
        icon: <HeartPulse className="w-4 h-4" aria-hidden="true" />,
        onAction: () => onBookService('nursing-care'),
      },
      {
        id: 'banner-video-consult',
        kicker: 'Registered Doctors Only · ₹12–₹25 / min',
        headline: 'Speak Face-to-Face With Specialists in Under 2 Minutes',
        subtitle:
          'Private encrypted video consults with instant digital prescriptions saved directly inside your Health Vault.',
        imageUrl: '/src/assets/images/banner_video_consult_1797330279230.jpg',
        imageAlt: 'Specialist physician conducting an encrypted video consultation',
        fallbackGradient: 'from-indigo-950 via-slate-900 to-emerald-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_15%_30%,rgba(99,102,241,0.34),transparent_52%),radial-gradient(circle_at_85%_75%,rgba(52,211,153,0.24),transparent_48%)]',
        accentText: 'text-indigo-200',
        ctaBg: 'bg-indigo-400 hover:bg-indigo-300 text-slate-950',
        ctaLabel: 'Start Video Call',
        icon: <Video className="w-4 h-4" aria-hidden="true" />,
        onAction: onOpenVideoConsult,
      },
      {
        id: 'banner-lab-diagnostics',
        kicker: 'NABL Certified · 2–8 °C Cold-Chain Carrier',
        headline: 'Sterile Home Blood & Health Checks With 12h Digital Reports',
        subtitle:
          'Barcoded home phlebotomy for CBC, HbA1c, Thyroid & Lipid profiles — zero clinic queues or morning rush.',
        imageUrl: '/src/assets/images/banner_lab_home_check_1797330278517.jpg',
        imageAlt: 'Certified phlebotomist organizing sterile sample vials and cold-chain box',
        fallbackGradient: 'from-slate-900 via-emerald-950 to-teal-950',
        auroraGlow:
          'bg-[radial-gradient(circle_at_20%_28%,rgba(52,211,153,0.32),transparent_52%),radial-gradient(circle_at_85%_75%,rgba(14,165,233,0.24),transparent_48%)]',
        accentText: 'text-sky-200',
        ctaBg: 'bg-sky-400 hover:bg-sky-300 text-slate-950',
        ctaLabel: 'Book Home Lab Test',
        icon: <FlaskConical className="w-4 h-4" aria-hidden="true" />,
        onAction: () => onBookService('lab-test'),
      },
      isMember
        ? {
            id: 'banner-holistic-sanctuary',
            kicker: 'Ayurveda & Recovery · BAMS Guided',
            headline: 'Restore Balance at Home With Authentic Panchakarma Care',
            subtitle:
              'Dosha-matched Abhyanga, Shirodhara & guided physiotherapy sessions delivered peacefully to your living space.',
            imageUrl: '/src/assets/images/banner_holistic_sanctuary_1797330280297.jpg',
            imageAlt: 'Sunlit Indian veranda prepared with brass Ayurveda vessels and herbal oils',
            fallbackGradient: 'from-amber-950 via-stone-900 to-emerald-950',
            auroraGlow:
              'bg-[radial-gradient(circle_at_18%_28%,rgba(245,158,11,0.32),transparent_52%),radial-gradient(circle_at_85%_75%,rgba(16,185,129,0.24),transparent_48%)]',
            accentText: 'text-amber-200',
            ctaBg: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
            ctaLabel: 'Explore Panchakarma',
            icon: <Leaf className="w-4 h-4" aria-hidden="true" />,
            onAction: () => onBookService('panchakarma'),
          }
        : {
            id: 'banner-care-pass',
            kicker: '₹49 / Month · Full Platform Access',
            headline: 'Unlock Live GPS Tracking, Med Reminders & Health Vault',
            subtitle:
              'One transparent ₹49/mo Care Pass opens every booking, video consult, and family record across Grow-Life.',
            imageUrl: '/src/assets/images/banner_holistic_sanctuary_1797330280297.jpg',
            imageAlt: 'Calm sunlit Indian wellness veranda welcoming holistic doorstep care',
            fallbackGradient: 'from-amber-950 via-emerald-950 to-slate-950',
            auroraGlow:
              'bg-[radial-gradient(circle_at_18%_28%,rgba(245,158,11,0.32),transparent_52%),radial-gradient(circle_at_85%_75%,rgba(16,185,129,0.26),transparent_48%)]',
            accentText: 'text-amber-200',
            ctaBg: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
            ctaLabel: 'Activate ₹49 Care Pass',
            icon: <ShieldCheck className="w-4 h-4" aria-hidden="true" />,
            onAction: onActivateCarePass,
          },
    ],
    [firstName, verifiedStaffCount, isMember, onBookService, onOpenVideoConsult, onActivateCarePass],
  );

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    getNextBannerSeedIndex(slides.length),
  );
  const [isPaused, setIsPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  const safeIndex = activeIndex % slides.length;
  const activeSlide = slides[safeIndex];
  const effectivePaused = isPaused || userPaused;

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

  return (
    <section
      data-testid="fresh-care-banner-carousel"
      aria-roledescription="carousel"
      aria-label="Featured doorstep care highlights"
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
      data-card-expand="service"
      className="relative overflow-hidden rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-slate-950 shadow-[0_14px_34px_-16px_rgba(4,120,87,0.28)]"
    >
      {/* Top Animated Segmented Story Progress Bars */}
      <div
        aria-label="Banner slide progress"
        className="absolute top-3 inset-x-4 z-20 flex items-center gap-1.5"
      >
        {slides.map((slide, idx) => {
          const isCurrent = idx === safeIndex;
          const isCompleted = idx < safeIndex;
          return (
            <button
              key={`progress-${slide.id}`}
              type="button"
              onClick={() => goToSlide(idx)}
              aria-label={`Show banner ${idx + 1} of ${slides.length}: ${slide.headline}`}
              aria-current={isCurrent ? 'true' : undefined}
              className="group relative flex-1 py-2 -my-1.5 cursor-pointer focus-visible:outline-none"
            >
              <span className="block h-1 w-full overflow-hidden rounded-full bg-white/30 backdrop-blur-xs">
                {isCurrent ? (
                  <span
                    key={`bar-active-${safeIndex}-${effectivePaused ? 'paused' : 'play'}`}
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

      {/* Main Animated Slide Stage */}
      <div className="relative min-h-[200px] sm:min-h-[215px] lg:min-h-[230px] w-full">
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={activeSlide.id}
            data-testid={`fresh-banner-slide-${activeSlide.id}`}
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
                decoding="async"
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

            {/* Ambient Aurora Glow & Diagonal Light Glint */}
            <div
              aria-hidden="true"
              className={`grow-life-banner-aurora pointer-events-none absolute inset-0 ${activeSlide.auroraGlow}`}
            />
            <div aria-hidden="true" className="grow-life-banner-glint" />

            {/* Measured High-Contrast Editorial Scrim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/68 to-slate-950/25"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent"
            />
          </motion.div>
        </AnimatePresence>

        {/* Foreground Content & Controls */}
        <div className="relative z-10 flex min-h-[200px] sm:min-h-[215px] lg:min-h-[230px] flex-col justify-between px-4 pt-8 pb-4 sm:px-6 sm:pt-9 sm:pb-5 text-white">
          <motion.div
            key={`copy-${activeSlide.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: ENTRANCE_EASE }}
            className="max-w-2xl space-y-2"
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold tracking-tight">
              <span className={`inline-flex items-center gap-1.5 ${activeSlide.accentText}`}>
                {activeSlide.icon}
                <span>
                  {String(safeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
                </span>
              </span>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span className="text-white/90 truncate">{activeSlide.kicker}</span>
            </div>

            <h2 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight leading-[1.16] text-white [text-wrap:balance] drop-shadow-xs">
              {activeSlide.headline}
            </h2>

            <p className="max-w-xl text-xs sm:text-sm leading-relaxed text-slate-100/90 line-clamp-2">
              {activeSlide.subtitle}
            </p>
          </motion.div>

          {/* Bottom Interactive Action Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="fresh-banner-cta"
              onClick={() => {
                triggerHapticTap('medium');
                activeSlide.onAction();
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold shadow-lg shadow-black/25 transition-all whitespace-nowrap shrink-0 min-h-[44px] grow-life-press ${activeSlide.ctaBg}`}
            >
              <span>{activeSlide.ctaLabel}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHapticTap('light');
                  setUserPaused((p) => !p);
                }}
                aria-label={userPaused ? 'Resume auto banner rotation' : 'Pause auto banner rotation'}
                title={userPaused ? 'Resume auto slide' : 'Pause auto slide'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-slate-950/55 text-white/90 backdrop-blur-md hover:bg-white/20 transition-colors grow-life-press"
              >
                {userPaused ? (
                  <Play className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                data-testid="fresh-banner-prev"
                onClick={goPrev}
                aria-label="Previous banner"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/25 bg-slate-950/55 text-white backdrop-blur-md hover:bg-white/20 transition-colors grow-life-press"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="fresh-banner-next"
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
    </section>
  );
};
