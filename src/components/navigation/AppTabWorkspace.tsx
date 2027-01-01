import React, { Suspense, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import type { useCareActions } from '../../hooks/useCareActions.ts';
import type { ChoiceEventKind, PatientChoiceProfile } from '../../utils/patientRecommendationEngine.ts';
import { saveOfflineCareSnapshot } from '../../utils/offlineCareCache.ts';
import { clearBiometricProfilesForUserLocal } from '../../utils/biometricAuth.ts';
import { lazyWithRetry } from '../../utils/lazyWithRetry.ts';
import { scheduleIdleTabPrefetch, tabChunkLoaders } from './appTabLoaders.ts';
import { TabTransitionStage } from './TabTransitionStage.tsx';
import type {
  CareFacilityAddon,
  ChatMessage,
  ClinicianDiscipline,
  CommunityProfileSummary,
  DailyPerformancePoint,
  DailySettlementBatch,
  DetailedFacilityItem,
  EmergencyContact,
  EmergencyContactCategory,
  EncryptedMedicalRecordMeta,
  FamilyCareSponsorship,
  HipaaAuditEntry,
  MedicationIntakeLog,
  MedicationPlan,
  NursingCareDuration,
  ReviewReelItem,
  ServiceCategoryId,
  ServiceOffering,
  SettlementSummary,
  SocialFeedPost,
  StaffMember,
  SupportTicket,
  UserProfile,
  VideoConsultSession,
  VisitRecord,
  WalletTransaction,
  WellnessGoal,
} from '../../types/grow-life.ts';
import type { PolicySectionView } from '../LegalPoliciesSection.tsx';
import { OverviewSection } from '../OverviewSection.tsx';
import { TabWorkspaceSkeleton } from '../SkeletonLoaders.tsx';
import type { HumanSupportAgent } from '../SupportFulfillmentSection.tsx';
import type { AppNavItem, AppTab } from './appNavigationConfig.tsx';

// Lazy-loaded secondary tab views with automatic transient-failure retry
const LiveTrackingMap = lazyWithRetry(() =>
  (tabChunkLoaders.track() as Promise<typeof import('../LiveTrackingMap.tsx')>).then((m) => ({
    default: m.LiveTrackingMap,
  })),
);
const FacilitiesDirectorySection = lazyWithRetry(() =>
  (tabChunkLoaders.facilities() as Promise<typeof import('../FacilitiesDirectorySection.tsx')>).then((m) => ({
    default: m.FacilitiesDirectorySection,
  })),
);
const VideoConsultationSection = lazyWithRetry(() =>
  (tabChunkLoaders.video() as Promise<typeof import('../VideoConsultationSection.tsx')>).then((m) => ({
    default: m.VideoConsultationSection,
  })),
);
const ReviewReelsSection = lazyWithRetry(() =>
  (tabChunkLoaders.reels() as Promise<typeof import('../ReviewReelsSection.tsx')>).then((m) => ({
    default: m.ReviewReelsSection,
  })),
);
const ChatPanel = lazyWithRetry(() =>
  (tabChunkLoaders.chat() as Promise<typeof import('../ChatPanel.tsx')>).then((m) => ({
    default: m.ChatPanel,
  })),
);
const SupportFulfillmentSection = lazyWithRetry(() =>
  (tabChunkLoaders.support() as Promise<typeof import('../SupportFulfillmentSection.tsx')>).then((m) => ({
    default: m.SupportFulfillmentSection,
  })),
);
const HealthVaultSection = lazyWithRetry(() =>
  (tabChunkLoaders.vault() as Promise<typeof import('../HealthVaultSection.tsx')>).then((m) => ({
    default: m.HealthVaultSection,
  })),
);
const DoctorStaffPortalSection = lazyWithRetry(() =>
  (tabChunkLoaders.verify() as Promise<typeof import('../DoctorStaffPortalSection.tsx')>).then((m) => ({
    default: m.DoctorStaffPortalSection,
  })),
);
const AdminControlCenterSection = lazyWithRetry(() =>
  (tabChunkLoaders.admin() as Promise<typeof import('../AdminControlCenterSection.tsx')>).then((m) => ({
    default: m.AdminControlCenterSection,
  })),
);
const LegalPoliciesSection = lazyWithRetry(() =>
  (tabChunkLoaders.policies() as Promise<typeof import('../LegalPoliciesSection.tsx')>).then((m) => ({
    default: m.LegalPoliciesSection,
  })),
);

export interface AppTabWorkspaceProps {
  activeTab: AppTab;
  setActiveTab: React.Dispatch<React.SetStateAction<AppTab>>;
  canShowPatientUi: boolean;
  canShowDoctorStaffUi: boolean;
  isAdminSignedIn: boolean;
  navItems: AppNavItem[];
  currentUser: UserProfile | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  authToken: string | null;
  mapsApiKey: string;
  mapsQuotaExceeded: boolean;
  services: ServiceOffering[];
  facilitiesCatalog: CareFacilityAddon[];
  detailedFacilities: DetailedFacilityItem[];
  selectedFacilityIds: string[];
  staffList: StaffMember[];
  visits: VisitRecord[];
  walletTransactions: WalletTransaction[];
  settlementSummary: SettlementSummary | null;
  dailyPerformance: DailyPerformancePoint[];
  dailySettlementBatch: DailySettlementBatch | null;
  reviewReels: ReviewReelItem[];
  socialPosts: SocialFeedPost[];
  communityProfiles: CommunityProfileSummary[];
  videoSessions: VideoConsultSession[];
  records: EncryptedMedicalRecordMeta[];
  setRecords: React.Dispatch<React.SetStateAction<EncryptedMedicalRecordMeta[]>>;
  auditLogs: HipaaAuditEntry[];
  medications: MedicationPlan[];
  setMedications: React.Dispatch<React.SetStateAction<MedicationPlan[]>>;
  medicationLogs: MedicationIntakeLog[];
  setMedicationLogs: React.Dispatch<React.SetStateAction<MedicationIntakeLog[]>>;
  wellnessGoals: WellnessGoal[];
  emergencyContacts: EmergencyContact[];
  familySponsorships: FamilyCareSponsorship[];
  supportTickets: SupportTicket[];
  humanAgents: HumanSupportAgent[];
  supportedLanguages: string[];
  wsConnected: boolean;
  isCatalogLoading: boolean;
  isReelsLoading: boolean;
  isAuthSyncing: boolean;
  offlineUpdatedAt: string | null;
  lastSyncedAt: string | null;
  incomingChatMessages: ChatMessage[];
  selectedChatStaffId: string;
  setSelectedChatStaffId: React.Dispatch<React.SetStateAction<string>>;
  selectedChatPatientId: string | null;
  setSelectedChatPatientId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedChatVisitId: string | null;
  setSelectedChatVisitId: React.Dispatch<React.SetStateAction<string | null>>;
  chatReturnTab: AppTab;
  selectedTrackStaffId: string;
  setSelectedTrackStaffId: React.Dispatch<React.SetStateAction<string>>;
  selectedVideoStaffId: string;
  setSelectedVideoStaffId: React.Dispatch<React.SetStateAction<string>>;
  activeFamilyProfileId: string;
  setActiveFamilyProfileId: React.Dispatch<React.SetStateAction<string>>;
  storyPrefillVisit: VisitRecord | null;
  setStoryPrefillVisit: React.Dispatch<React.SetStateAction<VisitRecord | null>>;
  focusedOverviewRequest: {
    mode: 'care' | 'specialists' | 'visits' | 'wallet';
    visitId?: string | null;
    nonce: number;
  } | null;
  vaultSectionRequest: {
    section: 'records' | 'medications' | 'goals' | 'analytics';
    nonce: number;
  } | null;
  setVaultSectionRequest: React.Dispatch<
    React.SetStateAction<{
      section: 'records' | 'medications' | 'goals' | 'analytics';
      nonce: number;
    } | null>
  >;
  focusedStaffVisitRequest: {
    visitId?: string | null;
    subTab?: 'monitor' | 'navigation' | 'fleet' | 'credentials' | 'medications';
    nonce: number;
  } | null;
  setFocusedStaffVisitRequest: React.Dispatch<
    React.SetStateAction<{
      visitId?: string | null;
      subTab?: 'monitor' | 'navigation' | 'fleet' | 'credentials' | 'medications';
      nonce: number;
    } | null>
  >;
  policyInitialSection: PolicySectionView;
  setPolicyInitialSection: React.Dispatch<React.SetStateAction<PolicySectionView>>;
  choiceProfile: PatientChoiceProfile;
  pushPermission: NotificationPermission | 'unsupported';
  bgPushSupported: boolean;
  bgPushDeviceCount: number;
  actions: ReturnType<typeof useCareActions>;
  onTrackChoice: (event: {
    kind: ChoiceEventKind;
    discipline?: ClinicianDiscipline;
    serviceId?: ServiceCategoryId;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  onShareReferral: () => Promise<void>;
  onOpenGrowthHub?: (tab: 'referrals' | 'qna') => void;
  onShareReel: (reel: ReviewReelItem) => Promise<void>;
  onBookService: (
    serviceId: ServiceCategoryId,
    staffId?: string,
    facilityIds?: string[],
    procedureId?: string,
    nursingPlan?: NursingCareDuration,
  ) => void;
  onBookAgainVisit: (visit: VisitRecord) => void;
  onToggleFacility: (facilityId: string) => void;
  onAddEmergencyContact: (contact: {
    name: string;
    relationshipOrRole: string;
    phone: string;
    category?: EmergencyContactCategory;
  }) => void;
  onRemoveEmergencyContact: (contactId: string) => void;
  onOpenDpCapture: () => void;
  onOpenIdQr: () => void;
  onOpenAuth: (portal?: 'patient' | 'staff' | 'ambulance') => void;
  onAuthenticated: (token: string, user: UserProfile) => Promise<void>;
  onLogout: () => void;
  onOpenBookedServiceChat: (opts: {
    staffId?: string;
    patientId?: string | null;
    visitId?: string | null;
    roomId?: string;
    fromTab?: AppTab;
  }) => void;
  onJoinChatRoom: (roomId: string) => void;
  onRefreshReelsAndStaff: () => Promise<void>;
  onRefreshSocialPosts: () => Promise<void>;
  onRefreshCommunityProfiles: () => Promise<void>;
  onRefreshAuthenticatedData: (token: string) => Promise<void>;
  onSetActiveEtaShareToken: (token: string | null) => void;
  onOpenPreVisitVitals?: (visit: VisitRecord) => void;
  showToast: (msg: string) => void;
}

export const AppTabWorkspace: React.FC<AppTabWorkspaceProps> = ({
  activeTab,
  setActiveTab,
  canShowPatientUi,
  canShowDoctorStaffUi,
  isAdminSignedIn,
  navItems,
  currentUser,
  setCurrentUser,
  authToken,
  mapsApiKey,
  mapsQuotaExceeded,
  services,
  facilitiesCatalog,
  detailedFacilities,
  selectedFacilityIds,
  staffList,
  visits,
  walletTransactions,
  settlementSummary,
  dailyPerformance,
  dailySettlementBatch,
  reviewReels,
  socialPosts,
  communityProfiles,
  videoSessions,
  records,
  setRecords,
  auditLogs,
  medications,
  setMedications,
  medicationLogs,
  setMedicationLogs,
  wellnessGoals,
  emergencyContacts,
  familySponsorships,
  supportTickets,
  humanAgents,
  supportedLanguages,
  wsConnected,
  isCatalogLoading,
  isReelsLoading,
  isAuthSyncing,
  offlineUpdatedAt,
  lastSyncedAt,
  incomingChatMessages,
  selectedChatStaffId,
  setSelectedChatStaffId,
  selectedChatPatientId,
  setSelectedChatPatientId,
  selectedChatVisitId,
  setSelectedChatVisitId,
  chatReturnTab,
  selectedTrackStaffId,
  setSelectedTrackStaffId,
  selectedVideoStaffId,
  setSelectedVideoStaffId,
  activeFamilyProfileId,
  setActiveFamilyProfileId,
  storyPrefillVisit,
  setStoryPrefillVisit,
  focusedOverviewRequest,
  vaultSectionRequest,
  setVaultSectionRequest,
  focusedStaffVisitRequest,
  setFocusedStaffVisitRequest,
  policyInitialSection,
  choiceProfile,
  pushPermission,
  bgPushSupported,
  bgPushDeviceCount,
  actions,
  onTrackChoice,
  onShareReferral,
  onOpenGrowthHub,
  onShareReel,
  onBookService,
  onBookAgainVisit,
  onToggleFacility,
  onAddEmergencyContact,
  onRemoveEmergencyContact,
  onOpenDpCapture,
  onOpenIdQr,
  onOpenAuth,
  onAuthenticated,
  onLogout,
  onOpenBookedServiceChat,
  onJoinChatRoom,
  onRefreshReelsAndStaff,
  onRefreshSocialPosts,
  onRefreshCommunityProfiles,
  onRefreshAuthenticatedData,
  onSetActiveEtaShareToken,
  onOpenPreVisitVitals,
  showToast,
}) => {
  useEffect(() => {
    const targets: AppTab[] = isAdminSignedIn
      ? ['admin', 'verify', 'chat', 'support']
      : canShowDoctorStaffUi
        ? ['verify', 'track', 'reels', 'medications']
        : ['track', 'reels', 'chat', 'medications'];
    return scheduleIdleTabPrefetch(targets);
  }, [canShowDoctorStaffUi, isAdminSignedIn]);

  const transitionRoleMode = isAdminSignedIn
    ? 'admin'
    : canShowDoctorStaffUi
      ? 'staff'
      : 'patient';

  return (
    <Suspense fallback={<TabWorkspaceSkeleton />}>
      <TabTransitionStage activeTab={activeTab} roleMode={transitionRoleMode}>
      {canShowPatientUi && activeTab === 'overview' && (
        <OverviewSection
          services={services}
          facilitiesCatalog={facilitiesCatalog}
          detailedFacilities={detailedFacilities}
          medications={medications}
          medicationLogs={medicationLogs}
          wellnessGoals={wellnessGoals}
          focusedModeRequest={focusedOverviewRequest}
          choiceProfile={choiceProfile}
          selectedFacilityIds={selectedFacilityIds}
          staffList={staffList}
          visits={visits}
          walletTransactions={walletTransactions}
          settlementSummary={settlementSummary}
          dailyPerformance={dailyPerformance}
          dailySettlementBatch={dailySettlementBatch}
          reviewReelsCount={reviewReels.length}
          recordsCount={records.length}
          currentUser={currentUser}
          isCatalogLoading={isCatalogLoading}
          isVisitsLoading={isAuthSyncing}
          onTrackChoice={onTrackChoice}
          onShareReferral={onShareReferral}
          onOpenGrowthHub={onOpenGrowthHub}
          onBookService={(serviceId, nursingPlan) =>
            onBookService(serviceId, undefined, undefined, undefined, nursingPlan)
          }
          onBookSpecialist={(serviceId, staffId, facilityIds, nursingPlan) =>
            onBookService(serviceId, staffId, facilityIds, undefined, nursingPlan)
          }
          onBookFacilityItem={(serviceId, staffId, procedureId, nursingPlan) =>
            onBookService(
              serviceId,
              staffId,
              selectedFacilityIds,
              procedureId || undefined,
              nursingPlan,
            )
          }
          onBookAgainVisit={onBookAgainVisit}
          onToggleFacility={onToggleFacility}
          onActivateCarePass={() => void actions.handleActivateCarePass(currentUser)}
          onTopUpWallet={(amt) => void actions.handleTopUpWallet(currentUser, amt)}
          onToggleSubscriptionDemo={actions.handleToggleSubscriptionDemo}
          onRotateSafetyPin={actions.handleRotateSafetyPin}
          onToggleWalletLock={actions.handleToggleWalletLock}
          onRunDailySettlement={actions.handleRunDailySettlement}
          onToggleAutoDailySettlement={actions.handleToggleAutoDailySettlement}
          onOpenVideoConsult={(staffId) => {
            if (staffId) setSelectedVideoStaffId(staffId);
            setActiveTab('video');
          }}
          onOpenFacilities={() => setActiveTab('facilities')}
          onOpenReviewReels={() => setActiveTab('reels')}
          onOpenPolicies={() => setActiveTab('policies')}
          onOpenSupport={() => setActiveTab('support')}
          onOpenWellnessGoals={() => {
            setVaultSectionRequest({ section: 'goals', nonce: Date.now() });
            setActiveTab('vault');
          }}
          onOpenMedications={() => {
            setVaultSectionRequest({ section: 'medications', nonce: Date.now() });
            setActiveTab('medications');
          }}
          onQuickIncrementGoal={async (goalId) => {
            await actions.handleUpdateWellnessGoalProgress(goalId, { incrementBy: 1 });
          }}
          onOpenDpCapture={onOpenDpCapture}
          onOpenIdQr={onOpenIdQr}
          onTrackVisit={(staffId) => {
            setSelectedTrackStaffId(staffId);
            setActiveTab('track');
          }}
          onMessageStaff={(staffId, visitId, patientId) => {
            onOpenBookedServiceChat({ staffId, visitId, patientId, fromTab: 'overview' });
          }}
          onSendReminder={actions.handleSendReminder}
          onUpdateVisitStatus={actions.handleUpdateVisitStatus}
          onUpdatePackageSession={actions.handleUpdatePackageSession}
          onReportVisitDelay={actions.handleReportVisitDelay}
          onAssignBackupStaff={(visitId) => actions.handleAssignBackup(visitId)}
          onCancelVisitWithReason={(visitId, reasonCode, reasonLabel) =>
            actions.handleCancelVisit(visitId, reasonCode, reasonLabel)
          }
          onSubmitVisitFeedback={actions.handleSubmitVisitFeedback}
          onSignConsent={actions.handleSignTreatmentConsent}
          activeFamilyProfileId={activeFamilyProfileId}
          onSelectFamilyProfile={setActiveFamilyProfileId}
          offlineUpdatedAt={offlineUpdatedAt ?? lastSyncedAt}
          emergencyContacts={emergencyContacts}
          onAddEmergencyContact={onAddEmergencyContact}
          onRemoveEmergencyContact={onRemoveEmergencyContact}
          onAddFamilyProfile={actions.handleAddFamilyProfile}
          onRemoveFamilyProfile={actions.handleRemoveFamilyProfile}
          onUploadConsentPhoto={actions.handleUploadConsentPhoto}
          onConfirmConsentPayout={actions.handleConfirmConsentPayout}
          onGenerateConsentQrToken={actions.handleGenerateConsentQrToken}
          onExchangeConsentQr={actions.handleExchangeConsentQr}
          favoriteStaffIds={currentUser?.favoriteStaffIds || []}
          onToggleFavoriteStaff={actions.handleToggleFavoriteStaff}
          onLookupUserId={actions.handleLookupUserId}
          onShareRecoveryStory={(visit) => {
            setStoryPrefillVisit(visit);
            setActiveTab('reels');
          }}
          familySponsorships={familySponsorships}
          onCreateSponsorship={actions.handleCreateSponsorship}
          onPreviewLiveEta={(shareToken) => onSetActiveEtaShareToken(shareToken)}
          onSaveConsultationSummary={actions.handleSaveConsultationSummary}
          onOpenPreVisitVitals={onOpenPreVisitVitals}
          onOpenAuth={(portal) => onOpenAuth(portal || 'patient')}
        />
      )}

      {canShowPatientUi && activeTab === 'track' && (
        <LiveTrackingMap
          mapsApiKey={mapsApiKey}
          quotaExceeded={mapsQuotaExceeded}
          staffList={staffList}
          patientCoords={currentUser?.coords || { lat: 12.9784, lng: 77.6408 }}
          currentUser={currentUser}
          authToken={authToken}
          wsConnected={wsConnected}
          selectedStaffId={selectedTrackStaffId}
          onSelectStaffId={setSelectedTrackStaffId}
          visits={currentUser ? visits : []}
          onBroadcastStep={actions.handleBroadcastLocation}
          onSimulateStep={actions.handleSimulateLocation}
          onOpenChat={(staffId, visitId, patientId) => {
            onOpenBookedServiceChat({ staffId, visitId, patientId, fromTab: 'track' });
          }}
          onOpenAuth={(portal) => onOpenAuth(portal || 'patient')}
          onOpenPatientNav={
            canShowDoctorStaffUi
              ? () => {
                  setFocusedStaffVisitRequest({ subTab: 'navigation', nonce: Date.now() });
                  setActiveTab('verify');
                }
              : undefined
          }
        />
      )}

      {canShowPatientUi && activeTab === 'facilities' && (
        <FacilitiesDirectorySection
          items={detailedFacilities}
          staffList={staffList}
          currentUser={currentUser}
          isLoading={isCatalogLoading}
          onBookFacilityItem={(serviceId, staffId, procedureId, nursingPlan) =>
            onBookService(
              serviceId,
              staffId,
              selectedFacilityIds,
              procedureId || undefined,
              nursingPlan,
            )
          }
          onConsultAyurvedaDoctor={(staffId) => {
            if (staffId) setSelectedVideoStaffId(staffId);
            setActiveTab('video');
          }}
        />
      )}

      {canShowPatientUi && activeTab === 'video' && (
        <VideoConsultationSection
          currentUser={currentUser}
          authToken={authToken}
          staffList={staffList}
          sessions={videoSessions}
          initialStaffId={selectedVideoStaffId}
          onRefreshAll={async () => {
            if (authToken) await onRefreshAuthenticatedData(authToken);
          }}
          onTopUpWallet={(amt) => void actions.handleTopUpWallet(currentUser, amt)}
          onActivateCarePass={() => void actions.handleActivateCarePass(currentUser)}
          onRequireAuth={() => onOpenAuth('patient')}
        />
      )}

      {activeTab === 'reels' && (
        <ReviewReelsSection
          reels={reviewReels}
          socialPosts={socialPosts}
          communityProfiles={communityProfiles}
          staffList={staffList}
          visits={visits}
          currentUser={currentUser}
          authToken={authToken}
          isLoading={isReelsLoading}
          choiceProfile={choiceProfile}
          favoriteStaffIds={currentUser?.favoriteStaffIds || []}
          onToggleFavoriteStaff={actions.handleToggleFavoriteStaff}
          onToggleFollowAccount={actions.handleToggleFollowAccount}
          onTrackChoice={onTrackChoice}
          onShareReel={onShareReel}
          onRefreshReels={async () => {
            await onRefreshReelsAndStaff();
            await onRefreshCommunityProfiles();
            if (authToken) await onRefreshAuthenticatedData(authToken);
          }}
          onRefreshSocialPosts={async () => {
            await onRefreshSocialPosts();
            await onRefreshCommunityProfiles();
          }}
          onRefreshCommunityProfiles={onRefreshCommunityProfiles}
          onStartVideoConsult={
            canShowPatientUi
              ? (staffId) => {
                  setSelectedVideoStaffId(staffId);
                  setActiveTab('video');
                }
              : undefined
          }
          onBookWithStaff={
            canShowPatientUi
              ? (staffId) => {
                  const matchedServiceId =
                    staffList.find((s) => s.id === staffId)?.serviceIds[0] || 'doctor-visit';
                  onBookService(matchedServiceId, staffId);
                }
              : undefined
          }
          onRequireAuth={(portal) => onOpenAuth(portal || 'patient')}
          initialStoryVisit={storyPrefillVisit}
          onConsumeInitialStoryVisit={() => setStoryPrefillVisit(null)}
        />
      )}

      {activeTab === 'chat' && (
        <ChatPanel
          currentUser={currentUser}
          authToken={authToken}
          staffList={staffList}
          visits={visits}
          selectedStaffId={selectedChatStaffId}
          selectedPatientId={selectedChatPatientId}
          selectedVisitId={selectedChatVisitId}
          returnTabLabel={
            navItems.find((item) => item.id === chatReturnTab)?.label ||
            (canShowDoctorStaffUi ? 'Doctor & Staff Portal' : 'Home')
          }
          onBackToPrevious={() =>
            setActiveTab(
              canShowDoctorStaffUi
                ? 'verify'
                : chatReturnTab && chatReturnTab !== 'verify'
                  ? chatReturnTab
                  : 'overview',
            )
          }
          onSelectConversation={({ staffId, patientId, visitId }) => {
            setSelectedChatStaffId(staffId);
            setSelectedChatPatientId(patientId ?? null);
            setSelectedChatVisitId(visitId ?? null);
          }}
          onTrackVisit={
            canShowPatientUi
              ? (staffId) => {
                  setSelectedTrackStaffId(staffId);
                  setActiveTab('track');
                }
              : undefined
          }
          onStartVideoConsult={
            canShowPatientUi
              ? (staffId) => {
                  setSelectedVideoStaffId(staffId);
                  setActiveTab('video');
                }
              : undefined
          }
          incomingMessages={incomingChatMessages}
          onJoinRoom={onJoinChatRoom}
          onRequireAuth={() => onOpenAuth('patient')}
        />
      )}

      {activeTab === 'support' && (
        <SupportFulfillmentSection
          currentUser={currentUser}
          authToken={authToken}
          visits={visits}
          staffList={staffList}
          supportTickets={supportTickets}
          humanAgents={humanAgents}
          supportedLanguages={supportedLanguages}
          onRefreshAll={async () => {
            if (authToken) await onRefreshAuthenticatedData(authToken);
          }}
          onReportDelay={actions.handleReportVisitDelay}
          onAssignBackup={actions.handleAssignBackup}
          onCancelVisit={actions.handleCancelVisit}
          onCreateSupportTicket={actions.handleCreateSupportTicket}
          onReplySupportTicket={actions.handleReplySupportTicket}
          onUpdateTicketStatus={actions.handleUpdateTicketStatus}
          onUpdateConsents={actions.handleUpdateConsents}
          onVerifyConductLanguage={actions.handleVerifyConductLanguage}
          onTrackVisit={
            canShowPatientUi
              ? (staffId) => {
                  setSelectedTrackStaffId(staffId);
                  setActiveTab('track');
                }
              : undefined
          }
          onOpenAuth={(portal) => onOpenAuth(portal || 'patient')}
        />
      )}

      {canShowPatientUi && (activeTab === 'vault' || activeTab === 'medications') && (
        <HealthVaultSection
          currentUser={currentUser}
          authToken={authToken}
          visits={visits}
          records={records}
          isLoading={isAuthSyncing}
          auditLogs={auditLogs}
          medications={medications}
          medicationLogs={medicationLogs}
          wellnessGoals={wellnessGoals}
          pushPermission={pushPermission}
          bgPushSupported={bgPushSupported}
          bgPushDeviceCount={bgPushDeviceCount}
          initialSection={
            activeTab === 'medications'
              ? 'medications'
              : vaultSectionRequest?.section || 'records'
          }
          focusNonce={vaultSectionRequest?.nonce}
          activeFamilyProfileId={activeFamilyProfileId}
          onSelectFamilyProfile={setActiveFamilyProfileId}
          offlineUpdatedAt={offlineUpdatedAt ?? lastSyncedAt}
          emergencyContacts={emergencyContacts}
          onAddEmergencyContact={onAddEmergencyContact}
          onRemoveEmergencyContact={onRemoveEmergencyContact}
          onAddFamilyProfile={actions.handleAddFamilyProfile}
          onRemoveFamilyProfile={actions.handleRemoveFamilyProfile}
          onRequestPushPermission={actions.handleRequestPushPermission}
          onAddMedication={actions.handleAddMedication}
          onUpdateMedication={actions.handleUpdateMedication}
          onDeleteMedication={actions.handleDeleteMedication}
          onUpdateMedicationPhoto={actions.handleUpdateMedicationPhoto}
          onToggleMedicationPush={actions.handleToggleMedicationPush}
          onToggleMedicationActive={actions.handleToggleMedicationActive}
          onLogMedicationIntake={actions.handleLogMedicationIntake}
          onTriggerMedicationPush={actions.handleTriggerMedicationPush}
          onAddWellnessGoal={actions.handleAddWellnessGoal}
          onUpdateWellnessGoalProgress={actions.handleUpdateWellnessGoalProgress}
          onDeleteWellnessGoal={actions.handleDeleteWellnessGoal}
          onRefreshVault={async () => {
            if (authToken) await onRefreshAuthenticatedData(authToken);
          }}
          onRequireAuth={() => onOpenAuth('patient')}
        />
      )}

      {canShowDoctorStaffUi && activeTab === 'verify' && (
        <DoctorStaffPortalSection
          currentUser={currentUser}
          authToken={authToken}
          mapsApiKey={mapsApiKey}
          quotaExceeded={mapsQuotaExceeded}
          wsConnected={wsConnected}
          services={services}
          staffList={staffList}
          visits={visits}
          focusedVisitRequest={focusedStaffVisitRequest}
          medications={medications}
          medicationLogs={medicationLogs}
          wellnessGoals={wellnessGoals}
          reviewReelsCount={reviewReels.length}
          onOpenVideoConsult={(staffId) => {
            if (staffId) setSelectedVideoStaffId(staffId);
            setActiveTab('video');
          }}
          onOpenReviewReels={() => setActiveTab('reels')}
          onOpenWellnessGoals={() => {
            setVaultSectionRequest({ section: 'goals', nonce: Date.now() });
            setActiveTab('vault');
          }}
          onQuickIncrementGoal={async (goalId) => {
            await actions.handleUpdateWellnessGoalProgress(goalId, { incrementBy: 1 });
          }}
          pushPermission={pushPermission}
          bgPushSupported={bgPushSupported}
          bgPushDeviceCount={bgPushDeviceCount}
          offlineUpdatedAt={offlineUpdatedAt ?? lastSyncedAt}
          onRequestPushPermission={actions.handleRequestPushPermission}
          onAddMedication={actions.handleAddMedication}
          onUpdateMedication={actions.handleUpdateMedication}
          onDeleteMedication={actions.handleDeleteMedication}
          onUpdateMedicationPhoto={actions.handleUpdateMedicationPhoto}
          onToggleMedicationPush={actions.handleToggleMedicationPush}
          onToggleMedicationActive={actions.handleToggleMedicationActive}
          onLogMedicationIntake={actions.handleLogMedicationIntake}
          onTriggerMedicationPush={actions.handleTriggerMedicationPush}
          dailySettlementBatch={dailySettlementBatch}
          onRunDailySettlement={actions.handleRunDailySettlement}
          onToggleAutoDailySettlement={actions.handleToggleAutoDailySettlement}
          onRefreshStaff={async () => {
            if (authToken) await onRefreshAuthenticatedData(authToken);
          }}
          onVisitDispatchDecision={actions.handleVisitDispatchDecision}
          onUpdateVisitStatus={actions.handleUpdateVisitStatus}
          onUpdateDuty={actions.handleUpdateStaffDuty}
          onUpdatePackageSession={actions.handleUpdatePackageSession}
          onSaveConsultationSummary={actions.handleSaveConsultationSummary}
          onBroadcastLocation={actions.handleBroadcastLocation}
          onTrackPersonalService={(staffId) => {
            setSelectedTrackStaffId(staffId);
            setActiveTab('track');
          }}
          onBookSelfService={(serviceId, staffId, nursingPlan) =>
            onBookService(serviceId, staffId, undefined, undefined, nursingPlan)
          }
          onCancelPersonalVisit={(visitId, reasonCode, reasonLabel) =>
            actions.handleCancelVisit(visitId, reasonCode, reasonLabel)
          }
          onOpenVisitChat={({ staffId, patientId, visitId }) => {
            onOpenBookedServiceChat({ staffId, patientId, visitId, fromTab: 'verify' });
          }}
          onSignConsent={actions.handleSignTreatmentConsent}
          onUploadConsentPhoto={actions.handleUploadConsentPhoto}
          onConfirmConsentPayout={actions.handleConfirmConsentPayout}
          onGenerateConsentQrToken={actions.handleGenerateConsentQrToken}
          onExchangeConsentQr={actions.handleExchangeConsentQr}
          favoriteStaffIds={currentUser?.favoriteStaffIds || []}
          favoritePatientIds={currentUser?.favoritePatientIds || []}
          onToggleFavoriteStaff={actions.handleToggleFavoriteStaff}
          onToggleFavoritePatient={actions.handleToggleFavoritePatient}
          onLookupUserId={actions.handleLookupUserId}
          onAuthenticated={(token, user) => onAuthenticated(token, user)}
          onOpenIdQr={onOpenIdQr}
          onOpenDpCapture={onOpenDpCapture}
          onOpenAdminConsole={isAdminSignedIn ? () => setActiveTab('admin') : undefined}
        />
      )}

      {isAdminSignedIn && activeTab === 'admin' && (
        <AdminControlCenterSection
          currentUser={currentUser}
          authToken={authToken}
          mapsApiKey={mapsApiKey}
          mapsQuotaExceeded={mapsQuotaExceeded}
          wsConnected={wsConnected}
          dailySettlementBatch={dailySettlementBatch}
          onRunDailySettlement={actions.handleRunDailySettlement}
          onToggleAutoDailySettlement={actions.handleToggleAutoDailySettlement}
          onRefreshApp={async () => {
            if (authToken) await onRefreshAuthenticatedData(authToken);
          }}
          onSwitchWorkspace={(tab) => setActiveTab(tab)}
          onShowToast={showToast}
        />
      )}

      {activeTab === 'policies' && (
        <LegalPoliciesSection
          currentUser={currentUser}
          authToken={authToken}
          initialSection={policyInitialSection}
          onAccepted={(user) => {
            setCurrentUser(user);
            showToast('Zero-Negligence Policy & Safety Charter accepted');
          }}
          onHealthDataWiped={(user, refId) => {
            setCurrentUser(user);
            setRecords([]);
            setMedications([]);
            setMedicationLogs([]);
            saveOfflineCareSnapshot({
              medications: [],
              medicationLogs: [],
              updatedAt: new Date().toISOString(),
            });
            if (authToken) {
              void onRefreshAuthenticatedData(authToken);
            }
            showToast(`Health records & medication data cleared (Ref: ${refId})`);
          }}
          onAccountDeleted={(refId) => {
            if (currentUser?.id) {
              clearBiometricProfilesForUserLocal(currentUser.id);
            }
            onLogout();
            showToast(`Account & personal health data deleted (Ref: ${refId})`);
          }}
          onRequireAuth={(portal) => onOpenAuth(portal || 'patient')}
        />
      )}
      </TabTransitionStage>
    </Suspense>
  );
};

interface AppFooterProps {
  canShowDoctorStaffUi: boolean;
  onSelectPortal: () => void;
  onSelectPolicySection: (section: PolicySectionView) => void;
}

export const AppFooter: React.FC<AppFooterProps> = React.memo(({
  canShowDoctorStaffUi,
  onSelectPortal,
  onSelectPolicySection,
}) => {
  const { t } = useLanguage();

  return (
    <footer className="relative z-10 border-t border-[#D5E2DA] grow-life-glass-chrome grow-life-below-fold-footer mt-10 dark:border-slate-800/90">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          {t.footer.copyright}
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {canShowDoctorStaffUi && (
            <button
              type="button"
              onClick={onSelectPortal}
              className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400 whitespace-nowrap"
            >
              {t.footer.doctorStaffPortal}
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectPolicySection('privacy')}
            className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400 whitespace-nowrap"
          >
            {t.footer.privacyDeletion}
          </button>
          <button
            type="button"
            onClick={() => onSelectPolicySection('grievance')}
            className="font-semibold text-slate-700 hover:underline dark:text-slate-300 whitespace-nowrap"
          >
            {t.footer.grievanceOfficer}
          </button>
          <button
            type="button"
            onClick={() => onSelectPolicySection('charter')}
            className="font-semibold text-slate-700 hover:underline dark:text-slate-300 whitespace-nowrap"
          >
            {t.footer.zeroNegligenceTerms}
          </button>
          <span className="text-slate-500 dark:text-slate-400">{t.footer.tagline}</span>
        </div>
      </div>
    </footer>
  );
});
