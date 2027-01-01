import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useOnlineStatus } from '../hooks/usePWAInstall.ts';
import {
  buildCareDiscoveryPicks,
  type ChoiceEventKind,
  type PatientChoiceProfile,
} from '../utils/patientRecommendationEngine.ts';
import { countPriorPatientCasualCancellations } from '../utils/cancellationReasons.ts';
import type {
  CancellationDetails,
  CareFacilityAddon,
  ClinicianDiscipline,
  DailyPerformancePoint,
  DailySettlementBatch,
  DetailedFacilityItem,
  EmergencyContact,
  EmergencyContactCategory,
  FamilyCareSponsorship,
  FamilyRelationship,
  MedicationIntakeLog,
  MedicationPlan,
  NursingCareDuration,
  ServiceCategoryId,
  ServiceOffering,
  SettlementSummary,
  StaffMember,
  UserIdLookupResult,
  UserProfile,
  VisitRecord,
  VisitStatus,
  WalletTransaction,
  WellnessGoal,
} from '../types/grow-life.ts';
import type { CreateSponsorshipInput } from './CareFromAfarSponsorPanel.tsx';
import type { SaveConsultationSummaryInput } from './ClinicalConsultationSummaryCard.tsx';
import { MotionCard } from './MotionCard.tsx';
import { TabWorkspaceSkeleton } from './SkeletonLoaders.tsx';
import {
  OverviewCareCatalogAndSections,
  type CollapsibleCareSectionKey,
} from './overview/OverviewCareCatalogAndSections.tsx';
import { OverviewHeroAndPriority } from './overview/OverviewHeroAndPriority.tsx';
import { SeasonalHealthAlertsStrip } from './SeasonalHealthAlertsStrip.tsx';
import { PRIORITY_SERVICE_ORDER } from './overview/overviewConstants.tsx';
import type { VisitModalMode } from './VisitInfoAndCallModal.tsx';

const SpecialistDirectorySection = lazyWithRetry(() =>
  import('./SpecialistDirectorySection.tsx').then((m) => ({
    default: m.SpecialistDirectorySection,
  })),
);
const OverviewVisitsWorkspace = lazyWithRetry(() =>
  import('./overview/OverviewVisitsWorkspace.tsx').then((m) => ({
    default: m.OverviewVisitsWorkspace,
  })),
);
const OverviewWalletWorkspace = lazyWithRetry(() =>
  import('./overview/OverviewWalletWorkspace.tsx').then((m) => ({
    default: m.OverviewWalletWorkspace,
  })),
);
const VisitInfoAndCallModal = lazyWithRetry(() =>
  import('./VisitInfoAndCallModal.tsx').then((m) => ({
    default: m.VisitInfoAndCallModal,
  })),
);

export interface OverviewSectionProps {
  services: ServiceOffering[];
  facilitiesCatalog: CareFacilityAddon[];
  detailedFacilities?: DetailedFacilityItem[];
  medications?: MedicationPlan[];
  medicationLogs?: MedicationIntakeLog[];
  wellnessGoals?: WellnessGoal[];
  focusedModeRequest?: {
    mode: 'care' | 'specialists' | 'visits' | 'wallet';
    visitId?: string | null;
    nonce: number;
  } | null;
  choiceProfile?: PatientChoiceProfile;
  selectedFacilityIds: string[];
  staffList: StaffMember[];
  visits: VisitRecord[];
  walletTransactions: WalletTransaction[];
  settlementSummary: SettlementSummary | null;
  dailyPerformance: DailyPerformancePoint[];
  dailySettlementBatch?: DailySettlementBatch | null;
  reviewReelsCount: number;
  recordsCount: number;
  currentUser: UserProfile | null;
  isCatalogLoading?: boolean;
  isVisitsLoading?: boolean;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    discipline?: ClinicianDiscipline;
    serviceId?: ServiceCategoryId;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  onShareReferral?: () => Promise<void>;
  onOpenGrowthHub?: (tab: 'referrals' | 'qna') => void;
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
  onBookAgainVisit?: (visit: VisitRecord) => void;
  onToggleFacility: (facilityId: string) => void;
  onActivateCarePass: () => void;
  onTopUpWallet: (amountInr: number) => void;
  onToggleSubscriptionDemo: () => Promise<void>;
  onRotateSafetyPin: () => Promise<void>;
  onToggleWalletLock: (safetyPin?: string) => Promise<void>;
  onRunDailySettlement?: () => Promise<void>;
  onToggleAutoDailySettlement?: () => Promise<void>;
  onOpenVideoConsult: (staffId?: string) => void;
  onOpenFacilities?: () => void;
  onOpenReviewReels: () => void;
  onOpenPolicies: () => void;
  onOpenSupport?: () => void;
  onOpenWellnessGoals?: () => void;
  onOpenMedications?: () => void;
  onQuickIncrementGoal?: (goalId: string) => Promise<void>;
  onOpenDpCapture: () => void;
  onOpenIdQr?: () => void;
  onTrackVisit: (staffId: string) => void;
  onMessageStaff: (staffId: string, visitId?: string, patientId?: string) => void;
  onSendReminder: (visitId: string) => Promise<void>;
  onUpdateVisitStatus: (visitId: string, status: VisitRecord['status']) => Promise<void>;
  onUpdatePackageSession?: (
    visitId: string,
    sessionNumber: number,
    payload: {
      status?: 'completed' | 'pending';
      clinicianNotes?: string;
      patientAcknowledge?: boolean;
    },
  ) => Promise<void>;
  onReportVisitDelay?: (visitId: string, delayMinutes: number, delayReason: string) => Promise<void>;
  onAssignBackupStaff?: (visitId: string) => Promise<void>;
  onCancelVisitWithReason?: (
    visitId: string,
    reasonCode: CancellationDetails['reasonCode'],
    reasonLabel?: string,
  ) => Promise<void>;
  onSubmitVisitFeedback: (visitId: string, rating: number, comment?: string) => Promise<void>;
  onSignConsent?: (visitId: string, side?: 'patient' | 'staff') => Promise<void>;
  onUploadConsentPhoto?: (
    visitId: string,
    photoDataUrl: string,
    side?: 'patient' | 'staff',
  ) => Promise<void>;
  onConfirmConsentPayout?: (visitId: string) => Promise<void>;
  onGenerateConsentQrToken?: (
    visitId: string,
    side?: 'patient' | 'staff',
  ) => Promise<{ token: string; side: 'patient' | 'staff'; consentId: string; expiresAt: string }>;
  onExchangeConsentQr?: (
    visitId: string,
    qrToken: string,
    side?: 'patient' | 'staff',
  ) => Promise<{ qrExchangeCode: string; exchangedWithSide: 'patient' | 'staff' }>;
  favoriteStaffIds?: string[];
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onLookupUserId?: (userId: string) => Promise<UserIdLookupResult | null>;
  onShareRecoveryStory?: (visit: VisitRecord) => void;
  activeFamilyProfileId?: string;
  onSelectFamilyProfile?: (profileId: string) => void;
  onAddFamilyProfile?: (payload: {
    name: string;
    relationship: FamilyRelationship;
    ageYears: number;
    bloodGroup?: string;
    chronicNotes?: string;
  }) => Promise<void>;
  onRemoveFamilyProfile?: (memberId: string) => Promise<void>;
  familySponsorships?: FamilyCareSponsorship[];
  onCreateSponsorship?: (input: CreateSponsorshipInput) => Promise<FamilyCareSponsorship | null>;
  onPreviewLiveEta?: (shareToken: string) => void;
  onSaveConsultationSummary?: (
    visitId: string,
    payload: SaveConsultationSummaryInput,
  ) => Promise<void>;
  onOpenPreVisitVitals?: (visit: VisitRecord) => void;
  offlineUpdatedAt?: string | null;
  emergencyContacts?: EmergencyContact[];
  onAddEmergencyContact?: (contact: {
    name: string;
    relationshipOrRole: string;
    phone: string;
    category?: EmergencyContactCategory;
  }) => void;
  onRemoveEmergencyContact?: (contactId: string) => void;
  onOpenAuth: (portal?: 'patient' | 'staff' | 'ambulance') => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = React.memo(({
  services,
  facilitiesCatalog,
  detailedFacilities = [],
  medications = [],
  medicationLogs = [],
  wellnessGoals = [],
  focusedModeRequest,
  choiceProfile,
  selectedFacilityIds,
  staffList,
  visits,
  walletTransactions,
  settlementSummary,
  dailyPerformance,
  dailySettlementBatch,
  reviewReelsCount,
  recordsCount,
  currentUser,
  isCatalogLoading = false,
  isVisitsLoading = false,
  onTrackChoice,
  onShareReferral,
  onOpenGrowthHub,
  onBookService,
  onBookSpecialist,
  onBookFacilityItem,
  onBookAgainVisit,
  onToggleFacility,
  onActivateCarePass,
  onTopUpWallet,
  onToggleSubscriptionDemo,
  onRotateSafetyPin,
  onToggleWalletLock,
  onRunDailySettlement,
  onToggleAutoDailySettlement,
  onOpenVideoConsult,
  onOpenFacilities,
  onOpenReviewReels,
  onOpenPolicies,
  onOpenSupport,
  onOpenWellnessGoals,
  onOpenMedications,
  onQuickIncrementGoal,
  onOpenDpCapture,
  onOpenIdQr,
  onTrackVisit,
  onMessageStaff,
  onSendReminder,
  onUpdateVisitStatus,
  onUpdatePackageSession,
  onReportVisitDelay,
  onAssignBackupStaff,
  onCancelVisitWithReason,
  onSubmitVisitFeedback,
  onSignConsent,
  onUploadConsentPhoto,
  onConfirmConsentPayout,
  onGenerateConsentQrToken,
  onExchangeConsentQr,
  favoriteStaffIds = [],
  onToggleFavoriteStaff,
  onLookupUserId,
  onShareRecoveryStory,
  activeFamilyProfileId = 'all',
  onSelectFamilyProfile,
  onAddFamilyProfile,
  onRemoveFamilyProfile,
  familySponsorships = [],
  onCreateSponsorship,
  onPreviewLiveEta,
  onSaveConsultationSummary,
  onOpenPreVisitVitals,
  offlineUpdatedAt,
  emergencyContacts = [],
  onAddEmergencyContact,
  onRemoveEmergencyContact,
  onOpenAuth,
}) => {
  const { t, seniorMode } = useLanguage();
  const isOnline = useOnlineStatus();
  const [overviewMode, setOverviewMode] = useState<'care' | 'specialists' | 'visits' | 'wallet'>(
    'care',
  );
  const [visitTab, setVisitTab] = useState<'upcoming' | 'completed'>('upcoming');
  const [showAllVisits, setShowAllVisits] = useState(false);
  const [expandedVisitId, setExpandedVisitId] = useState<string | null>(null);
  const [visitModalState, setVisitModalState] = useState<{
    mode: VisitModalMode;
    visit: VisitRecord;
  } | null>(null);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});
  const [expandedCareSections, setExpandedCareSections] = useState<
    Record<CollapsibleCareSectionKey, boolean>
  >({
    videoAndReels: false,
    mantras: false,
    lookupAndPicks: false,
    careFromAfar: false,
    careCircle: false,
    emergencyContacts: false,
  });

  const markImgFailed = useCallback((key: string) => {
    setImgFailed((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const toggleCareSection = useCallback((key: CollapsibleCareSectionKey) => {
    setExpandedCareSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const openAndScrollCareSection = useCallback(
    (elementId: string, sectionKey?: CollapsibleCareSectionKey) => {
      if (sectionKey) {
        setExpandedCareSections((prev) => ({ ...prev, [sectionKey]: true }));
      }
      window.setTimeout(() => {
        document.getElementById(elementId)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    },
    [],
  );

  useEffect(() => {
    if (!focusedModeRequest) return;
    setOverviewMode(focusedModeRequest.mode);
    if (focusedModeRequest.mode === 'visits' && focusedModeRequest.visitId) {
      const matched = visits.find((v) => v.id === focusedModeRequest.visitId);
      if (matched) {
        setVisitTab(
          matched.status === 'completed' || matched.status === 'cancelled'
            ? 'completed'
            : 'upcoming',
        );
      }
      setShowAllVisits(true);
      setExpandedVisitId(focusedModeRequest.visitId);
    }
  }, [focusedModeRequest, visits]);

  const rawPersonalVisits = useMemo(
    () =>
      !currentUser
        ? []
        : currentUser.role === 'staff'
          ? visits.filter((v) => v.patientId === currentUser.id)
          : visits,
    [currentUser, visits],
  );

  const personalVisits = useMemo(
    () =>
      rawPersonalVisits.filter((v) => {
        if (activeFamilyProfileId === 'all') return true;
        if (activeFamilyProfileId === 'self') return !v.familyMemberId;
        return v.familyMemberId === activeFamilyProfileId;
      }),
    [activeFamilyProfileId, rawPersonalVisits],
  );

  const upcomingVisits = useMemo(() => {
    const upcomingStatusOrder: Record<VisitStatus, number> = {
      in_progress: 0,
      en_route: 1,
      scheduled: 2,
      completed: 3,
      cancelled: 4,
    };
    return personalVisits
      .filter((v) => v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress')
      .slice()
      .sort((a, b) => {
        const statusDiff = upcomingStatusOrder[a.status] - upcomingStatusOrder[b.status];
        if (statusDiff !== 0) return statusDiff;
        return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
      });
  }, [personalVisits]);

  const completedVisits = useMemo(
    () =>
      personalVisits
        .filter((v) => v.status === 'completed' || v.status === 'cancelled')
        .slice()
        .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()),
    [personalVisits],
  );

  const priorityEnRouteVisit = useMemo(
    () =>
      currentUser && personalVisits.length > 0
        ? upcomingVisits.find((v) => v.status === 'en_route' || v.status === 'in_progress') || null
        : null,
    [currentUser, personalVisits.length, upcomingVisits],
  );

  const topFourServices = useMemo(() => {
    const ordered: ServiceOffering[] = [];
    for (const id of PRIORITY_SERVICE_ORDER) {
      const match = services.find((s) => s.id === id);
      if (match) ordered.push(match);
    }
    for (const svc of services) {
      if (ordered.length >= 4) break;
      if (!ordered.some((o) => o.id === svc.id)) ordered.push(svc);
    }
    return ordered.slice(0, 4);
  }, [services]);

  const isMember = currentUser?.subscription.status === 'active';
  const verifiedStaffCount = useMemo(
    () => staffList.filter((s) => s.verificationStatus === 'verified').length,
    [staffList],
  );
  const topDoctor = useMemo(
    () =>
      staffList.find(
        (s) =>
          s.verificationStatus === 'verified' &&
          (s.isDoctor === true ||
            ['allopathic', 'ayurveda', 'homeopathy', 'dental', 'psychology'].includes(s.discipline)),
      ) || staffList[0],
    [staffList],
  );

  const discoveryPicks = useMemo(
    () =>
      choiceProfile
        ? buildCareDiscoveryPicks(detailedFacilities, staffList, choiceProfile, visits, medications)
        : [],
    [choiceProfile, detailedFacilities, medications, staffList, visits],
  );
  const favoriteClinicians = useMemo(
    () => staffList.filter((s) => s.verificationStatus === 'verified' && favoriteStaffIds.includes(s.id)),
    [favoriteStaffIds, staffList],
  );
  const priorPatientCancelCount = useMemo(
    () =>
      currentUser
        ? countPriorPatientCasualCancellations(rawPersonalVisits, currentUser.id)
        : 0,
    [currentUser, rawPersonalVisits],
  );

  const triggerBookAgain = useCallback(
    (visit: VisitRecord) => {
      onTrackChoice?.({
        kind: 'book_staff',
        serviceId: visit.serviceId,
        staffId: visit.staffId,
        topicLabel: visit.staffName,
      });
      if (onBookAgainVisit) {
        onBookAgainVisit(visit);
        return;
      }
      onBookSpecialist(visit.serviceId, visit.staffId, selectedFacilityIds, visit.nursingCarePlan);
    },
    [onBookAgainVisit, onBookSpecialist, onTrackChoice, selectedFacilityIds],
  );

  const handleCallVisit = useCallback((visit: VisitRecord) => {
    setVisitModalState({ mode: 'voice_call', visit });
  }, []);

  const handleInspectPriorityVisit = useCallback(
    (visitId: string) => {
      const matchedVisit = visits.find((item) => item.id === visitId);
      if (matchedVisit) {
        setVisitModalState({ mode: 'visit_info', visit: matchedVisit });
        return;
      }
      setVisitTab('upcoming');
      setExpandedVisitId(visitId);
      setOverviewMode('visits');
    },
    [visits],
  );

  const handleJumpToAllServices = useCallback(() => {
    setOverviewMode('care');
    openAndScrollCareSection('home-all-services');
  }, [openAndScrollCareSection]);

  const handleJumpToMantras = useCallback(() => {
    setOverviewMode('care');
    openAndScrollCareSection('spiritual-sanctuary', 'mantras');
  }, [openAndScrollCareSection]);

  const handleOpenUpcomingVisits = useCallback(() => {
    setVisitTab('upcoming');
    setOverviewMode('visits');
  }, []);

  const handleOpenCompletedVisits = useCallback(() => {
    setVisitTab('completed');
    setOverviewMode('visits');
  }, []);

  const handleOpenWalletMode = useCallback(() => setOverviewMode('wallet'), []);
  const handleBrowseSpecialists = useCallback(() => setOverviewMode('specialists'), []);

  return (
    <div className="space-y-6">
      <OverviewHeroAndPriority
        currentUser={currentUser}
        services={services}
        topFourServices={topFourServices}
        staffList={staffList}
        medications={medications}
        medicationLogs={medicationLogs}
        wellnessGoals={wellnessGoals}
        reviewReelsCount={reviewReelsCount}
        recordsCount={recordsCount}
        verifiedStaffCount={verifiedStaffCount}
        isCatalogLoading={isCatalogLoading}
        isMember={isMember}
        priorityEnRouteVisit={priorityEnRouteVisit}
        upcomingVisits={upcomingVisits}
        completedVisitsCount={completedVisits.length}
        emergencyContacts={emergencyContacts}
        imgFailed={imgFailed}
        onMarkImgFailed={markImgFailed}
        onTrackChoice={onTrackChoice}
        onBookService={onBookService}
        onOpenVideoConsult={onOpenVideoConsult}
        onOpenReviewReels={onOpenReviewReels}
        onOpenWellnessGoals={onOpenWellnessGoals}
        onOpenMedications={onOpenMedications}
        onOpenSupport={onOpenSupport}
        onOpenIdQr={onOpenIdQr}
        onQuickIncrementGoal={onQuickIncrementGoal}
        onActivateCarePass={onActivateCarePass}
        onOpenDpCapture={onOpenDpCapture}
        onTrackVisit={onTrackVisit}
        onCallVisit={handleCallVisit}
        onMessageStaff={onMessageStaff}
        onOpenAuth={onOpenAuth}
        onInspectPriorityVisit={handleInspectPriorityVisit}
        onJumpToAllServices={handleJumpToAllServices}
        onJumpToMantras={handleJumpToMantras}
        onOpenUpcomingVisits={handleOpenUpcomingVisits}
        onOpenCompletedVisits={handleOpenCompletedVisits}
        onOpenWalletMode={handleOpenWalletMode}
      />

      {/* Focused Workspace Switcher */}
      <nav
        aria-label="Home workspace sections"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#EAF1EC] dark:bg-slate-800/80 p-1.5 shadow-xs"
      >
        {[
          {
            id: 'care' as const,
            label: t.overview.tabCarePicks,
            activeClass: 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-sm',
          },
          {
            id: 'specialists' as const,
            label: `${t.overview.tabSpecialists} (${verifiedStaffCount})`,
            activeClass: 'bg-gradient-to-r from-indigo-700 to-indigo-600 text-white shadow-sm',
          },
          {
            id: 'visits' as const,
            label: `${currentUser?.role === 'staff' ? t.overview.tabMyBookingsStaff : t.overview.tabMyVisits} (${currentUser ? personalVisits.length : 0})`,
            activeClass: 'bg-gradient-to-r from-teal-700 to-emerald-700 text-white shadow-sm',
          },
          {
            id: 'wallet' as const,
            label: t.overview.tabWalletBilling,
            activeClass: 'bg-gradient-to-r from-amber-700 to-amber-600 text-white shadow-sm',
          },
        ].map((tab) => {
          const active = overviewMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOverviewMode(tab.id)}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] transition-[transform,background-color,color] duration-150 grow-life-press ${
                active
                  ? tab.activeClass
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white/75 dark:hover:bg-slate-900/70'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      <div key={overviewMode} className="grow-life-tab-enter">
      {overviewMode === 'care' && (
        <div className="space-y-6">
          <SeasonalHealthAlertsStrip
            userAddress={currentUser?.address}
            onBookService={(serviceId) => onBookService(serviceId)}
            onOpenVideoConsult={() => onOpenVideoConsult()}
          />
          <OverviewCareCatalogAndSections
          currentUser={currentUser}
          services={services}
          staffList={staffList}
          personalVisits={personalVisits}
          selectedFacilityIds={selectedFacilityIds}
          favoriteStaffIds={favoriteStaffIds}
          favoriteClinicians={favoriteClinicians}
          discoveryPicks={discoveryPicks}
          choiceProfile={choiceProfile}
          topDoctor={topDoctor}
          verifiedStaffCount={verifiedStaffCount}
          reviewReelsCount={reviewReelsCount}
          isCatalogLoading={isCatalogLoading}
          isMember={isMember}
          isOnline={isOnline}
          offlineUpdatedAt={offlineUpdatedAt}
          emergencyContacts={emergencyContacts}
          familySponsorships={familySponsorships}
          imgFailed={imgFailed}
          expandedCareSections={expandedCareSections}
          onMarkImgFailed={markImgFailed}
          onToggleCareSection={toggleCareSection}
          onOpenAndScrollCareSection={openAndScrollCareSection}
          onBrowseSpecialists={handleBrowseSpecialists}
          onBookService={onBookService}
          onBookSpecialist={onBookSpecialist}
          onBookFacilityItem={onBookFacilityItem}
          onActivateCarePass={onActivateCarePass}
          onOpenVideoConsult={onOpenVideoConsult}
          onOpenReviewReels={onOpenReviewReels}
          onMessageStaff={onMessageStaff}
          onToggleFavoriteStaff={onToggleFavoriteStaff}
          onLookupUserId={onLookupUserId}
          onShareReferral={onShareReferral}
          onOpenGrowthHub={onOpenGrowthHub}
          onTrackChoice={onTrackChoice}
          onCreateSponsorship={onCreateSponsorship}
          onPreviewLiveEta={onPreviewLiveEta}
          onAddEmergencyContact={onAddEmergencyContact}
          onRemoveEmergencyContact={onRemoveEmergencyContact}
          onOpenAuth={onOpenAuth}
        />
        </div>
      )}

      {overviewMode === 'specialists' && (
        <Suspense fallback={<TabWorkspaceSkeleton />}>
          <MotionCard delayIndex={0}>
            <SpecialistDirectorySection
              staffList={staffList}
              services={services}
              facilitiesCatalog={facilitiesCatalog}
              currentUser={currentUser}
              isLoading={isCatalogLoading}
              selectedFacilityIds={selectedFacilityIds}
              choiceProfile={choiceProfile}
              visits={visits}
              medications={medications}
              favoriteStaffIds={favoriteStaffIds}
              onToggleFavoriteStaff={onToggleFavoriteStaff}
              onLookupUserId={onLookupUserId}
              onTrackChoice={onTrackChoice}
              onToggleFacility={onToggleFacility}
              onBookSpecialist={onBookSpecialist}
              onStartVideoConsult={onOpenVideoConsult}
              onOpenChat={(staffId) => onMessageStaff(staffId)}
              onOpenFacilities={onOpenFacilities}
              onOpenPolicies={onOpenPolicies}
              onOpenAmbulanceAuth={() => onOpenAuth('ambulance')}
            />
          </MotionCard>
        </Suspense>
      )}

      {overviewMode === 'wallet' && (
        <Suspense fallback={<TabWorkspaceSkeleton />}>
          <OverviewWalletWorkspace
            currentUser={currentUser}
            seniorMode={seniorMode}
            walletTransactions={walletTransactions}
            settlementSummary={settlementSummary}
            dailyPerformance={dailyPerformance}
            dailySettlementBatch={dailySettlementBatch}
            visits={visits}
            onActivateCarePass={onActivateCarePass}
            onTopUpWallet={onTopUpWallet}
            onToggleSubscriptionDemo={onToggleSubscriptionDemo}
            onRotateSafetyPin={onRotateSafetyPin}
            onToggleWalletLock={onToggleWalletLock}
            onRunDailySettlement={onRunDailySettlement}
            onToggleAutoDailySettlement={onToggleAutoDailySettlement}
            onUpdateVisitStatus={onUpdateVisitStatus}
            onOpenAuth={onOpenAuth}
          />
        </Suspense>
      )}

      {overviewMode === 'visits' && (
        <Suspense fallback={<TabWorkspaceSkeleton />}>
          <OverviewVisitsWorkspace
            currentUser={currentUser}
            upcomingVisits={upcomingVisits}
            completedVisits={completedVisits}
            priorPatientCancelCount={priorPatientCancelCount}
            visitTab={visitTab}
            showAllVisits={showAllVisits}
            expandedVisitId={expandedVisitId}
            isVisitsLoading={isVisitsLoading}
            offlineUpdatedAt={offlineUpdatedAt}
            activeFamilyProfileId={activeFamilyProfileId}
            onChangeVisitTab={(tab) => {
              setVisitTab(tab);
              setShowAllVisits(false);
            }}
            onToggleShowAllVisits={() => setShowAllVisits((v) => !v)}
            onToggleExpandedVisit={(visitId) =>
              setExpandedVisitId((cur) => (cur === visitId ? null : visitId))
            }
            onSelectFamilyProfile={onSelectFamilyProfile}
            onAddFamilyProfile={onAddFamilyProfile}
            onRemoveFamilyProfile={onRemoveFamilyProfile}
            onOpenSupport={onOpenSupport}
            onOpenAuth={onOpenAuth}
            onBookService={onBookService}
            onTrackVisit={onTrackVisit}
            onCallVisit={(visit) => setVisitModalState({ mode: 'voice_call', visit })}
            onOpenVisitInfo={(visit) => setVisitModalState({ mode: 'visit_info', visit })}
            onMessageStaff={onMessageStaff}
            onSendReminder={onSendReminder}
            onUpdateVisitStatus={onUpdateVisitStatus}
            onUpdatePackageSession={onUpdatePackageSession}
            onReportVisitDelay={onReportVisitDelay}
            onAssignBackupStaff={onAssignBackupStaff}
            onCancelVisitWithReason={onCancelVisitWithReason}
            onSubmitVisitFeedback={onSubmitVisitFeedback}
            onSignConsent={onSignConsent}
            onUploadConsentPhoto={onUploadConsentPhoto}
            onConfirmConsentPayout={onConfirmConsentPayout}
            onGenerateConsentQrToken={onGenerateConsentQrToken}
            onExchangeConsentQr={onExchangeConsentQr}
            onSaveConsultationSummary={onSaveConsultationSummary}
            onOpenPreVisitVitals={onOpenPreVisitVitals}
            onShareRecoveryStory={onShareRecoveryStory}
            onBookAgain={triggerBookAgain}
          />
        </Suspense>
      )}
      </div>

      {visitModalState && (
        <Suspense fallback={null}>
          <VisitInfoAndCallModal
            open={Boolean(visitModalState)}
            mode={visitModalState?.mode || 'visit_info'}
            visit={visitModalState?.visit || null}
            staff={
              visitModalState
                ? staffList.find((s) => s.id === visitModalState.visit.staffId) || null
                : null
            }
            currentUser={currentUser}
            onClose={() => setVisitModalState(null)}
            onSwitchMode={(nextMode) =>
              setVisitModalState((prev) => (prev ? { ...prev, mode: nextMode } : null))
            }
            onTrackVisit={onTrackVisit}
            onOpenChat={onMessageStaff}
            onJumpToVisitsTab={(visitId) => {
              setVisitTab('upcoming');
              setShowAllVisits(true);
              setExpandedVisitId(visitId);
              setOverviewMode('visits');
            }}
          />
        </Suspense>
      )}
    </div>
  );
});
