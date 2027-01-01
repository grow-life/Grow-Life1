import { useCallback, useEffect, useRef } from 'react';
import {
  playAlertSoundForNotification,
  type AlertSoundMode,
  type AlertSoundProfile,
} from '../utils/alertSoundEngine.ts';
import type { HumanSupportAgent } from '../components/SupportFulfillmentSection.tsx';
import type { SmartNotificationPayload } from '../components/SmartNotificationToast.tsx';
import {
  getBackgroundPushStatus,
  registerBackgroundPush,
  syncNativeFcmTokenWithServer,
} from '../utils/webPushClient.ts';
import {
  registerAndroidAppStateHandler,
  registerNativeFcmPushListeners,
  type NativePushTapPayload,
} from '../utils/nativeAndroidBridge.ts';
import { resolveWebSocketUrl } from '../utils/apiUrl.ts';
import { canAccessAdminConsole } from '../utils/adminPermissions.ts';
import type {
  AppNotification,
  CareFacilityAddon,
  ChatMessage,
  CommunityProfileSummary,
  DailyPerformancePoint,
  DailySettlementBatch,
  DetailedFacilityItem,
  EncryptedMedicalRecordMeta,
  FamilyCareSponsorship,
  HipaaAuditEntry,
  MedicationIntakeLog,
  MedicationPlan,
  PortalConfigState,
  ReviewReelItem,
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
} from '../types/grow-life.ts';

export type CareAppTab =
  | 'overview'
  | 'track'
  | 'facilities'
  | 'video'
  | 'reels'
  | 'chat'
  | 'support'
  | 'vault'
  | 'medications'
  | 'verify'
  | 'admin'
  | 'policies';

interface UseRealtimeCareSyncOptions {
  authToken: string | null;
  authTokenRef: React.MutableRefObject<string | null>;
  currentUserRef: React.MutableRefObject<UserProfile | null>;
  activeTabRef: React.MutableRefObject<CareAppTab>;
  alertSoundModeRef: React.MutableRefObject<AlertSoundMode>;
  soundProfileRef: React.MutableRefObject<AlertSoundProfile>;
  staffListRef: React.MutableRefObject<StaffMember[]>;
  visitsRef: React.MutableRefObject<VisitRecord[]>;
  bgPushDeviceCountRef: React.MutableRefObject<number>;
  mapsApiKey: string;
  setMapsApiKey: React.Dispatch<React.SetStateAction<string>>;
  setMapsQuotaExceeded: React.Dispatch<React.SetStateAction<boolean>>;
  setServices: React.Dispatch<React.SetStateAction<ServiceOffering[]>>;
  setFacilitiesCatalog: React.Dispatch<React.SetStateAction<CareFacilityAddon[]>>;
  setDetailedFacilities: React.Dispatch<React.SetStateAction<DetailedFacilityItem[]>>;
  setPortalConfig?: React.Dispatch<React.SetStateAction<PortalConfigState | null>>;
  setStaffList: React.Dispatch<React.SetStateAction<StaffMember[]>>;
  setHumanAgents: React.Dispatch<React.SetStateAction<HumanSupportAgent[]>>;
  setSupportedLanguages: React.Dispatch<React.SetStateAction<string[]>>;
  setReviewReels: React.Dispatch<React.SetStateAction<ReviewReelItem[]>>;
  setSocialPosts: React.Dispatch<React.SetStateAction<SocialFeedPost[]>>;
  setCommunityProfiles?: React.Dispatch<React.SetStateAction<CommunityProfileSummary[]>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setVisits: React.Dispatch<React.SetStateAction<VisitRecord[]>>;
  setRecords: React.Dispatch<React.SetStateAction<EncryptedMedicalRecordMeta[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<HipaaAuditEntry[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setWalletTransactions: React.Dispatch<React.SetStateAction<WalletTransaction[]>>;
  setSettlementSummary: React.Dispatch<React.SetStateAction<SettlementSummary | null>>;
  setDailyPerformance: React.Dispatch<React.SetStateAction<DailyPerformancePoint[]>>;
  setDailySettlementBatch: React.Dispatch<React.SetStateAction<DailySettlementBatch | null>>;
  setVideoSessions: React.Dispatch<React.SetStateAction<VideoConsultSession[]>>;
  setSupportTickets: React.Dispatch<React.SetStateAction<SupportTicket[]>>;
  setMedications: React.Dispatch<React.SetStateAction<MedicationPlan[]>>;
  setMedicationLogs: React.Dispatch<React.SetStateAction<MedicationIntakeLog[]>>;
  setWellnessGoals: React.Dispatch<React.SetStateAction<WellnessGoal[]>>;
  setFamilySponsorships?: React.Dispatch<React.SetStateAction<FamilyCareSponsorship[]>>;
  setWsConnected: React.Dispatch<React.SetStateAction<boolean>>;
  setIncomingChatMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setSmartNotification: React.Dispatch<React.SetStateAction<SmartNotificationPayload | null>>;
  setPushPermission: React.Dispatch<React.SetStateAction<NotificationPermission | 'unsupported'>>;
  setBgPushDeviceCount: React.Dispatch<React.SetStateAction<number>>;
  setActiveTab: React.Dispatch<React.SetStateAction<CareAppTab>>;
  setSelectedTrackStaffId: React.Dispatch<React.SetStateAction<string>>;
  setIsCatalogLoading?: React.Dispatch<React.SetStateAction<boolean>>;
  setIsReelsLoading?: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAuthSyncing?: React.Dispatch<React.SetStateAction<boolean>>;
  markDataSynced: () => void;
  chimeForNotification: (notif: AppNotification) => void;
  openBookedServiceChat: (opts: {
    staffId?: string;
    patientId?: string | null;
    visitId?: string | null;
    roomId?: string;
    fromTab?: CareAppTab;
  }) => void;
}

export function useRealtimeCareSync({
  authToken,
  authTokenRef,
  currentUserRef,
  activeTabRef,
  alertSoundModeRef,
  soundProfileRef,
  staffListRef,
  visitsRef,
  bgPushDeviceCountRef,
  mapsApiKey: _mapsApiKey,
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
}: UseRealtimeCareSyncOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const pendingRoomsRef = useRef<string[]>([]);
  const lastAuthSyncAtRef = useRef<number>(0);
  const lastBackgroundAtRef = useRef<number>(0);

  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, [setMapsQuotaExceeded]);

  useEffect(() => {
    fetch('/api/config/public')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!cfg) return;
        markDataSynced();
        if (cfg.mapsApiKey) {
          setMapsApiKey((prev) => prev || cfg.mapsApiKey);
        }
      })
      .catch(() => {});

    setIsCatalogLoading?.(true);
    fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        markDataSynced();
        if (Array.isArray(data.services)) setServices(data.services);
        if (Array.isArray(data.facilitiesCatalog)) setFacilitiesCatalog(data.facilitiesCatalog);
        if (Array.isArray(data.detailedFacilities)) setDetailedFacilities(data.detailedFacilities);
        if (data.portalConfig && setPortalConfig) setPortalConfig(data.portalConfig);
        if (Array.isArray(data.staff)) setStaffList(data.staff);
        if (Array.isArray(data.humanSupportAgents)) setHumanAgents(data.humanSupportAgents);
        if (Array.isArray(data.supportedLanguages)) setSupportedLanguages(data.supportedLanguages);
      })
      .catch(() => {})
      .finally(() => {
        setIsCatalogLoading?.(false);
      });

    setIsReelsLoading?.(true);
    const reelsPromise = fetch('/api/reels')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        markDataSynced();
        if (Array.isArray(data.reels)) setReviewReels(data.reels);
      })
      .catch(() => {});

    const postsPromise = fetch('/api/social-posts')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        markDataSynced();
        if (Array.isArray(data.posts)) setSocialPosts(data.posts);
      })
      .catch(() => {});

    const profilesPromise = fetch('/api/community/profiles')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !setCommunityProfiles) return;
        if (Array.isArray(data.profiles)) setCommunityProfiles(data.profiles);
      })
      .catch(() => {});

    Promise.allSettled([reelsPromise, postsPromise, profilesPromise]).finally(() => {
      setIsReelsLoading?.(false);
    });
  }, [
    markDataSynced,
    setCommunityProfiles,
    setDetailedFacilities,
    setFacilitiesCatalog,
    setHumanAgents,
    setIsCatalogLoading,
    setIsReelsLoading,
    setMapsApiKey,
    setReviewReels,
    setServices,
    setSocialPosts,
    setStaffList,
    setSupportedLanguages,
  ]);

  const refreshReelsAndStaff = useCallback(async () => {
    try {
      const [reelsResult, catResult] = await Promise.allSettled([
        fetch('/api/reels'),
        fetch('/api/catalog'),
      ]);
      let syncedAny = false;
      if (reelsResult.status === 'fulfilled' && reelsResult.value.ok) {
        const reelsData = await reelsResult.value.json();
        setReviewReels(reelsData.reels || []);
        syncedAny = true;
      }
      if (catResult.status === 'fulfilled' && catResult.value.ok) {
        const catData = await catResult.value.json();
        if (Array.isArray(catData.services)) setServices(catData.services);
        if (Array.isArray(catData.facilitiesCatalog)) setFacilitiesCatalog(catData.facilitiesCatalog);
        if (catData.portalConfig && setPortalConfig) setPortalConfig(catData.portalConfig);
        if (Array.isArray(catData.staff)) setStaffList(catData.staff);
        syncedAny = true;
      }
      if (syncedAny) markDataSynced();
    } catch {
      // Ignore transient network errors during background catalog refresh
    }
  }, [markDataSynced, setFacilitiesCatalog, setPortalConfig, setReviewReels, setServices, setStaffList]);

  const refreshSocialPosts = useCallback(async () => {
    try {
      const res = await fetch('/api/social-posts');
      if (res.ok) {
        const data = await res.json();
        setSocialPosts(data.posts || []);
        markDataSynced();
      }
    } catch {
      // Ignore transient network errors during social feed refresh
    }
  }, [markDataSynced, setSocialPosts]);

  const refreshCommunityProfiles = useCallback(async () => {
    if (!setCommunityProfiles) return;
    try {
      const activeToken = authTokenRef.current;
      const res = await fetch('/api/community/profiles', {
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : undefined,
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.profiles)) {
          setCommunityProfiles(data.profiles);
        }
      }
    } catch {
      // Ignore transient network errors during community profile refresh
    }
  }, [authTokenRef, setCommunityProfiles]);

  const refreshAuthenticatedData = useCallback(
    async (token: string) => {
      const headers = { Authorization: `Bearer ${token}` };
      lastAuthSyncAtRef.current = Date.now();
      setIsAuthSyncing?.(true);
      try {
        const results = await Promise.allSettled([
          fetch('/api/auth/me', { headers }),
          fetch('/api/staff', { headers }),
          fetch('/api/visits', { headers }),
          fetch('/api/records', { headers }),
          fetch('/api/audit-logs', { headers }),
          fetch('/api/notifications', { headers }),
          fetch('/api/wallet', { headers }),
          fetch('/api/reels'),
          fetch('/api/social-posts'),
          fetch('/api/video-calls', { headers }),
          fetch('/api/support/tickets', { headers }),
          fetch('/api/medications', { headers }),
          fetch('/api/wellness-goals', { headers }),
          fetch('/api/family-sponsorships', { headers }),
          fetch('/api/community/profiles', { headers }),
        ]);

        if (authTokenRef.current !== token) {
          return;
        }

        const getOk = (idx: number) => {
          const item = results[idx];
          return item && item.status === 'fulfilled' && item.value.ok ? item.value : null;
        };

        let resolvedRole: string | undefined;
        const meRes = getOk(0);
        if (meRes) {
          const meData = await meRes.json();
          setCurrentUser(meData.user);
          resolvedRole = meData.user?.role;
        }
        const staffRes = getOk(1);
        if (staffRes) {
          const staffData = await staffRes.json();
          setStaffList(staffData.staff || []);
        }
        const visitsRes = getOk(2);
        if (visitsRes) {
          const visitsData = await visitsRes.json();
          setVisits(visitsData.visits || []);
        }
        const recordsRes = getOk(3);
        if (recordsRes) {
          const recData = await recordsRes.json();
          setRecords(recData.records || []);
        }
        const auditRes = getOk(4);
        if (auditRes) {
          const audData = await auditRes.json();
          setAuditLogs(audData.auditLogs || []);
        }
        const notifRes = getOk(5);
        if (notifRes) {
          const notifData = await notifRes.json();
          setNotifications(notifData.notifications || []);
        }
        const walletRes = getOk(6);
        if (walletRes) {
          const walletData = await walletRes.json();
          setWalletTransactions(walletData.transactions || []);
        }
        const reelsRes = getOk(7);
        if (reelsRes) {
          const reelsData = await reelsRes.json();
          setReviewReels(reelsData.reels || []);
        }
        const socialRes = getOk(8);
        if (socialRes) {
          const socialData = await socialRes.json();
          setSocialPosts(socialData.posts || []);
        }
        const videoRes = getOk(9);
        if (videoRes) {
          const videoData = await videoRes.json();
          setVideoSessions(videoData.sessions || []);
        }
        const supportRes = getOk(10);
        if (supportRes) {
          const supportData = await supportRes.json();
          setSupportTickets(supportData.tickets || []);
          if (Array.isArray(supportData.humanAgents)) {
            setHumanAgents(supportData.humanAgents);
          }
        }
        const medRes = getOk(11);
        if (medRes) {
          const medData = await medRes.json();
          setMedications(medData.medications || []);
          setMedicationLogs(medData.logs || []);
        }
        const goalsRes = getOk(12);
        if (goalsRes) {
          const goalsData = await goalsRes.json();
          setWellnessGoals(goalsData.wellnessGoals || []);
        }
        const sponsorshipRes = getOk(13);
        if (sponsorshipRes && setFamilySponsorships) {
          const sponData = await sponsorshipRes.json();
          setFamilySponsorships(sponData.sponsorships || []);
        }
        const communityRes = getOk(14);
        if (communityRes && setCommunityProfiles) {
          const communityData = await communityRes.json();
          if (Array.isArray(communityData.profiles)) {
            setCommunityProfiles(communityData.profiles);
          }
        }

        if (resolvedRole === 'admin') {
          try {
            const [settleRes, dailyRes] = await Promise.all([
              fetch('/api/settlements', { headers }),
              fetch('/api/admin/daily-settlement', { headers }),
            ]);
            if (settleRes.ok) {
              const settleData = await settleRes.json();
              setSettlementSummary(settleData.summary || null);
              setDailyPerformance(settleData.dailyPerformance || []);
            }
            if (dailyRes.ok) {
              const dailyData = await dailyRes.json();
              setDailySettlementBatch(dailyData.batch || null);
            }
          } catch {
            // Ignore transient network error for admin analytics & batch fetch
          }
        } else {
          setSettlementSummary(null);
          setDailyPerformance([]);
          setDailySettlementBatch(null);
        }
        if (results.some((r) => r.status === 'fulfilled' && r.value.ok)) {
          markDataSynced();
        }
      } catch {
        // Ignore transient network errors during background sync
      } finally {
        setIsAuthSyncing?.(false);
      }
    },
    [
      authTokenRef,
      markDataSynced,
      setAuditLogs,
      setCurrentUser,
      setDailyPerformance,
      setDailySettlementBatch,
      setHumanAgents,
      setIsAuthSyncing,
      setMedicationLogs,
      setMedications,
      setNotifications,
      setRecords,
      setReviewReels,
      setSettlementSummary,
      setSocialPosts,
      setStaffList,
      setSupportTickets,
      setVideoSessions,
      setVisits,
      setWalletTransactions,
      setWellnessGoals,
      setFamilySponsorships,
    ],
  );

  useEffect(() => {
    const handleBackOnline = () => {
      void refreshReelsAndStaff();
      if (authToken) {
        void refreshAuthenticatedData(authToken);
      }
    };
    window.addEventListener('online', handleBackOnline);
    return () => window.removeEventListener('online', handleBackOnline);
  }, [authToken, refreshAuthenticatedData, refreshReelsAndStaff]);

  useEffect(() => {
    if (!authToken) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const connect = () => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      const socket = new WebSocket(resolveWebSocketUrl(authToken));
      wsRef.current = socket;

      socket.onopen = () => {
        reconnectAttempt = 0;
        clearReconnectTimer();
        setWsConnected(true);
        markDataSynced();
        for (const roomId of pendingRoomsRef.current) {
          socket.send(JSON.stringify({ type: 'chat:join', payload: { roomId } }));
        }
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { type: string; payload: unknown };
          markDataSynced();
          if (msg.type === 'staff:location') {
            const data = msg.payload as { staffId: string; location: StaffMember['currentLocation'] };
            setStaffList((prev) =>
              prev.map((s) => (s.id === data.staffId ? { ...s, currentLocation: data.location } : s)),
            );
          } else if (msg.type === 'staff:duty_updated') {
            const data = msg.payload as {
              staffId: string;
              dutyStatus: StaffMember['dutyStatus'];
              dutyNote?: string;
              dutyUpdatedAt?: string;
              availableSlots?: StaffMember['availableSlots'];
              presentAvailabilityLabel?: string;
            };
            setStaffList((prev) =>
              prev.map((s) =>
                s.id === data.staffId
                  ? {
                      ...s,
                      dutyStatus: data.dutyStatus,
                      dutyNote: data.dutyNote,
                      dutyUpdatedAt: data.dutyUpdatedAt,
                      availableSlots: data.availableSlots ?? s.availableSlots,
                      presentAvailabilityLabel:
                        data.presentAvailabilityLabel ?? s.presentAvailabilityLabel,
                    }
                  : s,
              ),
            );
          } else if (msg.type === 'chat:message') {
            const chatMsg = msg.payload as ChatMessage;
            setIncomingChatMessages((prev) =>
              prev.some((m) => m.id === chatMsg.id) ? prev : [...prev, chatMsg],
            );
            const activeUser = currentUserRef.current;
            const isFromSelf =
              Boolean(activeUser) &&
              (chatMsg.senderId === activeUser?.id ||
                (activeUser?.role === 'staff' && chatMsg.senderId === activeUser?.staffId));

            if (!isFromSelf) {
              const sepIdx = chatMsg.roomId.indexOf('_');
              const roomPatientId = sepIdx > 0 ? chatMsg.roomId.slice(0, sepIdx) : undefined;
              const roomStaffId = sepIdx > 0 ? chatMsg.roomId.slice(sepIdx + 1) : undefined;
              const staffMatch = roomStaffId
                ? staffListRef.current.find((s) => s.id === roomStaffId)
                : undefined;
              const visitMatch = chatMsg.visitId
                ? visitsRef.current.find((v) => v.id === chatMsg.visitId)
                : roomStaffId && roomPatientId
                  ? visitsRef.current.find(
                      (v) =>
                        v.staffId === roomStaffId &&
                        v.patientId === roomPatientId &&
                        v.status !== 'cancelled',
                    )
                  : undefined;

              playAlertSoundForNotification(
                'chat',
                chatMsg.senderName,
                alertSoundModeRef.current,
                soundProfileRef.current,
              );

              setSmartNotification({
                id: `smart-chat-${chatMsg.id}`,
                category: 'chat',
                senderName: chatMsg.senderName,
                senderAvatarUrl: chatMsg.senderAvatarUrl || staffMatch?.avatarUrl,
                serviceSubtitle:
                  chatMsg.serviceName || visitMatch?.serviceName || staffMatch?.roleTitle || 'Care Chat',
                body: chatMsg.text,
                createdAt: chatMsg.createdAt,
                roomId: chatMsg.roomId,
                staffId: roomStaffId,
                patientId: roomPatientId,
                visitId: chatMsg.visitId || visitMatch?.id,
                actionLabel: 'Open Chat',
              });

              const syntheticNotif: AppNotification = {
                id: `notif-chat-${chatMsg.id}`,
                userId: activeUser?.id || '',
                title: `Message from ${chatMsg.senderName}`,
                body: chatMsg.text,
                category: 'chat',
                createdAt: chatMsg.createdAt,
                read: activeTabRef.current === 'chat',
                visitId: chatMsg.visitId || visitMatch?.id,
                staffId: roomStaffId,
                roomId: chatMsg.roomId,
              };
              setNotifications((prev) => {
                const alreadyExists = prev.some(
                  (n) =>
                    n.id === syntheticNotif.id ||
                    (n.category === 'chat' &&
                      n.roomId === chatMsg.roomId &&
                      n.body === chatMsg.text &&
                      Math.abs(new Date(n.createdAt).getTime() - new Date(chatMsg.createdAt).getTime()) <
                        4000),
                );
                return alreadyExists ? prev : [syntheticNotif, ...prev];
              });

              if (
                bgPushDeviceCountRef.current === 0 &&
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  new Notification(`Message from ${chatMsg.senderName}`, {
                    body: chatMsg.text,
                    icon: '/pwa-192x192.png',
                  });
                } catch {
                  // Ignore browser notification errors in restricted contexts
                }
              }
            }
          } else if (msg.type === 'visit:updated') {
            const updatedVisit = msg.payload as VisitRecord;
            const activeUser = currentUserRef.current;
            setVisits((prev) => {
              if (activeUser?.role === 'patient' && updatedVisit.patientId !== activeUser.id) {
                return prev;
              }
              if (activeUser?.role === 'staff') {
                if (
                  updatedVisit.staffId !== activeUser.staffId &&
                  updatedVisit.patientId !== activeUser.id
                ) {
                  return prev.filter((v) => v.id !== updatedVisit.id);
                }
              }
              const exists = prev.some((v) => v.id === updatedVisit.id);
              return exists
                ? prev.map((v) => (v.id === updatedVisit.id ? updatedVisit : v))
                : [updatedVisit, ...prev];
            });
          } else if (msg.type === 'notification:reminder') {
            const notif = msg.payload as AppNotification;
            setNotifications((prev) =>
              prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev],
            );
            chimeForNotification(notif);
            const matchedVisit = notif.visitId
              ? visitsRef.current.find((v) => v.id === notif.visitId)
              : undefined;
            const matchedStaff =
              (notif.staffId && staffListRef.current.find((s) => s.id === notif.staffId)) ||
              (matchedVisit?.staffId &&
                staffListRef.current.find((s) => s.id === matchedVisit.staffId)) ||
              undefined;
            setSmartNotification({
              id: `smart-notif-${notif.id}`,
              category: notif.category === 'verification' ? 'tracking' : notif.category,
              senderName: notif.title,
              senderAvatarUrl: matchedStaff?.avatarUrl,
              serviceSubtitle: matchedVisit?.serviceName || matchedStaff?.roleTitle || 'Grow-Life Care',
              body: notif.body,
              createdAt: notif.createdAt,
              roomId: notif.roomId,
              staffId: notif.staffId || matchedVisit?.staffId,
              patientId: matchedVisit?.patientId,
              visitId: notif.visitId,
              actionLabel:
                notif.category === 'chat' || notif.roomId
                  ? 'Open Chat'
                  : notif.category === 'tracking' || notif.category === 'reminder'
                    ? 'Open Chat & Track'
                    : 'View Update',
            });
            if (
              bgPushDeviceCountRef.current === 0 &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(notif.title, { body: notif.body, icon: '/pwa-192x192.png' });
              } catch {
                // Ignore browser notification errors in restricted contexts
              }
            }
          } else if (msg.type === 'staff:verified') {
            void refreshAuthenticatedData(authToken);
          } else if (msg.type === 'social:post_created') {
            const created = msg.payload as SocialFeedPost;
            setSocialPosts((prev) =>
              prev.some((p) => p.id === created.id) ? prev : [created, ...prev],
            );
            void refreshCommunityProfiles();
          } else if (msg.type === 'community:follow_updated') {
            void refreshCommunityProfiles();
          } else if (msg.type === 'catalog:updated') {
            const payload = msg.payload as {
              services?: ServiceOffering[];
              facilitiesCatalog?: CareFacilityAddon[];
              portalConfig?: PortalConfigState;
            };
            if (Array.isArray(payload?.services)) setServices(payload.services);
            if (Array.isArray(payload?.facilitiesCatalog)) {
              setFacilitiesCatalog(payload.facilitiesCatalog);
            }
            if (payload?.portalConfig && setPortalConfig) {
              setPortalConfig(payload.portalConfig);
            }
          } else if (
            (msg.type === 'sponsorship:created' || msg.type === 'sponsorship:updated') &&
            setFamilySponsorships
          ) {
            const payload = msg.payload as { sponsorship?: FamilyCareSponsorship };
            if (payload?.sponsorship) {
              const incoming = payload.sponsorship;
              setFamilySponsorships((prev) =>
                prev.some((item) => item.id === incoming.id)
                  ? prev.map((item) => (item.id === incoming.id ? incoming : item))
                  : [incoming, ...prev],
              );
            }
          }
        } catch {
          // Ignore invalid socket frames
        }
      };

      socket.onclose = () => {
        if (wsRef.current === socket) {
          wsRef.current = null;
        }
        setWsConnected(false);
        if (!cancelled) {
          const delayMs = Math.min(20_000, Math.round(1500 * Math.pow(2, reconnectAttempt)));
          reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
          clearReconnectTimer();
          reconnectTimer = setTimeout(connect, delayMs);
        }
      };
    };

    const handleResumeSync = () => {
      if (cancelled) return;
      const now = Date.now();
      reconnectAttempt = 0;
      clearReconnectTimer();
      connect();
      const bgDurationMs = lastBackgroundAtRef.current > 0 ? now - lastBackgroundAtRef.current : 0;
      const sinceSyncMs = lastAuthSyncAtRef.current > 0 ? now - lastAuthSyncAtRef.current : Infinity;
      lastBackgroundAtRef.current = 0;
      if (bgDurationMs >= 30_000 || sinceSyncMs >= 60_000) {
        void refreshAuthenticatedData(authToken);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        lastBackgroundAtRef.current = Date.now();
      } else {
        handleResumeSync();
      }
    };

    const handleOnlineReconnect = () => {
      reconnectAttempt = 0;
      clearReconnectTimer();
      connect();
    };

    const cleanupAppState = registerAndroidAppStateHandler((isActive) => {
      if (isActive) {
        handleResumeSync();
      } else {
        lastBackgroundAtRef.current = Date.now();
      }
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnlineReconnect);
    }

    connect();

    return () => {
      cancelled = true;
      clearReconnectTimer();
      cleanupAppState();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnlineReconnect);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [
    activeTabRef,
    alertSoundModeRef,
    authToken,
    bgPushDeviceCountRef,
    chimeForNotification,
    currentUserRef,
    markDataSynced,
    refreshAuthenticatedData,
    setIncomingChatMessages,
    setNotifications,
    setSmartNotification,
    setSocialPosts,
    setStaffList,
    setFamilySponsorships,
    setVisits,
    setWsConnected,
    soundProfileRef,
    staffListRef,
    visitsRef,
  ]);

  useEffect(() => {
    if (!authToken) {
      setBgPushDeviceCount(0);
      return;
    }
    let cancelled = false;
    const syncPush = async () => {
      const status = await getBackgroundPushStatus(authToken);
      if (cancelled) return;
      setPushPermission(status.permission);
      setBgPushDeviceCount(status.subscribedDeviceCount);
      if (status.supported && status.permission === 'granted') {
        const regRes = await registerBackgroundPush(authToken);
        if (!cancelled && regRes.ok) {
          setBgPushDeviceCount(regRes.deviceCount);
        }
      }
    };
    void syncPush();
    return () => {
      cancelled = true;
    };
  }, [authToken, setBgPushDeviceCount, setPushPermission]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paramStaffId = params.get('staffId') || undefined;
    const paramVisitId = params.get('visitId') || undefined;
    const paramRoomId = params.get('roomId') || undefined;
    const paramTab = params.get('tab');

    if (paramTab === 'track' && paramStaffId) {
      setSelectedTrackStaffId(paramStaffId);
    } else if (paramTab === 'chat' && (paramRoomId || paramStaffId || paramVisitId)) {
      openBookedServiceChat({
        roomId: paramRoomId,
        staffId: paramStaffId,
        visitId: paramVisitId,
      });
    }

    const navigateFromPushPayload = (payload: NativePushTapPayload) => {
      const { category, tab, visitId, roomId, staffId } = payload;
      const role = currentUserRef.current?.role;
      const isAdmin = role === 'admin';
      const hasDelegatedAdmin = canAccessAdminConsole(currentUserRef.current);
      const isStaffOnly = role === 'staff';
      if (category === 'chat' || roomId || tab === 'chat') {
        openBookedServiceChat({
          roomId: roomId || undefined,
          staffId: staffId || undefined,
          visitId: visitId || undefined,
        });
      } else if (isStaffOnly) {
        if (tab === 'admin' && hasDelegatedAdmin) {
          setActiveTab('admin');
        } else if (category === 'support' || category === 'refund' || tab === 'support') {
          setActiveTab('support');
        } else if (tab === 'medications' || category === 'medication') {
          setActiveTab('medications');
        } else if (tab === 'track' || category === 'tracking' || category === 'reminder') {
          if (staffId) setSelectedTrackStaffId(staffId);
          setActiveTab('track');
        } else if (tab === 'reels' || tab === 'policies') {
          setActiveTab(tab);
        } else {
          setActiveTab('verify');
        }
      } else if (isAdmin && (tab === 'admin' || tab === 'verify')) {
        setActiveTab(tab);
      } else if (tab === 'medications' || category === 'medication') {
        setActiveTab('medications');
      } else if (tab === 'track' || category === 'tracking' || category === 'reminder') {
        if (staffId) setSelectedTrackStaffId(staffId);
        setActiveTab('track');
      } else if (tab === 'support' || category === 'support' || category === 'refund') {
        setActiveTab('support');
      } else if (
        tab === 'overview' ||
        tab === 'facilities' ||
        tab === 'video' ||
        tab === 'reels' ||
        tab === 'vault' ||
        tab === 'policies'
      ) {
        setActiveTab(tab);
      } else {
        setActiveTab(isAdmin ? 'admin' : 'overview');
      }
    };

    const cleanupNativeFcm = registerNativeFcmPushListeners({
      onToken: (token) => {
        setPushPermission('granted');
        const activeToken = authTokenRef.current;
        if (!activeToken) return;
        void syncNativeFcmTokenWithServer(activeToken, token).then((res) => {
          if (res.ok) {
            setBgPushDeviceCount(res.deviceCount);
          }
        });
      },
      onForegroundNotification: (notif) => {
        const activeToken = authTokenRef.current;
        if (activeToken && Date.now() - lastAuthSyncAtRef.current >= 6000) {
          void refreshAuthenticatedData(activeToken);
        }
        const rawCategory =
          typeof notif.data?.category === 'string'
            ? (notif.data.category as AppNotification['category'])
            : 'reminder';
        if (notif.title || notif.body) {
          const fallbackNotif: AppNotification = {
            id: notif.id || `fcm-${Date.now()}`,
            userId: currentUserRef.current?.id || 'self',
            title: notif.title || 'Grow-Life Care Alert',
            body: notif.body || 'Tap to view care update.',
            category: rawCategory,
            createdAt: new Date().toISOString(),
            read: false,
            visitId: typeof notif.data?.visitId === 'string' ? notif.data.visitId : undefined,
            staffId: typeof notif.data?.staffId === 'string' ? notif.data.staffId : undefined,
            roomId: typeof notif.data?.roomId === 'string' ? notif.data.roomId : undefined,
          };
          chimeForNotification(fallbackNotif);
          setSmartNotification({
            id: `smart-${fallbackNotif.id}`,
            category: rawCategory === 'verification' ? 'tracking' : rawCategory,
            senderName: fallbackNotif.title,
            serviceSubtitle: 'Grow-Life Care Alert',
            body: fallbackNotif.body,
            createdAt: fallbackNotif.createdAt,
            roomId: fallbackNotif.roomId,
            staffId: fallbackNotif.staffId,
            visitId: fallbackNotif.visitId,
            actionLabel:
              rawCategory === 'chat'
                ? 'Open Chat'
                : rawCategory === 'medication'
                  ? 'Log Dose'
                  : 'Open Alert',
          });
        }
      },
      onNotificationTap: (payload) => {
        if (authTokenRef.current) {
          void refreshAuthenticatedData(authTokenRef.current);
        }
        navigateFromPushPayload(payload);
      },
    });

    if (!('serviceWorker' in navigator)) {
      return cleanupNativeFcm;
    }
    const handleSwMessage = (event: MessageEvent) => {
      const msg = event.data as {
        type?: string;
        payload?: {
          category?: string;
          visitId?: string | null;
          roomId?: string | null;
          staffId?: string | null;
        };
      };
      if (!msg || msg.type !== 'GROW_LIFE_PUSH_CLICK' || !msg.payload) {
        return;
      }
      navigateFromPushPayload({
        category: msg.payload.category,
        visitId: msg.payload.visitId || undefined,
        roomId: msg.payload.roomId || undefined,
        staffId: msg.payload.staffId || undefined,
      });
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      cleanupNativeFcm();
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [
    authTokenRef,
    chimeForNotification,
    currentUserRef,
    openBookedServiceChat,
    refreshAuthenticatedData,
    setActiveTab,
    setBgPushDeviceCount,
    setPushPermission,
    setSelectedTrackStaffId,
    setSmartNotification,
  ]);

  const handleJoinChatRoom = useCallback((roomId: string) => {
    if (!pendingRoomsRef.current.includes(roomId)) {
      pendingRoomsRef.current.push(roomId);
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:join', payload: { roomId } }));
    }
  }, []);

  return {
    refreshReelsAndStaff,
    refreshSocialPosts,
    refreshCommunityProfiles,
    refreshAuthenticatedData,
    handleJoinChatRoom,
  };
}
