import React, { Suspense } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry.ts';
import { Bell, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import type { useCareActions, PendingBookingPayload } from '../../hooks/useCareActions.ts';
import {
  playAlertSound,
  playCueSound,
  saveAlertSoundProfile,
  type AlertSoundCueId,
  type AlertSoundMode,
  type AlertSoundProfile,
  type AlertToneKind,
} from '../../utils/alertSoundEngine.ts';
import type {
  AppNotification,
  CareFacilityAddon,
  DetailedFacilityItem,
  EmergencyContact,
  MedicationIntakeLog,
  MedicationPlan,
  NursingCareDuration,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  UserProfile,
  VisitRecord,
} from '../../types/grow-life.ts';
import type { VoiceSpeedMode } from '../../utils/voiceAssistantEngine.ts';
import { CareComfortFloatingBanner } from '../CareComfortFloatingBanner.tsx';
import type { PaymentOrderSummary } from '../PaymentCheckoutModal.tsx';
import { OfflineIndicator } from '../PWAControls.tsx';
import { QuickActionsFab } from '../QuickActionsFab.tsx';
import {
  SmartNotificationToast,
  type SmartNotificationPayload,
} from '../SmartNotificationToast.tsx';
import type { HumanSupportAgent } from '../SupportFulfillmentSection.tsx';
import { OtpAuthModal } from '../OtpAuthModal.tsx';
import type { AppTab } from './appNavigationConfig.tsx';

// Lazy-loaded conditional modals & drawers with automatic transient-failure retry
const ProfileDpCaptureModal = lazyWithRetry(() =>
  import('../ProfileDpCaptureModal.tsx').then((m) => ({
    default: m.ProfileDpCaptureModal,
  })),
);
const UserIdQrModal = lazyWithRetry(() =>
  import('../UserIdQrModal.tsx').then((m) => ({ default: m.UserIdQrModal })),
);
const BookingModal = lazyWithRetry(() =>
  import('../BookingModal.tsx').then((m) => ({ default: m.BookingModal })),
);
const PaymentCheckoutModal = lazyWithRetry(() =>
  import('../PaymentCheckoutModal.tsx').then((m) => ({
    default: m.PaymentCheckoutModal,
  })),
);
const NotificationsDrawer = lazyWithRetry(() =>
  import('../NotificationsDrawer.tsx').then((m) => ({
    default: m.NotificationsDrawer,
  })),
);
const PublicFamilyEtaModal = lazyWithRetry(() =>
  import('../PublicFamilyEtaModal.tsx').then((m) => ({
    default: m.PublicFamilyEtaModal,
  })),
);
const VoiceAssistantModal = lazyWithRetry(() =>
  import('../VoiceAssistantModal.tsx').then((m) => ({
    default: m.VoiceAssistantModal,
  })),
);
const PreVisitVitalsModal = lazyWithRetry(() =>
  import('../PreVisitVitalsModal.tsx').then((m) => ({
    default: m.PreVisitVitalsModal,
  })),
);

export interface AppModalLayerProps {
  currentUser: UserProfile | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  authToken: string | null;
  isClinicianSignedIn: boolean;
  canShowPatientUi: boolean;
  services: ServiceOffering[];
  facilitiesCatalog: CareFacilityAddon[];
  detailedFacilities: DetailedFacilityItem[];
  staffList: StaffMember[];
  setStaffList: React.Dispatch<React.SetStateAction<StaffMember[]>>;
  visits: VisitRecord[];
  medicationLogs: MedicationIntakeLog[];
  humanAgents: HumanSupportAgent[];
  emergencyContacts: EmergencyContact[];
  notifications: AppNotification[];
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  pushPermission: NotificationPermission | 'unsupported';
  bgPushSupported: boolean;
  bgPushDeviceCount: number;
  alertSoundMode: AlertSoundMode;
  setAlertSoundMode: React.Dispatch<React.SetStateAction<AlertSoundMode>>;
  soundProfile: AlertSoundProfile;
  setSoundProfile: React.Dispatch<React.SetStateAction<AlertSoundProfile>>;
  authModalOpen: boolean;
  setAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  authPortal: 'patient' | 'staff' | 'ambulance';
  authInitialMethod?: 'otp' | 'biometric' | 'qr';
  onBiometricChanged?: () => void;
  dpModalOpen: boolean;
  setDpModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  idQrModalOpen: boolean;
  setIdQrModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  notificationsOpen: boolean;
  setNotificationsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  voiceModalOpen: boolean;
  setVoiceModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  voiceGuideEnabled: boolean;
  voiceSpeed: VoiceSpeedMode;
  onChangeVoiceGuide: (enabled: boolean) => void;
  onChangeVoiceSpeed: (speed: VoiceSpeedMode) => void;
  activeTab: AppTab;
  medications: MedicationPlan[];
  pendingMedsCount: number;
  bookingModalOpen: boolean;
  setBookingModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  bookingServiceId: ServiceCategoryId;
  bookingStaffId: string | undefined;
  bookingProcedureId: string | undefined;
  bookingNursingPlan: NursingCareDuration | undefined;
  bookingFacilityIds: string[];
  bookingAddress: string | undefined;
  bookingFamilyMemberId: string | undefined;
  bookingExpressRebook: boolean;
  bookingSourceClinicianName: string | undefined;
  activeFamilyProfileId: string;
  paymentOrder: PaymentOrderSummary | null;
  setPaymentOrder: React.Dispatch<React.SetStateAction<PaymentOrderSummary | null>>;
  setPendingBooking: React.Dispatch<React.SetStateAction<PendingBookingPayload | null>>;
  preVisitVitalsVisit: VisitRecord | null;
  setPreVisitVitalsVisit: React.Dispatch<React.SetStateAction<VisitRecord | null>>;
  activeEtaShareToken: string | null;
  setActiveEtaShareToken: React.Dispatch<React.SetStateAction<string | null>>;
  offlineUpdatedAt: string | null;
  lastSyncedAt: string | null;
  smartNotification: SmartNotificationPayload | null;
  setSmartNotification: React.Dispatch<React.SetStateAction<SmartNotificationPayload | null>>;
  toastMessage: string | null;
  setToastMessage: React.Dispatch<React.SetStateAction<string | null>>;
  actions: ReturnType<typeof useCareActions>;
  onSelectTab: (tab: AppTab) => void;
  onAuthenticated: (token: string, user: UserProfile) => Promise<void>;
  onBookService: (serviceId: ServiceCategoryId) => void;
  onOpenAuth: (portal?: 'patient' | 'staff' | 'ambulance') => void;
  onSnoozeAlert: (notif: AppNotification) => void;
  onNavigateFromAlert: (notif: AppNotification) => void;
  onNavigateFromSmartToast: (item: SmartNotificationPayload) => void;
  onOpenBookedServiceChat: (opts: {
    staffId?: string;
    patientId?: string | null;
    visitId?: string | null;
    roomId?: string;
    fromTab?: AppTab;
  }) => void;
  onSendQuickChatReply: (
    roomId: string,
    text: string,
    visitId?: string,
    serviceName?: string,
  ) => Promise<boolean>;
  showToast: (msg: string) => void;
}

export const AppModalLayer: React.FC<AppModalLayerProps> = ({
  currentUser,
  setCurrentUser,
  authToken,
  isClinicianSignedIn,
  canShowPatientUi,
  services,
  facilitiesCatalog,
  detailedFacilities,
  staffList,
  setStaffList,
  visits,
  medicationLogs,
  humanAgents,
  emergencyContacts,
  notifications,
  setNotifications,
  pushPermission,
  bgPushSupported,
  bgPushDeviceCount,
  alertSoundMode,
  setAlertSoundMode,
  soundProfile,
  setSoundProfile,
  authModalOpen,
  setAuthModalOpen,
  authPortal,
  authInitialMethod = 'otp',
  onBiometricChanged,
  dpModalOpen,
  setDpModalOpen,
  idQrModalOpen,
  setIdQrModalOpen,
  notificationsOpen,
  setNotificationsOpen,
  voiceModalOpen,
  setVoiceModalOpen,
  voiceGuideEnabled,
  voiceSpeed,
  onChangeVoiceGuide,
  onChangeVoiceSpeed,
  activeTab,
  medications,
  pendingMedsCount,
  bookingModalOpen,
  setBookingModalOpen,
  bookingServiceId,
  bookingStaffId,
  bookingProcedureId,
  bookingNursingPlan,
  bookingFacilityIds,
  bookingAddress,
  bookingFamilyMemberId,
  bookingExpressRebook,
  bookingSourceClinicianName,
  activeFamilyProfileId,
  paymentOrder,
  setPaymentOrder,
  setPendingBooking,
  preVisitVitalsVisit,
  setPreVisitVitalsVisit,
  activeEtaShareToken,
  setActiveEtaShareToken,
  offlineUpdatedAt,
  lastSyncedAt,
  smartNotification,
  setSmartNotification,
  toastMessage,
  setToastMessage,
  actions,
  onSelectTab,
  onAuthenticated,
  onBookService,
  onOpenAuth,
  onSnoozeAlert,
  onNavigateFromAlert,
  onNavigateFromSmartToast,
  onOpenBookedServiceChat,
  onSendQuickChatReply,
  showToast,
}) => {
  const { t } = useLanguage();

  return (
    <>
      <Suspense fallback={null}>
        {authModalOpen && (
          <OtpAuthModal
            open={authModalOpen}
            initialPortal={authPortal}
            initialMethod={authInitialMethod}
            lockedPortal={currentUser ? (isClinicianSignedIn ? 'staff' : 'patient') : undefined}
            currentUser={currentUser}
            authToken={authToken}
            onBiometricChanged={onBiometricChanged}
            onClose={() => setAuthModalOpen(false)}
            onOpenPolicies={() => {
              setAuthModalOpen(false);
              onSelectTab('policies');
            }}
            onAuthenticated={(token, user) => void onAuthenticated(token, user)}
          />
        )}

        {dpModalOpen && (
          <ProfileDpCaptureModal
            open={dpModalOpen}
            currentUser={currentUser}
            authToken={authToken}
            onClose={() => setDpModalOpen(false)}
            onUpdated={(user, staff) => {
              setCurrentUser(user);
              if (Array.isArray(staff)) setStaffList(staff);
              showToast('Real-time profile picture (DP) updated');
            }}
          />
        )}

        {idQrModalOpen && (
          <UserIdQrModal
            open={idQrModalOpen}
            currentUser={currentUser}
            authToken={authToken}
            onClose={() => setIdQrModalOpen(false)}
          />
        )}

        {bookingModalOpen && currentUser && authToken && (
          <BookingModal
            open={bookingModalOpen}
            initialServiceId={bookingServiceId}
            initialStaffId={bookingStaffId}
            initialProcedureId={bookingProcedureId}
            initialFacilityIds={bookingFacilityIds}
            initialNursingPlan={bookingNursingPlan}
            initialFamilyMemberId={bookingFamilyMemberId ?? activeFamilyProfileId}
            initialAddress={bookingAddress}
            initialClinicianName={bookingSourceClinicianName}
            expressRebook={bookingExpressRebook}
            services={services}
            facilitiesCatalog={facilitiesCatalog}
            detailedFacilities={detailedFacilities}
            staffList={staffList}
            currentUser={currentUser}
            authToken={authToken}
            onClose={() => setBookingModalOpen(false)}
            onOpenPolicies={() => {
              setBookingModalOpen(false);
              onSelectTab('policies');
            }}
            onActivateCarePass={() => void actions.handleActivateCarePass(currentUser)}
            onTopUpWallet={(amt) => void actions.handleTopUpWallet(currentUser, amt)}
            onStartPaymentOrder={(orderWithBooking) => {
              setPendingBooking(orderWithBooking.pendingBooking);
              setPaymentOrder({
                orderId: orderWithBooking.orderId,
                amountInr: orderWithBooking.amountInr,
                amountPaise: orderWithBooking.amountPaise,
                kind: orderWithBooking.kind,
                signature: orderWithBooking.signature,
                label: orderWithBooking.label,
                provider: orderWithBooking.provider,
                providerOrderId: orderWithBooking.providerOrderId,
                paymentSessionId: orderWithBooking.paymentSessionId,
                razorpayKeyId: orderWithBooking.razorpayKeyId,
                cashfreeEnv: orderWithBooking.cashfreeEnv,
              });
            }}
          />
        )}

        {Boolean(paymentOrder) && authToken && (
          <PaymentCheckoutModal
            open={Boolean(paymentOrder)}
            order={paymentOrder}
            authToken={authToken}
            customerName={currentUser?.name}
            customerPhone={currentUser?.phone}
            onClose={() => {
              setPaymentOrder(null);
              setPendingBooking(null);
            }}
            onPaymentSuccess={(res) => void actions.handlePaymentSuccess(res)}
          />
        )}

        {Boolean(preVisitVitalsVisit) && authToken && (
          <PreVisitVitalsModal
            open={Boolean(preVisitVitalsVisit)}
            visit={preVisitVitalsVisit}
            onClose={() => setPreVisitVitalsVisit(null)}
            onSubmit={actions.handleSavePreVisitVitals}
          />
        )}

        {notificationsOpen && (
          <NotificationsDrawer
            open={notificationsOpen}
            notifications={notifications}
            pushPermission={pushPermission}
            bgPushSupported={bgPushSupported}
            bgPushDeviceCount={bgPushDeviceCount}
            isAuthenticated={Boolean(authToken)}
            soundMode={alertSoundMode}
            soundProfile={soundProfile}
            onChangeSoundMode={(mode) => {
              setAlertSoundMode(mode);
              if (mode !== 'muted') {
                playAlertSound(mode === 'urgent_only' ? 'urgent' : 'default', mode, {
                  force: true,
                  profile: soundProfile,
                });
              }
            }}
            onChangeSoundProfile={(nextProfile) => {
              setSoundProfile(nextProfile);
              saveAlertSoundProfile(nextProfile);
            }}
            onPreviewCue={(cueId: AlertSoundCueId, label?: string) => {
              playCueSound(cueId, { loud: true, skipCooldown: true });
              if (label) {
                showToast(`Previewing ${label}`);
              }
            }}
            onTestSound={(kind: AlertToneKind) => {
              playAlertSound(kind, alertSoundMode, {
                force: true,
                loud: true,
                profile: soundProfile,
              });
              showToast(
                kind === 'urgent'
                  ? 'Playing Priority Schedule chime'
                  : 'Playing Medication Reminder chime',
              );
            }}
            onRequestPushPermission={actions.handleRequestPushPermission}
            onDisableBackgroundPush={actions.handleDisableBackgroundPush}
            onTestLockScreenPush={actions.handleTestLockScreenPush}
            onMarkOneRead={actions.handleMarkOneNotificationRead}
            onMarkAllRead={async () => {
              if (!authToken) return;
              try {
                await fetch('/api/notifications/read', {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${authToken}` },
                });
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
              } catch {
                // Ignore transient network errors when marking notifications read
              }
            }}
            onClearRead={actions.handleClearReadNotifications}
            onSnoozeAlert={onSnoozeAlert}
            onNavigateAction={onNavigateFromAlert}
            onClose={() => setNotificationsOpen(false)}
          />
        )}

        {activeEtaShareToken && (
          <PublicFamilyEtaModal
            shareToken={activeEtaShareToken}
            onClose={() => {
              setActiveEtaShareToken(null);
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                if (url.searchParams.has('etaShare')) {
                  url.searchParams.delete('etaShare');
                  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
                }
              }
            }}
          />
        )}

        {voiceModalOpen && (
          <VoiceAssistantModal
            open={voiceModalOpen}
            activeTab={activeTab}
            userName={currentUser?.name}
            activeVisit={
              visits.find(
                (v) => v.status === 'en_route' || v.status === 'in_progress' || v.status === 'scheduled',
              ) || null
            }
            medications={medications}
            pendingMedsCount={pendingMedsCount}
            helplinePhone={humanAgents[0]?.phone || '+91-80-4568-9101'}
            voiceGuideEnabled={voiceGuideEnabled}
            voiceSpeed={voiceSpeed}
            onChangeVoiceGuide={onChangeVoiceGuide}
            onChangeVoiceSpeed={onChangeVoiceSpeed}
            onBookService={onBookService}
            onSelectTab={onSelectTab}
            onShowToast={showToast}
            onClose={() => setVoiceModalOpen(false)}
          />
        )}
      </Suspense>

      {canShowPatientUi && (
        <>
          <CareComfortFloatingBanner
            currentUser={currentUser}
            activeVisitsCount={
              currentUser
                ? visits.filter((v) => v.status !== 'completed' && v.status !== 'cancelled').length
                : 0
            }
            todayTakenMedsCount={
              medicationLogs.filter(
                (l) =>
                  l.status === 'taken' &&
                  l.takenAt.slice(0, 10) === new Date().toISOString().slice(0, 10),
              ).length
            }
            onOpenSupport={() => onSelectTab('support')}
            onOpenMedications={() => onSelectTab('medications')}
            onBookVisit={() => onBookService('doctor-visit')}
          />

          <QuickActionsFab
            currentUser={currentUser}
            helplinePhone={humanAgents[0]?.phone || '+91-80-4568-9101'}
            emergencyContacts={emergencyContacts}
            onQuickCallSupport={() => {
              onSelectTab('support');
              showToast(
                `Human Care Helpline: ${humanAgents[0]?.phone || '+91-80-4568-9101'} · Support Desk open`,
              );
            }}
            onBookLabTest={() => onBookService('lab-test')}
            onOpenVideoConsult={() => onSelectTab('video')}
            onOpenVoiceAssistant={() => setVoiceModalOpen(true)}
            onSubmitUrgencyReport={async ({ summary, callbackRequested }) => {
              await actions.handleCreateSupportTicket({
                category: 'general_care',
                subject: 'Priority Care Check-In — Human Coordinator Callback',
                message: summary,
                callbackRequested,
              });
            }}
            onRequireAuth={() => onOpenAuth('patient')}
          />
        </>
      )}

      <OfflineIndicator lastSyncedAt={offlineUpdatedAt ?? lastSyncedAt} />

      <SmartNotificationToast
        item={smartNotification}
        onDismiss={() => setSmartNotification(null)}
        onOpenChat={(opts) => {
          onOpenBookedServiceChat({
            staffId: opts.staffId,
            patientId: opts.patientId,
            visitId: opts.visitId,
            roomId: opts.roomId,
          });
        }}
        onNavigateAction={onNavigateFromSmartToast}
        onOpenAlertsDrawer={() => setNotificationsOpen(true)}
        onSendQuickReply={authToken ? onSendQuickChatReply : undefined}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-36 right-4 z-50 flex items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg md:bottom-36 md:right-6 max-w-sm"
        >
          <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="leading-snug">{toastMessage}</span>
          <button
            type="button"
            onClick={() => {
              setToastMessage(null);
              setNotificationsOpen(true);
            }}
            className="text-[11px] font-bold text-emerald-400 hover:underline whitespace-nowrap shrink-0"
          >
            {t.actions.alerts}
          </button>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
