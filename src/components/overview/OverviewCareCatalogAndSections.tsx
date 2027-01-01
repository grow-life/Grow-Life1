import React, { Suspense, useMemo, useState } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry.ts';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Film,
  Gift,
  Headphones,
  Heart,
  HelpCircle,
  PhoneCall,
  Search,
  Sparkles,
  Star,
  Video,
} from 'lucide-react';
import type {
  ChoiceEventKind,
  PatientChoiceProfile,
  PersonalizedDiscoveryPick,
} from '../../utils/patientRecommendationEngine.ts';
import type {
  ClinicianDiscipline,
  EmergencyContact,
  EmergencyContactCategory,
  FamilyCareSponsorship,
  NursingCareDuration,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  UserIdLookupResult,
  UserProfile,
  VisitRecord,
} from '../../types/grow-life.ts';
import type { CreateSponsorshipInput } from '../CareFromAfarSponsorPanel.tsx';
import { EmergencyContactsCard } from '../EmergencyContactsCard.tsx';
import {
  MotionServiceCard,
  MotionServiceGrid,
  SKELETON_EXIT_VARIANTS,
} from '../MotionCard.tsx';
import { ServiceCatalogGridSkeleton } from '../SkeletonLoaders.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import {
  SERVICE_BUTTON_GRADIENTS,
  SERVICE_FALLBACK_GRADIENTS,
  SERVICE_ICONS,
  SERVICE_ICON_BADGES,
  resolveCareServiceImage,
} from './overviewConstants.tsx';

const SpiritualEmotionalMediaSection = lazyWithRetry(() =>
  import('../SpiritualEmotionalMediaSection.tsx').then((m) => ({
    default: m.SpiritualEmotionalMediaSection,
  })),
);
const CareFromAfarSponsorPanel = lazyWithRetry(() =>
  import('../CareFromAfarSponsorPanel.tsx').then((m) => ({
    default: m.CareFromAfarSponsorPanel,
  })),
);
const OverviewDiscoveryAndLookup = lazyWithRetry(() =>
  import('./OverviewDiscoveryAndLookup.tsx').then((m) => ({
    default: m.OverviewDiscoveryAndLookup,
  })),
);
const EmotionalCareCircleCard = lazyWithRetry(() =>
  import('../EmotionalCareCircleCard.tsx').then((m) => ({
    default: m.EmotionalCareCircleCard,
  })),
);

export type CollapsibleCareSectionKey =
  | 'videoAndReels'
  | 'mantras'
  | 'lookupAndPicks'
  | 'careFromAfar'
  | 'careCircle'
  | 'emergencyContacts';

interface OverviewCareCatalogAndSectionsProps {
  currentUser: UserProfile | null;
  services: ServiceOffering[];
  staffList: StaffMember[];
  personalVisits: VisitRecord[];
  selectedFacilityIds: string[];
  favoriteStaffIds: string[];
  favoriteClinicians: StaffMember[];
  discoveryPicks: PersonalizedDiscoveryPick[];
  choiceProfile?: PatientChoiceProfile;
  topDoctor?: StaffMember;
  verifiedStaffCount: number;
  reviewReelsCount: number;
  isCatalogLoading: boolean;
  isMember: boolean;
  isOnline: boolean;
  offlineUpdatedAt?: string | null;
  emergencyContacts: EmergencyContact[];
  familySponsorships: FamilyCareSponsorship[];
  imgFailed: Record<string, boolean>;
  expandedCareSections: Record<CollapsibleCareSectionKey, boolean>;
  onMarkImgFailed: (key: string) => void;
  onToggleCareSection: (key: CollapsibleCareSectionKey) => void;
  onOpenAndScrollCareSection: (
    elementId: string,
    sectionKey?: CollapsibleCareSectionKey,
  ) => void;
  onBrowseSpecialists: () => void;
  onBookService: (serviceId: ServiceCategoryId, nursingPlan?: NursingCareDuration) => void;
  onBookSpecialist: (
    serviceId: ServiceCategoryId,
    staffId: string,
    facilityIds: string[],
    nursingPlan?: NursingCareDuration,
  ) => void;
  onBookFacilityItem?: (
    serviceId: ServiceCategoryId,
    staffId: string,
    procedureId: string,
    nursingPlan?: NursingCareDuration,
  ) => void;
  onActivateCarePass: () => void;
  onOpenVideoConsult: (staffId?: string) => void;
  onOpenReviewReels: () => void;
  onMessageStaff: (staffId: string, visitId?: string, patientId?: string) => void;
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onLookupUserId?: (userId: string) => Promise<UserIdLookupResult | null>;
  onShareReferral?: () => Promise<void>;
  onOpenGrowthHub?: (tab: 'referrals' | 'qna') => void;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    discipline?: ClinicianDiscipline;
    serviceId?: ServiceCategoryId;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  onCreateSponsorship?: (input: CreateSponsorshipInput) => Promise<FamilyCareSponsorship | null>;
  onPreviewLiveEta?: (shareToken: string) => void;
  onAddEmergencyContact?: (contact: {
    name: string;
    relationshipOrRole: string;
    phone: string;
    category?: EmergencyContactCategory;
  }) => void;
  onRemoveEmergencyContact?: (contactId: string) => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
}

export const OverviewCareCatalogAndSections: React.FC<
  OverviewCareCatalogAndSectionsProps
> = React.memo(({
  currentUser,
  services,
  staffList,
  personalVisits,
  selectedFacilityIds,
  favoriteStaffIds,
  favoriteClinicians,
  discoveryPicks,
  choiceProfile,
  topDoctor,
  verifiedStaffCount,
  reviewReelsCount,
  isCatalogLoading,
  isMember,
  isOnline,
  offlineUpdatedAt,
  emergencyContacts,
  familySponsorships,
  imgFailed,
  expandedCareSections,
  onMarkImgFailed,
  onToggleCareSection,
  onOpenAndScrollCareSection,
  onBrowseSpecialists,
  onBookService,
  onBookSpecialist,
  onBookFacilityItem,
  onActivateCarePass,
  onOpenVideoConsult,
  onOpenReviewReels,
  onMessageStaff,
  onToggleFavoriteStaff,
  onLookupUserId,
  onShareReferral,
  onOpenGrowthHub,
  onTrackChoice,
  onCreateSponsorship,
  onPreviewLiveEta,
  onAddEmergencyContact,
  onRemoveEmergencyContact,
  onOpenAuth,
}) => {
  type ServiceFilterGroup = 'all' | 'medical' | 'rehab' | 'specialized' | 'holistic';
  const [serviceFilter, setServiceFilter] = useState<ServiceFilterGroup>('all');

  const serviceFilterGroups = useMemo<
    Array<{
      id: ServiceFilterGroup;
      label: string;
      ids?: ServiceCategoryId[];
    }>
  >(
    () => [
      { id: 'all', label: 'All Services' },
      {
        id: 'medical',
        label: 'Medical & EMS',
        ids: ['doctor-visit', 'lab-test', 'ambulance-service'],
      },
      {
        id: 'rehab',
        label: 'Nursing & Rehab',
        ids: ['nursing-care', 'physiotherapy'],
      },
      {
        id: 'specialized',
        label: 'Dental & Mind',
        ids: ['dental-health', 'psychology-therapy'],
      },
      {
        id: 'holistic',
        label: 'Holistic',
        ids: ['panchakarma'],
      },
    ],
    [],
  );

  const visibleServices = useMemo(() => {
    if (serviceFilter === 'all') return services;
    const activeGroup = serviceFilterGroups.find((g) => g.id === serviceFilter);
    if (!activeGroup?.ids) return services;
    return services.filter((svc) => activeGroup.ids!.includes(svc.id));
  }, [serviceFilter, serviceFilterGroups, services]);

  return (
    <div className="space-y-5">
      {/* 1-Tap Home Section Jump Strip (Auto-Expands Target Card) */}
      <div
        aria-label="Quick home page sections"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        {[
          { targetId: 'home-all-services', label: 'All Home Services' },
          {
            targetId: 'home-doctor-video',
            label: 'Doctor Video & Reels',
            sectionKey: 'videoAndReels' as const,
          },
          {
            targetId: 'spiritual-sanctuary',
            label: 'Videos & Hindi Mantras',
            sectionKey: 'mantras' as const,
          },
          {
            targetId: 'home-care-discovery',
            label: 'User ID & Favorites',
            sectionKey: 'lookupAndPicks' as const,
          },
          {
            targetId: 'home-care-from-afar',
            label: 'Care From Afar · Parents',
            sectionKey: 'careFromAfar' as const,
          },
          {
            targetId: 'home-care-circle',
            label: 'Family Care Circle',
            sectionKey: 'careCircle' as const,
          },
        ].map((jump) => {
          const isExpanded = jump.sectionKey ? expandedCareSections[jump.sectionKey] : false;
          return (
            <button
              key={jump.targetId}
              type="button"
              aria-pressed={jump.sectionKey ? isExpanded : undefined}
              onClick={() => onOpenAndScrollCareSection(jump.targetId, jump.sectionKey)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors grow-life-press ${
                isExpanded
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-emerald-500 hover:bg-[#F7FAF8] dark:hover:bg-slate-800'
              }`}
            >
              {jump.label}
            </button>
          );
        })}
      </div>

      {/* 1. Full Home Care Services & ₹49/mo Care Pass */}
      <section id="home-all-services" className="space-y-4 scroll-mt-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Home Care Services</h2>
            <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
              Every clinician is background-checked and council-verified before visiting your home
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseSpecialists}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
          >
            Browse All {verifiedStaffCount} Verified Specialists →
          </button>
        </div>

        {services.length > 0 && (
          <div
            data-testid="home-service-category-filters"
            role="group"
            aria-label="Filter home care services by category"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-[#EAF1EC] dark:bg-slate-800/80 p-1"
          >
            {serviceFilterGroups.map((group) => {
              const count = group.ids
                ? services.filter((svc) => group.ids!.includes(svc.id)).length
                : services.length;
              const active = serviceFilter === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setServiceFilter(group.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] transition-[transform,background-color,color] duration-150 grow-life-press ${
                    active
                      ? 'bg-white text-emerald-900 shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{group.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <AnimatePresence mode="wait">
          {isCatalogLoading && services.length === 0 ? (
            <motion.div
              key="service-catalog-skeleton"
              variants={SKELETON_EXIT_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              <ServiceCatalogGridSkeleton count={6} />
            </motion.div>
          ) : (
            <MotionServiceGrid
              key="service-catalog-loaded"
              staggerInterval={0.055}
              delayChildren={0.03}
              className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4"
            >
              {visibleServices.map((service) => {
                const resolvedImageUrl = resolveCareServiceImage(service);
                const includesHighlight =
                  service.includes && service.includes.length > 0
                    ? service.includes.slice(0, 2).join(' · ')
                    : null;

                return (
                  <MotionServiceCard
                    key={service.id}
                    className="group flex flex-col justify-between rounded-3xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grow-life-bento-card grow-life-service-card"
                  >
                    <div>
                      <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        {!imgFailed[service.id] ? (
                          <>
                            <img
                              src={resolvedImageUrl}
                              alt={service.name}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => onMarkImgFailed(service.id)}
                              className="h-full w-full object-cover grow-life-media-zoom"
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent transition-opacity duration-300 group-hover:from-slate-950/85"
                            />
                            <div aria-hidden="true" className="grow-life-media-sheen" />
                            <div className="pointer-events-none absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2 text-white">
                              <span className="text-[11px] font-medium tracking-tight text-white/95 truncate drop-shadow-xs">
                                {service.includes?.[0] || service.shortName}
                              </span>
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-200 whitespace-nowrap shrink-0">
                                {service.id === 'nursing-care'
                                  ? '1x · 12h · 24h'
                                  : `${service.durationMinutes} min`}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div
                            className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br ${SERVICE_FALLBACK_GRADIENTS[service.id]} px-4 text-center text-white`}
                          >
                            <span
                              className={`flex h-11 w-11 items-center justify-center rounded-2xl ring-2 ring-white/30 ${SERVICE_ICON_BADGES[service.id]}`}
                              aria-hidden="true"
                            >
                              {SERVICE_ICONS[service.id]}
                            </span>
                            <span className="text-xs font-bold tracking-tight">
                              {service.name}
                            </span>
                          </div>
                        )}
                        <span
                          className={`absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl shadow-md ring-2 ring-white/85 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-translate-y-0.5 ${SERVICE_ICON_BADGES[service.id]}`}
                          aria-hidden="true"
                        >
                          {SERVICE_ICONS[service.id]}
                        </span>
                      </div>

                      <div className="p-5">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          <span>
                            {service.id === 'nursing-care'
                              ? '1x · 12h · 24h'
                              : `${service.durationMinutes} mins`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            {service.id === 'doctor-visit'
                              ? '₹399–₹849 by qualification'
                              : service.id === 'nursing-care'
                                ? '₹399 – ₹2,699 by care hours'
                                : `₹${service.standardPriceInr}`}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors">
                          {service.name}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                          {service.tagline}
                        </p>
                        {includesHighlight && (
                          <p className="mt-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            {includesHighlight}
                          </p>
                        )}

                        {service.id === 'nursing-care' && (
                          <div className="mt-3 grid grid-cols-3 gap-1.5">
                            {(
                              service.nursingPlanOptions || [
                                { id: 'one-time' as const, shortLabel: 'One-Time', priceInr: 399 },
                                {
                                  id: 'full-care-12h' as const,
                                  shortLabel: 'Full 12 Hrs',
                                  priceInr: 1499,
                                },
                                {
                                  id: 'full-care-24h' as const,
                                  shortLabel: 'Full 24 Hrs',
                                  priceInr: 2699,
                                },
                              ]
                            ).map((tier) => (
                              <button
                                key={tier.id}
                                type="button"
                                onClick={() => {
                                  triggerHapticTap('medium');
                                  onBookService('nursing-care', tier.id);
                                }}
                                className="rounded-xl border border-rose-200 dark:border-rose-700/70 bg-rose-50/70 dark:bg-rose-950/35 px-2 py-2 text-left hover:border-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-900/40 transition-colors grow-life-press"
                              >
                                <span className="block text-[10px] font-semibold text-rose-900 dark:text-rose-200 truncate">
                                  {tier.shortLabel}
                                </span>
                                <span className="block font-mono text-xs font-bold tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
                                  ₹{tier.priceInr}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between bg-[#F9FBFA] dark:bg-slate-800/70">
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block">
                          {service.id === 'doctor-visit'
                            ? 'Starts at (MBBS/BHMS/BAMS)'
                            : service.id === 'nursing-care'
                              ? 'One-Time to 24h Full Care'
                              : 'Standard Visit Charge'}
                        </span>
                        <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          {service.id === 'doctor-visit'
                            ? '₹399 – ₹849'
                            : service.id === 'nursing-care'
                              ? '₹399 – ₹2,699'
                              : `₹${service.standardPriceInr}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHapticTap('medium');
                          onBookService(service.id);
                        }}
                        className={`rounded-xl bg-gradient-to-r ${SERVICE_BUTTON_GRADIENTS[service.id]} px-5 py-2.5 text-xs font-semibold text-white hover:brightness-105 shadow-sm transition-[transform,filter] duration-150 min-h-[44px] grow-life-press`}
                      >
                        Book Now
                      </button>
                    </div>
                  </MotionServiceCard>
                );
              })}

              {/* Flat ₹49/mo Subscription Card */}
              <MotionServiceCard
                key="care-pass-card"
                className="group relative overflow-hidden flex flex-col justify-between rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-emerald-900 via-teal-800 to-emerald-950 p-6 text-white shadow-[0_18px_40px_-16px_rgba(4,120,87,0.45)] grow-life-service-card"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-14 -right-14 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(252,211,77,0.22)_0%,transparent_70%)]"
                />
                <div className="relative">
                  <p className="text-xs font-semibold text-emerald-200">
                    Platform Access Subscription
                  </p>
                  <h3 className="mt-2 text-2xl font-bold tracking-tight">Grow-Life Monthly Pass</h3>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="text-4xl font-bold font-mono tabular-nums">₹49</span>
                    <span className="text-sm text-emerald-100">/ month</span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-emerald-50">
                    ₹49/mo covers full platform access—booking, live GPS tracking, doctor video calls, Health Vault, and medication alerts. Standard clinical fees apply with no service discounts.
                  </p>

                  <ul className="mt-5 space-y-2 text-xs text-emerald-50">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
                      Unlocks home bookings &amp; doctor video consults
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0" />
                      Live map tracking &amp; sound-enabled reminders
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                      Encrypted Health Vault &amp; medication tracker
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onActivateCarePass}
                  className="relative mt-6 w-full rounded-xl bg-white py-3 text-sm font-bold text-emerald-950 hover:bg-emerald-50 shadow-sm transition-colors min-h-[48px] grow-life-press"
                >
                  {isMember ? 'Subscription Active · Renew' : 'Activate for ₹49 / month'}
                </button>
              </MotionServiceCard>
            </MotionServiceGrid>
          )}
        </AnimatePresence>
      </section>

      {/* COMPACT EXPANDABLE SECONDARY SECTIONS */}
      <div className="space-y-3">
        {/* Growth Hub Card: WhatsApp Referrals (₹100 + ₹100) & Free Public Ask-a-Doctor Q&A */}
        {onOpenGrowthHub && (
          <section
            id="home-growth-hub"
            data-testid="home-growth-hub-card"
            className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-gradient-to-br from-[#F1FAF7] via-white to-[#F7FBF9] dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/30 p-4 sm:px-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                  Community &amp; Rewards
                </p>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                  Invite Friends for ₹100 &amp; Ask a Doctor Free
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Give ₹100, get ₹100 on WhatsApp invites — or read verified clinician answers on fever, BP, and senior care.
                </p>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  data-testid="home-open-referrals-btn"
                  onClick={() => onOpenGrowthHub('referrals')}
                  className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-4 text-sm font-bold text-white whitespace-nowrap transition-colors"
                >
                  <Gift className="w-4 h-4 shrink-0" />
                  Refer &amp; Earn ₹100
                </button>
                <button
                  type="button"
                  data-testid="home-open-qna-btn"
                  onClick={() => onOpenGrowthHub('qna')}
                  className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F766E]/40 dark:border-emerald-700 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 px-4 text-sm font-bold text-[#0F766E] dark:text-emerald-300 whitespace-nowrap transition-colors"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  Ask a Doctor
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Secondary Card 1: Doctor Video Consult & Patient Review Reels */}
        <section
          id="home-doctor-video"
          data-testid="collapsible-video-reels"
          className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden scroll-mt-4 grow-life-below-fold"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
            <button
              type="button"
              aria-expanded={expandedCareSections.videoAndReels}
              onClick={() => onToggleCareSection('videoAndReels')}
              className="flex flex-1 items-center gap-3 text-left min-w-0 min-h-[44px]"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 shrink-0">
                <Video className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Doctor Video Call &amp; Review Reels
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  Instant video consults (₹12–₹25/min) · {reviewReelsCount} verified patient stories
                </p>
              </div>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenVideoConsult(topDoctor?.id)}
                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px]"
              >
                Start Call
              </button>
              <button
                type="button"
                aria-expanded={expandedCareSections.videoAndReels}
                aria-label={
                  expandedCareSections.videoAndReels
                    ? 'Collapse Doctor Video Call and Review Reels'
                    : 'Expand Doctor Video Call and Review Reels'
                }
                onClick={() => onToggleCareSection('videoAndReels')}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
              >
                {expandedCareSections.videoAndReels ? 'Hide' : 'Show'}
                {expandedCareSections.videoAndReels ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {expandedCareSections.videoAndReels && (
            <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-700 bg-gradient-to-br from-white via-[#F5F7FA] to-indigo-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                      Registered Doctors Only · Graduation &amp; Post-Grad
                    </p>
                    <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                      Doctor Video Consultation (₹12–₹25 / min)
                    </h4>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      Video consultation is exclusively for registered medical doctors (Graduate MBBS/BAMS/BHMS/BDS ₹12–₹16/min · Post-Grad MD/MS/MDS ₹18–₹25/min).
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-700 text-white shrink-0">
                    <Video className="w-4 h-4" />
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    Top Doctor: {topDoctor?.name || 'Dr. Meera Nair, MD'} (★{' '}
                    {topDoctor?.rating?.toFixed(1) || '4.9'})
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenVideoConsult(topDoctor?.id)}
                    className="rounded-xl bg-indigo-700 hover:bg-indigo-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px]"
                  >
                    Start Doctor Call
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-700 bg-gradient-to-br from-white via-[#FFFDF7] to-amber-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/25 p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                      Verified Patient Stories · {reviewReelsCount} Reels
                    </p>
                    <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                      Care Review Reels &amp; Clinician Flow Ratings
                    </h4>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      Watch patient video review reels or publish your own story. Every rating updates clinician patient flow scores across Grow-Life.
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-700 text-white shrink-0">
                    <Film className="w-4 h-4" />
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-900 dark:text-amber-300 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    Ratings drive specialist allocation
                  </span>
                  <button
                    type="button"
                    onClick={onOpenReviewReels}
                    className="rounded-xl bg-amber-700 hover:bg-amber-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px]"
                  >
                    Explore Review Reels
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Secondary Card 2: Sacred Mantras, Ambient Music & Regional Video Stories */}
        <section
          id="spiritual-sanctuary"
          data-testid="collapsible-mantras"
          className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden scroll-mt-4 grow-life-below-fold"
        >
          <button
            type="button"
            aria-expanded={expandedCareSections.mantras}
            onClick={() => onToggleCareSection('mantras')}
            className="w-full flex items-center justify-between gap-3 p-4 sm:px-5 text-left hover:bg-[#F9FBFA] dark:hover:bg-slate-800/50 transition-colors min-h-[64px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60 shrink-0">
                <Headphones className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Soul, Religion &amp; Sacred Video Stories
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  YouTube-style healing videos, personalized mantras, chants &amp; serene nature sounds
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              {expandedCareSections.mantras ? 'Hide' : 'Open'}
              {expandedCareSections.mantras ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {expandedCareSections.mantras && (
            <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-5">
              <Suspense fallback={<div className="h-44 rounded-2xl grow-life-skeleton" />}>
                <SpiritualEmotionalMediaSection currentUser={currentUser} compact />
              </Suspense>
            </div>
          )}
        </section>

        {/* Secondary Card 3: User ID Lookup, Saved Favorites & Personalized Picks */}
        <section
          id="home-care-discovery"
          data-testid="collapsible-lookup-picks"
          className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden scroll-mt-4 grow-life-below-fold"
        >
          <button
            type="button"
            aria-expanded={expandedCareSections.lookupAndPicks}
            onClick={() => onToggleCareSection('lookupAndPicks')}
            className="w-full flex items-center justify-between gap-3 p-4 sm:px-5 text-left hover:bg-[#F9FBFA] dark:hover:bg-slate-800/50 transition-colors min-h-[64px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 shrink-0">
                <Search className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  User ID Lookup, Favorites &amp; Care Picks
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  Rebook by ID ({currentUser?.growLifeUserId || 'Clinician/Patient ID'}) ·{' '}
                  {favoriteClinicians.length} saved · {discoveryPicks.length} picks
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              {expandedCareSections.lookupAndPicks ? 'Hide' : 'Show'}
              {expandedCareSections.lookupAndPicks ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {expandedCareSections.lookupAndPicks && (
            <Suspense fallback={<div className="h-40 m-4 rounded-2xl grow-life-skeleton" />}>
              <OverviewDiscoveryAndLookup
                currentUser={currentUser}
                staffList={staffList}
                personalVisits={personalVisits}
                selectedFacilityIds={selectedFacilityIds}
                favoriteStaffIds={favoriteStaffIds}
                favoriteClinicians={favoriteClinicians}
                discoveryPicks={discoveryPicks}
                choiceProfile={choiceProfile}
                topDoctor={topDoctor}
                imgFailed={imgFailed}
                onMarkImgFailed={onMarkImgFailed}
                onLookupUserId={onLookupUserId}
                onToggleFavoriteStaff={onToggleFavoriteStaff}
                onMessageStaff={onMessageStaff}
                onBookService={onBookService}
                onBookSpecialist={onBookSpecialist}
                onBookFacilityItem={onBookFacilityItem}
                onOpenVideoConsult={onOpenVideoConsult}
                onShareReferral={onShareReferral}
                onTrackChoice={onTrackChoice}
                onBrowseSpecialists={onBrowseSpecialists}
              />
            </Suspense>
          )}
        </section>

        {/* Secondary Card 4: Care From Afar · Cross-City Parent Sponsorship */}
        {onCreateSponsorship && onPreviewLiveEta && (
          <section
            id="home-care-from-afar"
            data-testid="collapsible-care-from-afar"
            className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden scroll-mt-4 grow-life-below-fold"
          >
            <button
              type="button"
              aria-expanded={expandedCareSections.careFromAfar}
              onClick={() => onToggleCareSection('careFromAfar')}
              className="w-full flex items-center justify-between gap-3 p-4 sm:px-5 text-left hover:bg-[#F9FBFA] dark:hover:bg-slate-800/50 transition-colors min-h-[64px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-200/70 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60 shrink-0">
                  <Heart className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    Care From Afar · Sponsor Parents
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    ₹49 Care Pass, weekly nursing/physio packs &amp; WhatsApp Live ETA ({familySponsorships.length} active)
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                {expandedCareSections.careFromAfar ? 'Hide' : 'Open'}
                {expandedCareSections.careFromAfar ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {expandedCareSections.careFromAfar && (
              <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-5">
                <Suspense fallback={<div className="h-44 rounded-2xl grow-life-skeleton" />}>
                  <CareFromAfarSponsorPanel
                    currentUser={currentUser}
                    staffList={staffList}
                    sponsorships={familySponsorships}
                    onCreateSponsorship={onCreateSponsorship}
                    onPreviewLiveEta={onPreviewLiveEta}
                    onOpenAuth={onOpenAuth}
                  />
                </Suspense>
              </div>
            )}
          </section>
        )}

        {/* Secondary Card 5: Emotional Family Care Circle */}
        <section
          id="home-care-circle"
          data-testid="collapsible-care-circle"
          className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden scroll-mt-4 grow-life-below-fold"
        >
          <button
            type="button"
            aria-expanded={expandedCareSections.careCircle}
            onClick={() => onToggleCareSection('careCircle')}
            className="w-full flex items-center justify-between gap-3 p-4 sm:px-5 text-left hover:bg-[#F9FBFA] dark:hover:bg-slate-800/50 transition-colors min-h-[64px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Emotional Family Care Circle &amp; Gratitude
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  Daily gratitude journal, elder reassurance &amp; favorite clinicians
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              {expandedCareSections.careCircle ? 'Hide' : 'Open'}
              {expandedCareSections.careCircle ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {expandedCareSections.careCircle && (
            <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-5">
              <Suspense fallback={<div className="h-40 rounded-2xl grow-life-skeleton" />}>
                <EmotionalCareCircleCard
                  currentUser={currentUser}
                  favoriteClinicians={favoriteClinicians}
                  onBookService={(serviceId) => onBookService(serviceId)}
                  onMessageStaff={(staffId) => onMessageStaff(staffId)}
                  onShareReferral={onShareReferral}
                  onOpenAuth={onOpenAuth}
                />
              </Suspense>
            </div>
          )}
        </section>

        {/* Secondary Card 6: Emergency Contacts & 24x7 Care Helpline (auto-open offline) */}
        {emergencyContacts.length > 0 && (
          <section
            id="home-emergency-contacts"
            data-testid="collapsible-emergency-contacts"
            className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden scroll-mt-4 grow-life-below-fold"
          >
            <button
              type="button"
              aria-expanded={expandedCareSections.emergencyContacts || !isOnline}
              onClick={() => onToggleCareSection('emergencyContacts')}
              className="w-full flex items-center justify-between gap-3 p-4 sm:px-5 text-left hover:bg-[#F9FBFA] dark:hover:bg-slate-800/50 transition-colors min-h-[64px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-700 border border-rose-200/70 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60 shrink-0">
                  <PhoneCall className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    Emergency Contacts &amp; 24x7 Helpline
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    108 Ambulance, Care Desk &amp; saved family contacts ({emergencyContacts.length} ready offline)
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                {expandedCareSections.emergencyContacts || !isOnline ? 'Hide' : 'Open'}
                {expandedCareSections.emergencyContacts || !isOnline ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {(expandedCareSections.emergencyContacts || !isOnline) && (
              <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-5">
                <EmergencyContactsCard
                  contacts={emergencyContacts}
                  offlineUpdatedAt={offlineUpdatedAt}
                  onAddContact={onAddEmergencyContact}
                  onRemoveContact={onRemoveEmergencyContact}
                  compact
                />
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
});
