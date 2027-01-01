import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { PolicySectionView } from '../components/LegalPoliciesSection.tsx';
import type { PaymentOrderSummary } from '../components/PaymentCheckoutModal.tsx';
import type { UserProfile } from '../types/grow-life.ts';
import {
  hideNativeSplashScreen,
  registerAndroidBackButtonHandler,
  registerAndroidDeepLinkHandler,
  syncNativeStatusBar,
} from '../utils/nativeAndroidBridge.ts';
import type { CareAppTab } from './useRealtimeCareSync.ts';
import { canAccessAdminConsole } from '../utils/adminPermissions.ts';

interface UseAppShellRoutingParams {
  currentUser: UserProfile | null;
  currentUserRef: MutableRefObject<UserProfile | null>;
  isCatalogLoading: boolean;
  notificationsOpen: boolean;
  growthHubOpen?: boolean;
  voiceModalOpen?: boolean;
  authModalOpen: boolean;
  dpModalOpen: boolean;
  idQrModalOpen: boolean;
  bookingModalOpen: boolean;
  welcomeTourOpen?: boolean;
  preVisitVitalsModalOpen?: boolean;
  paymentOrder: PaymentOrderSummary | null;
  chatReturnTab: CareAppTab;
  setNotificationsOpen: (open: boolean) => void;
  setGrowthHubOpen?: (open: boolean) => void;
  setVoiceModalOpen?: (open: boolean) => void;
  setAuthModalOpen: (open: boolean) => void;
  setDpModalOpen: (open: boolean) => void;
  setIdQrModalOpen: (open: boolean) => void;
  setBookingModalOpen: (open: boolean) => void;
  closeWelcomeTour?: () => void;
  closePreVisitVitalsModal?: () => void;
  onBookShortcut?: () => void;
  setPaymentOrder: (order: PaymentOrderSummary | null) => void;
  clearPendingBooking: () => void;
  showToast: (msg: string) => void;
}

export function useAppShellRouting({
  currentUser,
  currentUserRef,
  isCatalogLoading,
  notificationsOpen,
  growthHubOpen = false,
  voiceModalOpen = false,
  authModalOpen,
  dpModalOpen,
  idQrModalOpen,
  bookingModalOpen,
  welcomeTourOpen = false,
  preVisitVitalsModalOpen = false,
  paymentOrder,
  chatReturnTab,
  setNotificationsOpen,
  setGrowthHubOpen,
  setVoiceModalOpen,
  setAuthModalOpen,
  setDpModalOpen,
  setIdQrModalOpen,
  setBookingModalOpen,
  closeWelcomeTour,
  closePreVisitVitalsModal,
  onBookShortcut,
  setPaymentOrder,
  clearPendingBooking,
  showToast,
}: UseAppShellRoutingParams) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.localStorage.getItem('grow_life_theme') === 'dark' ? 'dark' : 'light';
      } catch {
        return 'light';
      }
    }
    return 'light';
  });

  const [activeTab, setActiveTab] = useState<CareAppTab>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      if (
        hash.includes('privacy') ||
        hash.includes('delete-account') ||
        hash.includes('grievance') ||
        hash.includes('policies')
      ) {
        return 'policies';
      }
      const urlTab = new URLSearchParams(window.location.search).get('tab');
      if (
        urlTab === 'medications' ||
        urlTab === 'track' ||
        urlTab === 'facilities' ||
        urlTab === 'video' ||
        urlTab === 'reels' ||
        urlTab === 'chat' ||
        urlTab === 'support' ||
        urlTab === 'vault' ||
        urlTab === 'policies' ||
        urlTab === 'verify' ||
        urlTab === 'admin' ||
        urlTab === 'overview'
      ) {
        return urlTab;
      }
    }
    return 'overview';
  });

  const [policyInitialSection, setPolicyInitialSection] = useState<PolicySectionView>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      if (hash.includes('delete-account')) return 'deletion';
      if (hash.includes('grievance')) return 'grievance';
      if (hash.includes('policies')) return 'charter';
    }
    return 'privacy';
  });

  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeTabRef = useRef<CareAppTab>(activeTab);
  activeTabRef.current = activeTab;
  const drawerOpenRef = useRef(drawerOpen);
  drawerOpenRef.current = drawerOpen;
  const notificationsOpenRef = useRef(notificationsOpen);
  notificationsOpenRef.current = notificationsOpen;
  const growthHubOpenRef = useRef(growthHubOpen);
  growthHubOpenRef.current = growthHubOpen;
  const voiceModalOpenRef = useRef(voiceModalOpen);
  voiceModalOpenRef.current = voiceModalOpen;
  const authModalOpenRef = useRef(authModalOpen);
  authModalOpenRef.current = authModalOpen;
  const dpModalOpenRef = useRef(dpModalOpen);
  dpModalOpenRef.current = dpModalOpen;
  const idQrModalOpenRef = useRef(idQrModalOpen);
  idQrModalOpenRef.current = idQrModalOpen;
  const bookingModalOpenRef = useRef(bookingModalOpen);
  bookingModalOpenRef.current = bookingModalOpen;
  const welcomeTourOpenRef = useRef(welcomeTourOpen);
  welcomeTourOpenRef.current = welcomeTourOpen;
  const preVisitVitalsModalOpenRef = useRef(preVisitVitalsModalOpen);
  preVisitVitalsModalOpenRef.current = preVisitVitalsModalOpen;
  const hasPaymentOrderRef = useRef(Boolean(paymentOrder));
  hasPaymentOrderRef.current = Boolean(paymentOrder);
  const chatReturnTabRef = useRef<CareAppTab>(chatReturnTab);
  chatReturnTabRef.current = chatReturnTab;
  const onBookShortcutRef = useRef(onBookShortcut);
  onBookShortcutRef.current = onBookShortcut;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      try {
        window.localStorage.setItem('grow_life_theme', theme);
      } catch {
        // Ignore restricted WebView storage errors
      }
    }
    void syncNativeStatusBar(theme);
  }, [theme]);

  useEffect(() => {
    if (!isCatalogLoading) {
      void hideNativeSplashScreen();
      return;
    }
    const fallbackTimer = setTimeout(() => {
      void hideNativeSplashScreen();
    }, 1500);
    return () => clearTimeout(fallbackTimer);
  }, [isCatalogLoading]);

  const didMountTabScrollRef = useRef(false);
  useEffect(() => {
    if (!didMountTabScrollRef.current) {
      didMountTabScrollRef.current = true;
      return;
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch {
        // Ignore jsdom or restricted environments
      }
    }
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isStaffOrAdmin = currentUser?.role === 'staff' || currentUser?.role === 'admin';
    const targetHash =
      isStaffOrAdmin && activeTab === 'verify'
        ? '#/doctor-portal'
        : activeTab === 'policies'
          ? policyInitialSection === 'deletion'
            ? '#/delete-account'
            : policyInitialSection === 'grievance'
              ? '#/grievance'
              : policyInitialSection === 'charter'
                ? '#/policies'
                : '#/privacy'
          : '#/';
    if (
      window.location.hash !== targetHash &&
      !(targetHash === '#/' && window.location.hash === '')
    ) {
      window.history.replaceState(null, '', targetHash);
    }
  }, [activeTab, currentUser?.role, policyInitialSection]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const role = currentUserRef.current?.role;
      const isStaffOrAdmin = role === 'staff' || role === 'admin';
      const hash = window.location.hash.toLowerCase();
      if (hash.includes('delete-account')) {
        setPolicyInitialSection('deletion');
        setActiveTab('policies');
      } else if (hash.includes('grievance')) {
        setPolicyInitialSection('grievance');
        setActiveTab('policies');
      } else if (hash.includes('privacy')) {
        setPolicyInitialSection('privacy');
        setActiveTab('policies');
      } else if (hash.includes('policies')) {
        setPolicyInitialSection('charter');
        setActiveTab('policies');
      } else if (hash.includes('doctor-portal') && isStaffOrAdmin) {
        setActiveTab('verify');
      } else if (window.location.hash === '#/' || window.location.hash === '') {
        setActiveTab(isStaffOrAdmin ? 'verify' : 'overview');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [currentUserRef]);

  useEffect(() => {
    const role = currentUser?.role;
    const canOpenAdmin = canAccessAdminConsole(currentUser);
    const isStaffOnly = role === 'staff';
    if (role !== 'staff' && role !== 'admin' && activeTab === 'verify') {
      setActiveTab('overview');
    } else if (!canOpenAdmin && activeTab === 'admin') {
      setActiveTab(isStaffOnly ? 'verify' : 'overview');
    } else if (
      isStaffOnly &&
      (activeTab === 'overview' ||
        activeTab === 'facilities' ||
        activeTab === 'video')
    ) {
      setActiveTab('verify');
    }
  }, [currentUser, activeTab]);

  useEffect(() => {
    const cleanupBack = registerAndroidBackButtonHandler(
      () => {
        const role = currentUserRef.current?.role;
        const rootTab: CareAppTab =
          role === 'admin' ? 'admin' : role === 'staff' ? 'verify' : 'overview';
        return {
          welcomeTourOpen: welcomeTourOpenRef.current,
          hasPaymentOrder: hasPaymentOrderRef.current,
          preVisitVitalsModalOpen: preVisitVitalsModalOpenRef.current,
          bookingModalOpen: bookingModalOpenRef.current,
          dpModalOpen: dpModalOpenRef.current,
          idQrModalOpen: idQrModalOpenRef.current,
          authModalOpen: authModalOpenRef.current,
          notificationsOpen: notificationsOpenRef.current,
          growthHubOpen: growthHubOpenRef.current,
          voiceModalOpen: voiceModalOpenRef.current,
          drawerOpen: drawerOpenRef.current,
          activeTab: activeTabRef.current,
          rootTab,
          chatReturnTab: chatReturnTabRef.current,
        };
      },
      (action) => {
        switch (action.type) {
          case 'close_welcome_tour':
            closeWelcomeTour?.();
            break;
          case 'close_payment_modal':
            setPaymentOrder(null);
            clearPendingBooking();
            break;
          case 'close_pre_visit_vitals_modal':
            closePreVisitVitalsModal?.();
            break;
          case 'close_booking_modal':
            setBookingModalOpen(false);
            break;
          case 'close_dp_modal':
            setDpModalOpen(false);
            break;
          case 'close_id_qr_modal':
            setIdQrModalOpen(false);
            break;
          case 'close_auth_modal':
            setAuthModalOpen(false);
            break;
          case 'close_notifications_drawer':
            setNotificationsOpen(false);
            break;
          case 'close_growth_hub_modal':
            setGrowthHubOpen?.(false);
            break;
          case 'close_voice_modal':
            setVoiceModalOpen?.(false);
            break;
          case 'close_nav_drawer':
            setDrawerOpen(false);
            break;
          case 'navigate_tab':
            setActiveTab(action.tab);
            break;
          default:
            break;
        }
      },
      () => {
        showToast('Press back again to exit Grow-Life');
      },
    );

    const cleanupDeepLinks = registerAndroidDeepLinkHandler(
      (tab) => {
        const role = currentUserRef.current?.role;
        const isAdmin = role === 'admin';
        const isStaffOnly = role === 'staff';
        if (
          isStaffOnly &&
          (tab === 'overview' ||
            tab === 'facilities' ||
            tab === 'video')
        ) {
          setActiveTab('verify');
          return;
        }
        const canOpenAdmin = canAccessAdminConsole(currentUserRef.current);
        if (!canOpenAdmin && tab === 'admin') {
          setActiveTab(isStaffOnly ? 'verify' : 'overview');
          return;
        }
        if (role !== 'staff' && !isAdmin && tab === 'verify') {
          setActiveTab('overview');
          return;
        }
        setActiveTab(tab);
      },
      (action) => {
        if (action === 'book') {
          onBookShortcutRef.current?.();
        }
      },
    );

    return () => {
      cleanupBack();
      cleanupDeepLinks();
    };
  }, [
    clearPendingBooking,
    currentUserRef,
    setAuthModalOpen,
    setBookingModalOpen,
    setDpModalOpen,
    setIdQrModalOpen,
    setNotificationsOpen,
    setGrowthHubOpen,
    setPaymentOrder,
    setVoiceModalOpen,
    closeWelcomeTour,
    closePreVisitVitalsModal,
    showToast,
  ]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  return {
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    activeTabRef,
    policyInitialSection,
    setPolicyInitialSection,
    drawerOpen,
    setDrawerOpen,
  };
}
