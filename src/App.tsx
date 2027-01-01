import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lazyWithRetry } from './utils/lazyWithRetry.ts';
import { MotionConfig } from 'motion/react';
import {
  loadAlertSoundProfile,
  playAlertSound,
  playAlertSoundForNotification,
  type AlertSoundMode,
  type AlertSoundProfile,
} from './utils/alertSoundEngine.ts';
import { AppBottomNav } from './components/navigation/AppBottomNav.tsx';
const AppDrawer = lazyWithRetry(() =>
  import('./components/navigation/AppDrawer.tsx').then((m) => ({ default: m.AppDrawer })),
);
import { AppModalLayer } from './components/navigation/AppModalLayer.tsx';
import { AppFooter, AppTabWorkspace } from './components/navigation/AppTabWorkspace.tsx';
import { AppControlStrip, AppTopBar } from './components/navigation/AppTopBar.tsx';
import { PullToRefresh } from './components/navigation/PullToRefresh.tsx';
import {
  buildAppNavItems,
  filterNavItemsForRole,
  type AppTab,
} from './components/navigation/appNavigationConfig.tsx';
import type { GrowthHubTab } from './components/GrowthHubModal.tsx';
import {
  WelcomeTourModal,
  markWelcomeTourSeen,
  shouldAutoOpenWelcomeTour,
} from './components/WelcomeTourModal.tsx';
const GrowthHubModal = lazyWithRetry(() =>
  import('./components/GrowthHubModal.tsx').then((m) => ({ default: m.GrowthHubModal })),
);
import type { PaymentOrderSummary } from './components/PaymentCheckoutModal.tsx';
import type { SmartNotificationPayload } from './components/SmartNotificationToast.tsx';
import type { HumanSupportAgent } from './components/SupportFulfillmentSection.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { AdminPortalQuickBar } from './components/AdminPortalQuickBar.tsx';
import { canAccessAdminConsole } from './utils/adminPermissions.ts';
import { useAppShellRouting } from './hooks/useAppShellRouting.ts';
import { useCareActions, type PendingBookingPayload } from './hooks/useCareActions.ts';
import { useRealtimeCareSync } from './hooks/useRealtimeCareSync.ts';
import { TRANSLATIONS, loadSavedLanguage, type AppLanguage } from './utils/i18n.ts';
import {
  checkBiometricAvailability,
  enrollBiometricSignIn,
  loadEnrolledBiometricProfiles,
} from './utils/biometricAuth.ts';
import { isNativeAndroidRuntime } from './utils/nativeAndroidBridge.ts';
import { clinicianBackgroundGps } from './utils/backgroundGpsTracker.ts';
import {
  addCustomEmergencyContactToCache,
  buildEmergencyContactsList,
  buildUserProfileSnapshot,
  clearPersonalOfflineCareCache,
  loadOfflineCareSnapshot,
  removeCustomEmergencyContactFromCache,
  saveOfflineCareSnapshot,
} from './utils/offlineCareCache.ts';
import {
  buildReferralSharePayload,
  loadPatientChoiceProfile,
  recordPatientChoice,
  type ChoiceEventKind,
  type PatientChoiceProfile,
} from './utils/patientRecommendationEngine.ts';
import { isBackgroundPushSupported, unregisterBackgroundPush } from './utils/webPushClient.ts';
import { speakTextInLanguage, stopSpeech } from './utils/speechReader.ts';
import {
  buildScreenSummarySpeech,
  loadVoiceAssistantPreferences,
  resolveVoiceSpeechRate,
  saveVoiceAssistantPreferences,
  type VoiceAssistantPreferences,
  type VoiceSpeedMode,
} from './utils/voiceAssistantEngine.ts';
import type {
  AppNotification,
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
  OfflineCareSnapshot,
  PortalConfigState,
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
} from './types/grow-life.ts';

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function hydrateOfflineUserProfile(
  snap: OfflineCareSnapshot['userProfileSnapshot'],
): UserProfile | null {
  if (!snap) return null;
  return {
    id: snap.id,
    growLifeUserId: snap.growLifeUserId,
    name: snap.name,
    phone: snap.phone,
    role: snap.role,
    address: snap.address,
    coords: snap.coords,
    staffId: snap.staffId,
    familyMembers: snap.familyMembers,
    preferredLanguage: snap.preferredLanguage,
    walletBalanceInr: snap.walletBalanceInr,
    subscription: snap.subscription,
  };
}

export default function App() {
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(() => loadSavedLanguage());
  const [seniorMode, setSeniorMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.localStorage.getItem('grow_life_senior_easy_mode') === 'true';
      } catch {
        return false;
      }
    }
    return false;
  });
  const t = TRANSLATIONS[appLanguage] || TRANSLATIONS.English;

  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  authTokenRef.current = authToken;
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    if (!isBrowserOffline()) return null;
    return hydrateOfflineUserProfile(loadOfflineCareSnapshot().userProfileSnapshot);
  });
  const currentUserRef = useRef<UserProfile | null>(null);
  currentUserRef.current = currentUser;
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [services, setServices] = useState<ServiceOffering[]>([]);
  const [facilitiesCatalog, setFacilitiesCatalog] = useState<CareFacilityAddon[]>([]);
  const [detailedFacilities, setDetailedFacilities] = useState<DetailedFacilityItem[]>([]);
  const [portalConfig, setPortalConfig] = useState<PortalConfigState | null>(null);
  const [selectedFacilityIds, setSelectedFacilityIds] = useState<string[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>(() =>
    isBrowserOffline() ? loadOfflineCareSnapshot().visits : [],
  );
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [settlementSummary, setSettlementSummary] = useState<SettlementSummary | null>(null);
  const [dailyPerformance, setDailyPerformance] = useState<DailyPerformancePoint[]>([]);
  const [dailySettlementBatch, setDailySettlementBatch] = useState<DailySettlementBatch | null>(
    null,
  );
  const [reviewReels, setReviewReels] = useState<ReviewReelItem[]>([]);
  const [socialPosts, setSocialPosts] = useState<SocialFeedPost[]>([]);
  const [communityProfiles, setCommunityProfiles] = useState<CommunityProfileSummary[]>([]);
  const [videoSessions, setVideoSessions] = useState<VideoConsultSession[]>([]);
  const [records, setRecords] = useState<EncryptedMedicalRecordMeta[]>([]);
  const [auditLogs, setAuditLogs] = useState<HipaaAuditEntry[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [medications, setMedications] = useState<MedicationPlan[]>(() =>
    isBrowserOffline() ? loadOfflineCareSnapshot().medications : [],
  );
  const [medicationLogs, setMedicationLogs] = useState<MedicationIntakeLog[]>(() =>
    isBrowserOffline() ? loadOfflineCareSnapshot().medicationLogs : [],
  );
  const [wellnessGoals, setWellnessGoals] = useState<WellnessGoal[]>([]);
  const [customEmergencyContacts, setCustomEmergencyContacts] = useState<EmergencyContact[]>(
    () => loadOfflineCareSnapshot().customEmergencyContacts,
  );
  const [cachedEmergencyContacts, setCachedEmergencyContacts] = useState<EmergencyContact[]>(
    () => loadOfflineCareSnapshot().emergencyContacts,
  );
  const [offlineUpdatedAt, setOfflineUpdatedAt] = useState<string | null>(
    () => loadOfflineCareSnapshot().updatedAt,
  );
  const [familySponsorships, setFamilySponsorships] = useState<FamilyCareSponsorship[]>([]);
  const [activeEtaShareToken, setActiveEtaShareToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const token = new URLSearchParams(window.location.search).get('etaShare')?.trim() || '';
    return /^[A-Za-z0-9_-]{8,64}$/.test(token) ? token : null;
  });
  const [pendingReferralCode, setPendingReferralCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const ref = new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase() || '';
    return /^[A-Z0-9-]{4,24}$/.test(ref) ? ref : null;
  });
  const [growthHubOpen, setGrowthHubOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ref = new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase() || '';
    return /^[A-Z0-9-]{4,24}$/.test(ref);
  });
  const [growthHubTab, setGrowthHubTab] = useState<GrowthHubTab>('referrals');
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [humanAgents, setHumanAgents] = useState<HumanSupportAgent[]>([]);
  const [supportedLanguages, setSupportedLanguages] = useState<string[]>([
    'English',
    'Hindi',
    'Haryanvi',
    'Kannada',
    'Tamil',
    'Telugu',
    'Malayalam',
    'Marathi',
    'Bengali',
  ]);
  const [wsConnected, setWsConnected] = useState(false);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [isReelsLoading, setIsReelsLoading] = useState(true);
  const [isAuthSyncing, setIsAuthSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.localStorage.getItem('grow_life_last_synced_at');
      return saved && !Number.isNaN(new Date(saved).getTime()) ? saved : null;
    } catch {
      return null;
    }
  });
  const [incomingChatMessages, setIncomingChatMessages] = useState<ChatMessage[]>([]);
  const [selectedChatStaffId, setSelectedChatStaffId] = useState('staff-doc-1');
  const [selectedChatPatientId, setSelectedChatPatientId] = useState<string | null>(null);
  const [selectedChatVisitId, setSelectedChatVisitId] = useState<string | null>(null);
  const [chatReturnTab, setChatReturnTab] = useState<AppTab>('overview');
  const [selectedTrackStaffId, setSelectedTrackStaffId] = useState('staff-doc-1');
  const [selectedVideoStaffId, setSelectedVideoStaffId] = useState('staff-doc-1');

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPortal, setAuthPortal] = useState<'patient' | 'staff' | 'ambulance'>('patient');
  const [authInitialMethod, setAuthInitialMethod] = useState<'otp' | 'biometric' | 'qr'>('otp');
  const [biometricVersion, setBiometricVersion] = useState(0);
  const [dpModalOpen, setDpModalOpen] = useState(false);
  const [idQrModalOpen, setIdQrModalOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [welcomeTourOpen, setWelcomeTourOpen] = useState<boolean>(() =>
    shouldAutoOpenWelcomeTour(),
  );
  const [voicePrefs, setVoicePrefs] = useState<VoiceAssistantPreferences>(() =>
    loadVoiceAssistantPreferences(),
  );
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingServiceId, setBookingServiceId] = useState<ServiceCategoryId>('doctor-visit');
  const [bookingStaffId, setBookingStaffId] = useState<string | undefined>(undefined);
  const [bookingProcedureId, setBookingProcedureId] = useState<string | undefined>(undefined);
  const [bookingNursingPlan, setBookingNursingPlan] = useState<NursingCareDuration | undefined>(
    undefined,
  );
  const [bookingFacilityIds, setBookingFacilityIds] = useState<string[]>([]);
  const [bookingAddress, setBookingAddress] = useState<string | undefined>(undefined);
  const [bookingFamilyMemberId, setBookingFamilyMemberId] = useState<string | undefined>(undefined);
  const [bookingExpressRebook, setBookingExpressRebook] = useState(false);
  const [bookingSourceClinicianName, setBookingSourceClinicianName] = useState<string | undefined>(
    undefined,
  );
  const [activeFamilyProfileId, setActiveFamilyProfileId] = useState<string>('all');
  const [storyPrefillVisit, setStoryPrefillVisit] = useState<VisitRecord | null>(null);
  const [focusedOverviewRequest, setFocusedOverviewRequest] = useState<{
    mode: 'care' | 'specialists' | 'visits' | 'wallet';
    visitId?: string | null;
    nonce: number;
  } | null>(null);
  const [vaultSectionRequest, setVaultSectionRequest] = useState<{
    section: 'records' | 'medications' | 'goals' | 'analytics';
    nonce: number;
  } | null>(null);
  const [focusedStaffVisitRequest, setFocusedStaffVisitRequest] = useState<{
    visitId?: string | null;
    subTab?: 'monitor' | 'navigation' | 'fleet' | 'credentials' | 'medications';
    nonce: number;
  } | null>(null);

  const [paymentOrder, setPaymentOrder] = useState<PaymentOrderSummary | null>(null);
  const [pendingBooking, setPendingBooking] = useState<PendingBookingPayload | null>(null);
  const [preVisitVitalsVisit, setPreVisitVitalsVisit] = useState<VisitRecord | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [smartNotification, setSmartNotification] = useState<SmartNotificationPayload | null>(null);
  const [alertSoundMode, setAlertSoundMode] = useState<AlertSoundMode>('all');
  const [soundProfile, setSoundProfile] = useState<AlertSoundProfile>(() =>
    loadAlertSoundProfile(),
  );
  const [choiceProfile, setChoiceProfile] = useState<PatientChoiceProfile>(() =>
    loadPatientChoiceProfile(),
  );
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );
  const [bgPushSupported] = useState<boolean>(() => isBackgroundPushSupported());
  const [bgPushDeviceCount, setBgPushDeviceCount] = useState<number>(0);

  const bgPushDeviceCountRef = useRef<number>(0);
  bgPushDeviceCountRef.current = bgPushDeviceCount;
  const chimedNotifIdsRef = useRef<Set<string>>(new Set());
  const snoozeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const alertSoundModeRef = useRef<AlertSoundMode>(alertSoundMode);
  alertSoundModeRef.current = alertSoundMode;
  const soundProfileRef = useRef<AlertSoundProfile>(soundProfile);
  soundProfileRef.current = soundProfile;
  const staffListRef = useRef<StaffMember[]>(staffList);
  staffListRef.current = staffList;
  const visitsRef = useRef<VisitRecord[]>(visits);
  visitsRef.current = visits;
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bookShortcutRef = useRef<() => void>(() => {});

  useEffect(() => {
    const unsubscribeBgGps = clinicianBackgroundGps.subscribe((event) => {
      if (
        event.active &&
        event.staffId &&
        event.lat !== undefined &&
        event.lng !== undefined
      ) {
        setStaffList((prev) =>
          prev.map((s) =>
            s.id === event.staffId
              ? {
                  ...s,
                  currentLocation: {
                    ...s.currentLocation,
                    lat: event.lat!,
                    lng: event.lng!,
                    etaMinutes: event.etaMinutes ?? s.currentLocation.etaMinutes,
                    speedKmh: event.speedKmh ?? s.currentLocation.speedKmh,
                    headingDeg: event.headingDeg ?? s.currentLocation.headingDeg,
                    statusLabel: event.statusLabel || s.currentLocation.statusLabel,
                    updatedAt: event.updatedAt || new Date().toISOString(),
                  },
                }
              : s,
          ),
        );
      }
    });

    return () => {
      unsubscribeBgGps();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      for (const timer of snoozeTimersRef.current) {
        clearTimeout(timer);
      }
      snoozeTimersRef.current = [];
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 4500);
  }, []);

  const clearPendingBooking = useCallback(() => {
    setPendingBooking(null);
  }, []);

  const {
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    activeTabRef,
    policyInitialSection,
    setPolicyInitialSection,
    drawerOpen,
    setDrawerOpen,
  } = useAppShellRouting({
    currentUser,
    currentUserRef,
    isCatalogLoading,
    notificationsOpen,
    growthHubOpen,
    voiceModalOpen,
    authModalOpen,
    dpModalOpen,
    idQrModalOpen,
    bookingModalOpen,
    welcomeTourOpen,
    preVisitVitalsModalOpen: Boolean(preVisitVitalsVisit),
    paymentOrder,
    chatReturnTab,
    setNotificationsOpen,
    setGrowthHubOpen,
    setVoiceModalOpen,
    setAuthModalOpen,
    setDpModalOpen,
    setIdQrModalOpen,
    setBookingModalOpen,
    closeWelcomeTour: () => {
      markWelcomeTourSeen();
      setWelcomeTourOpen(false);
    },
    closePreVisitVitalsModal: () => setPreVisitVitalsVisit(null),
    onBookShortcut: () => {
      bookShortcutRef.current();
    },
    setPaymentOrder,
    clearPendingBooking,
    showToast,
  });

  const handleLanguageSwitched = useCallback(
    (nextLanguage: AppLanguage) => {
      showToast(TRANSLATIONS[nextLanguage].meta.switchedToast);
    },
    [showToast],
  );

  const markDataSynced = useCallback(() => {
    const nowIso = new Date().toISOString();
    setLastSyncedAt(nowIso);
    setOfflineUpdatedAt(nowIso);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('grow_life_last_synced_at', nowIso);
      } catch {
        // Ignore storage quota/privacy restrictions
      }
    }
  }, []);

  const emergencyContacts = useMemo(() => {
    const merged = buildEmergencyContactsList({
      humanAgents,
      customContacts: customEmergencyContacts,
      visits,
    });
    const seenPhones = new Set(merged.map((c) => c.phone.replace(/[^\d+]/g, '')));
    for (const prev of cachedEmergencyContacts) {
      const clean = prev.phone.replace(/[^\d+]/g, '');
      if (clean && !seenPhones.has(clean)) {
        seenPhones.add(clean);
        merged.push(prev);
      }
    }
    return merged;
  }, [humanAgents, customEmergencyContacts, visits, cachedEmergencyContacts]);

  useEffect(() => {
    if (!authToken || !currentUser) return;
    const timer = window.setTimeout(() => {
      const timestamp = offlineUpdatedAt || lastSyncedAt || new Date().toISOString();
      const saved = saveOfflineCareSnapshot({
        userProfileSnapshot: buildUserProfileSnapshot(currentUser),
        visits,
        medications,
        medicationLogs,
        customEmergencyContacts,
        emergencyContacts,
        updatedAt: timestamp,
      });
      if (!offlineUpdatedAt && saved.updatedAt) {
        setOfflineUpdatedAt(saved.updatedAt);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    authToken,
    currentUser,
    visits,
    medications,
    medicationLogs,
    customEmergencyContacts,
    emergencyContacts,
    offlineUpdatedAt,
    lastSyncedAt,
  ]);

  const handleAddEmergencyContact = useCallback(
    (contact: {
      name: string;
      relationshipOrRole: string;
      phone: string;
      category?: EmergencyContactCategory;
    }) => {
      const nextSnap = addCustomEmergencyContactToCache(contact);
      setCustomEmergencyContacts(nextSnap.customEmergencyContacts);
      setCachedEmergencyContacts(nextSnap.emergencyContacts);
      showToast(`Saved emergency contact: ${contact.name}`);
    },
    [showToast],
  );

  const handleRemoveEmergencyContact = useCallback((contactId: string) => {
    const nextSnap = removeCustomEmergencyContactFromCache(contactId);
    setCustomEmergencyContacts(nextSnap.customEmergencyContacts);
    setCachedEmergencyContacts(nextSnap.emergencyContacts);
  }, []);

  const openBookedServiceChat = useCallback(
    (opts: {
      staffId?: string;
      patientId?: string | null;
      visitId?: string | null;
      roomId?: string;
      fromTab?: AppTab;
    }) => {
      let targetStaffId = opts.staffId;
      let targetPatientId = opts.patientId ?? null;
      const targetVisitId = opts.visitId ?? null;

      if (opts.roomId && (!targetStaffId || !targetPatientId)) {
        const sepIdx = opts.roomId.indexOf('_');
        if (sepIdx > 0) {
          targetPatientId = targetPatientId || opts.roomId.slice(0, sepIdx);
          targetStaffId = targetStaffId || opts.roomId.slice(sepIdx + 1);
        }
      }

      if (targetStaffId) setSelectedChatStaffId(targetStaffId);
      setSelectedChatPatientId(targetPatientId);
      setSelectedChatVisitId(targetVisitId);

      const returnSource = opts.fromTab ?? activeTabRef.current;
      if (returnSource && returnSource !== 'chat') {
        setChatReturnTab(returnSource);
      }
      setActiveTab('chat');
    },
    [activeTabRef, setActiveTab],
  );

  const sendQuickChatReply = useCallback(
    async (roomId: string, text: string, visitId?: string, serviceName?: string) => {
      if (!authToken) return false;
      try {
        const res = await fetch(`/api/chat/${encodeURIComponent(roomId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ text, visitId, serviceName }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.message) {
          setIncomingChatMessages((prev) =>
            prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
          );
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [authToken],
  );

  const handleTrackChoice = useCallback(
    (event: {
      kind: ChoiceEventKind;
      discipline?: ClinicianDiscipline;
      serviceId?: ServiceCategoryId;
      staffId?: string;
      topicLabel?: string;
    }) => {
      setChoiceProfile((prev) => recordPatientChoice(prev, event));
    },
    [],
  );

  const handleShareReferral = useCallback(async () => {
    const payload = buildReferralSharePayload(currentUser?.name);
    handleTrackChoice({ kind: 'share_referral', topicLabel: 'Shared Grow-Life Invite' });
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: payload.title,
          text: payload.text,
          url: payload.url,
        });
        showToast(`Shared Grow-Life invite (${payload.inviteCode})`);
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(payload.text);
        showToast(`Invite message & code ${payload.inviteCode} copied — paste to share!`);
        return;
      }
    } catch {
      // Fallback if user cancels native share sheet
    }
    showToast(`Invite code ready: ${payload.inviteCode}`);
  }, [currentUser?.name, handleTrackChoice, showToast]);

  const handleShareReel = useCallback(
    async (reel: ReviewReelItem) => {
      try {
        const shareRes = await fetch(`/api/reels/${encodeURIComponent(reel.id)}/share`, {
          method: 'POST',
        });
        if (shareRes.ok) {
          const shareData = await shareRes.json().catch(() => ({}));
          if (shareData.reel) {
            setReviewReels((prev) =>
              prev.map((r) => (r.id === reel.id ? shareData.reel : r)),
            );
          }
        }
      } catch {
        // Continue to share sheet/clipboard fallback
      }
      handleTrackChoice({
        kind: 'share_referral',
        staffId: reel.staffId,
        topicLabel: `Shared ${reel.staffName}`,
      });
      const text = `"${reel.title}"${reel.recoveryOutcome ? ` (${reel.recoveryOutcome})` : ''} — ${reel.staffName} (${reel.serviceName}) on Grow-Life Doorstep Care: ${typeof window !== 'undefined' ? window.location.origin : ''}`;
      try {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: reel.title, text });
          showToast('Review story shared!');
          return;
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(text);
          showToast('Story link copied to share with friends & family!');
          return;
        }
      } catch {
        // User dismissed share dialog
      }
      showToast('Share count updated!');
    },
    [handleTrackChoice, showToast],
  );

  const chimeForNotification = useCallback(
    (notif: AppNotification) => {
      if (chimedNotifIdsRef.current.has(notif.id)) return;
      chimedNotifIdsRef.current.add(notif.id);
      playAlertSoundForNotification(notif.category, notif.title, alertSoundMode, soundProfile);
    },
    [alertSoundMode, soundProfile],
  );

  const openAuthModal = useCallback(
    (
      portal: 'patient' | 'staff' | 'ambulance' = 'patient',
      initialMethod: 'otp' | 'biometric' | 'qr' = 'otp',
    ) => {
      const activeRole = currentUserRef.current?.role;
      const resolvedPortal =
        activeRole === 'staff' || activeRole === 'admin'
          ? 'staff'
          : activeRole === 'patient'
            ? 'patient'
            : portal;
      setAuthPortal(resolvedPortal);
      setAuthInitialMethod(initialMethod);
      setAuthModalOpen(true);
    },
    [],
  );

  const handleOpenBiometricSettings = useCallback(async () => {
    const user = currentUserRef.current;
    const token = authTokenRef.current;
    if (!user || !token) {
      openAuthModal('patient', 'biometric');
      return;
    }
    const alreadyEnrolled = loadEnrolledBiometricProfiles().some((p) => p.userId === user.id);
    if (!alreadyEnrolled) {
      const availability = await checkBiometricAvailability();
      if (availability.isNative && availability.isAvailable) {
        try {
          await enrollBiometricSignIn({ authToken: token, user });
          setBiometricVersion((v) => v + 1);
          showToast(`Fingerprint sign-in enabled for ${user.name}`);
          return;
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Unable to enable fingerprint sign-in.',
          );
          return;
        }
      }
    }
    openAuthModal(user.role === 'patient' ? 'patient' : 'staff', 'biometric');
  }, [openAuthModal, showToast]);

  const {
    refreshReelsAndStaff,
    refreshSocialPosts,
    refreshCommunityProfiles,
    refreshAuthenticatedData,
    handleJoinChatRoom,
  } = useRealtimeCareSync({
    authToken,
    authTokenRef,
    currentUserRef,
    activeTabRef,
    alertSoundModeRef,
    soundProfileRef,
    staffListRef,
    visitsRef,
    bgPushDeviceCountRef,
    mapsApiKey,
    setMapsApiKey,
    setMapsQuotaExceeded,
    setServices,
    setFacilitiesCatalog,
    setDetailedFacilities,
    setPortalConfig,
    setStaffList,
    setHumanAgents,
    setSupportedLanguages,
    setReviewReels,
    setSocialPosts,
    setCommunityProfiles,
    setCurrentUser,
    setVisits,
    setRecords,
    setAuditLogs,
    setNotifications,
    setWalletTransactions,
    setSettlementSummary,
    setDailyPerformance,
    setDailySettlementBatch,
    setVideoSessions,
    setSupportTickets,
    setMedications,
    setMedicationLogs,
    setWellnessGoals,
    setFamilySponsorships,
    setWsConnected,
    setIncomingChatMessages,
    setSmartNotification,
    setPushPermission,
    setBgPushDeviceCount,
    setActiveTab,
    setSelectedTrackStaffId,
    setIsCatalogLoading,
    setIsReelsLoading,
    setIsAuthSyncing,
    markDataSynced,
    chimeForNotification,
    openBookedServiceChat,
  });

  const actions = useCareActions({
    authToken,
    staffList,
    visits,
    pushPermission,
    bgPushSupported,
    bgPushDeviceCount,
    paymentOrder,
    pendingBooking,
    refreshAuthenticatedData,
    openAuthModal,
    showToast,
    chimeForNotification,
    setPushPermission,
    setBgPushDeviceCount,
    setPaymentOrder,
    setPendingBooking,
    setBookingModalOpen,
    setPreVisitVitalsVisit,
    setDailySettlementBatch,
    setCurrentUser,
    setNotifications,
    setStaffList,
    setVisits,
    setActiveFamilyProfileId,
    setFamilySponsorships,
    setCommunityProfiles,
  });

  const handleAuthenticated = async (token: string, user: UserProfile) => {
    authTokenRef.current = token;
    currentUserRef.current = user;
    setAuthToken(token);
    setCurrentUser(user);
    await refreshAuthenticatedData(token);
    if (authTokenRef.current !== token) return;
    if (user.role === 'admin') {
      setActiveTab('admin');
    } else if (user.role === 'staff') {
      setActiveTab('verify');
    } else if (
      user.role === 'patient' &&
      (activeTabRef.current === 'verify' || activeTabRef.current === 'admin')
    ) {
      setActiveTab('overview');
    }
    showToast(`Welcome, ${user.name}`);
  };

  const handleLogout = useCallback(() => {
    const previousAuthToken = authTokenRef.current;
    if (previousAuthToken && isNativeAndroidRuntime()) {
      void unregisterBackgroundPush(previousAuthToken).catch(() => {});
    }
    authTokenRef.current = null;
    currentUserRef.current = null;
    clearPersonalOfflineCareCache();
    setCustomEmergencyContacts([]);
    setCachedEmergencyContacts(loadOfflineCareSnapshot().emergencyContacts);
    setOfflineUpdatedAt(null);
    setAuthToken(null);
    setCurrentUser(null);
    setActiveTab('overview');
    setVisits([]);
    setWalletTransactions([]);
    setSettlementSummary(null);
    setDailyPerformance([]);
    setDailySettlementBatch(null);
    setVideoSessions([]);
    setRecords([]);
    setAuditLogs([]);
    setNotifications([]);
    setMedications([]);
    setMedicationLogs([]);
    setWellnessGoals([]);
    setFamilySponsorships([]);
    setSupportTickets([]);
    setIncomingChatMessages([]);
    setBgPushDeviceCount(0);
    setPreVisitVitalsVisit(null);
    void clinicianBackgroundGps.stopTracking();
    void refreshCommunityProfiles();
    showToast('Signed out');
  }, [refreshCommunityProfiles, setActiveTab, showToast]);

  const handleToggleFacility = (facilityId: string) => {
    setSelectedFacilityIds((prev) =>
      prev.includes(facilityId) ? prev.filter((id) => id !== facilityId) : [...prev, facilityId],
    );
  };

  const handleBookService = (
    serviceId: ServiceCategoryId,
    staffId?: string,
    facilityIds?: string[],
    procedureId?: string,
    nursingPlan?: NursingCareDuration,
  ) => {
    setBookingServiceId(serviceId);
    setBookingStaffId(staffId);
    setBookingFacilityIds(facilityIds ?? selectedFacilityIds);
    setBookingProcedureId(procedureId);
    setBookingNursingPlan(nursingPlan);
    setBookingAddress(undefined);
    setBookingFamilyMemberId(undefined);
    setBookingSourceClinicianName(undefined);
    setBookingExpressRebook(false);
    if (!currentUser || !authToken) {
      openAuthModal('patient');
      return;
    }
    setBookingModalOpen(true);
  };

  const handleBookAgainVisit = (visit: VisitRecord) => {
    setBookingServiceId(visit.serviceId);
    setBookingStaffId(visit.staffId);
    setBookingFacilityIds([]);
    setBookingProcedureId(undefined);
    setBookingNursingPlan(visit.nursingCarePlan);
    setBookingAddress(visit.address || currentUser?.address);
    setBookingFamilyMemberId(visit.familyMemberId || 'self');
    setBookingSourceClinicianName(visit.staffName);
    setBookingExpressRebook(true);
    if (!currentUser || !authToken) {
      openAuthModal('patient');
      return;
    }
    setBookingModalOpen(true);
  };

  const handleSnoozeAlert = (notif: AppNotification) => {
    showToast(`Snoozed "${notif.title}" for 15 minutes`);
    const timer = setTimeout(() => {
      playAlertSoundForNotification(notif.category, notif.title, alertSoundMode, soundProfile);
      showToast(`Snooze Reminder: ${notif.title}`);
    }, 15 * 60 * 1000);
    snoozeTimersRef.current.push(timer);
  };

  const handleNavigateFromAlert = (notif: AppNotification) => {
    setNotificationsOpen(false);
    if (!notif.read && authToken) {
      void actions.handleMarkOneNotificationRead(notif.id);
    }
    const nonce = Date.now();
    const isStaffOrAdmin =
      currentUser?.role === 'staff' || currentUser?.role === 'admin';
    const textBlob = `${notif.title} ${notif.body}`.toLowerCase();

    if (notif.category === 'chat' || notif.roomId) {
      openBookedServiceChat({
        roomId: notif.roomId,
        staffId: notif.staffId,
        visitId: notif.visitId,
      });
      return;
    }

    if (isStaffOrAdmin) {
      if (notif.category === 'support' || notif.category === 'refund') {
        setActiveTab('support');
      } else {
        const subTab: 'monitor' | 'navigation' | 'fleet' | 'credentials' =
          notif.category === 'tracking'
            ? 'navigation'
            : notif.category === 'verification'
              ? 'credentials'
              : 'monitor';
        setFocusedStaffVisitRequest({
          visitId: notif.visitId ?? null,
          subTab,
          nonce,
        });
        setActiveTab('verify');
      }
      return;
    }

    if (notif.category === 'medication') {
      setVaultSectionRequest({ section: 'medications', nonce });
      setActiveTab('medications');
      return;
    }

    if (/goal|milestone|wellness|step|hydration|habit/.test(textBlob)) {
      setVaultSectionRequest({ section: 'goals', nonce });
      setActiveTab('vault');
      return;
    }

    if (notif.category === 'tracking') {
      if (notif.staffId) setSelectedTrackStaffId(notif.staffId);
      setActiveTab('track');
      return;
    }

    if (notif.category === 'support' || notif.category === 'refund') {
      setActiveTab('support');
      return;
    }

    if (notif.category === 'payment') {
      if (notif.visitId) {
        setFocusedOverviewRequest({ mode: 'visits', visitId: notif.visitId, nonce });
      } else {
        setFocusedOverviewRequest({ mode: 'wallet', nonce });
      }
      setActiveTab('overview');
      return;
    }

    if (notif.category === 'reminder' || notif.category === 'verification') {
      if (notif.visitId || /visit|appointment|consent|doctor|nurse|booking|check-in/.test(textBlob)) {
        setFocusedOverviewRequest({
          mode: 'visits',
          visitId: notif.visitId ?? null,
          nonce,
        });
        setActiveTab('overview');
      } else if (notif.category === 'verification') {
        setVaultSectionRequest({ section: 'records', nonce });
        setActiveTab('vault');
      } else {
        if (notif.staffId) setSelectedTrackStaffId(notif.staffId);
        setActiveTab('track');
      }
      return;
    }

    setFocusedOverviewRequest({
      mode: notif.visitId ? 'visits' : 'care',
      visitId: notif.visitId ?? null,
      nonce,
    });
    setActiveTab('overview');
  };

  const handleNavigateFromSmartToast = (item: SmartNotificationPayload) => {
    setSmartNotification(null);
    const nonce = Date.now();
    const isStaffOrAdmin =
      currentUser?.role === 'staff' || currentUser?.role === 'admin';
    if (item.category === 'chat' || item.roomId) {
      openBookedServiceChat({
        roomId: item.roomId,
        staffId: item.staffId,
        patientId: item.patientId,
        visitId: item.visitId,
      });
      return;
    }
    if (isStaffOrAdmin) {
      if (item.category === 'support' || item.category === 'refund') {
        setActiveTab('support');
      } else {
        setFocusedStaffVisitRequest({
          visitId: item.visitId ?? null,
          subTab: item.category === 'tracking' ? 'navigation' : 'monitor',
          nonce,
        });
        setActiveTab('verify');
      }
      return;
    }
    if (item.category === 'medication') {
      setVaultSectionRequest({ section: 'medications', nonce });
      setActiveTab('medications');
    } else if (item.category === 'tracking') {
      if (item.staffId) setSelectedTrackStaffId(item.staffId);
      setActiveTab('track');
    } else if (item.category === 'support' || item.category === 'refund') {
      setActiveTab('support');
    } else {
      setFocusedOverviewRequest({
        mode: item.visitId ? 'visits' : item.category === 'payment' ? 'wallet' : 'care',
        visitId: item.visitId ?? null,
        nonce,
      });
      setActiveTab('overview');
    }
  };

  const handleCycleSoundMode = useCallback(() => {
    const next: AlertSoundMode =
      alertSoundMode === 'all'
        ? 'urgent_only'
        : alertSoundMode === 'urgent_only'
          ? 'muted'
          : 'all';
    setAlertSoundMode(next);
    if (next !== 'muted') {
      playAlertSound(next === 'urgent_only' ? 'urgent' : 'default', next, {
        force: true,
        profile: soundProfile,
      });
    }
    showToast(
      next === 'all'
        ? 'Notification chimes: All updates'
        : next === 'urgent_only'
          ? 'Notification chimes: Priority & schedule updates only'
          : 'Notification chimes muted',
    );
  }, [alertSoundMode, showToast, soundProfile]);

  const unreadCount = useMemo(
    () => notifications.reduce((count, n) => count + (n.read ? 0 : 1), 0),
    [notifications],
  );
  const activeEnRouteVisitsCount = useMemo(
    () =>
      visits.filter(
        (v) => v.status === 'en_route' || v.status === 'in_progress',
      ).length,
    [visits],
  );
  const pendingMedsCount = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const activePlans = medications.filter((m) => m.active);
    if (activePlans.length === 0) return 0;
    const loggedIdsToday = new Set(
      medicationLogs
        .filter((l) => l.status === 'taken' && l.takenAt.slice(0, 10) === todayKey)
        .map((l) => l.medicationId),
    );
    return activePlans.filter((m) => !loggedIdsToday.has(m.id)).length;
  }, [medications, medicationLogs]);

  const handleChangeVoiceGuide = useCallback((enabled: boolean) => {
    setVoicePrefs((prev) => {
      const next: VoiceAssistantPreferences = { ...prev, voiceGuideEnabled: enabled };
      saveVoiceAssistantPreferences(next);
      return next;
    });
  }, []);

  const handleChangeVoiceSpeed = useCallback((speed: VoiceSpeedMode) => {
    setVoicePrefs((prev) => {
      const next: VoiceAssistantPreferences = { ...prev, voiceSpeed: speed };
      saveVoiceAssistantPreferences(next);
      return next;
    });
  }, []);

  const autoReadContextRef = useRef({
    appLanguage,
    userName: currentUser?.name,
    visits,
    pendingMedsCount,
    medications,
    helplinePhone: humanAgents[0]?.phone || '+91-80-4568-9101',
    voiceModalOpen,
    voiceSpeed: voicePrefs.voiceSpeed,
  });
  autoReadContextRef.current = {
    appLanguage,
    userName: currentUser?.name,
    visits,
    pendingMedsCount,
    medications,
    helplinePhone: humanAgents[0]?.phone || '+91-80-4568-9101',
    voiceModalOpen,
    voiceSpeed: voicePrefs.voiceSpeed,
  };

  const prevAutoReadTabRef = useRef<AppTab>(activeTab);
  useEffect(() => {
    if (prevAutoReadTabRef.current === activeTab) return;
    prevAutoReadTabRef.current = activeTab;
    const snap = autoReadContextRef.current;
    if (!voicePrefs.voiceGuideEnabled || snap.voiceModalOpen) return;
    const summary = buildScreenSummarySpeech({
      activeTab,
      language: snap.appLanguage,
      userName: snap.userName,
      activeVisit:
        snap.visits.find(
          (v) => v.status === 'en_route' || v.status === 'in_progress' || v.status === 'scheduled',
        ) || null,
      pendingMedsCount: snap.pendingMedsCount,
      medications: snap.medications,
      helplinePhone: snap.helplinePhone,
    });
    speakTextInLanguage(summary, snap.appLanguage, {
      rate: resolveVoiceSpeechRate(snap.voiceSpeed, snap.appLanguage),
    });
  }, [activeTab, voicePrefs.voiceGuideEnabled]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const handleManualSync = useCallback(async () => {
    if (isManualSyncing) return;
    setIsManualSyncing(true);
    try {
      await Promise.all([
        refreshReelsAndStaff(),
        refreshSocialPosts(),
        refreshCommunityProfiles(),
        authToken ? refreshAuthenticatedData(authToken) : Promise.resolve(),
      ]);
      markDataSynced();
      showToast('Care data synced');
    } catch {
      showToast('Showing saved care data offline');
    } finally {
      setIsManualSyncing(false);
    }
  }, [
    isManualSyncing,
    refreshReelsAndStaff,
    refreshSocialPosts,
    refreshCommunityProfiles,
    authToken,
    refreshAuthenticatedData,
    markDataSynced,
    showToast,
  ]);

  const handlePullRefresh = useCallback(async () => {
    if (activeTabRef.current === 'reels') {
      try {
        await Promise.all([refreshReelsAndStaff(), refreshSocialPosts()]);
        markDataSynced();
        showToast('Reels refreshed');
      } catch {
        showToast('Showing saved reels offline');
      }
      return;
    }
    await handleManualSync();
  }, [activeTabRef, handleManualSync, markDataSynced, refreshReelsAndStaff, refreshSocialPosts, showToast]);

  const isAdminSignedIn = useMemo(
    () => canAccessAdminConsole(currentUser),
    [currentUser],
  );
  const isClinicianSignedIn = Boolean(
    currentUser && (currentUser.role === 'staff' || currentUser.role === 'admin'),
  );
  const canShowDoctorStaffUi = isClinicianSignedIn;
  const canShowPatientUi = true;

  const allNavItems = useMemo(() => buildAppNavItems(t), [t]);
  const navItems = useMemo(
    () =>
      filterNavItemsForRole({
        allNavItems,
        isAdminSignedIn,
        seniorMode,
        canShowDoctorStaffUi,
      }),
    [allNavItems, isAdminSignedIn, seniorMode, canShowDoctorStaffUi],
  );
  const activeNavMeta = navItems.find((item) => item.id === activeTab) || navItems[0];
  const biometricEnrolledForCurrentUser = useMemo(() => {
    void biometricVersion;
    if (!currentUser) return false;
    return loadEnrolledBiometricProfiles().some((p) => p.userId === currentUser.id);
  }, [biometricVersion, currentUser]);

  const selectDrawerTab = (tab: AppTab) => {
    if (tab === 'medications') {
      setVaultSectionRequest({ section: 'medications', nonce: Date.now() });
    } else if (tab === 'vault') {
      setVaultSectionRequest({ section: 'records', nonce: Date.now() });
    }
    setActiveTab(tab);
    setDrawerOpen(false);
  };

  const handleOpenDrawer = useCallback(() => setDrawerOpen(true), [setDrawerOpen]);
  const handleOpenDpCaptureModal = useCallback(() => setDpModalOpen(true), []);
  const handleOpenIdQrModal = useCallback(() => setIdQrModalOpen(true), []);
  const handleOpenNotificationsDrawer = useCallback(() => setNotificationsOpen(true), []);
  const handleOpenVoiceModal = useCallback(() => setVoiceModalOpen(true), []);
  const handleOpenWelcomeTour = useCallback(() => setWelcomeTourOpen(true), []);
  const handleCloseWelcomeTour = useCallback(() => {
    markWelcomeTourSeen();
    setWelcomeTourOpen(false);
  }, []);
  const handleOpenBiometricModal = useCallback(() => {
    void handleOpenBiometricSettings();
  }, [handleOpenBiometricSettings]);
  const handleBookDoctorVisitQuick = useCallback(() => {
    setBookingServiceId('doctor-visit');
    setBookingStaffId(undefined);
    setBookingFacilityIds(selectedFacilityIds);
    setBookingProcedureId(undefined);
    setBookingNursingPlan(undefined);
    setBookingAddress(undefined);
    setBookingFamilyMemberId(undefined);
    setBookingSourceClinicianName(undefined);
    setBookingExpressRebook(false);
    if (!currentUserRef.current || !authTokenRef.current) {
      openAuthModal('patient');
      return;
    }
    setBookingModalOpen(true);
  }, [openAuthModal, selectedFacilityIds]);
  bookShortcutRef.current = handleBookDoctorVisitQuick;

  const didHandleShortcutActionRef = useRef(false);
  useEffect(() => {
    if (didHandleShortcutActionRef.current || typeof window === 'undefined') return;
    didHandleShortcutActionRef.current = true;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('action') === 'book') {
        url.searchParams.delete('action');
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
        bookShortcutRef.current();
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, []);
  const handleActivateCarePassRef = useRef(actions.handleActivateCarePass);
  handleActivateCarePassRef.current = actions.handleActivateCarePass;
  const handleActivateCarePassStable = useCallback(() => {
    void handleActivateCarePassRef.current(currentUserRef.current);
  }, []);
  const handleManualSyncStable = useCallback(() => {
    void handleManualSync();
  }, [handleManualSync]);
  const handleSelectPortalFooter = useCallback(() => setActiveTab('verify'), [setActiveTab]);
  const handleSelectPolicySectionFooter = useCallback(
    (section: 'privacy' | 'grievance' | 'charter' | 'deletion') => {
      setPolicyInitialSection(section);
      setActiveTab('policies');
    },
    [setActiveTab, setPolicyInitialSection],
  );
  const handleOpenChatFromBottom = useCallback(() => {
    if (activeTabRef.current !== 'chat') {
      setChatReturnTab(activeTabRef.current);
    }
    setActiveTab('chat');
  }, [activeTabRef, setActiveTab]);
  const handleOpenMedicationsFromBottom = useCallback(() => {
    setVaultSectionRequest({ section: 'medications', nonce: Date.now() });
    setActiveTab('medications');
  }, [setActiveTab]);

  return (
    <LanguageProvider
      currentUser={currentUser}
      authToken={authToken}
      onUserUpdated={setCurrentUser}
      onLanguageChange={setAppLanguage}
      onLanguageSwitched={handleLanguageSwitched}
      onSeniorModeChange={setSeniorMode}
    >
      <MotionConfig reducedMotion="user">
        <div className="relative min-h-screen overflow-x-clip bg-transparent text-slate-900 dark:text-slate-100 pb-24">
          {mapsQuotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}

          {drawerOpen && (
            <Suspense fallback={null}>
              <AppDrawer
                open={drawerOpen}
                theme={theme}
                activeTab={activeTab}
                currentUser={currentUser}
                navItems={navItems}
                biometricEnrolled={biometricEnrolledForCurrentUser}
                voiceGuideEnabled={voicePrefs.voiceGuideEnabled}
                onClose={() => setDrawerOpen(false)}
                onToggleTheme={toggleTheme}
                onOpenIdQr={() => setIdQrModalOpen(true)}
                onOpenDpCapture={() => setDpModalOpen(true)}
                onOpenBiometricSettings={() => void handleOpenBiometricSettings()}
                onOpenVoiceAssistant={() => setVoiceModalOpen(true)}
                onOpenWelcomeTour={handleOpenWelcomeTour}
                onOpenAuth={openAuthModal}
                onSelectTab={selectDrawerTab}
                onLogout={handleLogout}
              />
            </Suspense>
          )}

          <AppTopBar
            theme={theme}
            activeTab={activeTab}
            activeNavMeta={activeNavMeta}
            currentUser={currentUser}
            isAdminSignedIn={isAdminSignedIn}
            canShowDoctorStaffUi={canShowDoctorStaffUi}
            seniorMode={seniorMode}
            unreadCount={unreadCount}
            alertSoundMode={alertSoundMode}
            onOpenDrawer={handleOpenDrawer}
            onSelectTab={setActiveTab}
            onOpenAuth={openAuthModal}
            onBookCare={handleBookDoctorVisitQuick}
            onOpenDpCapture={handleOpenDpCaptureModal}
            onOpenIdQr={handleOpenIdQrModal}
            onToggleTheme={toggleTheme}
            onCycleSoundMode={handleCycleSoundMode}
            onOpenNotifications={handleOpenNotificationsDrawer}
            onLogout={handleLogout}
            onActivateCarePass={handleActivateCarePassStable}
            onManualSync={handleManualSyncStable}
            isSyncing={isManualSyncing || isAuthSyncing}
          />

          <PullToRefresh
            enabled={activeTab === 'overview' || activeTab === 'reels'}
            isRefreshing={isManualSyncing || isAuthSyncing}
            refreshingLabel={activeTab === 'reels' ? 'Refreshing reels…' : 'Syncing care data…'}
            onRefresh={handlePullRefresh}
          >
          <main className="relative z-10 mx-auto max-w-7xl px-3.5 sm:px-6 pt-4 pb-8 space-y-5 overflow-x-clip">
            <AppControlStrip
              theme={theme}
              activeTab={activeTab}
              currentUser={currentUser}
              canShowDoctorStaffUi={canShowDoctorStaffUi}
              unreadCount={unreadCount}
              alertSoundMode={alertSoundMode}
              biometricEnrolled={biometricEnrolledForCurrentUser}
              voiceGuideEnabled={voicePrefs.voiceGuideEnabled}
              onSelectTab={setActiveTab}
              onOpenAuth={openAuthModal}
              onOpenDpCapture={handleOpenDpCaptureModal}
              onOpenIdQr={handleOpenIdQrModal}
              onOpenBiometricSettings={handleOpenBiometricModal}
              onOpenVoiceAssistant={handleOpenVoiceModal}
              onOpenWelcomeTour={handleOpenWelcomeTour}
              onToggleTheme={toggleTheme}
              onCycleSoundMode={handleCycleSoundMode}
              onOpenNotifications={handleOpenNotificationsDrawer}
              onLogout={handleLogout}
              onActivateCarePass={handleActivateCarePassStable}
            />

            {portalConfig?.announcement.enabled &&
              activeTab !== 'admin' &&
              (portalConfig.announcement.targetPortals === 'all' ||
                (portalConfig.announcement.targetPortals === 'staff' && activeTab === 'verify') ||
                (portalConfig.announcement.targetPortals === 'patient' &&
                  activeTab !== 'verify')) && (() => {
                const ann = portalConfig.announcement;
                const toneClasses: Record<typeof ann.tone, string> = {
                  emerald:
                    'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-100',
                  sky:
                    'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-700/70 dark:bg-sky-950/50 dark:text-sky-100',
                  amber:
                    'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100',
                  rose:
                    'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-100',
                };
                return (
                  <div
                    data-testid="live-portal-announcement"
                    className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs ${toneClasses[ann.tone]}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                        {ann.badge}
                      </div>
                      <div className="text-sm font-bold leading-snug">{ann.title}</div>
                      <p className="text-xs opacity-90">{ann.message}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {ann.ctaLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            if (ann.ctaTab) setActiveTab(ann.ctaTab as AppTab);
                          }}
                          className="rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3.5 py-2 text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                        >
                          {ann.ctaLabel}
                        </button>
                      )}
                      {currentUser?.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('admin')}
                          className="rounded-xl border border-current/25 px-3 py-2 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

            <AppTabWorkspace
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              canShowPatientUi={canShowPatientUi}
              canShowDoctorStaffUi={canShowDoctorStaffUi}
              isAdminSignedIn={isAdminSignedIn}
              navItems={navItems}
              currentUser={currentUser}
              setCurrentUser={setCurrentUser}
              authToken={authToken}
              mapsApiKey={mapsApiKey}
              mapsQuotaExceeded={mapsQuotaExceeded}
              services={services}
              facilitiesCatalog={facilitiesCatalog}
              detailedFacilities={detailedFacilities}
              selectedFacilityIds={selectedFacilityIds}
              staffList={staffList}
              visits={visits}
              walletTransactions={walletTransactions}
              settlementSummary={settlementSummary}
              dailyPerformance={dailyPerformance}
              dailySettlementBatch={dailySettlementBatch}
              reviewReels={reviewReels}
              socialPosts={socialPosts}
              communityProfiles={communityProfiles}
              videoSessions={videoSessions}
              records={records}
              setRecords={setRecords}
              auditLogs={auditLogs}
              medications={medications}
              setMedications={setMedications}
              medicationLogs={medicationLogs}
              setMedicationLogs={setMedicationLogs}
              wellnessGoals={wellnessGoals}
              emergencyContacts={emergencyContacts}
              familySponsorships={familySponsorships}
              supportTickets={supportTickets}
              humanAgents={humanAgents}
              supportedLanguages={supportedLanguages}
              wsConnected={wsConnected}
              isCatalogLoading={isCatalogLoading}
              isReelsLoading={isReelsLoading}
              isAuthSyncing={isAuthSyncing}
              offlineUpdatedAt={offlineUpdatedAt}
              lastSyncedAt={lastSyncedAt}
              incomingChatMessages={incomingChatMessages}
              selectedChatStaffId={selectedChatStaffId}
              setSelectedChatStaffId={setSelectedChatStaffId}
              selectedChatPatientId={selectedChatPatientId}
              setSelectedChatPatientId={setSelectedChatPatientId}
              selectedChatVisitId={selectedChatVisitId}
              setSelectedChatVisitId={setSelectedChatVisitId}
              chatReturnTab={chatReturnTab}
              selectedTrackStaffId={selectedTrackStaffId}
              setSelectedTrackStaffId={setSelectedTrackStaffId}
              selectedVideoStaffId={selectedVideoStaffId}
              setSelectedVideoStaffId={setSelectedVideoStaffId}
              activeFamilyProfileId={activeFamilyProfileId}
              setActiveFamilyProfileId={setActiveFamilyProfileId}
              storyPrefillVisit={storyPrefillVisit}
              setStoryPrefillVisit={setStoryPrefillVisit}
              focusedOverviewRequest={focusedOverviewRequest}
              vaultSectionRequest={vaultSectionRequest}
              setVaultSectionRequest={setVaultSectionRequest}
              focusedStaffVisitRequest={focusedStaffVisitRequest}
              setFocusedStaffVisitRequest={setFocusedStaffVisitRequest}
              policyInitialSection={policyInitialSection}
              setPolicyInitialSection={setPolicyInitialSection}
              choiceProfile={choiceProfile}
              pushPermission={pushPermission}
              bgPushSupported={bgPushSupported}
              bgPushDeviceCount={bgPushDeviceCount}
              actions={actions}
              onTrackChoice={handleTrackChoice}
              onShareReferral={handleShareReferral}
              onOpenGrowthHub={(tab) => {
                setGrowthHubTab(tab);
                setGrowthHubOpen(true);
              }}
              onShareReel={handleShareReel}
              onBookService={handleBookService}
              onBookAgainVisit={handleBookAgainVisit}
              onToggleFacility={handleToggleFacility}
              onAddEmergencyContact={handleAddEmergencyContact}
              onRemoveEmergencyContact={handleRemoveEmergencyContact}
              onOpenDpCapture={() => setDpModalOpen(true)}
              onOpenIdQr={() => setIdQrModalOpen(true)}
              onOpenAuth={openAuthModal}
              onAuthenticated={handleAuthenticated}
              onLogout={handleLogout}
              onOpenBookedServiceChat={openBookedServiceChat}
              onJoinChatRoom={handleJoinChatRoom}
              onRefreshReelsAndStaff={refreshReelsAndStaff}
              onRefreshSocialPosts={refreshSocialPosts}
              onRefreshCommunityProfiles={refreshCommunityProfiles}
              onRefreshAuthenticatedData={refreshAuthenticatedData}
              onSetActiveEtaShareToken={setActiveEtaShareToken}
              onOpenPreVisitVitals={setPreVisitVitalsVisit}
              showToast={showToast}
            />
          </main>
          </PullToRefresh>

          <AppFooter
            canShowDoctorStaffUi={canShowDoctorStaffUi}
            onSelectPortal={handleSelectPortalFooter}
            onSelectPolicySection={handleSelectPolicySectionFooter}
          />

          <AppBottomNav
            activeTab={activeTab}
            isAdminSignedIn={isAdminSignedIn}
            canShowDoctorStaffUi={canShowDoctorStaffUi}
            activeEnRouteVisitsCount={activeEnRouteVisitsCount}
            pendingMedsCount={pendingMedsCount}
            unreadAlertsCount={unreadCount}
            onSelectTab={setActiveTab}
            onOpenChatFromBottom={handleOpenChatFromBottom}
            onOpenMedicationsFromBottom={handleOpenMedicationsFromBottom}
          />

          <AppModalLayer
            currentUser={currentUser}
            setCurrentUser={setCurrentUser}
            authToken={authToken}
            isClinicianSignedIn={isClinicianSignedIn}
            canShowPatientUi={canShowPatientUi}
            services={services}
            facilitiesCatalog={facilitiesCatalog}
            detailedFacilities={detailedFacilities}
            staffList={staffList}
            setStaffList={setStaffList}
            visits={visits}
            medicationLogs={medicationLogs}
            humanAgents={humanAgents}
            emergencyContacts={emergencyContacts}
            notifications={notifications}
            setNotifications={setNotifications}
            pushPermission={pushPermission}
            bgPushSupported={bgPushSupported}
            bgPushDeviceCount={bgPushDeviceCount}
            alertSoundMode={alertSoundMode}
            setAlertSoundMode={setAlertSoundMode}
            soundProfile={soundProfile}
            setSoundProfile={setSoundProfile}
            authModalOpen={authModalOpen}
            setAuthModalOpen={setAuthModalOpen}
            authPortal={authPortal}
            authInitialMethod={authInitialMethod}
            onBiometricChanged={() => setBiometricVersion((v) => v + 1)}
            dpModalOpen={dpModalOpen}
            setDpModalOpen={setDpModalOpen}
            idQrModalOpen={idQrModalOpen}
            setIdQrModalOpen={setIdQrModalOpen}
            notificationsOpen={notificationsOpen}
            setNotificationsOpen={setNotificationsOpen}
            voiceModalOpen={voiceModalOpen}
            setVoiceModalOpen={setVoiceModalOpen}
            voiceGuideEnabled={voicePrefs.voiceGuideEnabled}
            voiceSpeed={voicePrefs.voiceSpeed}
            onChangeVoiceGuide={handleChangeVoiceGuide}
            onChangeVoiceSpeed={handleChangeVoiceSpeed}
            activeTab={activeTab}
            medications={medications}
            pendingMedsCount={pendingMedsCount}
            bookingModalOpen={bookingModalOpen}
            setBookingModalOpen={setBookingModalOpen}
            bookingServiceId={bookingServiceId}
            bookingStaffId={bookingStaffId}
            bookingProcedureId={bookingProcedureId}
            bookingNursingPlan={bookingNursingPlan}
            bookingFacilityIds={bookingFacilityIds}
            bookingAddress={bookingAddress}
            bookingFamilyMemberId={bookingFamilyMemberId}
            bookingExpressRebook={bookingExpressRebook}
            bookingSourceClinicianName={bookingSourceClinicianName}
            activeFamilyProfileId={activeFamilyProfileId}
            paymentOrder={paymentOrder}
            setPaymentOrder={setPaymentOrder}
            setPendingBooking={setPendingBooking}
            preVisitVitalsVisit={preVisitVitalsVisit}
            setPreVisitVitalsVisit={setPreVisitVitalsVisit}
            activeEtaShareToken={activeEtaShareToken}
            setActiveEtaShareToken={setActiveEtaShareToken}
            offlineUpdatedAt={offlineUpdatedAt}
            lastSyncedAt={lastSyncedAt}
            smartNotification={smartNotification}
            setSmartNotification={setSmartNotification}
            toastMessage={toastMessage}
            setToastMessage={setToastMessage}
            actions={actions}
            onSelectTab={setActiveTab}
            onAuthenticated={handleAuthenticated}
            onBookService={(serviceId) => handleBookService(serviceId)}
            onOpenAuth={openAuthModal}
            onSnoozeAlert={handleSnoozeAlert}
            onNavigateFromAlert={handleNavigateFromAlert}
            onNavigateFromSmartToast={handleNavigateFromSmartToast}
            onOpenBookedServiceChat={openBookedServiceChat}
            onSendQuickChatReply={sendQuickChatReply}
            showToast={showToast}
          />
          {growthHubOpen && (
            <Suspense fallback={null}>
              <GrowthHubModal
                open={growthHubOpen}
                initialTab={growthHubTab}
                initialRefCode={pendingReferralCode}
                currentUser={currentUser}
                authToken={authToken}
                onClose={() => {
                  setGrowthHubOpen(false);
                  if (pendingReferralCode) {
                    setPendingReferralCode(null);
                  }
                }}
                onOpenAuth={() => {
                  setGrowthHubOpen(false);
                  openAuthModal('patient');
                }}
                onBookService={(serviceId) => handleBookService(serviceId)}
                onOpenVideoConsult={(staffId) => {
                  if (staffId) setSelectedVideoStaffId(staffId);
                  setActiveTab('video');
                }}
                onWalletChanged={(newBalanceInr) => {
                  if (typeof newBalanceInr === 'number') {
                    setCurrentUser((prev) =>
                      prev ? { ...prev, walletBalanceInr: newBalanceInr } : prev,
                    );
                  }
                  if (authToken) {
                    void refreshAuthenticatedData(authToken);
                  }
                }}
                onNotify={(msg) => showToast(msg)}
              />
            </Suspense>
          )}
          {currentUser?.role === 'admin' && (
            <AdminPortalQuickBar activeTab={activeTab} onSelectTab={setActiveTab} />
          )}
          <WelcomeTourModal open={welcomeTourOpen} onComplete={handleCloseWelcomeTour} />
        </div>
      </MotionConfig>
    </LanguageProvider>
  );
}
