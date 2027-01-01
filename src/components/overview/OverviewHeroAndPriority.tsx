import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  PhoneCall,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import type { ChoiceEventKind } from '../../utils/patientRecommendationEngine.ts';
import type {
  ClinicianDiscipline,
  EmergencyContact,
  MedicationIntakeLog,
  MedicationPlan,
  NursingCareDuration,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  UserProfile,
  VisitRecord,
  WellnessGoal,
} from '../../types/grow-life.ts';
import { EmergencyMedicalIdModal } from '../EmergencyMedicalIdModal.tsx';
import { InstagramCareHomeHeader } from '../InstagramCareHomeHeader.tsx';
import { CareCommandHub } from './CareCommandHub.tsx';
import { FreshCareBannerCarousel } from './FreshCareBannerCarousel.tsx';
import {
  AnimatedStatusLabel,
  DoorstepVisitStatusBadge,
  ENTRANCE_EASE,
  MotionServiceButton,
  MotionServiceGrid,
} from '../MotionCard.tsx';
import { QuickServicesStripSkeleton } from '../SkeletonLoaders.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import {
  SERVICE_CARD_TINTS,
  SERVICE_ICONS,
  SERVICE_ICON_BADGES,
  formatShortClinicianName,
  resolveCareServiceImage,
} from './overviewConstants.tsx';

interface OverviewHeroAndPriorityProps {
  currentUser: UserProfile | null;
  services: ServiceOffering[];
  topFourServices: ServiceOffering[];
  staffList: StaffMember[];
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  wellnessGoals: WellnessGoal[];
  reviewReelsCount: number;
  recordsCount: number;
  verifiedStaffCount: number;
  isCatalogLoading: boolean;
  isMember: boolean;
  priorityEnRouteVisit: VisitRecord | null;
  upcomingVisits: VisitRecord[];
  completedVisitsCount: number;
  emergencyContacts?: EmergencyContact[];
  imgFailed: Record<string, boolean>;
  onMarkImgFailed: (key: string) => void;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    discipline?: ClinicianDiscipline;
    serviceId?: ServiceCategoryId;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  onBookService: (serviceId: ServiceCategoryId, nursingPlan?: NursingCareDuration) => void;
  onOpenVideoConsult: (staffId?: string) => void;
  onOpenReviewReels: () => void;
  onOpenWellnessGoals?: () => void;
  onOpenMedications?: () => void;
  onOpenSupport?: () => void;
  onOpenIdQr?: () => void;
  onQuickIncrementGoal?: (goalId: string) => Promise<void>;
  onActivateCarePass: () => void;
  onOpenDpCapture: () => void;
  onTrackVisit: (staffId: string) => void;
  onCallVisit?: (visit: VisitRecord) => void;
  onMessageStaff: (staffId: string, visitId?: string, patientId?: string) => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
  onInspectPriorityVisit: (visitId: string) => void;
  onJumpToAllServices: () => void;
  onJumpToMantras: () => void;
  onOpenUpcomingVisits: () => void;
  onOpenCompletedVisits: () => void;
  onOpenWalletMode: () => void;
}

export const OverviewHeroAndPriority: React.FC<OverviewHeroAndPriorityProps> = React.memo(({
  currentUser,
  services,
  topFourServices,
  staffList,
  medications,
  medicationLogs,
  wellnessGoals,
  reviewReelsCount,
  recordsCount,
  verifiedStaffCount,
  isCatalogLoading,
  isMember,
  priorityEnRouteVisit,
  upcomingVisits,
  completedVisitsCount,
  emergencyContacts = [],
  imgFailed,
  onMarkImgFailed,
  onTrackChoice,
  onBookService,
  onOpenVideoConsult,
  onOpenReviewReels,
  onOpenWellnessGoals,
  onOpenMedications,
  onOpenSupport,
  onOpenIdQr,
  onQuickIncrementGoal,
  onActivateCarePass,
  onOpenDpCapture,
  onTrackVisit,
  onCallVisit,
  onMessageStaff,
  onOpenAuth,
  onInspectPriorityVisit,
  onJumpToAllServices,
  onJumpToMantras,
  onOpenUpcomingVisits,
  onOpenCompletedVisits,
  onOpenWalletMode,
}) => {
  const { t } = useLanguage();
  const [medicalIdOpen, setMedicalIdOpen] = useState(false);

  return (
    <>
      {/* STREAMLINED WELCOME & QUICK ACTION BAR */}
      <section
        data-testid="streamlined-home-welcome"
        aria-label="Welcome and quick booking"
        className="relative overflow-hidden flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-3xl border border-[#D5E2DA] dark:border-slate-800 bg-gradient-to-br from-white via-[#F4FAF6] to-[#E9F5EE] dark:from-[#0E1824] dark:via-[#0D1A1F] dark:to-[#0A1419] px-4 py-4 sm:px-6 shadow-[0_10px_28px_-16px_rgba(6,78,59,0.14),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.45)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.16)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(16,185,129,0.14)_0%,transparent_70%)]"
        />
        <div className="relative flex items-center gap-3.5 min-w-0">
          <div className="hidden sm:flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-600 text-white font-bold text-sm shadow-sm shadow-emerald-700/20 ring-2 ring-white/80 dark:ring-slate-800 shrink-0 overflow-hidden">
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span>
                {currentUser
                  ? currentUser.name
                      .split(' ')
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                  : 'GL'}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
              {verifiedStaffCount} {t.overview.heroKickerCarePass}
              {currentUser ? ` · ${recordsCount} ${t.vault.encryptedRecords}` : ''}
            </p>
            <h1 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white font-display truncate">
              {currentUser
                ? `${t.overview.heroTitlePrefix} ${currentUser.name.split(' ')[0]}. ${t.overview.heroTitleSuffix}`
                : t.overview.heroTitleGuest}
            </h1>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onBookService('doctor-visit')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 hover:brightness-105 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-emerald-700/20 transition-[transform,filter] duration-150 whitespace-nowrap min-h-[42px] grow-life-press"
          >
            {t.overview.bookHomeVisit}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {!currentUser ? (
            <button
              type="button"
              onClick={() => onOpenAuth('patient')}
              className="inline-flex items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap min-h-[42px] grow-life-press"
            >
              {t.actions.signIn}
            </button>
          ) : (
            <>
              {!isMember && (
                <button
                  type="button"
                  onClick={onActivateCarePass}
                  className="inline-flex items-center justify-center rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs font-semibold text-amber-950 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors whitespace-nowrap min-h-[42px] grow-life-press"
                >
                  ₹49 Care Pass
                </button>
              )}
              <button
                type="button"
                onClick={onOpenDpCapture}
                aria-label={currentUser.avatarUrl ? t.overview.updateLiveDp : t.overview.uploadLiveDp}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap min-h-[42px] grow-life-press"
              >
                <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {currentUser.avatarUrl ? t.overview.updateLiveDp : t.overview.uploadLiveDp}
                </span>
                <span className="sm:hidden">Photo</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* PINNED ABOVE-THE-FOLD PRIORITY BLOCK */}
      <section data-testid="home-priority-block" aria-label="Immediate care priority">
        {priorityEnRouteVisit ? (
          <div
            data-testid="home-priority-active-visit"
            className={`relative overflow-hidden rounded-3xl border p-4 sm:p-5 text-white shadow-md flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between transition-colors duration-300 ${
              priorityEnRouteVisit.status === 'in_progress'
                ? 'border-teal-300 dark:border-teal-600/80 bg-gradient-to-r from-teal-800 via-emerald-800 to-teal-900'
                : 'border-emerald-300 dark:border-emerald-700/80 bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900'
            }`}
          >
            {/* Subtle GPU-composited radial telemetry pulse */}
            <div
              aria-hidden="true"
              className="grow-life-live-card-glow pointer-events-none absolute -inset-4 bg-[radial-gradient(circle_at_14%_32%,rgba(110,231,183,0.22),transparent_48%),radial-gradient(circle_at_88%_72%,rgba(45,212,191,0.18),transparent_46%)]"
            />
            <div className="relative min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100">
                <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-wide text-emerald-200">
                  <span
                    data-testid="active-visit-live-pulse"
                    aria-hidden="true"
                    className="relative inline-flex h-5 w-5 items-center justify-center shrink-0"
                  >
                    <span className="grow-life-eta-ripple absolute inset-0 rounded-full border border-emerald-200/75" />
                    <span className="grow-life-eta-ripple-delayed absolute inset-0 rounded-full border border-teal-200/55" />
                    <span className="grow-life-beacon-breathe relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/15">
                      {priorityEnRouteVisit.status === 'in_progress' ? (
                        <CheckCircle2 className="w-2.5 h-2.5 text-teal-100" />
                      ) : (
                        <Navigation className="w-2.5 h-2.5 text-emerald-100" />
                      )}
                    </span>
                  </span>
                  <AnimatedStatusLabel
                    statusKey={`priority-label-${priorityEnRouteVisit.status}`}
                  >
                    {priorityEnRouteVisit.status === 'in_progress'
                      ? 'Clinician At Doorstep'
                      : 'Active Visit On The Way'}
                  </AnimatedStatusLabel>
                </span>
                <DoorstepVisitStatusBadge
                  status={priorityEnRouteVisit.status}
                  label={
                    priorityEnRouteVisit.status === 'in_progress'
                      ? 'Arrived · Live Care'
                      : 'En Route · Live GPS'
                  }
                  variant="dark-banner"
                  size="xs"
                  testId="active-visit-state-badge"
                  className="uppercase tracking-wider"
                />
                <span aria-hidden="true">·</span>
                <span className="truncate">{priorityEnRouteVisit.serviceName}</span>
              </div>

              <p className="text-base sm:text-lg font-bold tracking-tight leading-snug">
                <AnimatedStatusLabel
                  statusKey={`priority-headline-${priorityEnRouteVisit.status}-${priorityEnRouteVisit.routeMetrics?.etaMinutes ?? 14}`}
                  className="tabular-nums"
                >
                  {priorityEnRouteVisit.status === 'in_progress'
                    ? `${formatShortClinicianName(priorityEnRouteVisit.staffName)} has arrived · Care in progress`
                    : `${formatShortClinicianName(priorityEnRouteVisit.staffName)} is ${priorityEnRouteVisit.routeMetrics?.etaMinutes ?? 14} min away`}
                </AnimatedStatusLabel>
              </p>

              <p className="text-xs text-emerald-100/90 truncate">
                {priorityEnRouteVisit.familyMemberName
                  ? `For ${priorityEnRouteVisit.familyMemberName} · `
                  : ''}
                {priorityEnRouteVisit.address}
              </p>

              {priorityEnRouteVisit.status === 'en_route' && (
                <motion.div
                  data-testid="active-visit-route-pulse"
                  aria-hidden="true"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: ENTRANCE_EASE }}
                  className="pt-1 max-w-xs flex items-center gap-2"
                >
                  <span className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                    <span className="grow-life-eta-route-flow block h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-emerald-200 to-teal-200" />
                  </span>
                </motion.div>
              )}

              {priorityEnRouteVisit.status === 'in_progress' && (
                <motion.div
                  data-testid="active-visit-arrived-indicator"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: ENTRANCE_EASE }}
                  className="pt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-100"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-200 shrink-0" />
                  <span>Clinician verified at doorstep · Care session underway</span>
                </motion.div>
              )}
            </div>

            <div className="relative flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onTrackVisit(priorityEnRouteVisit.staffId)}
                className="grow-life-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-emerald-950 hover:bg-emerald-50 whitespace-nowrap min-h-[44px] shadow-xs"
              >
                <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Track
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onCallVisit) {
                    onCallVisit(priorityEnRouteVisit);
                  } else {
                    onMessageStaff(
                      priorityEnRouteVisit.staffId,
                      priorityEnRouteVisit.id,
                      priorityEnRouteVisit.patientId,
                    );
                  }
                }}
                aria-label={`Call ${priorityEnRouteVisit.staffName}`}
                className="grow-life-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25 whitespace-nowrap min-h-[44px]"
              >
                <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                Call
              </button>
              <button
                type="button"
                onClick={() => onInspectPriorityVisit(priorityEnRouteVisit.id)}
                className="grow-life-press inline-flex items-center justify-center rounded-xl border border-white/20 px-3 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-white/10 whitespace-nowrap min-h-[44px]"
              >
                Visit Info
              </button>
            </div>
          </div>
        ) : (
          <div
            data-testid="home-priority-top-services"
            className="grow-life-bento-card rounded-3xl border p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Common Home Care Services
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Verified doctors, dental, mental health, nurses, physio, lab &amp; 24×7 ambulance in 1 tap
                </p>
              </div>
              <button
                type="button"
                onClick={onJumpToAllServices}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap min-h-[36px]"
              >
                All {services.length || 8} Services →
              </button>
            </div>

            {isCatalogLoading && topFourServices.length === 0 ? (
              <QuickServicesStripSkeleton count={4} />
            ) : (
              <MotionServiceGrid
                staggerInterval={0.055}
                delayChildren={0.03}
                className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
              >
                {topFourServices.map((svc) => {
                  const thumbKey = `priority-thumb-${svc.id}`;
                  return (
                    <MotionServiceButton
                      key={`priority-${svc.id}`}
                      type="button"
                      onClick={() => {
                        triggerHapticTap('light');
                        onTrackChoice?.({
                          kind: 'book_service',
                          serviceId: svc.id,
                          topicLabel: svc.shortName,
                        });
                        onBookService(svc.id);
                      }}
                      className={`group flex items-center gap-3 rounded-2xl border p-2.5 sm:p-3 text-left transition-colors min-h-[70px] grow-life-card-lift grow-life-service-card ${SERVICE_CARD_TINTS[svc.id]}`}
                    >
                      <span className="relative h-11 w-11 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 ring-1 ring-black/5 dark:ring-white/10">
                        {!imgFailed[thumbKey] ? (
                          <>
                            <img
                              src={resolveCareServiceImage(svc)}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => onMarkImgFailed(thumbKey)}
                              className="h-full w-full object-cover grow-life-media-zoom"
                            />
                            <span
                              aria-hidden="true"
                              className={`absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-md shadow-xs ring-1 ring-white/80 ${SERVICE_ICON_BADGES[svc.id]} scale-[0.82]`}
                            >
                              {SERVICE_ICONS[svc.id]}
                            </span>
                          </>
                        ) : (
                          <span
                            className={`flex h-full w-full items-center justify-center ${SERVICE_ICON_BADGES[svc.id]}`}
                          >
                            {SERVICE_ICONS[svc.id]}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white truncate">
                          {svc.shortName}
                        </span>
                        <span className="block text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300 font-semibold mt-0.5">
                          {svc.id === 'doctor-visit' ? 'From ₹399' : `₹${svc.standardPriceInr}`}
                        </span>
                      </div>
                    </MotionServiceButton>
                  );
                })}
              </MotionServiceGrid>
            )}
          </div>
        )}
      </section>

      {/* COMPACT 1-ROW INTERACTIVE CARE SNAPSHOT */}
      <section
        data-testid="streamlined-care-summary"
        aria-label="Care summary"
        className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
      >
        <button
          type="button"
          onClick={onOpenUpcomingVisits}
          className="grow-life-bento-card grow-life-card-lift grow-life-press flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left hover:border-emerald-600/60 dark:hover:border-emerald-500/60 min-h-[62px]"
        >
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              {t.overview.upcomingVisits}
              {priorityEnRouteVisit && (
                <span
                  data-testid="snapshot-live-dispatch-pulse"
                  aria-hidden="true"
                  className="relative inline-flex h-2.5 w-2.5 items-center justify-center shrink-0"
                >
                  <span className="grow-life-eta-ripple absolute inset-0 rounded-full bg-emerald-500/45" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
              )}
            </span>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-tight mt-0.5">
              {currentUser ? upcomingVisits.length : '0'}
            </p>
          </div>
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 to-teal-100/70 text-emerald-700 border border-emerald-200/70 dark:from-emerald-950/70 dark:to-teal-950/40 dark:text-emerald-300 dark:border-emerald-800/60 shrink-0">
            <Clock className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCompletedVisits}
          className="grow-life-bento-card grow-life-card-lift grow-life-press flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left hover:border-emerald-600/60 dark:hover:border-emerald-500/60 min-h-[62px]"
        >
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
              {t.overview.completedVisits}
            </span>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-tight mt-0.5">
              {currentUser ? completedVisitsCount : '0'}
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 border border-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenWalletMode}
          className="grow-life-bento-card grow-life-card-lift grow-life-press flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left hover:border-teal-600/60 dark:hover:border-teal-500/60 min-h-[62px]"
        >
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold text-teal-800 dark:text-teal-300 truncate">
              {isMember ? 'Care Pass Active' : t.overview.monthlyPlatformPass}
            </span>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-tight mt-0.5">
              ₹49/mo
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-cyan-100/70 text-teal-700 border border-teal-200/70 dark:from-teal-950/70 dark:to-cyan-950/40 dark:text-teal-300 dark:border-teal-800/60 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenWalletMode}
          className="grow-life-bento-card grow-life-card-lift grow-life-press flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left hover:border-amber-500/60 dark:hover:border-amber-500/60 min-h-[62px]"
        >
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300 truncate">
              {t.overview.walletBalance}
            </span>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-tight mt-0.5">
              {currentUser ? `₹${currentUser.walletBalanceInr}` : '₹0'}
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-50 to-orange-100/70 text-amber-700 border border-amber-200/70 dark:from-amber-950/60 dark:to-orange-950/40 dark:text-amber-300 dark:border-amber-800/60 shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
        </button>
      </section>

      {/* Modern 2026 Smart Care Search & Today's Care Pulse Bento */}
      <CareCommandHub
        currentUser={currentUser}
        services={services}
        staffList={staffList}
        medications={medications}
        medicationLogs={medicationLogs}
        emergencyContactsCount={emergencyContacts.length}
        onBookService={(serviceId) => {
          onTrackChoice?.({
            kind: 'book_service',
            serviceId,
            topicLabel: serviceId,
          });
          onBookService(serviceId);
        }}
        onOpenVideoConsult={onOpenVideoConsult}
        onOpenMedications={onOpenMedications}
        onOpenSupport={onOpenSupport}
        onOpenMedicalId={() => setMedicalIdOpen(true)}
      />

      {/* Paired Spotlight Banner & Compact Daily Care Stories */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
        <div className="xl:col-span-6">
          <FreshCareBannerCarousel
            currentUser={currentUser}
            verifiedStaffCount={verifiedStaffCount}
            isMember={isMember}
            onBookService={(serviceId) => {
              onTrackChoice?.({
                kind: 'book_service',
                serviceId,
                topicLabel: serviceId,
              });
              onBookService(serviceId);
            }}
            onOpenVideoConsult={() => onOpenVideoConsult()}
            onActivateCarePass={onActivateCarePass}
          />
        </div>

        <div className="xl:col-span-6">
          <InstagramCareHomeHeader
            compactHome
            currentUser={currentUser}
            staffList={staffList}
            medications={medications}
            medicationLogs={medicationLogs}
            wellnessGoals={wellnessGoals}
            reviewReelsCount={reviewReelsCount}
            onBookService={(serviceId) => onBookService(serviceId)}
            onOpenVideoConsult={onOpenVideoConsult}
            onOpenReviewReels={onOpenReviewReels}
            onOpenWellnessGoals={onOpenWellnessGoals}
            onOpenMedications={onOpenMedications}
            onQuickIncrementGoal={onQuickIncrementGoal}
            onOpenRegionalStories={onJumpToMantras}
          />
        </div>
      </div>

      <EmergencyMedicalIdModal
        open={medicalIdOpen}
        currentUser={currentUser}
        emergencyContacts={emergencyContacts}
        onClose={() => setMedicalIdOpen(false)}
        onOpenIdQr={() => onOpenIdQr?.()}
        onOpenAuth={onOpenAuth}
      />
    </>
  );
});
