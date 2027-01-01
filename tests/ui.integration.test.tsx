// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import { CareEmptyState } from '../src/components/CareEmptyState.tsx';
import { installGlobalTapRipple, triggerHapticTap } from '../src/utils/haptics.ts';
import {
  getTabSlideDirection,
  TabTransitionStage,
} from '../src/components/navigation/TabTransitionStage.tsx';
import {
  WELCOME_TOUR_STORAGE_KEY,
  WelcomeTourModal,
  shouldAutoOpenWelcomeTour,
} from '../src/components/WelcomeTourModal.tsx';
import {
  clearCardOrigin,
  computeSharedCardOffset,
  consumeCardOrigin,
  recordCardOriginRect,
} from '../src/utils/sharedCardOrigin.ts';
import { SharedCardExpandMotion } from '../src/components/navigation/SharedCardExpandMotion.tsx';
import { LegalPoliciesSection } from '../src/components/LegalPoliciesSection.tsx';
import {
  ChartPanelSkeleton,
  ChatThreadSkeleton,
  ConsentCardSkeleton,
  MedicalRecordListSkeleton,
  QrPassSkeleton,
  QuickServicesStripSkeleton,
  ReelsFeedSkeleton,
  ServiceCatalogGridSkeleton,
  SpecialistGridSkeleton,
  TabWorkspaceSkeleton,
  VisitListSkeleton,
} from '../src/components/SkeletonLoaders.tsx';
import { OtpAuthModal } from '../src/components/OtpAuthModal.tsx';
import { PaymentCheckoutModal } from '../src/components/PaymentCheckoutModal.tsx';
import { SpecialistDirectorySection } from '../src/components/SpecialistDirectorySection.tsx';
import { LiveTrackingMap } from '../src/components/LiveTrackingMap.tsx';
import { DoctorStaffPortalSection } from '../src/components/DoctorStaffPortalSection.tsx';
import { AdminControlCenterSection } from '../src/components/AdminControlCenterSection.tsx';
import { AdminGrowthModerationPanel } from '../src/components/AdminGrowthModerationPanel.tsx';
import { ChatPanel } from '../src/components/ChatPanel.tsx';
import { InstagramCareHomeHeader } from '../src/components/InstagramCareHomeHeader.tsx';
import { CareFromAfarSponsorPanel } from '../src/components/CareFromAfarSponsorPanel.tsx';
import { PublicFamilyEtaModal } from '../src/components/PublicFamilyEtaModal.tsx';
import { ClinicalConsultationSummaryCard } from '../src/components/ClinicalConsultationSummaryCard.tsx';
import { BookingModal } from '../src/components/BookingModal.tsx';
import { ElderModeToggle } from '../src/components/ElderModeToggle.tsx';
import { LanguageSwitcher } from '../src/components/LanguageSwitcher.tsx';
import { HealthVaultSection } from '../src/components/HealthVaultSection.tsx';
import { SeasonalHealthAlertsStrip } from '../src/components/SeasonalHealthAlertsStrip.tsx';
import { MedicationTrackerPanel } from '../src/components/MedicationTrackerPanel.tsx';
import { OverviewSection } from '../src/components/OverviewSection.tsx';
import { EmergencyContactsCard } from '../src/components/EmergencyContactsCard.tsx';
import { NotificationsDrawer } from '../src/components/NotificationsDrawer.tsx';
import { FontPersonalizeControl } from '../src/components/FontPersonalizeControl.tsx';
import { ReviewReelsSection } from '../src/components/ReviewReelsSection.tsx';
import { GrowthHubModal } from '../src/components/GrowthHubModal.tsx';
import { VideoConsultationSection } from '../src/components/VideoConsultationSection.tsx';
import { classifyNetworkQuality } from '../src/utils/networkQualityProbe.ts';
import { AppBottomNav } from '../src/components/navigation/AppBottomNav.tsx';
import { AppTopBar } from '../src/components/navigation/AppTopBar.tsx';
import { PullToRefresh } from '../src/components/navigation/PullToRefresh.tsx';
import { SwipeDismissSheet } from '../src/components/navigation/SwipeDismissSheet.tsx';
import { CareCommandHub } from '../src/components/overview/CareCommandHub.tsx';
import { AppointmentProgressStepper } from '../src/components/overview/AppointmentProgressStepper.tsx';
import { FreshCareBannerCarousel } from '../src/components/overview/FreshCareBannerCarousel.tsx';
import { OverviewCareCatalogAndSections } from '../src/components/overview/OverviewCareCatalogAndSections.tsx';
import { SpiritualEmotionalMediaSection } from '../src/components/SpiritualEmotionalMediaSection.tsx';
import { TreatmentConsentCard } from '../src/components/TreatmentConsentCard.tsx';
import { EmergencyMedicalIdModal } from '../src/components/EmergencyMedicalIdModal.tsx';
import { PreVisitVitalsModal } from '../src/components/PreVisitVitalsModal.tsx';
import { PreVisitVitalsCard } from '../src/components/PreVisitVitalsCard.tsx';
import { VoiceAssistantModal } from '../src/components/VoiceAssistantModal.tsx';
import { LanguageProvider } from '../src/context/LanguageContext.tsx';
import {
  VOICE_ASSIST_STORAGE_KEY,
  buildScreenSummarySpeech,
  parseVoiceCommand,
} from '../src/utils/voiceAssistantEngine.ts';
import type {
  AdminOverviewPayload,
  AmbulanceFleetPayload,
  CommunityProfileSummary,
  DailySettlementBatch,
  MedicationIntakeLog,
  MedicationPlan,
  ReviewReelItem,
  ServiceOffering,
  SettlementSummary,
  SocialFeedPost,
  StaffMember,
  UserProfile,
  VisitRecord,
} from '../src/types/grow-life.ts';
import {
  DEFAULT_ALERT_SOUND_PROFILE,
  isAmbulanceSirenActive,
  playAmbulanceSirenBurst,
  stopAmbulanceSirenLoop,
} from '../src/utils/alertSoundEngine.ts';
import {
  DEFAULT_NATIVE_API_ORIGIN,
  getNativeApiBaseOrigin,
  NATIVE_API_ORIGIN_OVERRIDE_KEY,
  resolveApiUrl,
  resolveWebSocketUrl,
} from '../src/utils/apiUrl.ts';
import {
  buildHealthVaultReportPayload,
  exportHealthVaultPdf,
} from '../src/utils/healthVaultPdfExport.ts';
import { Capacitor } from '@capacitor/core';
import {
  BiometryError,
  BiometryErrorType,
  BiometryType,
} from '@aparajita/capacitor-biometric-auth';
import {
  parseGrowLifeDeepLinkUrl,
  registerNativeFcmPushListeners,
  resolveAndroidBackAction,
  resolvePushNotificationTapTarget,
  setStoredNativeFcmToken,
} from '../src/utils/nativeAndroidBridge.ts';
import { loadEnrolledBiometricProfiles } from '../src/utils/biometricAuth.ts';
import { PatientGpsNavigationPanel } from '../src/components/PatientGpsNavigationPanel.tsx';
import {
  clinicianBackgroundGps,
  clinicianBackgroundGpsBridge,
  resolveBackgroundGpsServerBaseUrl,
} from '../src/utils/backgroundGpsTracker.ts';

const biometricMocks = vi.hoisted(() => ({
  checkBiometry: vi.fn(),
  authenticate: vi.fn(),
}));

vi.mock('@aparajita/capacitor-biometric-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@aparajita/capacitor-biometric-auth')>();
  return {
    ...actual,
    BiometricAuth: {
      checkBiometry: biometricMocks.checkBiometry,
      authenticate: biometricMocks.authenticate,
      addResumeListener: vi.fn(),
      setBiometryType: vi.fn(),
      setBiometryIsEnrolled: vi.fn(),
      setDeviceIsSecure: vi.fn(),
    },
  };
});
import { syncNativeFcmTokenWithServer } from '../src/utils/webPushClient.ts';
import {
  buildEmergencyContactsList,
  buildUserProfileSnapshot,
  clearPersonalOfflineCareCache,
  DEFAULT_EMERGENCY_CONTACTS,
  loadOfflineCareSnapshot,
  saveOfflineCareSnapshot,
} from '../src/utils/offlineCareCache.ts';

function buildPatientUser(): UserProfile {
  return {
    id: 'user-patient-1',
    growLifeUserId: 'GRW-PT-1001',
    phone: '+919876543210',
    name: 'Aarav Sharma',
    role: 'patient',
    address: 'Indiranagar, Bengaluru',
    coords: { lat: 12.9784, lng: 77.6408 },
    walletBalanceInr: 150,
    walletLocked: false,
    walletSafetyPin: '4829',
    preferredLanguage: 'English',
    subscription: {
      planName: 'Grow-Life Care Pass (Monthly)',
      monthlyFeeInr: 49,
      status: 'active',
      renewsAt: new Date(Date.now() + 86400000 * 30).toISOString(),
      lastOrderId: null,
      lastPaymentId: null,
    },
  };
}

function buildStaffUser(): UserProfile {
  return {
    id: 'user-staff-1',
    growLifeUserId: 'GRW-MD-2001',
    phone: '+919820111223',
    name: 'Dr. Meera Nair, MD',
    role: 'staff',
    staffId: 'staff-doc-1',
    address: 'Indiranagar, Bengaluru',
    coords: { lat: 12.9784, lng: 77.6408 },
    walletBalanceInr: 200,
    walletLocked: false,
    walletSafetyPin: '4829',
    preferredLanguage: 'English',
    subscription: {
      planName: 'Grow-Life Care Pass (Monthly)',
      monthlyFeeInr: 49,
      status: 'active',
      renewsAt: new Date(Date.now() + 86400000 * 30).toISOString(),
      lastOrderId: null,
      lastPaymentId: null,
    },
  };
}

function installMockWebSocket() {
  class MockWebSocket {
    static OPEN = 1;
    readyState = 1;
    onopen: (() => void) | null = null;
    onmessage: ((evt: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(_url: string) {
      setTimeout(() => {
        this.onopen?.();
      }, 0);
    }
    send() {}
    close() {
      this.onclose?.();
    }
  }
  vi.stubGlobal('WebSocket', MockWebSocket);
}

function installAppFetchMock() {
  const patientUser = buildPatientUser();
  const staffUser = buildStaffUser();
  let activeUser: UserProfile = patientUser;
  let wellnessGoalsStore: Array<Record<string, any>> = [
    {
      id: 'wgoal-101',
      patientId: patientUser.id,
      patientName: patientUser.name,
      title: 'Walk 5k steps daily',
      category: 'movement',
      unitLabel: 'days',
      targetValue: 7,
      currentValue: 5,
      weekLabel: 'This Week (Mon–Sun)',
      status: 'on_track',
      progressLogs: [
        {
          id: 'wlog-101',
          delta: 1,
          newValue: 5,
          statusAfter: 'on_track',
          note: 'Completed 5,420 morning park steps.',
          loggedAt: new Date().toISOString(),
          loggedByName: patientUser.name,
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const ok = (payload: unknown, status = 200) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    if (url.includes('/api/config/public')) {
      return ok({ mapsApiKey: '', vapidPublicKey: '' });
    }
    if (url.includes('/api/catalog')) {
      return ok({
        services: [
          {
            id: 'doctor-visit',
            name: 'Doorstep Doctor Visit',
            shortName: 'Doctor',
            tagline: 'Qualified clinician home consult',
            description: 'General & specialist care at home',
            standardPriceInr: 499,
            memberPriceInr: 499,
            durationMinutes: 45,
          },
        ],
        facilitiesCatalog: [],
        detailedFacilities: [],
        staff: [
          {
            id: 'staff-doc-1',
            growLifeUserId: 'GRW-MD-2001',
            name: 'Dr. Meera Nair, MD',
            roleTitle: 'Senior Physician',
            discipline: 'allopathic',
            qualificationLevel: 'postgraduate',
            qualificationDegree: 'MBBS, MD',
            isDoctor: true,
            specializations: ['General Medicine', 'Fever & Acute Care'],
            serviceIds: ['doctor-visit'],
            presentAvailabilityLabel: 'On Duty Now · 12 min away',
            completedVisits: 340,
            experienceYears: 9,
            rating: 4.9,
            ratingCount: 120,
            languagesSpoken: ['English', 'Hindi'],
            registrationNumber: 'KMC-84920',
            verificationStatus: 'verified',
            verifiedAt: new Date().toISOString(),
            dutyStatus: 'on_duty',
            walletBalanceInr: 200,
            currentLocation: {
              lat: 12.9784,
              lng: 77.6408,
              etaMinutes: 12,
              statusLabel: 'On duty',
              updatedAt: new Date().toISOString(),
            },
          },
        ],
        humanSupportAgents: [],
        supportedLanguages: ['English', 'Hindi'],
      });
    }
    if (url.includes('/api/reels')) return ok({ reels: [] });
    if (url.includes('/api/social-posts')) return ok({ posts: [] });
    if (url.includes('/api/community/profiles')) return ok({ profiles: [], myAccountKey: null });

    if (url.includes('/api/auth/request-otp')) {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const isStaff = body.role === 'staff' || body.phone === '+919820111223';
      activeUser = isStaff ? staffUser : patientUser;
      return ok({
        sent: true,
        phone: body.phone || activeUser.phone,
        maskedPhone: '+9198••••10',
        isRegistered: true,
        registeredRole: activeUser.role,
        expiresInSeconds: 300,
        sandboxOtpPreview: '654321',
      });
    }

    if (url.includes('/api/auth/verify-otp')) {
      return ok({
        token: activeUser.role === 'staff' ? 'token-staff-1' : 'token-patient-1',
        user: activeUser,
      });
    }

    if (url.includes('/api/auth/me')) return ok({ user: activeUser });
    if (url.includes('/api/profile/language')) {
      const method = (init?.method || 'GET').toUpperCase();
      if (method === 'PUT' || method === 'POST') {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (typeof body.preferredLanguage === 'string' && body.preferredLanguage.trim()) {
          activeUser = { ...activeUser, preferredLanguage: body.preferredLanguage.trim() };
          if (activeUser.id === patientUser.id) {
            patientUser.preferredLanguage = activeUser.preferredLanguage;
          } else if (activeUser.id === staffUser.id) {
            staffUser.preferredLanguage = activeUser.preferredLanguage;
          }
        }
      }
      return ok({
        preferredLanguage: activeUser.preferredLanguage || 'English',
        supportedLanguages: ['English', 'Hindi', 'Haryanvi'],
        user: activeUser,
      });
    }
    if (url.includes('/api/staff')) return ok({ staff: [] });
    if (url.includes('/api/visits')) return ok({ visits: [] });
    if (url.includes('/api/records')) return ok({ records: [] });
    if (url.includes('/api/audit-logs')) return ok({ auditLogs: [] });
    if (url.includes('/api/notifications')) return ok({ notifications: [] });
    if (url.includes('/api/wallet')) return ok({ transactions: [], walletBalanceInr: activeUser.walletBalanceInr });
    if (url.includes('/api/settlements')) return ok({ summary: null, dailyPerformance: [] });
    if (url.includes('/api/video-calls')) return ok({ sessions: [] });
    if (url.includes('/api/support/tickets')) return ok({ tickets: [], humanAgents: [] });
    if (url.includes('/api/medications')) return ok({ medications: [], logs: [] });
    if (url.includes('/api/wellness-goals')) {
      const method = (init?.method || 'GET').toUpperCase();
      if (method === 'GET') {
        return ok({ wellnessGoals: wellnessGoalsStore });
      }
      if (method === 'POST') {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const created = {
          id: `wgoal-mock-${wellnessGoalsStore.length + 1}`,
          patientId: activeUser.id,
          patientName: activeUser.name,
          title: body.title,
          category: body.category || 'movement',
          unitLabel: body.unitLabel || 'days',
          targetValue: Number(body.targetValue || 7),
          currentValue: Number(body.currentValue || 0),
          weekLabel: body.weekLabel || 'This Week (Mon–Sun)',
          status: 'not_started',
          progressLogs: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        wellnessGoalsStore = [created, ...wellnessGoalsStore];
        return ok({ goal: created }, 201);
      }
      if (method === 'PATCH') {
        const goalId = decodeURIComponent(url.split('/api/wellness-goals/')[1] || '');
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        wellnessGoalsStore = wellnessGoalsStore.map((g) => {
          if (g.id !== goalId) return g;
          let nextValue = g.currentValue;
          if (body.resetWeek) nextValue = 0;
          else if (typeof body.currentValue === 'number') {
            nextValue = Math.max(0, Math.min(g.targetValue * 2, body.currentValue));
          } else if (typeof body.incrementBy === 'number') {
            nextValue = Math.max(0, Math.min(g.targetValue * 2, g.currentValue + body.incrementBy));
          }
          const nextStatus =
            body.resetWeek
              ? 'not_started'
              : body.status ||
                (nextValue >= g.targetValue
                  ? 'completed'
                  : nextValue > 0
                    ? 'on_track'
                    : 'not_started');
          return {
            ...g,
            currentValue: nextValue,
            status: nextStatus,
            progressLogs: [
              {
                id: `wlog-${Date.now()}`,
                delta: nextValue - g.currentValue,
                newValue: nextValue,
                statusAfter: nextStatus,
                note: body.note,
                loggedAt: new Date().toISOString(),
                loggedByName: activeUser.name,
              },
              ...(g.progressLogs || []),
            ],
            updatedAt: new Date().toISOString(),
          };
        });
        const updated = wellnessGoalsStore.find((g) => g.id === goalId);
        return ok({ goal: updated });
      }
      if (method === 'DELETE') {
        const goalId = decodeURIComponent(url.split('/api/wellness-goals/')[1] || '');
        wellnessGoalsStore = wellnessGoalsStore.filter((g) => g.id !== goalId);
        return ok({ deleted: true, id: goalId });
      }
    }
    if (url.includes('/api/push/status')) return ok({ subscribedCount: 0 });
    if (url.includes('/api/policies')) {
      return ok({
        version: '2026.1-NMC-NCISM-DPDP',
        grievanceOfficer: {
          name: 'Meenakshi Sundaram',
          designation: 'Data Protection & Clinical Grievance Officer',
          email: 'grievance@growlifecare.in',
          phone: '+91-80-4568-9900',
          registeredOffice: 'No. 42, 100 Feet Road, Indiranagar, Bengaluru 560038, India',
          acknowledgementSlaHours: 24,
          resolutionSlaDays: 15,
        },
      });
    }

    return ok({});
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('Grow-Life UI Integration Tests (Role-Based Visibility & Privacy/Data Deletion Flow)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '#/');
    installMockWebSocket();
  });

  it('gives both Patient and Doctor/Staff shared care UI experience while keeping Doctor/Staff Portal and Admin revenue views strictly scoped', async () => {
    installAppFetchMock();
    render(<App />);

    // Background floating windows are removed cleanly
    expect(screen.queryByTestId('floating-background-layer')).not.toBeInTheDocument();

    // Signed-out state: unified Sign In present; Doctor & Staff Portal nav/tab absent
    const signInButtons = await screen.findAllByRole('button', { name: /sign in/i });
    expect(signInButtons.length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /doctor & staff portal/i })).not.toBeInTheDocument();

    // Open Sign In modal and sign in as Patient
    fireEvent.click(signInButtons[0]);
    const demoPatientBtn = await screen.findByText(/Demo Patient · Aarav Sharma/i);
    fireEvent.click(demoPatientBtn);

    const verifyPatientBtn = await screen.findByRole('button', { name: /verify & enter/i });
    fireEvent.click(verifyPatientBtn);

    await waitFor(() => {
      expect(screen.getAllByText(/Aarav Sharma/i).length).toBeGreaterThan(0);
    });
    // Patient UI visible; Doctor & Staff Portal & Admin panels hidden
    expect(screen.getByRole('button', { name: /medication tracker/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /doctor & staff portal/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /admin verification/i })).not.toBeInTheDocument();

    // Sign out via Preferences sheet and sign in as Clinician (Dr. Meera Nair, MD)
    fireEvent.click(screen.getByTestId('open-preferences-sheet-btn'));
    fireEvent.click(await screen.findByRole('button', { name: /sign out/i }));
    await screen.findByText(/Signed out/i);
    const signInAgain = await screen.findAllByRole('button', { name: /^sign in$/i });
    fireEvent.click(signInAgain[0]);

    const closeModalBtn = await screen.findByRole('button', { name: /close sign in dialog/i });
    expect(closeModalBtn).toBeInTheDocument();
    const staffSwitch = await screen.findByText('Doctor / Staff');
    fireEvent.click(staffSwitch);

    const demoDoctorBtn = await screen.findByText(/Demo Doctor · Dr\. Meera Nair, MD/i);
    fireEvent.click(demoDoctorBtn);

    const verifyDoctorBtn = await screen.findByRole('button', { name: /verify & enter/i });
    fireEvent.click(verifyDoctorBtn);

    // Unified experience: Doctor/Staff sees BOTH Doctor & Staff Portal AND shared Care/Patient bottom nav (Home, Track, Reels, Meds)
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /doctor & staff portal/i }).length).toBeGreaterThan(0);
    });
    expect(screen.getAllByRole('button', { name: /track coming person/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^home$/i }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /admin control/i })).not.toBeInTheDocument();

    // Switching to Home as Doctor/Staff gives the full shared Care experience including Medication Tracker
    fireEvent.click(screen.getAllByRole('button', { name: /^home$/i })[0]);
    expect(await screen.findByRole('button', { name: /medication tracker/i })).toBeInTheDocument();
  });

  it('renders Privacy Policy, Grievance Officer details, and handles both public web deletion and signed-in permanent deletion', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/policies')) {
        return new Response(
          JSON.stringify({
            grievanceOfficer: {
              name: 'Meenakshi Sundaram',
              designation: 'Data Protection & Clinical Grievance Officer',
              email: 'grievance@growlifecare.in',
              phone: '+91-80-4568-9900',
              registeredOffice: 'No. 42, 100 Feet Road, Indiranagar, Bengaluru 560038, India',
              acknowledgementSlaHours: 24,
              resolutionSlaDays: 15,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/privacy/deletion-request')) {
        return new Response(
          JSON.stringify({
            referenceId: 'DELREQ-TEST99',
            status: 'received',
            scope: 'full_account',
            slaHours: 72,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/account/delete')) {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        return new Response(
          JSON.stringify({
            deleted: true,
            scope: body.scope || 'full_account',
            deletionReferenceId: 'DEL-9988AA',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Signed-out view: verify Privacy Policy, Grievance Officer, and Public Web Deletion form
    const { rerender } = render(
      <LegalPoliciesSection
        currentUser={null}
        authToken={null}
        initialSection="privacy"
        onAccepted={vi.fn()}
        onRequireAuth={vi.fn()}
      />,
    );

    expect(
      await screen.findByText(/Grow-Life Privacy Policy & Health Data Safety Disclosure/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/AES-256-GCM/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: /grievance officer/i }));
    expect(await screen.findByText(/Meenakshi Sundaram/i)).toBeInTheDocument();
    expect(screen.getByText(/grievance@growlifecare\.in/i)).toBeInTheDocument();
    expect(screen.getByText(/\+91-80-4568-9900/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /data deletion & export/i }));
    const contactInput = await screen.findByPlaceholderText(/\+919876543210 or name@example\.com/i);
    fireEvent.change(contactInput, { target: { value: 'privacy-test@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /submit data deletion request/i }));

    expect(await screen.findByText(/DELREQ-TEST99/i)).toBeInTheDocument();

    // 2. Signed-in view: verify selecting full account + DELETE submits /api/account/delete and triggers onAccountDeleted
    const onAccountDeleted = vi.fn();
    rerender(
      <LegalPoliciesSection
        currentUser={buildPatientUser()}
        authToken="token-patient-1"
        initialSection="deletion"
        onAccepted={vi.fn()}
        onAccountDeleted={onAccountDeleted}
        onRequireAuth={vi.fn()}
      />,
    );

    const fullAccountRadio = await screen.findByLabelText(/delete full account & all personal data/i);
    fireEvent.click(fullAccountRadio);
    const confirmInput = await screen.findByPlaceholderText(/^DELETE$/i);
    fireEvent.change(confirmInput, { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /permanently delete account & data/i }));

    await waitFor(() => {
      expect(onAccountDeleted).toHaveBeenCalledWith('DEL-9988AA');
    });
    expect(await screen.findByText(/DEL-9988AA/i)).toBeInTheDocument();
  });

  it('toggles dynamically between English, Hindi, and Haryanvi via LanguageSwitcher across navigation and tabs', async () => {
    installAppFetchMock();
    render(<App />);

    // 1. Default language is English (controls now live inside the Preferences sheet)
    fireEvent.click(await screen.findByTestId('open-preferences-sheet-btn'));
    const hindiBtn = await screen.findByRole('button', { name: /Switch language to Hindi/i });
    const haryanviBtn = screen.getByRole('button', { name: /Switch language to Haryanvi/i });
    const englishBtn = screen.getByRole('button', { name: /Switch language to English/i });

    expect(englishBtn).toHaveAttribute('aria-pressed', 'true');
    expect(hindiBtn).toHaveAttribute('aria-pressed', 'false');
    expect(haryanviBtn).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.lang).toBe('en');
    expect(await screen.findByText(/Trusted doctors, nurses, and therapies at your doorstep\./i)).toBeInTheDocument();

    // 2. Switch to Hindi and confirm dynamic updates in nav, toolbar, overview, and Policies tab
    fireEvent.click(hindiBtn);

    await waitFor(() => {
      expect(hindiBtn).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.lang).toBe('hi');
      expect(window.localStorage.getItem('grow_life_app_language')).toBe('Hindi');
    });
    expect(await screen.findByText(/भरोसेमंद डॉक्टर, नर्स और थेरेपी अब सीधे आपके घर पर/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /होम विज़िट बुक करें/i }).length).toBeGreaterThan(0);

    // Navigate to Privacy & Legal tab in Hindi via the Preferences sheet action (closes sheet)
    fireEvent.click(screen.getByRole('button', { name: /गोपनीयता नीति व डेटा हटाएँ/i }));
    expect(await screen.findByText(/Grow-Life गोपनीयता नीति और स्वास्थ्य डेटा सुरक्षा विवरण/i)).toBeInTheDocument();

    // 3. Switch to Haryanvi while on another tab and confirm dynamic UI update without reload
    fireEvent.click(screen.getByTestId('open-preferences-sheet-btn'));
    const haryanviBtnReopened = await screen.findByRole('button', { name: /Switch language to Haryanvi/i });
    fireEvent.click(haryanviBtnReopened);

    await waitFor(() => {
      expect(haryanviBtnReopened).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.lang).toBe('bgc-IN');
      expect(window.localStorage.getItem('grow_life_app_language')).toBe('Haryanvi');
    });
    expect(await screen.findByText(/Grow-Life गोपनीयता नीति अर सेहत डेटा सुरक्षा/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /अंदर आओ/i }).length).toBeGreaterThan(0);

    // Close sheet, return to Home tab, and verify Haryanvi overview strings
    fireEvent.click(screen.getByRole('button', { name: /Close preferences/i }));
    const homeTabBtns = screen.getAllByRole('button', { name: /मुख्य घर/i });
    fireEvent.click(homeTabBtns[0]);
    expect(await screen.findByText(/भरोसेमंद डॉक्टर, नर्स अर थेरेपी सीधा थारे घर के आंगण में/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /घर पे विज़िट बुक करो/i }).length).toBeGreaterThan(0);

    // 4. Switch back to English and confirm English strings are restored
    fireEvent.click(screen.getByTestId('open-preferences-sheet-btn'));
    const englishBtnFinal = await screen.findByRole('button', { name: /Switch language to English/i });
    fireEvent.click(englishBtnFinal);
    await waitFor(() => {
      expect(englishBtnFinal).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.lang).toBe('en');
      expect(window.localStorage.getItem('grow_life_app_language')).toBe('English');
    });
    expect(await screen.findByText(/Trusted doctors, nurses, and therapies at your doorstep\./i)).toBeInTheDocument();
  });

  it('renders custom shimmer skeleton loaders without animate-pulse and transitions smoothly once /api/catalog resolves', async () => {
    const { container, unmount } = render(
      <div>
        <TabWorkspaceSkeleton />
        <ChartPanelSkeleton />
        <ConsentCardSkeleton />
        <ChatThreadSkeleton />
        <QrPassSkeleton />
        <VisitListSkeleton />
        <SpecialistGridSkeleton />
        <MedicalRecordListSkeleton />
        <ReelsFeedSkeleton />
        <QuickServicesStripSkeleton />
        <ServiceCatalogGridSkeleton />
      </div>,
    );

    const statusRegions = screen.getAllByRole('status');
    expect(statusRegions).toHaveLength(11);
    statusRegions.forEach((el) => {
      expect(el).toHaveAttribute('aria-busy', 'true');
    });
    expect(container.querySelectorAll('.grow-life-skeleton').length).toBeGreaterThan(20);
    expect(container.querySelectorAll('.animate-pulse').length).toBe(0);
    unmount();

    let resolveCatalog!: (res: Response) => void;
    const deferredCatalog = new Promise<Response>((resolve) => {
      resolveCatalog = resolve;
    });

    const baseFetch = installAppFetchMock();
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/api/catalog')) {
          return deferredCatalog;
        }
        return baseFetch(input, init);
      }),
    );

    render(<App />);

    // While /api/catalog is pending, both quick strip & main service catalog skeletons should be active
    const quickServicesSkeleton = await screen.findByRole(
      'status',
      { name: /Loading quick service categories/i },
      { timeout: 4000 },
    );
    expect(quickServicesSkeleton).toHaveAttribute('aria-busy', 'true');

    const servicesSkeleton = await screen.findByRole(
      'status',
      { name: /Loading healthcare services/i },
      { timeout: 4000 },
    );
    expect(servicesSkeleton).toHaveAttribute('aria-busy', 'true');
    expect(servicesSkeleton.querySelectorAll('.grow-life-skeleton').length).toBeGreaterThan(0);

    // Resolve /api/catalog and confirm skeletons exit and staggered service category cards render
    resolveCatalog(
      new Response(
        JSON.stringify({
          services: [
            {
              id: 'doctor-visit',
              name: 'Doorstep Doctor Visit',
              shortName: 'Doctor',
              tagline: 'Qualified clinician home consult',
              description: 'General & specialist care at home',
              standardPriceInr: 499,
              memberPriceInr: 499,
              durationMinutes: 45,
            },
            {
              id: 'nursing-care',
              name: 'Certified Home Nursing Care',
              shortName: 'Nursing',
              tagline: 'Aseptic wound & infusion nursing',
              description: '1x, 12h & 24h nursing shifts',
              standardPriceInr: 399,
              memberPriceInr: 399,
              durationMinutes: 60,
            },
          ],
          facilitiesCatalog: [],
          detailedFacilities: [],
          staff: [],
          humanSupportAgents: [],
          supportedLanguages: ['English', 'Hindi', 'Haryanvi'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    expect(
      await screen.findByText(/Doorstep Doctor Visit/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Certified Home Nursing Care/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    await waitFor(
      () => {
        expect(
          screen.queryByRole('status', { name: /Loading quick service categories/i }),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByRole('status', { name: /Loading healthcare services/i }),
        ).not.toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it('syncs Preferred Language to UserProfile on the server and hydrates it automatically on another device upon sign-in', async () => {
    const fetchMock = installAppFetchMock();

    // Device 1: User signs in (defaults to English) and selects Hindi
    const device1 = render(<App />);

    const signInButtonsD1 = await screen.findAllByRole('button', { name: /sign in/i });
    fireEvent.click(signInButtonsD1[0]);
    fireEvent.click(await screen.findByText(/Demo Patient · Aarav Sharma/i));
    fireEvent.click(await screen.findByRole('button', { name: /verify & enter/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Aarav Sharma/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByTestId('open-preferences-sheet-btn'));
    const hindiBtnD1 = await screen.findByRole('button', { name: /Switch language to Hindi/i });
    fireEvent.click(hindiBtnD1);

    await waitFor(() => {
      expect(hindiBtnD1).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.lang).toBe('hi');
      const languagePutCall = fetchMock.mock.calls.find(([input, init]) => {
        const url = typeof input === 'string' ? input : input.toString();
        return url.includes('/api/profile/language') && (init?.method || 'GET').toUpperCase() === 'PUT';
      });
      expect(languagePutCall).toBeDefined();
      expect(String(languagePutCall?.[1]?.body)).toContain('"preferredLanguage":"Hindi"');
    });

    // Simulate switching to Device 2 (fresh mount & cleared browser localStorage)
    device1.unmount();
    window.localStorage.clear();
    document.documentElement.lang = 'en';

    render(<App />);

    // Before signing in on Device 2, local language defaults to English
    fireEvent.click(await screen.findByTestId('open-preferences-sheet-btn'));
    const englishBtnD2 = await screen.findByRole('button', { name: /Switch language to English/i });
    const hindiBtnD2 = screen.getByRole('button', { name: /Switch language to Hindi/i });
    expect(englishBtnD2).toHaveAttribute('aria-pressed', 'true');
    expect(hindiBtnD2).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: /Close preferences/i }));

    // Sign in on Device 2 -> UserProfile.preferredLanguage ('Hindi') from server follows the user
    const signInButtonsD2 = await screen.findAllByRole('button', { name: /^sign in$/i });
    fireEvent.click(signInButtonsD2[0]);
    fireEvent.click(await screen.findByText(/Demo Patient · Aarav Sharma/i));
    fireEvent.click(await screen.findByRole('button', { name: /verify & enter/i }));

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('hi');
      expect(window.localStorage.getItem('grow_life_app_language')).toBe('Hindi');
    });
    expect(
      await screen.findByText(/वापसी पर स्वागत है, Aarav\. स्वास्थ्य सेवा बस एक टैप दूर है।/i),
    ).toBeInTheDocument();

    // Open Preferences sheet on Device 2, confirm Hindi is pressed, and update to Haryanvi
    fireEvent.click(screen.getByTestId('open-preferences-sheet-btn'));
    expect(await screen.findByRole('button', { name: /Switch language to Hindi/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const haryanviBtnD2SignedIn = await screen.findByRole('button', {
      name: /Switch language to Haryanvi/i,
    });
    fireEvent.click(haryanviBtnD2SignedIn);

    await waitFor(() => {
      expect(haryanviBtnD2SignedIn).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.lang).toBe('bgc-IN');
      expect(
        fetchMock.mock.calls.some(([input, init]) => {
          const url = typeof input === 'string' ? input : input.toString();
          return (
            url.includes('/api/profile/language') &&
            (init?.method || 'GET').toUpperCase() === 'PUT' &&
            String(init?.body).includes('"preferredLanguage":"Haryanvi"')
          );
        }),
      ).toBe(true);
    });
    expect(
      await screen.findByText(/राम-राम, Aarav\. इलाज बस एक टैप दूर सै।/i),
    ).toBeInTheDocument();
  });

  it('allows setting weekly Wellness Goals inside HealthVaultSection and updating progress bars and status', async () => {
    installAppFetchMock();
    render(<App />);

    // Sign in as Patient
    const signInButtons = await screen.findAllByRole('button', { name: /sign in/i });
    fireEvent.click(signInButtons[0]);
    fireEvent.click(await screen.findByText(/Demo Patient · Aarav Sharma/i));
    fireEvent.click(await screen.findByRole('button', { name: /verify & enter/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Aarav Sharma/i).length).toBeGreaterThan(0);
    });

    // Open Health Vault tab via bottom/drawer nav or Vault navigation
    const menuBtn = screen.getByRole('button', { name: /Open side navigation menu/i });
    fireEvent.click(menuBtn);
    const vaultNavBtn = await screen.findByRole('button', { name: /Health Records/i });
    fireEvent.click(vaultNavBtn);

    // Switch to Wellness Goals sub-tab (allow extra timeout for lazy-loaded HealthVaultSection)
    const goalsTabBtn = await screen.findByRole(
      'button',
      { name: /Wellness Goals \(1\)/i },
      { timeout: 5000 },
    );
    fireEvent.click(goalsTabBtn);

    // Seeded goal & progress bar rendered
    const seededProgressBar = await screen.findByRole(
      'progressbar',
      { name: /Walk 5k steps daily progress/i },
      { timeout: 5000 },
    );
    expect(seededProgressBar).toHaveAttribute('aria-valuenow', '5');
    expect(seededProgressBar).toHaveAttribute('aria-valuemax', '7');
    expect(screen.getAllByText('71%').length).toBeGreaterThan(0);

    // Create a new weekly milestone
    fireEvent.click(screen.getByRole('button', { name: /New Weekly Goal/i }));
    const goalInput = await screen.findByPlaceholderText(/e\.g\., Walk 5k steps daily/i);
    fireEvent.change(goalInput, { target: { value: 'Sleep 7+ hrs nightly' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Weekly Goal/i }));

    const sleepProgressBar = await screen.findByRole('progressbar', {
      name: /Sleep 7\+ hrs nightly progress/i,
    });
    expect(sleepProgressBar).toHaveAttribute('aria-valuenow', '0');

    // Log +1 progress check-in and verify progress bar + status update
    fireEvent.click(
      screen.getByRole('button', { name: /Log \+1 days for Sleep 7\+ hrs nightly/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('progressbar', { name: /Sleep 7\+ hrs nightly progress/i }),
      ).toHaveAttribute('aria-valuenow', '1');
      expect(screen.getByText('14%')).toBeInTheDocument();
    });

    // Update milestone status explicitly to Needs Focus, then Completed
    const statusGroup = screen.getByRole('group', {
      name: /Update status for Sleep 7\+ hrs nightly/i,
    });
    const needsFocusBtn = Array.from(statusGroup.querySelectorAll('button')).find((b) =>
      /Needs Focus/i.test(b.textContent || ''),
    )!;
    fireEvent.click(needsFocusBtn);

    await waitFor(() => {
      expect(needsFocusBtn).toHaveAttribute('aria-pressed', 'true');
    });

    const completedBtn = Array.from(statusGroup.querySelectorAll('button')).find((b) =>
      /Completed/i.test(b.textContent || ''),
    )!;
    fireEvent.click(completedBtn);

    await waitFor(() => {
      expect(completedBtn).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('milestone-confetti-burst')).toBeInTheDocument();
      expect(screen.getByText(/100% Milestone Complete/i)).toBeInTheDocument();
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    // Remove the newly created goal
    fireEvent.click(screen.getByRole('button', { name: /Remove Sleep 7\+ hrs nightly/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole('progressbar', { name: /Sleep 7\+ hrs nightly progress/i }),
      ).not.toBeInTheDocument();
    });
  });

  it('handles Android hardware back-button stack cleanly and exposes Device Permissions controls in NotificationsDrawer', async () => {
    // 1. Verify top-down modal/drawer/tab back-navigation order
    expect(
      resolveAndroidBackAction({
        hasPaymentOrder: true,
        bookingModalOpen: true,
        dpModalOpen: false,
        idQrModalOpen: false,
        authModalOpen: false,
        notificationsOpen: false,
        drawerOpen: false,
        activeTab: 'track',
        rootTab: 'overview',
        chatReturnTab: 'overview',
      }),
    ).toEqual({ type: 'close_payment_modal' });

    expect(
      resolveAndroidBackAction({
        hasPaymentOrder: false,
        bookingModalOpen: false,
        dpModalOpen: false,
        idQrModalOpen: false,
        authModalOpen: false,
        notificationsOpen: false,
        drawerOpen: true,
        activeTab: 'chat',
        rootTab: 'overview',
        chatReturnTab: 'track',
      }),
    ).toEqual({ type: 'close_nav_drawer' });

    expect(
      resolveAndroidBackAction({
        hasPaymentOrder: false,
        bookingModalOpen: false,
        dpModalOpen: false,
        idQrModalOpen: false,
        authModalOpen: false,
        notificationsOpen: false,
        drawerOpen: false,
        activeTab: 'chat',
        rootTab: 'overview',
        chatReturnTab: 'track',
      }),
    ).toEqual({ type: 'navigate_tab', tab: 'track' });

    expect(
      resolveAndroidBackAction({
        hasPaymentOrder: false,
        bookingModalOpen: false,
        dpModalOpen: false,
        idQrModalOpen: false,
        authModalOpen: false,
        notificationsOpen: false,
        drawerOpen: false,
        activeTab: 'overview',
        rootTab: 'overview',
        chatReturnTab: 'overview',
      }),
    ).toEqual({ type: 'exit_or_minimize' });

    // 2. Render App and verify Device Permissions bar inside NotificationsDrawer
    installAppFetchMock();
    render(<App />);

    const alertsBtn = await screen.findByRole('button', { name: /Open appointment reminders/i });
    fireEvent.click(alertsBtn);

    expect(
      await screen.findByText(/Device Permissions \(Location, Camera & Alerts\)/i, undefined, {
        timeout: 5000,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Location\s*(OK|Allow)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Camera\s*(OK|Allow)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Alerts\s*(OK|Allow)/i })).toBeInTheDocument();
  });

  it('supports live Twilio/MSG91 SMS OTP entry (no preview leak) and renders live Razorpay/Cashfree checkout controls', async () => {
    const patientUser = buildPatientUser();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/request-otp')) {
        return new Response(
          JSON.stringify({
            sent: true,
            phone: '+919876543210',
            maskedPhone: '+9198••••10',
            deliveryMode: 'twilio',
            smsDelivered: true,
            expiresInSeconds: 300,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/auth/verify-otp')) {
        return new Response(
          JSON.stringify({ token: 'tok-live-1', user: patientUser }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const onAuthenticated = vi.fn();
    render(
      <OtpAuthModal
        open={true}
        initialPortal="patient"
        onClose={vi.fn()}
        onAuthenticated={onAuthenticated}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Send Patient OTP/i }));

    expect(
      await screen.findByText(/Live SMS dispatched via/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Sandbox Test Mode/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resend in \d+s/i })).toBeDisabled();

    const otpInput = screen.getByPlaceholderText('000000') as HTMLInputElement;
    expect(otpInput.value).toBe('');
    fireEvent.change(otpInput, { target: { value: '839201' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Enter/i }));

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith('tok-live-1', patientUser);
    });

    // Verify PaymentCheckoutModal switches cleanly to Razorpay and Cashfree live sheets
    const { rerender } = render(
      <PaymentCheckoutModal
        open={true}
        order={{
          orderId: 'ord_grow_life_rzp1',
          amountInr: 49,
          amountPaise: 4900,
          kind: 'subscription',
          signature: 'sig_1',
          label: 'Grow-Life Monthly APK Recharge (₹49/mo)',
          provider: 'razorpay',
          providerOrderId: 'order_rzp_999',
          razorpayKeyId: 'rzp_test_001',
        }}
        authToken="tok-live-1"
        onClose={vi.fn()}
        onPaymentSuccess={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Pay ₹49 via Razorpay/i })).toBeInTheDocument();

    rerender(
      <PaymentCheckoutModal
        open={true}
        order={{
          orderId: 'ord_grow_life_cf1',
          amountInr: 100,
          amountPaise: 10000,
          kind: 'wallet_topup',
          signature: 'sig_2',
          label: 'Add ₹100 to Care Wallet',
          provider: 'cashfree',
          providerOrderId: 'cf_888',
          paymentSessionId: 'session_cf_888',
          cashfreeEnv: 'sandbox',
        }}
        authToken="tok-live-1"
        onClose={vi.fn()}
        onPaymentSuccess={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Pay ₹100 via Cashfree/i })).toBeInTheDocument();
  });

  it('keeps doctor profile cards and chat profile/composer options strictly bounded inside card borders', async () => {
    installAppFetchMock();
    const patientUser = buildPatientUser();
    const staffMember = {
      id: 'staff-doc-1',
      growLifeUserId: 'GRW-MD-2001',
      name: 'Dr. Meera Nair, MD',
      roleTitle: 'Senior Physician',
      discipline: 'allopathic' as const,
      qualificationLevel: 'postgraduate' as const,
      qualificationDegree: 'MBBS, MD (General Medicine)',
      isDoctor: true,
      homeVisitFeeInr: 699,
      videoRatePerMinInr: 22,
      specializations: ['General Medicine', 'Fever & Acute Care'],
      serviceIds: ['doctor-visit' as const],
      presentAvailabilityLabel: 'On Duty Now · 12 min away',
      completedVisits: 340,
      experienceYears: 9,
      rating: 4.9,
      ratingCount: 120,
      languagesSpoken: ['English', 'Hindi'],
      registrationNumber: 'KMC-84920',
      verificationStatus: 'verified' as const,
      verifiedAt: new Date().toISOString(),
      dutyStatus: 'on_duty' as const,
      walletBalanceInr: 200,
      currentLocation: {
        lat: 12.9784,
        lng: 77.6408,
        headingDeg: 90,
        speedKmh: 28,
        etaMinutes: 12,
        statusLabel: 'On duty',
        updatedAt: new Date().toISOString(),
      },
    };

    const { container } = render(
      <LanguageProvider>
        <SpecialistDirectorySection
          staffList={[staffMember]}
          services={[
            {
              id: 'doctor-visit',
              name: 'Doorstep Doctor Visit',
              shortName: 'Doctor',
              tagline: 'Qualified clinician home consult',
              standardPriceInr: 499,
              memberPriceInr: 499,
              durationMinutes: 45,
              imageUrl: '',
              includes: ['Vitals check', 'Prescription'],
            },
          ]}
          facilitiesCatalog={[]}
          currentUser={patientUser}
          selectedFacilityIds={[]}
          favoriteStaffIds={[]}
          onToggleFavoriteStaff={vi.fn()}
          onToggleFacility={vi.fn()}
          onBookSpecialist={vi.fn()}
          onStartVideoConsult={vi.fn()}
          onOpenChat={vi.fn()}
          onOpenPolicies={vi.fn()}
        />
      </LanguageProvider>,
    );

    const card = container.querySelector('article');
    expect(card).not.toBeNull();
    expect(card?.className).toContain('overflow-hidden');
    expect(card?.className).toContain('min-w-0');

    const chatBtn = screen.getByRole('button', {
      name: /Profile and chat with Dr\. Meera Nair, MD/i,
    });
    const videoBtn = screen.getByRole('button', { name: /Video ₹22\/m/i });
    expect(chatBtn.parentElement?.className).toContain('grid-cols-2');
    expect(videoBtn.parentElement).toBe(chatBtn.parentElement);

    const chatView = render(
      <LanguageProvider>
        <ChatPanel
          currentUser={patientUser}
          authToken="tok-live-1"
          staffList={[staffMember]}
          visits={[]}
          selectedStaffId="staff-doc-1"
          onSelectConversation={vi.fn()}
          onTrackVisit={vi.fn()}
          onStartVideoConsult={vi.fn()}
          incomingMessages={[]}
          onJoinRoom={vi.fn()}
          onRequireAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const msgInput = await chatView.findByPlaceholderText(/Message Dr\. Meera Nair, MD/i);
    expect(msgInput.className).toContain('min-w-0');
    const sendBtn = chatView.getByRole('button', { name: /Send message/i });
    expect(sendBtn.className).toContain('shrink-0');
    const profileBtn = chatView.getByRole('button', { name: /Hide Profile|Complete Profile/i });
    expect(profileBtn.parentElement?.className).toContain('max-w-full');
  });

  it('renders clean click-to-decide NotificationsDrawer alerts and Instagram-style Daily Care Stories & Habits header', async () => {
    const onNavigateAction = vi.fn();
    const onMarkOneRead = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <LanguageProvider>
        <NotificationsDrawer
          open={true}
          notifications={[
            {
              id: 'notif-visit-1',
              userId: 'user-patient-1',
              category: 'reminder',
              title: 'Doctor Home Visit Confirmation',
              body: 'Dr. Meera Nair is ready for your 5:00 PM check-in.',
              createdAt: new Date().toISOString(),
              read: false,
              visitId: 'visit-1',
              staffId: 'staff-doc-1',
            },
            {
              id: 'notif-med-1',
              userId: 'user-patient-1',
              category: 'medication',
              title: 'Evening Dose Reminder',
              body: 'Log Paracetamol 500mg after dinner.',
              createdAt: new Date().toISOString(),
              read: true,
            },
          ]}
          pushPermission="default"
          isAuthenticated={true}
          soundMode="all"
          soundProfile={DEFAULT_ALERT_SOUND_PROFILE}
          onChangeSoundMode={vi.fn()}
          onChangeSoundProfile={vi.fn()}
          onPreviewCue={vi.fn()}
          onTestSound={vi.fn()}
          onRequestPushPermission={vi.fn().mockResolvedValue(undefined)}
          onMarkOneRead={onMarkOneRead}
          onMarkAllRead={vi.fn().mockResolvedValue(undefined)}
          onClearRead={vi.fn().mockResolvedValue(undefined)}
          onSnoozeAlert={vi.fn()}
          onNavigateAction={onNavigateAction}
          onClose={onClose}
        />
      </LanguageProvider>,
    );

    // Sound & Push settings remain collapsed by default so notifications are uncluttered
    expect(screen.getByText(/Care Alerts/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Test Urgent/i })).not.toBeInTheDocument();

    // Clicking a notification marks read and jumps straight to decision target
    const visitNotif = screen.getByRole('button', {
      name: /Doctor Home Visit Confirmation/i,
    });
    expect(visitNotif).toHaveTextContent(/Open Visit & Decide/i);
    fireEvent.click(visitNotif);

    expect(onMarkOneRead).toHaveBeenCalledWith('notif-visit-1');
    expect(onNavigateAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'notif-visit-1', visitId: 'visit-1' }),
    );

    // Toggle Sound & Push collapsible panel
    fireEvent.click(screen.getByRole('button', { name: /Alert sound and push settings/i }));
    expect(await screen.findByRole('button', { name: /Test Priority/i })).toBeInTheDocument();

    // Instagram Care Stories & Daily Habits Check-In Header
    const patientUser = buildPatientUser();
    const onOpenVideoConsult = vi.fn();
    render(
      <LanguageProvider>
        <InstagramCareHomeHeader
          currentUser={patientUser}
          staffList={[]}
          medications={[]}
          medicationLogs={[]}
          wellnessGoals={[
            {
              id: 'wgoal-home-1',
              patientId: patientUser.id,
              patientName: patientUser.name,
              title: 'Hydrate 8 glasses daily',
              category: 'hydration',
              unitLabel: 'glasses',
              targetValue: 8,
              currentValue: 4,
              weekLabel: 'This Week',
              status: 'on_track',
              progressLogs: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ]}
          reviewReelsCount={3}
          onBookService={vi.fn()}
          onOpenVideoConsult={onOpenVideoConsult}
          onOpenReviewReels={vi.fn()}
          onOpenWellnessGoals={vi.fn()}
          onOpenMedications={vi.fn()}
          onQuickIncrementGoal={vi.fn().mockResolvedValue(undefined)}
        />
      </LanguageProvider>,
    );

    expect(screen.getByRole('list', { name: /Daily Care Stories/i })).toBeInTheDocument();
    expect(screen.getByText(/Your Care Stories & (?:Daily|Emotional) Check-In/i)).toBeInTheDocument();
    expect(screen.getByText(/Today's Daily Rituals/i)).toBeInTheDocument();
    expect(screen.getByText(/Daily Fresh Floating Words/i)).toBeInTheDocument();
    expect(screen.getByText(/Weather Update/i)).toBeInTheDocument();
    expect(screen.getByText(/Air Quality \(US AQI\)/i)).toBeInTheDocument();

    // Switch Daily Fresh Floating Words frequency speed button
    const speedBtn = screen.getByRole('button', { name: /1\.25s Fast/i });
    fireEvent.click(speedBtn);
    expect(screen.getByRole('button', { name: /2\.1s Calm/i })).toBeInTheDocument();

    // Tap a Daily Habit Check-in pill
    const waterHabitBtn = screen.getByRole('button', { name: /2\.5L Water/i });
    fireEvent.click(waterHabitBtn);
    expect(waterHabitBtn).toHaveAttribute('aria-pressed', 'true');

    // Open Instagram-style Story Viewer modal & trigger CTA
    fireEvent.click(screen.getByText('Dr. Spotlight'));
    expect(
      await screen.findByRole('dialog', { name: /Trusted Doctors at Home/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Book Doctor Visit/i }));
    expect(onOpenVideoConsult).toHaveBeenCalled();
  });

  it('renders CareFromAfarSponsorPanel packages, regional blessings, and valid WhatsApp live ETA share links', async () => {
    const patientUser = buildPatientUser();
    const onCreateSponsorship = vi.fn().mockResolvedValue({
      id: 'spon-ui-1',
      sponsorUserId: patientUser.id,
      sponsorName: patientUser.name,
      sponsorCity: 'Mumbai',
      parentName: 'Kamala Sharma',
      parentCity: 'Bengaluru',
      packageType: 'weekly_nursing_checkup',
      packageTitle: 'Weekly Nursing Checkup Pack',
      amountInr: 1149,
      paymentId: 'pay_ui_1',
      paymentMethod: 'UPI (Care From Afar)',
      status: 'active',
      region: 'north',
      blessingTitle: 'Heartland Morning Prayer & Harmony',
      blessingNote: 'Sending warm blessings from Mumbai.',
      shareToken: 'share-token-ui-1234',
      assignedStaffId: 'staff-nurse-1',
      assignedStaffName: 'Kavita Menon, BSc Nursing',
      assignedStaffRole: 'Senior Home-Care Nurse',
      sessionsTotal: 3,
      sessionsCompleted: 0,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    });
    const onPreviewLiveEta = vi.fn();

    render(
      <LanguageProvider>
        <CareFromAfarSponsorPanel
          currentUser={patientUser}
          staffList={[]}
          sponsorships={[
            {
              id: 'spon-ui-existing',
              sponsorUserId: patientUser.id,
              sponsorName: patientUser.name,
              sponsorCity: 'Mumbai',
              parentName: 'Kamala Sharma',
              parentCity: 'Bengaluru',
              packageType: 'monthly_care_pass',
              packageTitle: 'Monthly Parent Care Pass',
              amountInr: 49,
              paymentId: 'pay_seed_49',
              paymentMethod: 'UPI (Care From Afar)',
              status: 'active',
              region: 'south',
              blessingTitle: 'Dawn Lamp Blessing & Inner Stillness',
              blessingNote: 'Amma, sending calm blessings from Mumbai.',
              shareToken: 'share-kamala-49-pass',
              assignedStaffId: 'staff-doc-1',
              assignedStaffName: 'Dr. Meera Nair, MD',
              assignedStaffRole: 'General Physician',
              sessionsTotal: 1,
              sessionsCompleted: 0,
              createdAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
            },
          ]}
          onCreateSponsorship={onCreateSponsorship}
          onPreviewLiveEta={onPreviewLiveEta}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getAllByText(/Monthly Care Pass/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Weekly Nursing Checkup/i)).toBeInTheDocument();
    expect(screen.getByText(/Weekly Physio Checkup/i)).toBeInTheDocument();

    const waLink = screen.getByRole('link', { name: /Share Live ETA on WhatsApp/i });
    expect(waLink).toHaveAttribute('target', '_blank');
    expect(waLink).toHaveAttribute('rel', 'noopener noreferrer');
    const href = waLink.getAttribute('href') || '';
    expect(href.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(href)).toContain('etaShare=share-kamala-49-pass');
    expect(decodeURIComponent(href)).toContain('Amma, sending calm blessings from Mumbai.');

    fireEvent.click(screen.getByRole('button', { name: /Preview Live ETA/i }));
    expect(onPreviewLiveEta).toHaveBeenCalledWith('share-kamala-49-pass');

    fireEvent.click(screen.getByRole('button', { name: /Sponsor ₹1149/i }));
    await waitFor(() => {
      expect(onCreateSponsorship).toHaveBeenCalled();
    });
  });

  it('renders PublicFamilyEtaModal with smooth live telemetry pulse indicators and ETA details', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        etaSnapshot: {
          sponsorshipId: 'spon-live-1',
          packageType: 'weekly_nursing_checkup',
          packageTitle: 'Weekly Nursing Checkup Pack',
          parentDisplayName: 'Kamala S.',
          parentCity: 'Bengaluru',
          sponsorFirstName: 'Aarav',
          sponsorCity: 'Mumbai',
          region: 'south',
          blessingTitle: 'Dawn Lamp Blessing & Inner Stillness',
          blessingNote: 'Amma, sending calm blessings from Mumbai.',
          sessionsTotal: 3,
          sessionsCompleted: 1,
          status: 'active',
          clinician: {
            name: 'Kavita Menon, BSc Nursing',
            roleTitle: 'Senior Home-Care Nurse',
            rating: 4.9,
            verificationStatus: 'verified',
            etaMinutes: 14,
            distanceKm: 2.3,
            trafficCondition: 'light',
            statusLabel: 'Clinician en route · 2.3 km away',
            updatedAt: new Date().toISOString(),
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const onClose = vi.fn();
    render(
      <PublicFamilyEtaModal shareToken="share-kamala-live" onClose={onClose} />,
    );

    expect(
      await screen.findByText(/Kavita Menon, BSc Nursing/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/14 min/i)).toBeInTheDocument();
    expect(screen.getByTestId('live-eta-radar-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('live-eta-badge-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('live-eta-route-pulse')).toBeInTheDocument();

    const waForward = screen.getByRole('link', { name: /Share on WhatsApp/i });
    expect(waForward).toHaveAttribute('target', '_blank');
    expect(waForward).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(
      screen.getByRole('button', { name: /Close live family ETA view/i }),
    );
    expect(onClose).toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it('renders ClinicalConsultationSummaryCard with diagnosis, prescriptions, follow-up instructions, and supports clinician editing', async () => {
    const onSaveSummary = vi.fn().mockResolvedValue(undefined);
    const onBookFollowUp = vi.fn();

    const sampleVisit = {
      id: 'visit-summary-ui-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: 'doctor-visit' as const,
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: '2026-12-10T10:00:00.000Z',
      address: 'Indiranagar, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      status: 'completed' as const,
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_ui_summary',
      paymentMethod: 'UPI (Grow-Life Pay)',
      symptomsNote: 'Evening sore throat & fatigue.',
      consultationSummary: {
        diagnosis: 'Acute Viral Pharyngitis · Mild Course',
        clinicalFindings: 'Clear chest auscultation; mild tonsillar redness.',
        vitalsSnapshot: 'BP 118/76 · SpO2 99%',
        prescriptions: [
          {
            medication: 'Paracetamol 500 mg',
            dosage: '1 tablet',
            frequency: 'Twice daily after food',
            duration: '3 days',
            notes: 'Take with warm water',
          },
        ],
        followUpInstructions:
          'Hydrate generously and repeat checkup in 4 days if fever recurs.',
        followUpDueAt: '2026-12-14T10:00:00.000Z',
        warningSigns: 'Seek urgent evaluation for high fever > 102°F.',
        recordedByName: 'Dr. Meera Nair, MD',
        recordedByRole: 'Senior General Physician',
        recordedAt: '2026-12-10T10:45:00.000Z',
      },
      reminderSent: true,
      createdAt: '2026-12-10T09:00:00.000Z',
    };

    render(
      <ClinicalConsultationSummaryCard
        visit={sampleVisit}
        canEdit={true}
        onSaveSummary={onSaveSummary}
        onBookFollowUp={onBookFollowUp}
      />,
    );

    expect(
      screen.getByTestId('consultation-summary-card-visit-summary-ui-1'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Acute Viral Pharyngitis/i)).toBeInTheDocument();
    expect(screen.getByText(/Paracetamol 500 mg/i)).toBeInTheDocument();
    expect(screen.getByText(/Twice daily after food/i)).toBeInTheDocument();
    expect(screen.getByText(/Hydrate generously/i)).toBeInTheDocument();
    expect(screen.getByText(/Seek urgent evaluation/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Schedule Follow-Up Visit/i }),
    );
    expect(onBookFollowUp).toHaveBeenCalledWith('doctor-visit');

    // Open clinician edit form & submit updated diagnosis
    fireEvent.click(screen.getByRole('button', { name: /Edit Summary/i }));
    const diagnosisInput = screen.getByLabelText(/Doctor Diagnosis \*/i);
    fireEvent.change(diagnosisInput, {
      target: { value: 'Resolved Upper Respiratory Infection' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Save Clinical Summary/i }),
    );

    await waitFor(() => {
      expect(onSaveSummary).toHaveBeenCalledWith(
        'visit-summary-ui-1',
        expect.objectContaining({
          diagnosis: 'Resolved Upper Respiratory Infection',
        }),
      );
    });
  });

  it('pins the 4 most common home services above the fold when no visit is on the way, and collapses secondary sections by default', () => {
    const sampleServices: ServiceOffering[] = [
      {
        id: 'doctor-visit',
        name: 'Doctor Visit & Medication',
        shortName: 'Doctor Visit',
        tagline: 'MBBS / MD clinician at home',
        standardPriceInr: 799,
        memberPriceInr: 799,
        durationMinutes: 45,
        imageUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
        includes: ['Bedside examination', 'Digital prescription'],
      },
      {
        id: 'nursing-care',
        name: 'Nursing Care & Vitals',
        shortName: 'Nursing Care',
        tagline: 'Licensed nurse support',
        standardPriceInr: 599,
        memberPriceInr: 599,
        durationMinutes: 60,
        imageUrl: '/src/assets/images/service_nursing_care_1795882004927.jpg',
        includes: ['IV care & vitals', 'Wound dressing'],
      },
      {
        id: 'physiotherapy',
        name: 'Physiotherapy & Rehab',
        shortName: 'Physiotherapy',
        tagline: 'Mobility & pain recovery',
        standardPriceInr: 699,
        memberPriceInr: 699,
        durationMinutes: 45,
        imageUrl: '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
        includes: ['Post-op rehab', 'Mobility assessment'],
      },
      {
        id: 'lab-test',
        name: 'Home Lab Diagnostics',
        shortName: 'Lab Tests',
        tagline: 'Doorstep blood & ECG checks',
        standardPriceInr: 499,
        memberPriceInr: 499,
        durationMinutes: 25,
        imageUrl: '/src/assets/images/service_lab_diagnostics_1795882005488.jpg',
        includes: ['NABL phlebotomy', 'Same-day reports'],
      },
      {
        id: 'panchakarma',
        name: 'Ayurveda & Panchakarma',
        shortName: 'Panchakarma',
        tagline: 'Ayurvedic therapies',
        standardPriceInr: 1299,
        memberPriceInr: 1299,
        durationMinutes: 60,
        imageUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
        includes: ['Dosha consultation', 'Herbal therapy'],
      },
    ];

    const sampleStaff: StaffMember[] = [
      {
        id: 'staff-doc-1',
        growLifeUserId: 'GRW-MD-2001',
        name: 'Dr. Meera Nair, MD',
        roleTitle: 'Senior General Physician',
        discipline: 'allopathic',
        qualificationLevel: 'postgraduate',
        qualificationDegree: 'MBBS, MD',
        isDoctor: true,
        specializations: ['General Medicine'],
        serviceIds: ['doctor-visit'],
        presentAvailabilityLabel: 'On Duty Now · 14 min away',
        completedVisits: 340,
        experienceYears: 9,
        rating: 4.9,
        ratingCount: 120,
        languagesSpoken: ['English', 'Hindi'],
        registrationNumber: 'KMC-84920',
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        dutyStatus: 'on_duty',
        walletBalanceInr: 200,
        currentLocation: {
          lat: 12.9784,
          lng: 77.6408,
          headingDeg: 90,
          speedKmh: 28,
          etaMinutes: 14,
          statusLabel: 'On duty',
          updatedAt: new Date().toISOString(),
        },
      },
    ];

    const onBookService = vi.fn();

    render(
      <LanguageProvider>
        <OverviewSection
          services={sampleServices}
          facilitiesCatalog={[]}
          selectedFacilityIds={[]}
          staffList={sampleStaff}
          visits={[]}
          walletTransactions={[]}
          settlementSummary={null}
          dailyPerformance={[]}
          reviewReelsCount={4}
          recordsCount={2}
          currentUser={buildPatientUser()}
          onBookService={onBookService}
          onBookSpecialist={vi.fn()}
          onToggleFacility={vi.fn()}
          onActivateCarePass={vi.fn()}
          onTopUpWallet={vi.fn()}
          onToggleSubscriptionDemo={vi.fn().mockResolvedValue(undefined)}
          onRotateSafetyPin={vi.fn().mockResolvedValue(undefined)}
          onToggleWalletLock={vi.fn().mockResolvedValue(undefined)}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onTrackVisit={vi.fn()}
          onMessageStaff={vi.fn()}
          onSendReminder={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onSubmitVisitFeedback={vi.fn().mockResolvedValue(undefined)}
          onCreateSponsorship={vi.fn().mockResolvedValue(null)}
          onPreviewLiveEta={vi.fn()}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const priorityServices = screen.getByTestId('home-priority-top-services');
    expect(priorityServices).toBeInTheDocument();
    expect(screen.queryByTestId('home-priority-active-visit')).not.toBeInTheDocument();
    expect(priorityServices).toHaveTextContent('Doctor Visit');
    expect(priorityServices).toHaveTextContent('Nursing Care');
    expect(priorityServices).toHaveTextContent('Physiotherapy');
    expect(priorityServices).toHaveTextContent('Lab Tests');
    expect(priorityServices).not.toHaveTextContent('Panchakarma');

    fireEvent.click(priorityServices.querySelector('button[class*="grow-life-card-lift"]')!);
    expect(onBookService).toHaveBeenCalledWith('doctor-visit');

    // Secondary sections start collapsed so the Home feed stays short and scannable
    const videoCard = screen.getByTestId('collapsible-video-reels');
    const mantrasCard = screen.getByTestId('collapsible-mantras');
    const lookupCard = screen.getByTestId('collapsible-lookup-picks');
    const sponsorCard = screen.getByTestId('collapsible-care-from-afar');
    const circleCard = screen.getByTestId('collapsible-care-circle');

    expect(
      mantrasCard.querySelector('button[aria-expanded]'),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      lookupCard.querySelector('button[aria-expanded]'),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      videoCard.querySelector('button[aria-expanded]'),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      sponsorCard.querySelector('button[aria-expanded]'),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      circleCard.querySelector('button[aria-expanded]'),
    ).toHaveAttribute('aria-expanded', 'false');

    // Expanding Mantras reveals the compact sanctuary player
    fireEvent.click(mantrasCard.querySelector('button[aria-expanded]')!);
    expect(
      mantrasCard.querySelector('button[aria-expanded]'),
    ).toHaveAttribute('aria-expanded', 'true');

    // Expanding User ID lookup reveals the lookup form
    fireEvent.click(lookupCard.querySelector('button[aria-expanded]')!);
    expect(
      lookupCard.querySelector('button[aria-expanded]'),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('pins the compact "Dr. Meera is 14 min away" Track/Call card above the fold when an active visit is en route', async () => {
    const enRouteVisit: VisitRecord = {
      id: 'visit-en-route-priority-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: new Date().toISOString(),
      address: 'Indiranagar, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      status: 'en_route',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_priority_1',
      paymentMethod: 'UPI',
      symptomsNote: 'Fever and sore throat',
      routeMetrics: {
        distanceKm: 3.4,
        etaMinutes: 14,
        trafficCondition: 'Moderate',
        trafficDelayMinutes: 2,
        fareInr: 799,
        staffNetPayoutInr: 799,
        advisory: 'Arriving along 100 Feet Road.',
        updatedAt: new Date().toISOString(),
      },
      reminderSent: true,
      createdAt: new Date().toISOString(),
    };

    const onTrackVisit = vi.fn();
    const onMessageStaff = vi.fn();

    render(
      <LanguageProvider>
        <OverviewSection
          services={[]}
          facilitiesCatalog={[]}
          selectedFacilityIds={[]}
          staffList={[]}
          visits={[enRouteVisit]}
          walletTransactions={[]}
          settlementSummary={null}
          dailyPerformance={[]}
          reviewReelsCount={2}
          recordsCount={1}
          currentUser={buildPatientUser()}
          onBookService={vi.fn()}
          onBookSpecialist={vi.fn()}
          onToggleFacility={vi.fn()}
          onActivateCarePass={vi.fn()}
          onTopUpWallet={vi.fn()}
          onToggleSubscriptionDemo={vi.fn().mockResolvedValue(undefined)}
          onRotateSafetyPin={vi.fn().mockResolvedValue(undefined)}
          onToggleWalletLock={vi.fn().mockResolvedValue(undefined)}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onTrackVisit={onTrackVisit}
          onMessageStaff={onMessageStaff}
          onSendReminder={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onSubmitVisitFeedback={vi.fn().mockResolvedValue(undefined)}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const activeCard = screen.getByTestId('home-priority-active-visit');
    expect(activeCard).toBeInTheDocument();
    expect(screen.queryByTestId('home-priority-top-services')).not.toBeInTheDocument();
    expect(activeCard).toHaveTextContent('Dr. Meera is 14 min away');
    expect(screen.getByTestId('active-visit-live-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('active-visit-route-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('snapshot-live-dispatch-pulse')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Track$/i }));
    expect(onTrackVisit).toHaveBeenCalledWith('staff-doc-1');

    fireEvent.click(
      within(activeCard).getByRole('button', { name: /Call Dr\. Meera Nair, MD/i }),
    );
    expect(await screen.findByTestId('voice-call-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open Text Chat Instead/i }));
    expect(onMessageStaff).toHaveBeenCalledWith(
      'staff-doc-1',
      'visit-en-route-priority-1',
      'user-patient-1',
    );

    fireEvent.click(within(activeCard).getByRole('button', { name: /Visit Info/i }));
    expect(await screen.findByTestId('visit-info-modal')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Open Visit E-Consent & Complete Care Actions/i }),
    );
    expect(
      await screen.findByTestId('visit-card-live-pulse-visit-en-route-priority-1'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('clinician-dispatch-eta-card-visit-en-route-priority-1'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('visit-stepper-live-pulse')).toBeInTheDocument();
  });

  it('renders 1-tap Book Again buttons on completed visit cards and inside ClinicalConsultationSummaryCard', async () => {
    const completedVisit: VisitRecord = {
      id: 'visit-completed-rebook-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      familyMemberId: 'fam-mom-1',
      familyMemberName: 'Kamala Sharma',
      familyRelationship: 'parent',
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: '2026-12-08T10:00:00.000Z',
      address: 'Flat 4B, Koramangala, Bengaluru',
      patientCoords: { lat: 12.9352, lng: 77.6245 },
      status: 'completed',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_completed_1',
      paymentMethod: 'UPI',
      symptomsNote: 'BP monitoring checkup',
      consultationSummary: {
        diagnosis: 'Controlled Essential Hypertension',
        prescriptions: [
          {
            medication: 'Amlodipine 5 mg',
            dosage: '1 tablet',
            frequency: 'Once daily morning',
            duration: '30 days',
          },
        ],
        followUpInstructions: 'Review BP log again in 2 weeks.',
        recordedByName: 'Dr. Meera Nair, MD',
        recordedByRole: 'Senior General Physician',
        recordedAt: '2026-12-08T10:40:00.000Z',
      },
      reminderSent: true,
      createdAt: '2026-12-08T09:00:00.000Z',
    };

    const onBookAgainVisit = vi.fn();

    render(
      <LanguageProvider>
        <OverviewSection
          services={[]}
          facilitiesCatalog={[]}
          selectedFacilityIds={[]}
          staffList={[]}
          visits={[completedVisit]}
          walletTransactions={[]}
          settlementSummary={null}
          dailyPerformance={[]}
          reviewReelsCount={1}
          recordsCount={1}
          currentUser={buildPatientUser()}
          focusedModeRequest={{ mode: 'visits', visitId: completedVisit.id, nonce: 1 }}
          onBookService={vi.fn()}
          onBookSpecialist={vi.fn()}
          onBookAgainVisit={onBookAgainVisit}
          onToggleFacility={vi.fn()}
          onActivateCarePass={vi.fn()}
          onTopUpWallet={vi.fn()}
          onToggleSubscriptionDemo={vi.fn().mockResolvedValue(undefined)}
          onRotateSafetyPin={vi.fn().mockResolvedValue(undefined)}
          onToggleWalletLock={vi.fn().mockResolvedValue(undefined)}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onTrackVisit={vi.fn()}
          onMessageStaff={vi.fn()}
          onSendReminder={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onSubmitVisitFeedback={vi.fn().mockResolvedValue(undefined)}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    // Wait for lazy Visits workspace to mount before checking completed card states
    fireEvent.click(await screen.findByTestId('book-again-card-visit-completed-rebook-1'));
    expect(onBookAgainVisit).toHaveBeenNthCalledWith(1, completedVisit);

    // Completed visits stay calm without live pulsing dispatch indicators
    expect(
      screen.queryByTestId('visit-card-live-pulse-visit-completed-rebook-1'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('visit-card-scheduled-pulse-visit-completed-rebook-1'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('visit-stepper-live-pulse')).not.toBeInTheDocument();

    // Book Again inside ClinicalConsultationSummaryCard
    fireEvent.click(
      screen.getByTestId('consultation-book-again-visit-completed-rebook-1'),
    );
    expect(onBookAgainVisit).toHaveBeenNthCalledWith(2, completedVisit);

    // Book Again inside expanded visit card actions
    fireEvent.click(screen.getByTestId('book-again-expanded-visit-completed-rebook-1'));
    expect(onBookAgainVisit).toHaveBeenNthCalledWith(3, completedVisit);
  });

  it('pre-fills clinician, visit home address, and family care profile in BookingModal Express Rebook mode leaving only time slot and payment confirmation', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          orderId: 'order_rebook_1',
          amountInr: 799,
          amountPaise: 79900,
          signature: 'sig_rebook_1',
          provider: 'sandbox',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const userWithFamily: UserProfile = {
      ...buildPatientUser(),
      policyConsent: {
        version: '2026.1',
        acceptedAt: new Date().toISOString(),
        role: 'patient',
        zeroNegligenceAck: true,
      },
      familyMembers: [
        {
          id: 'fam-mom-1',
          name: 'Kamala Sharma',
          relationship: 'parent',
          ageYears: 68,
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const staffList: StaffMember[] = [
      {
        id: 'staff-doc-1',
        growLifeUserId: 'GRW-MD-2001',
        name: 'Dr. Meera Nair, MD',
        roleTitle: 'Senior General Physician',
        discipline: 'allopathic',
        qualificationLevel: 'postgraduate',
        qualificationDegree: 'MBBS, MD',
        isDoctor: true,
        homeVisitFeeInr: 799,
        specializations: ['General Medicine'],
        serviceIds: ['doctor-visit'],
        presentAvailabilityLabel: 'On Duty Now',
        completedVisits: 340,
        experienceYears: 9,
        rating: 4.9,
        languagesSpoken: ['English', 'Hindi'],
        registrationNumber: 'KMC-84920',
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        dutyStatus: 'on_duty',
        availableSlots: [
          {
            id: 'slot-evening',
            label: 'Evening Window',
            startHm: '17:00',
            endHm: '20:00',
            enabled: true,
          },
        ],
        currentLocation: {
          lat: 12.9784,
          lng: 77.6408,
          headingDeg: 90,
          speedKmh: 25,
          etaMinutes: 14,
          statusLabel: 'On duty',
          updatedAt: new Date().toISOString(),
        },
      },
    ];

    const services: ServiceOffering[] = [
      {
        id: 'doctor-visit',
        name: 'Doctor Visit & Medication',
        shortName: 'Doctor Visit',
        tagline: 'Qualified clinician at home',
        standardPriceInr: 799,
        memberPriceInr: 799,
        durationMinutes: 45,
        imageUrl: '/src/assets/images/doctor_allopathic_portrait_1795966764478.jpg',
        includes: ['Bedside examination'],
      },
    ];

    const onStartPaymentOrder = vi.fn();

    render(
      <BookingModal
        open={true}
        initialServiceId="doctor-visit"
        initialStaffId="staff-doc-1"
        initialFamilyMemberId="fam-mom-1"
        initialAddress="Flat 4B, Koramangala, Bengaluru"
        initialClinicianName="Dr. Meera Nair, MD"
        expressRebook={true}
        services={services}
        facilitiesCatalog={[]}
        staffList={staffList}
        currentUser={userWithFamily}
        authToken="token-patient-1"
        onClose={vi.fn()}
        onActivateCarePass={vi.fn()}
        onTopUpWallet={vi.fn()}
        onStartPaymentOrder={onStartPaymentOrder}
      />,
    );

    const summary = screen.getByTestId('booking-rebook-summary');
    expect(summary).toHaveTextContent('Dr. Meera Nair, MD');
    expect(summary).toHaveTextContent('Kamala Sharma');
    expect(summary).toHaveTextContent('Flat 4B, Koramangala, Bengaluru');

    // Redundant steps are hidden by default until user taps Edit Details
    expect(screen.queryByText('1. Select Service')).not.toBeInTheDocument();
    expect(screen.queryByText('5. Home Address')).not.toBeInTheDocument();

    // Time slot & Payment confirmation are immediately ready
    expect(screen.getByText(/Evening Window/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue to Pay ₹799/i }));

    await waitFor(() => {
      expect(onStartPaymentOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 'order_rebook_1',
          pendingBooking: expect.objectContaining({
            serviceId: 'doctor-visit',
            staffId: 'staff-doc-1',
            address: 'Flat 4B, Koramangala, Bengaluru',
            familyMemberId: 'fam-mom-1',
            slotId: 'slot-evening',
          }),
        }),
      );
    });

    vi.unstubAllGlobals();
  });

  it('toggles Easy Elder Mode beside the language switcher to scale fonts, enforce 48px+ high-contrast buttons, and hide advanced admin/settlement details', async () => {
    document.documentElement.classList.remove('grow-life-senior-mode');

    const adminUser: UserProfile = {
      ...buildPatientUser(),
      id: 'user-admin-1',
      growLifeUserId: 'GRW-AD-9001',
      name: 'Neha Kulkarni',
      role: 'admin',
    };

    const dailyBatch: DailySettlementBatch = {
      batchDate: '2026-12-11',
      nextAutoRunAt: '2026-12-11T18:29:00.000Z',
      lastRunAt: null,
      autoBatchEnabled: true,
      totalPlatformWalletBalanceInr: 4500,
      patientWalletsTotalInr: 2000,
      staffWalletsTotalInr: 2000,
      adminWalletsTotalInr: 500,
      pendingStaffPayoutsTotalInr: 799,
      totalStaffFeeDeductedInr: 5,
      disbursedTodayTotalInr: 0,
      staffRows: [],
    };

    const settlementSummary: SettlementSummary = {
      totalGrossInr: 799,
      escrowHeldInr: 0,
      settledToStaffInr: 799,
      refundedInr: 0,
      platformCommissionInr: 0,
      dualWalletFeesInr: 10,
      monthlyRechargeRevenueInr: 49,
      gatewayFeesInr: 15.98,
      netPlatformProfitInr: 43.02,
      activeSubscribersCount: 1,
    };

    render(
      <LanguageProvider>
        <div>
          <div data-testid="control-strip">
            <LanguageSwitcher />
            <ElderModeToggle />
          </div>
          <OverviewSection
            services={[]}
            facilitiesCatalog={[]}
            selectedFacilityIds={[]}
            staffList={[]}
            visits={[]}
            walletTransactions={[]}
            settlementSummary={settlementSummary}
            dailyPerformance={[]}
            dailySettlementBatch={dailyBatch}
            reviewReelsCount={0}
            recordsCount={0}
            currentUser={adminUser}
            focusedModeRequest={{ mode: 'wallet', nonce: 1 }}
            onBookService={vi.fn()}
            onBookSpecialist={vi.fn()}
            onToggleFacility={vi.fn()}
            onActivateCarePass={vi.fn()}
            onTopUpWallet={vi.fn()}
            onToggleSubscriptionDemo={vi.fn().mockResolvedValue(undefined)}
            onRotateSafetyPin={vi.fn().mockResolvedValue(undefined)}
            onToggleWalletLock={vi.fn().mockResolvedValue(undefined)}
            onOpenVideoConsult={vi.fn()}
            onOpenReviewReels={vi.fn()}
            onOpenPolicies={vi.fn()}
            onOpenDpCapture={vi.fn()}
            onTrackVisit={vi.fn()}
            onMessageStaff={vi.fn()}
            onSendReminder={vi.fn().mockResolvedValue(undefined)}
            onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
            onSubmitVisitFeedback={vi.fn().mockResolvedValue(undefined)}
            onRunDailySettlement={vi.fn().mockResolvedValue(undefined)}
            onToggleAutoDailySettlement={vi.fn().mockResolvedValue(undefined)}
            onOpenAuth={vi.fn()}
          />
        </div>
      </LanguageProvider>,
    );

    const toggle = screen.getByTestId('elder-mode-toggle');
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(document.documentElement.classList.contains('grow-life-senior-mode')).toBe(false);
    expect(await screen.findByText(/Automated Daily Settlement/i)).toBeInTheDocument();
    expect(screen.getByText(/Escrow, Staff Payouts & Platform Revenue/i)).toBeInTheDocument();

    // Toggle Easy View ON
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle.className).toContain('min-h-[48px]');
    expect(toggle.className).toContain('bg-slate-950');
    expect(document.documentElement.classList.contains('grow-life-senior-mode')).toBe(true);
    expect(window.localStorage.getItem('grow_life_senior_easy_mode')).toBe('true');

    // Advanced admin & settlement details hidden in Easy View
    expect(screen.queryByText(/Automated Daily Settlement/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Escrow, Staff Payouts & Platform Revenue/i)).not.toBeInTheDocument();

    // Clean up root class
    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains('grow-life-senior-mode')).toBe(false);
  });

  it('speaks Clinical Consultation Summary (diagnosis, medicine timings, follow-up instructions) in the chosen language via speech synthesis', () => {
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    const utterances: Array<{ text: string; lang: string }> = [];

    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
        utterances.push(this);
      }
    }

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: speakSpy,
        cancel: cancelSpy,
        getVoices: () => [],
      },
    });

    const visit: VisitRecord = {
      id: 'visit-listen-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: '2026-12-08T10:00:00.000Z',
      address: 'Flat 4B, Koramangala, Bengaluru',
      patientCoords: { lat: 12.9352, lng: 77.6245 },
      status: 'completed',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_listen_1',
      paymentMethod: 'UPI',
      symptomsNote: 'Mild cough and fever',
      consultationSummary: {
        diagnosis: 'Acute Viral Upper Respiratory Infection',
        prescriptions: [
          {
            medication: 'Paracetamol 650 mg',
            dosage: '1 tablet',
            frequency: 'Twice daily after meals',
            duration: '3 days',
          },
        ],
        followUpInstructions: 'Drink warm fluids and rest for 48 hours.',
        recordedByName: 'Dr. Meera Nair, MD',
        recordedByRole: 'Senior General Physician',
        recordedAt: '2026-12-08T10:45:00.000Z',
      },
      reminderSent: true,
      createdAt: '2026-12-08T09:00:00.000Z',
    };

    try {
      render(
        <LanguageProvider>
          <div>
            <LanguageSwitcher />
            <ClinicalConsultationSummaryCard visit={visit} />
          </div>
        </LanguageProvider>,
      );

      // English Listen click
      const listenBtn = screen.getByTestId('listen-consultation-visit-listen-1');
      fireEvent.click(listenBtn);

      expect(speakSpy).toHaveBeenCalledTimes(1);
      expect(utterances[0].lang).toBe('en-IN');
      expect(utterances[0].text).toContain('Acute Viral Upper Respiratory Infection');
      expect(utterances[0].text).toContain('Paracetamol 650 mg');
      expect(utterances[0].text).toContain('Twice daily after meals');
      expect(utterances[0].text).toContain('Drink warm fluids and rest for 48 hours.');

      // Click again stops speech
      fireEvent.click(listenBtn);
      expect(cancelSpy).toHaveBeenCalled();

      // Switch to Hindi and Listen again
      fireEvent.click(screen.getByRole('button', { name: /Switch language to Hindi/i }));
      const hindiListenBtn = screen.getByTestId('listen-consultation-visit-listen-1');
      expect(hindiListenBtn).toHaveTextContent('सुनें');
      fireEvent.click(hindiListenBtn);

      expect(speakSpy).toHaveBeenCalledTimes(2);
      expect(utterances[1].lang).toBe('hi-IN');
      expect(utterances[1].text).toContain('निदान: Acute Viral Upper Respiratory Infection');
      expect(utterances[1].text).toContain('Paracetamol 650 mg');
      expect(utterances[1].text).toContain('आगे के निर्देश: Drink warm fluids and rest for 48 hours.');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('speaks Medication Reminders schedule and individual medicine timings in the chosen language', () => {
    const speakSpy = vi.fn();
    const cancelSpy = vi.fn();
    const utterances: Array<{ text: string; lang: string }> = [];

    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
        utterances.push(this);
      }
    }

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: speakSpy,
        cancel: cancelSpy,
        getVoices: () => [],
      },
    });

    const meds: MedicationPlan[] = [
      {
        id: 'med-listen-1',
        patientId: 'user-patient-1',
        patientName: 'Aarav Sharma',
        medicineName: 'Metformin 500 mg',
        dosage: '1 tablet',
        frequency: 'twice_daily',
        mealTiming: 'after_food',
        reminderTimes: ['08:30', '20:30'],
        pushEnabled: true,
        prescribedBy: 'Dr. Meera Nair, MD',
        instructions: 'Take with a full glass of water',
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    window.localStorage.setItem('grow_life_app_language', 'Hindi');

    try {
      render(
        <LanguageProvider>
          <MedicationTrackerPanel
            currentUser={buildPatientUser()}
            medications={meds}
            medicationLogs={[]}
            pushPermission="granted"
            onRequestPushPermission={vi.fn().mockResolvedValue(undefined)}
            onAddMedication={vi.fn().mockResolvedValue(undefined)}
            onUpdateMedicationPhoto={vi.fn().mockResolvedValue(undefined)}
            onTogglePush={vi.fn().mockResolvedValue(undefined)}
            onToggleActive={vi.fn().mockResolvedValue(undefined)}
            onLogIntake={vi.fn().mockResolvedValue(undefined)}
            onTriggerTestPush={vi.fn().mockResolvedValue(undefined)}
          />
        </LanguageProvider>,
      );

      // Single medication card Listen button in Hindi
      const singleBtn = screen.getByTestId('listen-medication-med-listen-1');
      expect(singleBtn).toHaveTextContent('सुनें');
      fireEvent.click(singleBtn);

      expect(speakSpy).toHaveBeenCalledTimes(1);
      expect(utterances[0].lang).toBe('hi-IN');
      expect(utterances[0].text).toContain('Metformin 500 mg');
      expect(utterances[0].text).toContain('खाने के बाद');
      expect(utterances[0].text).toContain('08:30, 20:30');
      expect(utterances[0].text).toContain('Take with a full glass of water');

      // Schedule-wide Listen button in hero
      const allBtn = screen.getByTestId('listen-all-medications');
      fireEvent.click(allBtn);

      expect(speakSpy).toHaveBeenCalledTimes(2);
      expect(utterances[1].lang).toBe('hi-IN');
      expect(utterances[1].text).toContain('Metformin 500 mg');

      // Re-click stops reading
      fireEvent.click(allBtn);
      expect(cancelSpy).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('caches Visits, Consultation Summaries, Emergency Contacts, and Daily Medicines offline with a quiet "Saved offline · Updated 5m ago" note until connection returns', async () => {
    const fiveMinutesAgoIso = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const cachedPatient = buildPatientUser();

    const cachedVisit: VisitRecord = {
      id: 'visit-offline-summary-1',
      patientId: cachedPatient.id,
      patientName: cachedPatient.name,
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: '2026-04-02T09:30:00.000Z',
      address: cachedPatient.address,
      patientCoords: cachedPatient.coords,
      status: 'completed',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_offline_1',
      paymentMethod: 'UPI',
      symptomsNote: 'Fever and dehydration',
      reminderSent: true,
      createdAt: fiveMinutesAgoIso,
      consultationSummary: {
        diagnosis: 'Seasonal viral fever with mild dehydration',
        clinicalFindings: 'Temp 100.4 F, hydrated with ORS',
        prescriptions: [
          {
            medication: 'Paracetamol 650mg',
            dosage: '1 tablet',
            frequency: 'SOS (max 3 daily)',
            duration: '3 days',
            notes: 'After food',
          },
        ],
        followUpInstructions: 'Drink 2.5L fluids daily and recheck in 48 hours',
        warningSigns: 'Seek immediate care if fever crosses 103 F',
        recordedByName: 'Dr. Meera Nair, MD',
        recordedAt: fiveMinutesAgoIso,
      },
    };

    const cachedMed: MedicationPlan = {
      id: 'med-offline-1',
      patientId: cachedPatient.id,
      patientName: cachedPatient.name,
      medicineName: 'Metformin 500 mg',
      dosage: '1 tablet',
      frequency: 'twice_daily',
      mealTiming: 'after_food',
      reminderTimes: ['08:00', '20:00'],
      pushEnabled: true,
      prescribedBy: 'Dr. Meera Nair, MD',
      instructions: 'Take after breakfast and dinner',
      active: true,
      createdAt: fiveMinutesAgoIso,
      updatedAt: fiveMinutesAgoIso,
    };

    const customContacts = [
      {
        id: 'emg-custom-family-1',
        name: 'Rohan Sharma (Son)',
        relationshipOrRole: 'Primary Family Contact',
        phone: '+91-9876543210',
        category: 'family' as const,
        isCustom: true,
      },
    ];

    saveOfflineCareSnapshot({
      userProfileSnapshot: buildUserProfileSnapshot(cachedPatient),
      visits: [cachedVisit],
      medications: [cachedMed],
      medicationLogs: [],
      customEmergencyContacts: customContacts,
      emergencyContacts: buildEmergencyContactsList({
        customContacts,
        visits: [cachedVisit],
      }),
      updatedAt: fiveMinutesAgoIso,
    });

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network offline')),
    );

    try {
      render(<App />);

      // 1. Quiet global offline note shows "Saved offline · Updated 5m ago"
      const globalOffline = await screen.findByTestId('global-offline-indicator');
      expect(globalOffline).toHaveTextContent('Saved offline · Updated 5m ago');

      // 2. Emergency Contacts card is visible offline with cached 108, Care Desk, custom family contact & quiet offline note
      const emergencyCard = await screen.findByTestId('emergency-contacts-card');
      expect(emergencyCard).toHaveTextContent('108');
      expect(emergencyCard).toHaveTextContent('+91-80-4568-9101');
      expect(emergencyCard).toHaveTextContent('Rohan Sharma (Son)');
      expect(screen.getByTestId('emergency-offline-saved-note')).toHaveTextContent(
        'Saved offline · Updated 5m ago',
      );

      // 3. Switch to Visits sub-tab -> view cached Visit & Consultation Summary (Diagnosis & Prescriptions)
      fireEvent.click(screen.getByRole('button', { name: /^My Visits \(1\)$/i }));
      expect(await screen.findByTestId('visits-offline-saved-note')).toHaveTextContent(
        'Saved offline · Updated 5m ago',
      );

      const completedBtns = screen.getAllByRole('button', { name: /^Completed/i });
      fireEvent.click(completedBtns[completedBtns.length - 1]);
      const visitSummaryRow = await screen.findByText(/Doctor Visit & Medication/i);
      fireEvent.click(visitSummaryRow.closest('button')!);

      expect(
        await screen.findByText('Seasonal viral fever with mild dehydration'),
      ).toBeInTheDocument();
      expect(screen.getByText(/Paracetamol 650mg/i)).toBeInTheDocument();
      expect(
        screen.getByTestId('consultation-offline-note-visit-offline-summary-1'),
      ).toHaveTextContent('Saved offline · Updated 5m ago');

      // 4. Switch to Daily Medicines via bottom nav -> cached medicines are viewable offline even without authToken
      const bottomNav = screen.getByRole('navigation', { name: /Bottom navigation toggle/i });
      fireEvent.click(within(bottomNav).getByRole('button', { name: /^Medication Tracker$/i }));
      expect((await screen.findAllByText('Metformin 500 mg')).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByTestId('medications-offline-saved-note')).toHaveTextContent(
        'Saved offline · Updated 5m ago',
      );

      // 5. Connection returns -> quiet offline notes disappear automatically
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      fireEvent(window, new Event('online'));

      await waitFor(() => {
        expect(screen.queryByTestId('global-offline-indicator')).not.toBeInTheDocument();
        expect(screen.queryByTestId('medications-offline-saved-note')).not.toBeInTheDocument();
      });
    } finally {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      vi.unstubAllGlobals();
    }
  });

  it('adds custom emergency contacts offline and clears personal care cache while keeping national emergency helplines', () => {
    const onAdd = vi.fn();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    try {
      render(
        <LanguageProvider>
          <EmergencyContactsCard
            contacts={DEFAULT_EMERGENCY_CONTACTS}
            offlineUpdatedAt={fiveMinAgo}
            onAddContact={onAdd}
          />
        </LanguageProvider>,
      );

      expect(screen.getByTestId('emergency-offline-saved-note')).toHaveTextContent(
        'Saved offline · Updated 5m ago',
      );

      fireEvent.click(screen.getByTestId('add-emergency-contact-toggle'));
      fireEvent.change(screen.getByPlaceholderText(/Contact name/i), {
        target: { value: 'Dr. Kapoor' },
      });
      fireEvent.change(screen.getByPlaceholderText(/\+91 98/i), {
        target: { value: '+91-9988776655' },
      });
      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      expect(onAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Dr. Kapoor',
          phone: '+91-9988776655',
        }),
      );

      saveOfflineCareSnapshot({
        userProfileSnapshot: buildUserProfileSnapshot(buildPatientUser()),
        visits: [],
        medications: [],
        updatedAt: fiveMinAgo,
      });
      clearPersonalOfflineCareCache();
      const cleared = loadOfflineCareSnapshot();
      expect(cleared.userProfileSnapshot).toBeNull();
      expect(cleared.visits).toHaveLength(0);
      expect(cleared.medications).toHaveLength(0);
      expect(cleared.emergencyContacts.some((c) => c.phone === '108')).toBe(true);
    } finally {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
    }
  });

  it('builds Health Vault PDF report payload and generates a valid formatted PDF containing medical visit summaries and care logs', async () => {
    const patient = buildPatientUser();
    const visitWithSummary: VisitRecord = {
      id: 'visit-pdf-1',
      patientId: patient.id,
      patientName: patient.name,
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Home Visit',
      staffId: 'staff-1',
      staffName: 'Dr. Meera Krishnan',
      staffRole: 'MBBS General Physician',
      scheduledAt: '2026-12-10T10:30:00.000Z',
      address: '42 Indiranagar 12th Main, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      status: 'completed',
      amountPaidInr: 799,
      memberDiscountApplied: true,
      paymentId: 'pay-pdf-1',
      paymentMethod: 'Grow-Life Wallet',
      symptomsNote: 'High fever and cough since yesterday',
      reminderSent: true,
      createdAt: '2026-12-10T09:00:00.000Z',
      consultationSummary: {
        diagnosis: 'Acute viral upper respiratory infection',
        clinicalFindings: 'Temp 100.4F, mild pharyngeal erythema',
        vitalsSnapshot: 'BP 118/76 · SpO2 98%',
        prescriptions: [
          {
            medication: 'Paracetamol 650mg',
            dosage: '1 tablet',
            frequency: 'Every 8 hours SOS fever',
            duration: '3 days',
          },
        ],
        followUpInstructions: 'Warm saline gargles and hydration for 48 hours.',
        recordedByName: 'Dr. Meera Krishnan',
        recordedByRole: 'MBBS General Physician',
        recordedAt: '2026-12-10T11:15:00.000Z',
      },
    };

    const medPlan: MedicationPlan = {
      id: 'med-pdf-1',
      patientId: patient.id,
      patientName: patient.name,
      medicineName: 'Metformin 500 mg',
      dosage: '1 tablet',
      frequency: 'twice_daily',
      mealTiming: 'after_food',
      reminderTimes: ['08:00', '20:00'],
      pushEnabled: true,
      active: true,
      prescribedBy: 'Dr. Meera Krishnan',
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    };

    const medLog: MedicationIntakeLog = {
      id: 'log-pdf-1',
      medicationId: medPlan.id,
      patientId: patient.id,
      medicineName: 'Metformin 500 mg',
      dosage: '1 tablet',
      scheduledTime: '08:00',
      status: 'taken',
      takenAt: '2026-12-11T08:10:00.000Z',
      note: 'Taken after breakfast',
      loggedByName: patient.name,
    };

    const payload = buildHealthVaultReportPayload({
      currentUser: patient,
      activeFamilyProfileId: 'self',
      visits: [visitWithSummary],
      medications: [medPlan],
      medicationLogs: [medLog],
      wellnessGoals: [],
      records: [],
      decryptedById: {},
      auditLogs: [],
    });

    expect(payload.visits).toHaveLength(1);
    expect(payload.visits[0]?.summary?.diagnosis).toBe(
      'Acute viral upper respiratory infection',
    );
    expect(payload.medications).toHaveLength(1);
    expect(payload.medicationLogs).toHaveLength(1);

    const exported = await exportHealthVaultPdf(
      {
        currentUser: patient,
        activeFamilyProfileId: 'self',
        visits: [visitWithSummary],
        medications: [medPlan],
        medicationLogs: [medLog],
        wellnessGoals: [],
        records: [],
        decryptedById: {},
        auditLogs: [],
      },
      {
        includeVisits: true,
        includeCareLogs: true,
        includeVaultRecords: true,
        includeAccessLog: false,
        download: false,
      },
    );

    expect(exported.fileName).toMatch(/^growlife-health-vault-self-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(exported.pageCount).toBeGreaterThanOrEqual(1);
    expect(exported.byteSize).toBeGreaterThan(800);
    expect(exported.counts.visits).toBe(1);
    expect(exported.counts.medications).toBe(1);
    expect(exported.counts.medicationLogs).toBe(1);

    const headerText = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsText(exported.blob.slice(0, 16));
    });
    expect(headerText.startsWith('%PDF-')).toBe(true);
  });

  it('exports medical visit summaries and care logs as a formatted PDF directly from HealthVaultSection', async () => {
    const patient = buildPatientUser();
    const visit: VisitRecord = {
      id: 'visit-ui-pdf-1',
      patientId: patient.id,
      patientName: patient.name,
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Home Visit',
      staffId: 'staff-1',
      staffName: 'Dr. Meera Krishnan',
      staffRole: 'General Physician',
      scheduledAt: '2026-12-10T10:30:00.000Z',
      address: '42 Indiranagar 12th Main, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      status: 'completed',
      amountPaidInr: 799,
      memberDiscountApplied: true,
      paymentId: 'pay-ui-pdf-1',
      paymentMethod: 'Grow-Life Wallet',
      symptomsNote: 'Routine blood pressure review',
      reminderSent: true,
      clinicalSummary: 'Mild hypertension follow-up — stable vitals',
      medicationsDispensed: ['Amlodipine 5mg'],
      createdAt: '2026-12-10T09:00:00.000Z',
    };
    const medPlan: MedicationPlan = {
      id: 'med-ui-pdf-1',
      patientId: patient.id,
      patientName: patient.name,
      medicineName: 'Amlodipine 5mg',
      dosage: '1 tablet',
      frequency: 'once_daily',
      mealTiming: 'after_food',
      reminderTimes: ['09:00'],
      pushEnabled: true,
      active: true,
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
    };

    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-pdf-url');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      render(
        <LanguageProvider>
          <HealthVaultSection
            currentUser={patient}
            authToken="test-token"
            visits={[visit]}
            records={[]}
            auditLogs={[]}
            medications={[medPlan]}
            medicationLogs={[]}
            wellnessGoals={[]}
            pushPermission="granted"
            activeFamilyProfileId="self"
            onSelectFamilyProfile={vi.fn()}
            onRequestPushPermission={vi.fn(async () => {})}
            onAddMedication={vi.fn(async () => {})}
            onUpdateMedicationPhoto={vi.fn(async () => {})}
            onToggleMedicationPush={vi.fn(async () => {})}
            onToggleMedicationActive={vi.fn(async () => {})}
            onLogMedicationIntake={vi.fn(async () => {})}
            onTriggerMedicationPush={vi.fn(async () => {})}
            onRefreshVault={vi.fn(async () => {})}
            onRequireAuth={vi.fn()}
          />
        </LanguageProvider>,
      );

      fireEvent.click(screen.getByTestId('vault-export-pdf-btn'));
      const modal = await screen.findByTestId('vault-export-pdf-modal');
      expect(modal).toHaveTextContent('Medical Visit Summaries & Consultations (1)');
      expect(modal).toHaveTextContent('Daily Medicines & Care Logs (1 plans · 0 intake logs · 0 goals)');

      fireEvent.click(screen.getByTestId('confirm-export-pdf-btn'));

      const status = await screen.findByTestId('vault-pdf-export-modal-status');
      expect(status).toHaveTextContent(/Saved growlife-health-vault-self-.*\.pdf/i);
      expect(status).toHaveTextContent(/1 visits/i);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = origCreateObjectUrl;
      URL.revokeObjectURL = origRevokeObjectUrl;
    }
  });

  it('routes relative /api and /ws requests to remote HTTPS backend inside standalone Capacitor APK runtime', () => {
    expect(resolveApiUrl('/api/catalog', { forceNative: false })).toBe('/api/catalog');
    expect(resolveApiUrl('/api/catalog', { forceNative: true })).toBe(
      `${DEFAULT_NATIVE_API_ORIGIN}/api/catalog`,
    );
    expect(resolveWebSocketUrl('tok_123', { forceNative: true })).toBe(
      'wss://growlifecare.in/ws?token=tok_123',
    );

    window.localStorage.setItem(NATIVE_API_ORIGIN_OVERRIDE_KEY, 'https://care.example.org/app');
    try {
      expect(getNativeApiBaseOrigin()).toBe('https://care.example.org');
      expect(resolveApiUrl('/api/visits', { forceNative: true })).toBe(
        'https://care.example.org/api/visits',
      );
      expect(resolveWebSocketUrl('tok_123', { forceNative: true })).toBe(
        'wss://care.example.org/ws?token=tok_123',
      );
    } finally {
      window.localStorage.removeItem(NATIVE_API_ORIGIN_OVERRIDE_KEY);
    }
  });

  it('captures Capacitor FCM registration tokens, routes notification taps, and syncs tokens to backend', async () => {
    expect(
      resolvePushNotificationTapTarget({
        category: 'chat',
        url: '/?tab=chat&staffId=staff-doc-1&visitId=visit-1001&roomId=user-patient-1_staff-doc-1',
      }),
    ).toEqual({
      category: 'chat',
      tab: 'chat',
      url: '/?tab=chat&staffId=staff-doc-1&visitId=visit-1001&roomId=user-patient-1_staff-doc-1',
      visitId: 'visit-1001',
      staffId: 'staff-doc-1',
      roomId: 'user-patient-1_staff-doc-1',
      notificationId: undefined,
    });

    const registeredHandlers: Record<string, (payload: any) => void> = {};
    const isNativeSpy = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const removeSpy = vi.fn(async () => {});
    const mockPushPlugin = {
      createChannel: vi.fn(async () => undefined),
      addListener: vi.fn((eventName: string, callback: (payload: any) => void) => {
        registeredHandlers[eventName] = callback;
        return Promise.resolve({ remove: removeSpy }) as any;
      }),
    };

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({ subscribed: true, deviceCount: 1, fcmConfigured: true }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const onToken = vi.fn(async (token: string) => {
      await syncNativeFcmTokenWithServer('tok-fcm-auth', token);
    });
    const onNotificationTap = vi.fn();

    try {
      const cleanup = registerNativeFcmPushListeners(
        {
          onToken,
          onNotificationTap,
        },
        mockPushPlugin,
      );

      await waitFor(() => {
        expect(mockPushPlugin.createChannel).toHaveBeenCalledWith(
          expect.objectContaining({ id: 'growlife_care_alerts', importance: 5 }),
        );
        expect(registeredHandlers.registration).toBeTypeOf('function');
        expect(registeredHandlers.pushNotificationActionPerformed).toBeTypeOf('function');
      });

      registeredHandlers.registration({ value: 'fcm_native_android_device_token_1234567890' });

      await waitFor(() => {
        expect(onToken).toHaveBeenCalledWith('fcm_native_android_device_token_1234567890');
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/push/fcm/subscribe',
          expect.objectContaining({
            method: 'POST',
            headers: expect.objectContaining({
              Authorization: 'Bearer tok-fcm-auth',
            }),
          }),
        );
      });

      registeredHandlers.pushNotificationActionPerformed({
        actionId: 'tap',
        notification: {
          id: 'n1',
          data: {
            category: 'medication',
            url: '/?tab=medications',
            notificationId: 'notif-med-9',
          },
        },
      });

      expect(onNotificationTap).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'medication',
          tab: 'medications',
          notificationId: 'notif-med-9',
        }),
      );

      cleanup();
      expect(removeSpy).toHaveBeenCalledTimes(4);
    } finally {
      setStoredNativeFcmToken(null);
      isNativeSpy.mockRestore();
    }
  });

  it('bundles local variable fonts for cold offline launches instead of loading external Google Fonts', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const rootDir = process.cwd();

    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    expect(indexHtml).not.toMatch(/fonts\.googleapis\.com/i);
    expect(indexHtml).not.toMatch(/fonts\.gstatic\.com/i);

    const mainTsx = fs.readFileSync(path.join(rootDir, 'src/main.tsx'), 'utf8');
    expect(mainTsx).toContain("import '@fontsource-variable/dm-sans'");
    expect(mainTsx).toContain("import '@fontsource-variable/plus-jakarta-sans'");
    expect(mainTsx).toContain("import '@fontsource-variable/jetbrains-mono'");
    expect(mainTsx).toContain("import '@fontsource-variable/fraunces'");

    const indexCss = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    expect(indexCss).toContain("'Plus Jakarta Sans Variable'");
    expect(indexCss).toContain("'DM Sans Variable'");
    expect(indexCss).toContain("'JetBrains Mono Variable'");
    expect(indexCss).toContain("'Fraunces Variable'");
  });

  it('transitions active visit status cards smoothly from en_route to in_progress to completed and updates pulse indicators', () => {
    const baseActiveVisit: VisitRecord = {
      id: 'visit-transition-state-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: '2026-12-10T11:30:00.000Z',
      address: 'Flat 4B, Koramangala, Bengaluru',
      patientCoords: { lat: 12.9352, lng: 77.6245 },
      status: 'en_route',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_trans_1',
      paymentMethod: 'UPI',
      symptomsNote: 'Fever follow-up',
      reminderSent: true,
      createdAt: '2026-12-10T11:00:00.000Z',
      routeMetrics: {
        distanceKm: 2.1,
        trafficCondition: 'Moderate',
        trafficDelayMinutes: 4,
        etaMinutes: 9,
        fareInr: 799,
        staffNetPayoutInr: 799,
        advisory: 'Moderate corridor flow along 80 Feet Road.',
        updatedAt: '2026-12-10T11:20:00.000Z',
      },
    };

    const commonProps = {
      services: [],
      facilitiesCatalog: [],
      selectedFacilityIds: [],
      staffList: [],
      walletTransactions: [],
      settlementSummary: null,
      dailyPerformance: [],
      reviewReelsCount: 1,
      recordsCount: 1,
      currentUser: buildPatientUser(),
      focusedModeRequest: { mode: 'visits' as const, visitId: baseActiveVisit.id, nonce: 1 },
      onBookService: vi.fn(),
      onBookSpecialist: vi.fn(),
      onToggleFacility: vi.fn(),
      onActivateCarePass: vi.fn(),
      onTopUpWallet: vi.fn(),
      onToggleSubscriptionDemo: vi.fn().mockResolvedValue(undefined),
      onRotateSafetyPin: vi.fn().mockResolvedValue(undefined),
      onToggleWalletLock: vi.fn().mockResolvedValue(undefined),
      onOpenVideoConsult: vi.fn(),
      onOpenReviewReels: vi.fn(),
      onOpenPolicies: vi.fn(),
      onOpenDpCapture: vi.fn(),
      onTrackVisit: vi.fn(),
      onMessageStaff: vi.fn(),
      onSendReminder: vi.fn().mockResolvedValue(undefined),
      onUpdateVisitStatus: vi.fn().mockResolvedValue(undefined),
      onSubmitVisitFeedback: vi.fn().mockResolvedValue(undefined),
      onOpenAuth: vi.fn(),
    };

    const { rerender } = render(
      <LanguageProvider>
        <OverviewSection {...commonProps} visits={[baseActiveVisit]} />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('active-visit-state-badge')).toHaveTextContent('En Route · Live GPS');
    expect(screen.getByTestId('home-priority-active-visit')).toHaveTextContent('9 min away');
    expect(screen.getByTestId('active-visit-route-pulse')).toBeInTheDocument();
    expect(screen.queryByTestId('active-visit-arrived-indicator')).not.toBeInTheDocument();
    expect(screen.getByTestId('visit-card-live-pulse-visit-transition-state-1')).toBeInTheDocument();
    expect(screen.getByTestId('visit-status-badge-visit-transition-state-1')).toHaveTextContent(
      'Doctor Dispatched',
    );
    expect(screen.getByTestId('clinician-arrival-badge-visit-transition-state-1')).toHaveTextContent(
      'Live ETA · 9m',
    );

    // Transition visit from en_route -> in_progress
    rerender(
      <LanguageProvider>
        <OverviewSection
          {...commonProps}
          visits={[{ ...baseActiveVisit, status: 'in_progress' }]}
        />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('active-visit-state-badge')).toHaveTextContent('Arrived · Live Care');
    expect(screen.getByTestId('home-priority-active-visit')).toHaveTextContent(
      'Dr. Meera has arrived · Care in progress',
    );
    expect(screen.getByTestId('active-visit-arrived-indicator')).toHaveTextContent(
      'Clinician verified at doorstep · Care session underway',
    );
    expect(screen.queryByTestId('active-visit-route-pulse')).not.toBeInTheDocument();
    expect(screen.getByTestId('visit-card-live-pulse-visit-transition-state-1')).toBeInTheDocument();
    expect(screen.getByTestId('visit-status-badge-visit-transition-state-1')).toHaveTextContent(
      'Arrived · Doorstep Care',
    );
    expect(screen.getByTestId('clinician-arrival-badge-visit-transition-state-1')).toHaveTextContent(
      'Clinician Arrived',
    );

    // Transition visit to completed -> calm card without live pulse indicators
    rerender(
      <LanguageProvider>
        <OverviewSection
          {...commonProps}
          visits={[{ ...baseActiveVisit, status: 'completed' }]}
        />
      </LanguageProvider>,
    );

    expect(screen.queryByTestId('home-priority-active-visit')).not.toBeInTheDocument();
    expect(screen.queryByTestId('active-visit-arrived-indicator')).not.toBeInTheDocument();
    expect(screen.queryByTestId('visit-card-live-pulse-visit-transition-state-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('clinician-arrival-badge-visit-transition-state-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('visit-status-badge-visit-transition-state-1')).toHaveTextContent('Completed');
  });

  it('renders live pulse indicators and smooth transitions on clinician tracking, directory availability, and duty status badges', () => {
    const activeDoc: StaffMember = {
      id: 'staff-doc-live-1',
      growLifeUserId: 'GRW-MD-2001',
      name: 'Dr. Meera Nair, MD',
      roleTitle: 'Senior General Physician',
      discipline: 'allopathic',
      qualificationLevel: 'postgraduate',
      qualificationDegree: 'MBBS, MD (General Medicine)',
      isDoctor: true,
      homeVisitFeeInr: 699,
      videoRatePerMinInr: 22,
      specializations: ['General Medicine', 'Fever & Acute Care'],
      serviceIds: ['doctor-visit'],
      presentAvailabilityLabel: 'On Duty Now · Immediate Home Visit',
      completedVisits: 340,
      experienceYears: 9,
      rating: 4.9,
      ratingCount: 120,
      languagesSpoken: ['English', 'Hindi'],
      registrationNumber: 'KMC-84920',
      verificationStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      dutyStatus: 'on_duty',
      walletBalanceInr: 200,
      currentLocation: {
        lat: 12.94,
        lng: 77.63,
        speedKmh: 28,
        headingDeg: 90,
        etaMinutes: 7,
        statusLabel: 'Crossing Indiranagar',
        updatedAt: new Date().toISOString(),
      },
    };
    const offlineNurse: StaffMember = {
      ...activeDoc,
      id: 'staff-nurse-off-1',
      growLifeUserId: 'GRW-NR-3002',
      name: 'Nurse Kavya Menon',
      roleTitle: 'Registered Home Nurse',
      discipline: 'nursing',
      qualificationLevel: 'graduate',
      qualificationDegree: 'BSc Nursing',
      isDoctor: false,
      serviceIds: ['nursing-care'],
      dutyStatus: 'offline',
      presentAvailabilityLabel: 'Offline · Next slot 4 PM',
    };

    const trackedBookedVisit: VisitRecord = {
      id: 'map-booked-visit-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-live-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: '2026-12-10T11:30:00.000Z',
      address: 'Flat 4B, Koramangala, Bengaluru',
      patientCoords: { lat: 12.9352, lng: 77.6245 },
      status: 'en_route',
      dispatchDecision: 'accepted',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_map_1',
      paymentMethod: 'UPI',
      symptomsNote: 'Fever check',
      reminderSent: true,
      createdAt: '2026-12-10T11:00:00.000Z',
    };

    const { rerender, unmount: unmountMap } = render(
      <LanguageProvider>
        <LiveTrackingMap
          mapsApiKey=""
          quotaExceeded={false}
          staffList={[activeDoc]}
          visits={[trackedBookedVisit]}
          patientCoords={{ lat: 12.9352, lng: 77.6245 }}
          currentUser={buildPatientUser()}
          authToken={null}
          wsConnected={true}
          onBroadcastStep={vi.fn().mockResolvedValue(undefined)}
          onOpenChat={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('map-eta-live-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('map-clinician-arrival-badge')).toHaveTextContent('En Route · Live');
    expect(screen.getByTestId('tracking-booked-visit-badge-map-booked-visit-1')).toHaveTextContent(
      '10 min',
    );
    expect(screen.getByTestId('tracking-ws-live-badge')).toHaveTextContent('Live');
    expect(screen.getByTestId('tracking-ws-live-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('tracking-staff-live-pulse-staff-doc-live-1')).toBeInTheDocument();

    rerender(
      <LanguageProvider>
        <LiveTrackingMap
          mapsApiKey=""
          quotaExceeded={false}
          staffList={[
            {
              ...activeDoc,
              currentLocation: { ...activeDoc.currentLocation, etaMinutes: 2, statusLabel: 'At your gate' },
            },
          ]}
          visits={[trackedBookedVisit]}
          patientCoords={{ lat: 12.9352, lng: 77.6245 }}
          currentUser={buildPatientUser()}
          authToken={null}
          wsConnected={false}
          onBroadcastStep={vi.fn().mockResolvedValue(undefined)}
          onOpenChat={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('map-clinician-arrival-badge')).toHaveTextContent('Arriving Now');
    expect(screen.getByTestId('tracking-ws-live-badge')).toHaveTextContent('Ready');
    expect(screen.getAllByText('At your gate').length).toBeGreaterThanOrEqual(1);

    rerender(
      <LanguageProvider>
        <LiveTrackingMap
          mapsApiKey=""
          quotaExceeded={false}
          staffList={[
            {
              ...activeDoc,
              currentLocation: { ...activeDoc.currentLocation, etaMinutes: 0, statusLabel: 'At your gate' },
            },
          ]}
          visits={[{ ...trackedBookedVisit, status: 'in_progress' }]}
          patientCoords={{ lat: 12.9352, lng: 77.6245 }}
          currentUser={buildPatientUser()}
          authToken={null}
          wsConnected={true}
          onBroadcastStep={vi.fn().mockResolvedValue(undefined)}
          onOpenChat={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('map-clinician-arrival-badge')).toHaveTextContent('At Doorstep');
    expect(screen.getByTestId('tracking-booked-visit-badge-map-booked-visit-1')).toHaveTextContent(
      'Arrived',
    );

    const onOpenAuthMock = vi.fn();
    rerender(
      <LanguageProvider>
        <LiveTrackingMap
          mapsApiKey=""
          quotaExceeded={false}
          staffList={[activeDoc]}
          visits={[trackedBookedVisit]}
          patientCoords={{ lat: 12.9352, lng: 77.6245 }}
          currentUser={null}
          authToken={null}
          wsConnected={true}
          onBroadcastStep={vi.fn().mockResolvedValue(undefined)}
          onOpenChat={vi.fn()}
          onOpenAuth={onOpenAuthMock}
        />
      </LanguageProvider>,
    );

    expect(screen.queryByText(/Booked Services Coming to You/i)).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('tracking-booked-visit-badge-map-booked-visit-1'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('map-clinician-arrival-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-guest-preview-badge')).toBeInTheDocument();
    expect(screen.getByTestId('tracking-signin-gate')).toBeInTheDocument();
    expect(screen.getByTestId('tracking-upcoming-auth-card')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('tracking-signin-gate')).getByRole('img'),
    ).toHaveAttribute('src', '/src/assets/images/empty_guest_tracking.jpg');
    expect(screen.getByTestId('tracking-ws-live-badge')).toHaveTextContent('Preview');
    fireEvent.click(within(screen.getByTestId('tracking-signin-gate')).getByRole('button', { name: /^Sign In$/i }));
    expect(onOpenAuthMock).toHaveBeenCalledWith('patient');
    unmountMap();

    const { unmount: unmountDir } = render(
      <LanguageProvider>
        <SpecialistDirectorySection
          staffList={[activeDoc, offlineNurse]}
          services={[]}
          facilitiesCatalog={[]}
          currentUser={buildPatientUser()}
          selectedFacilityIds={[]}
          onToggleFacility={vi.fn()}
          onBookSpecialist={vi.fn()}
          onStartVideoConsult={vi.fn()}
          onOpenChat={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenFacilities={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('specialist-duty-live-pulse-staff-doc-live-1')).toBeInTheDocument();
    expect(screen.queryByTestId('specialist-duty-live-pulse-staff-nurse-off-1')).not.toBeInTheDocument();
    unmountDir();

    const clinicianUser: UserProfile = {
      ...buildStaffUser(),
      staffId: 'staff-doc-live-1',
    };

    render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          staffList={[activeDoc]}
          visits={[
            {
              id: 'doc-visit-live-1',
              patientId: 'user-patient-1',
              patientName: 'Aarav Sharma',
              serviceId: 'doctor-visit',
              serviceName: 'Doctor Visit & Medication',
              staffId: 'staff-doc-live-1',
              staffName: 'Dr. Meera Nair, MD',
              staffRole: 'Senior General Physician',
              scheduledAt: '2026-12-10T11:30:00.000Z',
              address: 'Flat 4B, Koramangala, Bengaluru',
              patientCoords: { lat: 12.9352, lng: 77.6245 },
              status: 'en_route',
              dispatchDecision: 'accepted',
              amountPaidInr: 799,
              memberDiscountApplied: false,
              paymentId: 'pay_doc_1',
              paymentMethod: 'UPI',
              symptomsNote: 'BP follow-up',
              reminderSent: true,
              createdAt: '2026-12-10T11:00:00.000Z',
            },
          ]}
          services={[]}
          currentUser={clinicianUser}
          authToken="tok-staff-1"
          mapsApiKey=""
          quotaExceeded={false}
          onRefreshStaff={vi.fn().mockResolvedValue(undefined)}
          onUpdateDuty={vi.fn().mockResolvedValue(undefined)}
          onVisitDispatchDecision={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onBroadcastLocation={vi.fn().mockResolvedValue(undefined)}
          onOpenVisitChat={vi.fn()}
          onSignConsent={vi.fn().mockResolvedValue(undefined)}
          onUploadConsentPhoto={vi.fn().mockResolvedValue(undefined)}
          onConfirmConsentPayout={vi.fn().mockResolvedValue(undefined)}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onBookSelfService={vi.fn()}
          onTrackPersonalService={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('clinician-duty-status-badge')).toHaveTextContent('On Duty');
    expect(screen.getByTestId('clinician-duty-live-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('doctor-visit-live-pulse-doc-visit-live-1')).toBeInTheDocument();
    expect(screen.getByTestId('doctor-visit-status-badge-doc-visit-live-1')).toHaveTextContent(
      'Dispatched · En Route',
    );
  });

  it('lets patients cancel active visits with appropriate reason, live refund preview, custom details, and error feedback', async () => {
    const patient = buildPatientUser();
    const scheduledVisit: VisitRecord = {
      id: 'visit-pat-cancel-1',
      patientId: patient.id,
      patientName: patient.name,
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Visit & Medication',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: '2026-12-20T10:30:00.000Z',
      address: 'Indiranagar, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      status: 'scheduled',
      dispatchDecision: 'accepted',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_cancel_1',
      paymentMethod: 'UPI',
      symptomsNote: 'Seasonal flu check',
      reminderSent: false,
      createdAt: '2026-12-19T10:00:00.000Z',
    };

    const onCancelVisitWithReason = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error cancelling visit'))
      .mockResolvedValueOnce(undefined);

    const { unmount } = render(
      <LanguageProvider>
        <OverviewSection
          services={[]}
          facilitiesCatalog={[]}
          selectedFacilityIds={[]}
          staffList={[]}
          visits={[scheduledVisit]}
          walletTransactions={[]}
          settlementSummary={null}
          dailyPerformance={[]}
          reviewReelsCount={0}
          recordsCount={0}
          currentUser={patient}
          focusedModeRequest={{ mode: 'visits', nonce: 1 }}
          onBookService={vi.fn()}
          onBookSpecialist={vi.fn()}
          onToggleFacility={vi.fn()}
          onActivateCarePass={vi.fn()}
          onTopUpWallet={vi.fn()}
          onToggleSubscriptionDemo={vi.fn().mockResolvedValue(undefined)}
          onRotateSafetyPin={vi.fn().mockResolvedValue(undefined)}
          onToggleWalletLock={vi.fn().mockResolvedValue(undefined)}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onTrackVisit={vi.fn()}
          onMessageStaff={vi.fn()}
          onSendReminder={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onCancelVisitWithReason={onCancelVisitWithReason}
          onSubmitVisitFeedback={vi.fn().mockResolvedValue(undefined)}
          onSignConsent={vi.fn().mockResolvedValue(undefined)}
          onUploadConsentPhoto={vi.fn().mockResolvedValue(undefined)}
          onConfirmConsentPayout={vi.fn().mockResolvedValue(undefined)}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const quickTrigger = await screen.findByTestId('quick-cancel-trigger-visit-pat-cancel-1');
    fireEvent.click(quickTrigger);

    const panel = await screen.findByTestId('visit-cancel-panel-visit-pat-cancel-1');
    const preview = within(panel).getByTestId('visit-cancel-preview-visit-pat-cancel-1');
    expect(preview).toHaveTextContent('₹799 full auto-refund · ₹0 penalty');

    const select = within(panel).getByTestId('visit-cancel-reason-select-visit-pat-cancel-1');
    fireEvent.change(select, { target: { value: 'last_minute_unjustified' } });
    expect(preview).toHaveTextContent('₹775.03 auto-refund (3% cancellation charge ₹23.97)');

    fireEvent.change(select, { target: { value: 'random_reason' } });
    expect(preview).toHaveTextContent('₹775.03 auto-refund (3% charge ₹23.97 · no strong reason)');

    fireEvent.change(select, { target: { value: 'incorrect_booking_details' } });
    expect(preview).toHaveTextContent('₹799 full auto-refund · ₹0 penalty');

    const noteInput = within(panel).getByTestId('visit-cancel-note-input-visit-pat-cancel-1');
    fireEvent.change(noteInput, { target: { value: 'Booked evening slot by mistake' } });

    const confirmBtn = within(panel).getByTestId('visit-cancel-confirm-visit-pat-cancel-1');
    fireEvent.click(confirmBtn);

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Network error cancelling visit',
    );
    expect(onCancelVisitWithReason).toHaveBeenNthCalledWith(
      1,
      'visit-pat-cancel-1',
      'incorrect_booking_details',
      'Booked evening slot by mistake',
    );

    // Retry succeeds cleanly and closes the cancel panel
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(onCancelVisitWithReason).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('visit-cancel-panel-visit-pat-cancel-1')).not.toBeInTheDocument();
    });
    unmount();

    // Verify repeated cancellations (>2 prior patient casual cancels) incur 3% charge unless strong reason selected
    const priorCancelA: VisitRecord = {
      ...scheduledVisit,
      id: 'visit-prev-cancel-1',
      status: 'cancelled',
      cancellationInfo: {
        cancelledByRole: 'patient',
        reasonCode: 'rescheduled_early',
        reasonLabel: 'Rescheduled',
        justification: 'justified',
        strictActionTaken: 'Zero penalty',
        penaltyInr: 0,
        cancelledAt: '2026-12-10T10:00:00.000Z',
      },
    };
    const priorCancelB: VisitRecord = {
      ...priorCancelA,
      id: 'visit-prev-cancel-2',
    };
    const { unmount: unmountRepeat } = render(
      <LanguageProvider>
        <OverviewSection
          services={[]}
          facilitiesCatalog={[]}
          selectedFacilityIds={[]}
          staffList={[]}
          visits={[scheduledVisit, priorCancelA, priorCancelB]}
          walletTransactions={[]}
          settlementSummary={null}
          dailyPerformance={[]}
          reviewReelsCount={0}
          recordsCount={0}
          currentUser={patient}
          focusedModeRequest={{ mode: 'visits', nonce: 2 }}
          onBookService={vi.fn()}
          onBookSpecialist={vi.fn()}
          onToggleFacility={vi.fn()}
          onActivateCarePass={vi.fn()}
          onTopUpWallet={vi.fn()}
          onToggleSubscriptionDemo={vi.fn().mockResolvedValue(undefined)}
          onRotateSafetyPin={vi.fn().mockResolvedValue(undefined)}
          onToggleWalletLock={vi.fn().mockResolvedValue(undefined)}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onTrackVisit={vi.fn()}
          onMessageStaff={vi.fn()}
          onSendReminder={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onCancelVisitWithReason={vi.fn().mockResolvedValue(undefined)}
          onSubmitVisitFeedback={vi.fn().mockResolvedValue(undefined)}
          onSignConsent={vi.fn().mockResolvedValue(undefined)}
          onUploadConsentPhoto={vi.fn().mockResolvedValue(undefined)}
          onConfirmConsentPayout={vi.fn().mockResolvedValue(undefined)}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    fireEvent.click(await screen.findByTestId('quick-cancel-trigger-visit-pat-cancel-1'));
    const repeatPanel = await screen.findByTestId('visit-cancel-panel-visit-pat-cancel-1');
    const repeatPreview = within(repeatPanel).getByTestId('visit-cancel-preview-visit-pat-cancel-1');
    expect(repeatPreview).toHaveTextContent(
      '₹775.03 auto-refund (3% charge ₹23.97 · repeat cancel #3)',
    );
    fireEvent.change(within(repeatPanel).getByTestId('visit-cancel-reason-select-visit-pat-cancel-1'), {
      target: { value: 'medical_emergency_108' },
    });
    expect(repeatPreview).toHaveTextContent('₹799 full auto-refund · ₹0 penalty');
    unmountRepeat();

    // Also verify clinician personal visit cancellation in DoctorStaffPortalSection
    const clinicianUser = buildStaffUser();
    const personalVisit: VisitRecord = {
      ...scheduledVisit,
      id: 'personal-visit-cancel-1',
      patientId: clinicianUser.id,
      patientName: clinicianUser.name,
      staffId: 'staff-nurse-1',
      staffName: 'Nurse Kavya Menon',
    };
    const onCancelPersonalVisit = vi.fn().mockResolvedValue(undefined);

    render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          staffList={[]}
          visits={[personalVisit]}
          services={[]}
          currentUser={clinicianUser}
          authToken="tok-staff-1"
          mapsApiKey=""
          quotaExceeded={false}
          onRefreshStaff={vi.fn().mockResolvedValue(undefined)}
          onVisitDispatchDecision={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onBroadcastLocation={vi.fn().mockResolvedValue(undefined)}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={vi.fn()}
          onCancelPersonalVisit={onCancelPersonalVisit}
          onSignConsent={vi.fn().mockResolvedValue(undefined)}
          onUploadConsentPhoto={vi.fn().mockResolvedValue(undefined)}
          onConfirmConsentPayout={vi.fn().mockResolvedValue(undefined)}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );

    // Navigate to Book Visit for Yourself subtab where personalBookedVisits renders
    fireEvent.click(screen.getByRole('button', { name: /book visit for yourself/i }));
    const personalCancelTrigger = await screen.findByTestId(
      'personal-cancel-trigger-personal-visit-cancel-1',
    );
    fireEvent.click(personalCancelTrigger);

    const personalPanel = await screen.findByTestId('personal-cancel-panel-personal-visit-cancel-1');
    fireEvent.change(
      within(personalPanel).getByTestId('personal-cancel-reason-personal-visit-cancel-1'),
      { target: { value: 'symptoms_resolved' } },
    );
    fireEvent.click(
      within(personalPanel).getByTestId('personal-cancel-confirm-personal-visit-cancel-1'),
    );

    await waitFor(() => {
      expect(onCancelPersonalVisit).toHaveBeenCalledWith(
        'personal-visit-cancel-1',
        'symptoms_resolved',
        undefined,
      );
    });
  });

  it('supports Capacitor BiometricAuth fingerprint enrollment and quick patient/staff sign-in with cancellation fallback', async () => {
    window.localStorage.clear();
    const patient = buildPatientUser();
    const staff = buildStaffUser();

    // Non-native web preview cleanly reports APK requirement without opening window.confirm
    const confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);
    const { unmount: unmountWeb } = render(
      <OtpAuthModal
        open={true}
        initialPortal="patient"
        initialMethod="biometric"
        onClose={vi.fn()}
        onAuthenticated={vi.fn()}
      />,
    );
    expect(await screen.findByText('Android APK Feature')).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
    unmountWeb();
    confirmSpy.mockRestore();

    // Native Android Capacitor environment with Fingerprint hardware ready
    const nativeSpy = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    biometricMocks.checkBiometry.mockReset().mockResolvedValue({
      isAvailable: true,
      strongBiometryIsAvailable: true,
      biometryType: BiometryType.fingerprintAuthentication,
      biometryTypes: [BiometryType.fingerprintAuthentication],
      deviceIsSecure: true,
      reason: '',
      code: BiometryErrorType.none,
    });
    biometricMocks.authenticate.mockReset().mockResolvedValue(undefined);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const body = init?.body ? JSON.parse(String(init.body)) : {};

      if (url.endsWith('/api/auth/biometric/enroll')) {
        const isStaffToken = String(init?.headers && (init.headers as Record<string, string>).Authorization).includes('tok-staff');
        const target = isStaffToken ? staff : patient;
        return new Response(
          JSON.stringify({
            credentialId: isStaffToken ? 'bio-staff-1' : 'bio-pat-1',
            deviceId: body.deviceId,
            userSummary: {
              id: target.id,
              growLifeUserId: target.growLifeUserId,
              name: target.name,
              role: target.role,
              portal: target.role === 'patient' ? 'patient' : 'staff',
              maskedPhone: target.phone,
              biometryLabel: body.biometryLabel || 'Fingerprint',
              enrolledAt: new Date().toISOString(),
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/auth/biometric/challenge')) {
        return new Response(
          JSON.stringify({
            challengeNonce: 'nonce-123456',
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/auth/biometric/verify')) {
        const isStaffCred = body.credentialId === 'bio-staff-1';
        return new Response(
          JSON.stringify({
            token: isStaffCred ? 'bio-session-staff' : 'bio-session-patient',
            user: isStaffCred ? staff : patient,
            verificationMethod: 'biometric_fingerprint',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/auth/biometric/revoke')) {
        return new Response(JSON.stringify({ revoked: true, revokedCount: 1 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      // 1. Signed-in Patient enrolls Fingerprint
      const onBiometricChanged = vi.fn();
      const { unmount: unmountEnrollPat } = render(
        <OtpAuthModal
          open={true}
          initialPortal="patient"
          initialMethod="biometric"
          currentUser={patient}
          authToken="tok-pat-1"
          onBiometricChanged={onBiometricChanged}
          onClose={vi.fn()}
          onAuthenticated={vi.fn()}
        />,
      );

      expect(await screen.findByText('Sensor Ready')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('biometric-enroll-current-user-btn'));

      await waitFor(() => {
        expect(biometricMocks.authenticate).toHaveBeenCalledTimes(1);
        expect(onBiometricChanged).toHaveBeenCalledTimes(1);
        expect(loadEnrolledBiometricProfiles().some((p) => p.credentialId === 'bio-pat-1')).toBe(
          true,
        );
      });
      unmountEnrollPat();

      // 2. Signed-in Doctor/Staff enrolls Fingerprint
      const { unmount: unmountEnrollStaff } = render(
        <OtpAuthModal
          open={true}
          initialPortal="staff"
          initialMethod="biometric"
          currentUser={staff}
          authToken="tok-staff-1"
          onClose={vi.fn()}
          onAuthenticated={vi.fn()}
        />,
      );
      fireEvent.click(await screen.findByTestId('biometric-enroll-current-user-btn'));
      await waitFor(() => {
        expect(loadEnrolledBiometricProfiles().some((p) => p.credentialId === 'bio-staff-1')).toBe(
          true,
        );
      });
      unmountEnrollStaff();

      // 3. Returning Patient quick-signs in using 1-tap Fingerprint card on Mobile OTP tab
      const onAuthPat = vi.fn();
      const onClosePat = vi.fn();
      const { unmount: unmountQuickPat } = render(
        <OtpAuthModal
          open={true}
          initialPortal="patient"
          onClose={onClosePat}
          onAuthenticated={onAuthPat}
        />,
      );
      const quickPatBtn = await screen.findByTestId('biometric-quick-signin-bio-pat-1');
      fireEvent.click(quickPatBtn);

      await waitFor(() => {
        expect(onAuthPat).toHaveBeenCalledWith('bio-session-patient', patient);
        expect(onClosePat).toHaveBeenCalledTimes(1);
      });
      unmountQuickPat();

      // 4. Returning Staff quick-signs in under Doctor/Staff portal, and handles user cancellation cleanly
      biometricMocks.authenticate.mockRejectedValueOnce(
        new BiometryError('Cancelled by user', BiometryErrorType.userCancel),
      );
      const onAuthStaff = vi.fn();
      render(
        <OtpAuthModal
          open={true}
          initialPortal="staff"
          onClose={vi.fn()}
          onAuthenticated={onAuthStaff}
        />,
      );
      const quickStaffBtn = await screen.findByTestId('biometric-quick-signin-bio-staff-1');
      fireEvent.click(quickStaffBtn);

      expect(
        await screen.findByText('Fingerprint prompt cancelled. Use Mobile OTP or Scan ID QR anytime.'),
      ).toBeInTheDocument();
      expect(onAuthStaff).not.toHaveBeenCalled();

      // Retry succeeds with staff fingerprint
      fireEvent.click(quickStaffBtn);
      await waitFor(() => {
        expect(onAuthStaff).toHaveBeenCalledWith('bio-session-staff', staff);
      });
    } finally {
      nativeSpy.mockRestore();
    }
  });

  it('personalizes typography voice and reading scale with local persistence', () => {
    window.localStorage.removeItem('grow_life_font_voice_v1');
    window.localStorage.removeItem('grow_life_font_scale_v1');
    document.documentElement.removeAttribute('data-font-voice');
    document.documentElement.removeAttribute('data-font-scale');

    const patient: UserProfile = {
      id: 'user-font-1',
      name: 'Aarav Sharma',
      phone: '+91 9876543210',
      role: 'patient',
      address: 'Koramangala, Bengaluru',
      coords: { lat: 12.9352, lng: 77.6245 },
      walletBalanceInr: 450,
      subscription: {
        planName: 'Grow-Life Care Pass',
        monthlyFeeInr: 49,
        status: 'active',
        renewsAt: null,
        lastOrderId: null,
        lastPaymentId: null,
      },
    };

    render(<FontPersonalizeControl currentUser={patient} />);

    fireEvent.click(screen.getByTestId('font-personalize-toggle'));
    const popover = screen.getByTestId('font-personalize-popover');
    expect(within(popover).getByText('Calm healing for Aarav')).toBeInTheDocument();

    fireEvent.click(within(popover).getByRole('button', { name: /Editorial Serif/i }));
    fireEvent.click(within(popover).getByRole('button', { name: /Comfortable \+/i }));

    expect(document.documentElement.getAttribute('data-font-voice')).toBe('editorial');
    expect(document.documentElement.getAttribute('data-font-scale')).toBe('comfortable');
    expect(window.localStorage.getItem('grow_life_font_voice_v1')).toBe('editorial');
    expect(window.localStorage.getItem('grow_life_font_scale_v1')).toBe('comfortable');

    fireEvent.click(within(popover).getByRole('button', { name: /Done/i }));
    expect(screen.queryByTestId('font-personalize-popover')).not.toBeInTheDocument();
  });

  it('renders Instagram-style About profile header, highlights rail, and 9:16 Reels stage', () => {
    const sampleStaff: StaffMember[] = [
      {
        id: 'staff-doc-1',
        name: 'Dr. Meera Nair, MD',
        roleTitle: 'Senior General Physician',
        discipline: 'allopathic',
        isDoctor: true,
        qualificationDegree: 'MD Internal Medicine',
        registrationNumber: 'KMC-48219',
        experienceYears: 12,
        specializations: ['Fever', 'Home Follow-up'],
        languagesSpoken: ['English', 'Hindi'],
        presentAvailabilityLabel: 'Available Today',
        completedVisits: 340,
        rating: 4.9,
        avatarUrl: '/icon.svg',
        serviceIds: ['doctor-visit'],
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        currentLocation: {
          lat: 12.9352,
          lng: 77.6245,
          headingDeg: 90,
          speedKmh: 24,
          etaMinutes: 18,
          statusLabel: 'En route',
          updatedAt: new Date().toISOString(),
        },
        videoRatePerMinInr: 18,
      },
    ];

    const sampleReels = [
      {
        id: 'reel-insta-1',
        visitId: 'visit-r1',
        patientId: 'user-p1',
        patientName: 'Aarav',
        staffId: 'staff-doc-1',
        staffName: 'Dr. Meera Nair, MD',
        staffRole: 'Senior General Physician',
        serviceName: 'Home Doctor Visit',
        contentType: 'educational_video' as const,
        topicTag: 'Medical Education' as const,
        mediaType: 'image' as const,
        coverImageUrl: '/icon.svg',
        durationSec: 42,
        rating: 5 as const,
        title: '3 Vitals to Track Before Your Clinician Arrives',
        caption: 'Keep pulse oximeter and BP cuff steady for 5 minutes before reading.',
        recoveryOutcome: 'Faster triage at doorstep',
        clinicalKeyTakeaway: 'Record resting SpO2 and temperature.',
        likesCount: 48,
        likedByUserIds: [],
        bookmarkedByUserIds: [],
        sharesCount: 9,
        createdAt: new Date().toISOString(),
      },
    ];

    render(
      <LanguageProvider>
        <ReviewReelsSection
          reels={sampleReels}
          socialPosts={[]}
          staffList={sampleStaff}
          visits={[]}
          currentUser={null}
          authToken={null}
          onRefreshReels={vi.fn().mockResolvedValue(undefined)}
          onRefreshSocialPosts={vi.fn().mockResolvedValue(undefined)}
          onRequireAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const aboutHeader = screen.getByTestId('instagram-reels-about-header');
    expect(within(aboutHeader).getAllByText('@growlife.care').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('reels-about-toggle'));
    expect(screen.getByTestId('reels-about-drawer')).toBeInTheDocument();

    fireEvent.click(within(aboutHeader).getByRole('button', { name: /Reels \(1\)/i }));
    const stageView = screen.getByTestId('instagram-reels-stage-view');
    expect(within(stageView).getByText(/About This Reel/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Most Loved Doctors/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Doctor Edu/i })).toBeInTheDocument();

    const speedBtn = within(stageView).getByRole('button', { name: /Toggle playback speed/i });
    expect(speedBtn).toHaveTextContent('1x');
    fireEvent.click(speedBtn);
    expect(speedBtn).toHaveTextContent('1.5x');

    const insightsCard = within(stageView).getByTestId('reel-algorithm-insights');
    expect(within(insightsCard).getByText(/Why This Reel/i)).toBeInTheDocument();

    const helpfulBtn = within(insightsCard).getByRole('button', { name: 'Most Helpful' });
    fireEvent.click(helpfulBtn);
    expect(helpfulBtn).toHaveAttribute('aria-pressed', 'true');

    const autoNextBtn = within(stageView).getByTestId('reel-autonext-toggle');
    const loopBtn = within(stageView).getByTestId('reel-loop-toggle');
    expect(autoNextBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(loopBtn);
    expect(loopBtn).toHaveAttribute('aria-pressed', 'true');
    expect(autoNextBtn).toHaveAttribute('aria-pressed', 'false');

    const boostBtn = within(insightsCard).getByTestId('reel-more-like-this-btn');
    fireEvent.click(boostBtn);
    expect(boostBtn).toHaveTextContent('Boosted');

    fireEvent.click(within(insightsCard).getByTestId('reel-show-less-btn'));
    const undoBanner = within(stageView).getByTestId('reel-dismiss-undo-banner');
    fireEvent.click(within(undoBanner).getByRole('button', { name: /Undo/i }));
    expect(within(stageView).queryByTestId('reel-dismiss-undo-banner')).not.toBeInTheDocument();
  });

  it('supports logged-in Instagram user profile header, bidirectional follow directory, Following feed filter, and universal Creator Studio', async () => {
    const toggleFollowMock = vi.fn().mockResolvedValue(undefined);
    const profiles: CommunityProfileSummary[] = [
      {
        accountKey: 'user-pat-1',
        userId: 'user-pat-1',
        name: 'Aarav Sharma',
        handle: '@aarav_sharma',
        role: 'patient',
        title: 'Grow-Life Care Member',
        bio: 'Sharing morning knee recovery and breathing drills.',
        verifiedClinician: false,
        followersCount: 1,
        followingCount: 1,
        postsCount: 1,
        reelsCount: 1,
        isFollowing: false,
        followsYou: false,
      },
      {
        accountKey: 'user-staff-1',
        userId: 'user-staff-1',
        staffId: 'staff-doc-1',
        name: 'Dr. Meera Nair',
        handle: '@dr_meera_nair',
        role: 'staff',
        title: 'Senior General Physician',
        bio: 'MBBS, MD · Home healthcare educator',
        verifiedClinician: true,
        specialty: 'allopathic',
        followersCount: 14,
        followingCount: 2,
        postsCount: 1,
        reelsCount: 1,
        isFollowing: true,
        followsYou: true,
      },
      {
        accountKey: 'staff-physio-1',
        staffId: 'staff-physio-1',
        name: 'Rohan Deshmukh',
        handle: '@rohan_deshmukh',
        role: 'staff',
        title: 'Home Rehab Physiotherapist',
        bio: 'MPT Ortho · Post-surgery mobility guides',
        verifiedClinician: true,
        specialty: 'physiotherapy',
        followersCount: 8,
        followingCount: 1,
        postsCount: 0,
        reelsCount: 0,
        isFollowing: false,
        followsYou: true,
      },
    ];

    const posts: SocialFeedPost[] = [
      {
        id: 'post-meera-1',
        authorId: 'user-staff-1',
        authorAccountKey: 'user-staff-1',
        authorName: 'Dr. Meera Nair',
        authorRole: 'staff',
        authorTitle: 'Senior General Physician',
        verifiedClinician: true,
        postType: 'educational_video',
        topic: 'Medical Education',
        title: 'Evening BP Posture Checklist',
        caption: 'Evening BP posture checklist for elders at home.',
        mediaType: 'image',
        mediaUrl: '/icon.svg',
        tags: ['Medical Education', 'BP Care'],
        likesCount: 22,
        likedByUserIds: [],
        bookmarkedByUserIds: [],
        comments: [],
        createdAt: new Date().toISOString(),
      },
      {
        id: 'post-rohan-1',
        authorId: 'staff-physio-1',
        authorAccountKey: 'staff-physio-1',
        authorName: 'Rohan Deshmukh',
        authorRole: 'staff',
        authorTitle: 'Home Rehab Physiotherapist',
        verifiedClinician: true,
        postType: 'photo_post',
        topic: 'Fitness & Mobility',
        title: 'Knee Rehab Ankle Pumps',
        caption: 'Gentle ankle pump progression after knee surgery.',
        mediaType: 'image',
        mediaUrl: '/icon.svg',
        tags: ['Fitness', 'Mobility'],
        likesCount: 11,
        likedByUserIds: [],
        bookmarkedByUserIds: [],
        comments: [],
        createdAt: new Date().toISOString(),
      },
    ];

    const reels: ReviewReelItem[] = [
      {
        id: 'reel-aarav-edu-1',
        patientId: 'user-pat-1',
        patientName: 'Aarav Sharma',
        authorId: 'user-pat-1',
        authorAccountKey: 'user-pat-1',
        authorName: 'Aarav Sharma',
        authorRole: 'patient',
        staffId: '',
        staffName: 'Aarav Sharma · Community Creator',
        staffRole: 'Grow-Life Care Member',
        serviceName: 'Medical Education',
        contentType: 'educational_video',
        topicTag: 'Medical Education',
        mediaType: 'image',
        coverImageUrl: '/icon.svg',
        durationSec: 36,
        rating: 5,
        title: 'How I Log Morning SpO2 for My Home Nurse',
        caption: 'Simple pulse oximeter routine before home checkups.',
        likesCount: 18,
        likedByUserIds: [],
        bookmarkedByUserIds: [],
        comments: [],
        sharesCount: 4,
        createdAt: new Date().toISOString(),
      },
    ];

    const sampleStaff: StaffMember[] = [
      {
        id: 'staff-doc-1',
        name: 'Dr. Meera Nair',
        roleTitle: 'Senior General Physician',
        discipline: 'allopathic',
        isDoctor: true,
        qualificationDegree: 'MBBS, MD',
        registrationNumber: 'KMC-48219',
        experienceYears: 12,
        specializations: ['Fever', 'Home Follow-up'],
        languagesSpoken: ['English', 'Hindi'],
        presentAvailabilityLabel: 'Available Today',
        completedVisits: 340,
        rating: 4.9,
        avatarUrl: '/icon.svg',
        serviceIds: ['doctor-visit'],
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        currentLocation: {
          lat: 12.9352,
          lng: 77.6245,
          headingDeg: 90,
          speedKmh: 24,
          etaMinutes: 18,
          statusLabel: 'En route',
          updatedAt: new Date().toISOString(),
        },
        videoRatePerMinInr: 18,
      },
      {
        id: 'staff-physio-1',
        name: 'Rohan Deshmukh',
        roleTitle: 'Home Rehab Physiotherapist',
        discipline: 'physiotherapy',
        isDoctor: false,
        qualificationDegree: 'MPT Ortho',
        registrationNumber: 'IAP-90412',
        experienceYears: 7,
        specializations: ['Post-Surgery Rehab'],
        languagesSpoken: ['English', 'Hindi'],
        presentAvailabilityLabel: 'Available Today',
        completedVisits: 210,
        rating: 4.8,
        avatarUrl: '/icon.svg',
        serviceIds: ['physiotherapy'],
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        currentLocation: {
          lat: 12.936,
          lng: 77.625,
          headingDeg: 45,
          speedKmh: 20,
          etaMinutes: 14,
          statusLabel: 'On duty',
          updatedAt: new Date().toISOString(),
        },
        videoRatePerMinInr: 15,
      },
    ];

    const patientUser: UserProfile = {
      ...buildPatientUser(),
      id: 'user-pat-1',
      name: 'Aarav Sharma',
    };

    render(
      <LanguageProvider>
        <ReviewReelsSection
          reels={reels}
          socialPosts={posts}
          communityProfiles={profiles}
          staffList={sampleStaff}
          visits={[]}
          currentUser={patientUser}
          authToken="token-pat-1"
          onToggleFollowAccount={toggleFollowMock}
          onRefreshReels={vi.fn().mockResolvedValue(undefined)}
          onRefreshSocialPosts={vi.fn().mockResolvedValue(undefined)}
          onRequireAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const aboutHeader = screen.getByTestId('instagram-reels-about-header');
    expect(within(aboutHeader).getByTestId('logged-in-insta-handle')).toHaveTextContent(
      '@aarav_sharma',
    );
    expect(within(aboutHeader).getByTestId('header-followers-count')).toHaveTextContent('1');
    expect(within(aboutHeader).getByTestId('header-following-count')).toHaveTextContent('1');

    // Switch feed to Following-only -> Dr. Meera (followed) stays visible, Rohan (not followed) hides
    fireEvent.click(screen.getByTestId('feed-scope-following'));
    expect(screen.getByText(/Evening BP posture checklist for elders at home/i)).toBeInTheDocument();
    expect(screen.queryByText(/Gentle ankle pump progression/i)).not.toBeInTheDocument();

    // Open People Directory & verify Follow / Follow Back actions
    fireEvent.click(screen.getByTestId('reels-people-tab'));
    const directory = screen.getByTestId('community-people-directory');
    expect(within(directory).getByText('Rohan Deshmukh')).toBeInTheDocument();
    const rohanFollowBtn = within(directory).getByTestId('follow-btn-staff-physio-1');
    expect(rohanFollowBtn).toHaveTextContent(/Follow Back/i);
    fireEvent.click(rohanFollowBtn);
    expect(toggleFollowMock).toHaveBeenCalledWith('staff-physio-1');

    // Open logged-in user's My Profile creator drawer
    fireEvent.click(screen.getByTestId('reels-my-profile-btn'));
    const drawer = screen.getByTestId('creator-profile-drawer');
    expect(within(drawer).getByText('@aarav_sharma')).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: /Close creator profile/i }));

    // Open Creator Studio available to logged-in patient for Photos, Reels & Educational Videos
    fireEvent.click(screen.getByTestId('reels-open-studio-btn'));
    const studio = screen.getByTestId('reels-creator-studio-form');
    expect(
      within(studio).getByText(/Every logged-in user, doctor, and staff member can publish/i),
    ).toBeInTheDocument();
    expect(within(studio).getByRole('button', { name: /Reel \/ Edu Video/i })).toBeInTheDocument();
  });

  it('supports Smart Symptom & Care Finder, Emergency Medical ID SOS Modal, and live AppBottomNav indicators', async () => {
    const patientUser: UserProfile = {
      ...buildPatientUser(),
      familyMembers: [
        {
          id: 'fam-1',
          name: 'Kamala Sharma',
          relationship: 'parent',
          ageYears: 68,
          bloodGroup: 'O+',
          chronicNotes: 'Hypertension',
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const sampleServices: ServiceOffering[] = [
      {
        id: 'doctor-visit',
        name: 'Doorstep Doctor Visit',
        shortName: 'Doctor Visit',
        tagline: 'Fever & acute illness clinician visit at home',
        durationMinutes: 45,
        standardPriceInr: 499,
        memberPriceInr: 499,
        imageUrl: '',
        includes: ['Vitals check', 'Prescription'],
      },
      {
        id: 'physiotherapy',
        name: 'Home Physiotherapy Session',
        shortName: 'Physiotherapy',
        tagline: 'Joint, spine & mobility rehab at doorstep',
        durationMinutes: 60,
        standardPriceInr: 699,
        memberPriceInr: 699,
        imageUrl: '',
        includes: ['Mobility exercises', 'Pain therapy'],
      },
    ];

    const sampleStaff: StaffMember[] = [
      {
        id: 'staff-doc-1',
        growLifeUserId: 'GRW-MD-2001',
        name: 'Dr. Meera Nair, MD',
        roleTitle: 'Senior Physician',
        discipline: 'allopathic',
        qualificationLevel: 'postgraduate',
        qualificationDegree: 'MBBS, MD',
        isDoctor: true,
        specializations: ['Fever & Acute Care'],
        serviceIds: ['doctor-visit'],
        presentAvailabilityLabel: 'On Duty Now · 10m',
        completedVisits: 300,
        experienceYears: 9,
        rating: 4.9,
        ratingCount: 120,
        registrationNumber: 'KMC-84920',
        verificationStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        currentLocation: {
          lat: 12.9784,
          lng: 77.6408,
          headingDeg: 90,
          speedKmh: 28,
          etaMinutes: 10,
          statusLabel: 'On Duty',
          updatedAt: new Date().toISOString(),
        },
      },
    ];

    const sampleMedications: MedicationPlan[] = [
      {
        id: 'med-1',
        patientId: patientUser.id,
        patientName: patientUser.name,
        medicineName: 'Amlodipine',
        dosage: '5 mg',
        frequency: 'once_daily',
        mealTiming: 'after_food',
        reminderTimes: ['23:59'],
        pushEnabled: true,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const onBookService = vi.fn();
    const onOpenVideoConsult = vi.fn();
    const onOpenMedications = vi.fn();
    const onOpenMedicalId = vi.fn();

    render(
      <LanguageProvider>
        <CareCommandHub
          currentUser={patientUser}
          services={sampleServices}
          staffList={sampleStaff}
          medications={sampleMedications}
          medicationLogs={[]}
          emergencyContactsCount={3}
          onBookService={onBookService}
          onOpenVideoConsult={onOpenVideoConsult}
          onOpenMedications={onOpenMedications}
          onOpenMedicalId={onOpenMedicalId}
        />
      </LanguageProvider>,
    );

    // Next dose bento card displays scheduled medicine
    const nextDoseCard = screen.getByTestId('bento-next-dose-card');
    expect(nextDoseCard).toHaveTextContent('Amlodipine · 23:59');
    fireEvent.click(nextDoseCard);
    expect(onOpenMedications).toHaveBeenCalledTimes(1);

    // Search for physio & trigger booking
    const searchInput = screen.getByTestId('care-finder-input');
    fireEvent.change(searchInput, { target: { value: 'mobility' } });
    const results = screen.getByTestId('care-finder-results');
    expect(within(results).getByText('Home Physiotherapy Session')).toBeInTheDocument();
    fireEvent.click(within(results).getByText('Home Physiotherapy Session'));
    expect(onBookService).toHaveBeenCalledWith('physiotherapy');

    // Quick Fever chip surfaces Doctor Visit + Dr. Meera
    fireEvent.click(screen.getByRole('button', { name: 'Fever & Cold' }));
    expect(screen.getByText('Doorstep Doctor Visit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Video call Dr\. Meera Nair, MD/i }));
    expect(onOpenVideoConsult).toHaveBeenCalledWith('staff-doc-1');

    // Emergency Medical ID Bento trigger + Modal assertions
    fireEvent.click(screen.getByTestId('bento-emergency-id-card'));
    expect(onOpenMedicalId).toHaveBeenCalledTimes(1);

    const onOpenIdQr = vi.fn();
    const onCloseMedicalId = vi.fn();
    render(
      <EmergencyMedicalIdModal
        open={true}
        currentUser={patientUser}
        emergencyContacts={[
          {
            id: 'ec-1',
            name: '108 Emergency Ambulance',
            relationshipOrRole: 'Emergency Helpline',
            phone: '108',
            category: 'ambulance',
          },
        ]}
        onClose={onCloseMedicalId}
        onOpenIdQr={onOpenIdQr}
        onOpenAuth={vi.fn()}
      />,
    );

    const modal = screen.getByTestId('emergency-medical-id-modal');
    expect(within(modal).getByText(/Kamala Sharma/i)).toBeInTheDocument();
    expect(within(modal).getByText(/O\+ · Hypertension/i)).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: /Show QR ID Pass/i }));
    expect(onOpenIdQr).toHaveBeenCalledTimes(1);

    // AppBottomNav renders live tracking pulse, pending meds badge & sliding active indicator cleanly
    const { rerender } = render(
      <LanguageProvider>
        <AppBottomNav
          activeTab="overview"
          isAdminSignedIn={false}
          canShowDoctorStaffUi={false}
          activeEnRouteVisitsCount={1}
          pendingMedsCount={2}
          unreadAlertsCount={3}
          onSelectTab={vi.fn()}
          onOpenChatFromBottom={vi.fn()}
          onOpenMedicationsFromBottom={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('bottom-nav-track-live-dot')).toBeInTheDocument();
    expect(screen.getByTestId('bottom-nav-meds-badge')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /^Medication Tracker$/i })).toBeInTheDocument();

    const homeTabBtn = screen.getByRole('button', { name: /^Home$/i });
    expect(homeTabBtn).toHaveAttribute('aria-current', 'page');
    expect(within(homeTabBtn).getByTestId('bottom-nav-active-pill')).toBeInTheDocument();
    expect(within(homeTabBtn).getByTestId('bottom-nav-active-bar')).toBeInTheDocument();

    rerender(
      <LanguageProvider>
        <AppBottomNav
          activeTab="reels"
          isAdminSignedIn={false}
          canShowDoctorStaffUi={false}
          activeEnRouteVisitsCount={1}
          pendingMedsCount={2}
          unreadAlertsCount={3}
          onSelectTab={vi.fn()}
          onOpenChatFromBottom={vi.fn()}
          onOpenMedicationsFromBottom={vi.fn()}
        />
      </LanguageProvider>,
    );

    const reelsTabBtn = screen.getByRole('button', { name: /^Reel$/i });
    expect(reelsTabBtn).toHaveAttribute('aria-current', 'page');
    expect(within(reelsTabBtn).getByTestId('bottom-nav-active-pill')).toBeInTheDocument();
    expect(within(reelsTabBtn).getByTestId('bottom-nav-active-bar')).toBeInTheDocument();
    expect(within(homeTabBtn).queryByTestId('bottom-nav-active-pill')).not.toBeInTheDocument();
  });

  it('renders fresh care service photography with depth/sheen visual classes and clean fallback', () => {
    const freshServices: ServiceOffering[] = [
      {
        id: 'doctor-visit',
        name: 'Doctor Visit & Medication',
        shortName: 'Doctor & Meds',
        tagline: 'Bedside clinical assessment.',
        durationMinutes: 45,
        standardPriceInr: 499,
        memberPriceInr: 499,
        imageUrl: '/src/assets/images/fresh_care_doctor_visit_1797251001131.jpg',
        includes: ['Clinical vitals & auscultation'],
      },
      {
        id: 'nursing-care',
        name: 'Nursing Care',
        shortName: 'Nursing',
        tagline: 'ICU-trained home nursing.',
        durationMinutes: 60,
        standardPriceInr: 399,
        memberPriceInr: 399,
        imageUrl: '/src/assets/images/service_nursing_care_1795882004927.jpg',
        includes: ['One-time IV, dressing & injections (₹399)'],
      },
      {
        id: 'physiotherapy',
        name: 'Physiotherapy',
        shortName: 'Physio',
        tagline: 'Guided home mobility rehab.',
        durationMinutes: 50,
        standardPriceInr: 549,
        memberPriceInr: 549,
        imageUrl: '/src/assets/images/fresh_care_physiotherapy_1797251001925.jpg',
        includes: ['Range-of-motion evaluation'],
      },
      {
        id: 'lab-test',
        name: 'Lab Test (Home Collection)',
        shortName: 'Lab Test',
        tagline: 'Barcoded sterile phlebotomy.',
        durationMinutes: 25,
        standardPriceInr: 349,
        memberPriceInr: 349,
        imageUrl: '/src/assets/images/fresh_care_lab_diagnostics_1797251001103.jpg',
        includes: ['CBC, HbA1c, Thyroid & Lipid panels'],
      },
      {
        id: 'panchakarma',
        name: 'Panchakarma Therapies',
        shortName: 'Panchakarma',
        tagline: 'BAMS-guided Ayurvedic therapy.',
        durationMinutes: 75,
        standardPriceInr: 899,
        memberPriceInr: 899,
        imageUrl: '/src/assets/images/fresh_care_panchakarma_1797251001722.jpg',
        includes: ['Prakriti dosha consultation'],
      },
      {
        id: 'psychology-therapy',
        name: 'Psychology Therapies',
        shortName: 'Psychology',
        tagline: 'RCI-licensed counseling.',
        durationMinutes: 50,
        standardPriceInr: 699,
        memberPriceInr: 699,
        imageUrl: '/src/assets/images/fresh_care_psychology_1797251002539.jpg',
        includes: ['50-min CBT or counseling session'],
      },
    ];

    const onMarkImgFailed = vi.fn();
    render(
      <LanguageProvider>
        <OverviewCareCatalogAndSections
          currentUser={buildPatientUser()}
          services={freshServices}
          staffList={[]}
          personalVisits={[]}
          selectedFacilityIds={[]}
          favoriteStaffIds={[]}
          favoriteClinicians={[]}
          discoveryPicks={[]}
          verifiedStaffCount={10}
          reviewReelsCount={4}
          isCatalogLoading={false}
          isMember={true}
          isOnline={true}
          emergencyContacts={[]}
          familySponsorships={[]}
          imgFailed={{}}
          expandedCareSections={{
            videoAndReels: false,
            mantras: false,
            lookupAndPicks: false,
            careFromAfar: false,
            careCircle: false,
            emergencyContacts: false,
          }}
          onMarkImgFailed={onMarkImgFailed}
          onToggleCareSection={vi.fn()}
          onOpenAndScrollCareSection={vi.fn()}
          onBrowseSpecialists={vi.fn()}
          onBookService={vi.fn()}
          onBookSpecialist={vi.fn()}
          onActivateCarePass={vi.fn()}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onMessageStaff={vi.fn()}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const catalogSection = document.getElementById('home-all-services');
    expect(catalogSection).toBeTruthy();

    for (const svc of freshServices) {
      const img = within(catalogSection as HTMLElement).getByAltText(svc.name) as HTMLImageElement;
      expect(img.getAttribute('src')).toContain('/src/assets/images/fresh_care_');
      expect(img.className).toContain('grow-life-media-zoom');
    }

    // Legacy cached nursing image URL should automatically upgrade to fresh_care_nursing
    const nursingImg = within(catalogSection as HTMLElement).getByAltText(
      'Nursing Care',
    ) as HTMLImageElement;
    expect(nursingImg.getAttribute('src')).toContain('fresh_care_nursing_1797251001869.jpg');

    fireEvent.error(nursingImg);
    expect(onMarkImgFailed).toHaveBeenCalledWith('nursing-care');
  });

  it('auto-rotates FreshCareBannerCarousel on every visit, advances automatically, and wires interactive CTAs', () => {
    window.localStorage.removeItem('grow_life_fresh_banner_seed');
    const onBookService = vi.fn();
    const onOpenVideoConsult = vi.fn();
    const onActivateCarePass = vi.fn();

    const firstRender = render(
      <FreshCareBannerCarousel
        currentUser={buildPatientUser()}
        verifiedStaffCount={12}
        isMember={false}
        onBookService={onBookService}
        onOpenVideoConsult={onOpenVideoConsult}
        onActivateCarePass={onActivateCarePass}
      />,
    );

    // First session starts at Slide 1 (Doorstep Doctor)
    expect(screen.getByTestId('fresh-banner-slide-banner-doorstep-doctor')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('fresh-banner-cta'));
    expect(onBookService).toHaveBeenCalledWith('doctor-visit');

    // Manual next -> Slide 2 (Dental Care)
    fireEvent.click(screen.getByTestId('fresh-banner-next'));
    expect(screen.getByTestId('fresh-banner-slide-banner-dental-care')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('fresh-banner-cta'));
    expect(onBookService).toHaveBeenCalledWith('dental-health');

    // Next -> Slide 3 (24x7 Ambulance)
    fireEvent.click(screen.getByTestId('fresh-banner-next'));
    expect(screen.getByTestId('fresh-banner-slide-banner-ambulance-dispatch')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('fresh-banner-cta'));
    expect(onBookService).toHaveBeenCalledWith('ambulance-service');

    // Next -> Slide 4 (Home Nursing), then Next -> Slide 5 (Video Consult)
    fireEvent.click(screen.getByTestId('fresh-banner-next'));
    expect(screen.getByTestId('fresh-banner-slide-banner-home-nursing')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('fresh-banner-next'));
    expect(screen.getByTestId('fresh-banner-slide-banner-video-consult')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('fresh-banner-cta'));
    expect(onOpenVideoConsult).toHaveBeenCalledTimes(1);

    // Pause auto rotation toggle updates aria-label
    const pauseBtn = screen.getByRole('button', { name: /Pause auto banner rotation/i });
    fireEvent.click(pauseBtn);
    expect(
      screen.getByRole('button', { name: /Resume auto banner rotation/i }),
    ).toBeInTheDocument();

    firstRender.unmount();

    // Next visit/reload automatically starts on Slide 2 (Dental Care)
    render(
      <FreshCareBannerCarousel
        currentUser={buildPatientUser()}
        verifiedStaffCount={12}
        isMember={false}
        onBookService={onBookService}
        onOpenVideoConsult={onOpenVideoConsult}
        onActivateCarePass={onActivateCarePass}
      />,
    );
    expect(screen.getByTestId('fresh-banner-slide-banner-dental-care')).toBeInTheDocument();
  });

  it('routes symptom queries in CareCommandHub to Dental Health, Mental Health & Psychology, and 24x7 Ambulance', () => {
    const symptomServices: ServiceOffering[] = [
      {
        id: 'dental-health',
        name: 'Dental Health & Oral Care',
        shortName: 'Dental',
        tagline: 'BDS & MDS home dental triage',
        durationMinutes: 40,
        standardPriceInr: 499,
        memberPriceInr: 499,
        imageUrl: '/src/assets/images/fresh_care_dental_1797331426658.jpg',
        includes: ['Oral exam', 'Toothache relief'],
      },
      {
        id: 'psychology-therapy',
        name: 'Mental Health & Psychology',
        shortName: 'Mental Health',
        tagline: 'Stress, anxiety & depression support',
        durationMinutes: 50,
        standardPriceInr: 699,
        memberPriceInr: 699,
        imageUrl: '/src/assets/images/fresh_care_psychology_1797251002539.jpg',
        includes: ['50-min CBT counseling'],
      },
      {
        id: 'ambulance-service',
        name: '24×7 Ambulance & EMS Transport',
        shortName: 'Ambulance',
        tagline: 'BLS & ICU emergency transport',
        durationMinutes: 30,
        standardPriceInr: 799,
        memberPriceInr: 799,
        imageUrl: '/src/assets/images/fresh_care_ambulance_1797331426646.jpg',
        includes: ['Oxygen & EMT onboard'],
      },
    ];

    const onBookService = vi.fn();
    render(
      <CareCommandHub
        currentUser={buildPatientUser()}
        services={symptomServices}
        staffList={[]}
        medications={[]}
        medicationLogs={[]}
        emergencyContactsCount={1}
        onBookService={onBookService}
        onOpenVideoConsult={vi.fn()}
        onOpenMedicalId={vi.fn()}
      />,
    );

    const searchInput = screen.getByTestId('care-finder-input');

    fireEvent.change(searchInput, { target: { value: 'toothache' } });
    expect(screen.getByText(/Matched symptom → Dental & Oral Care/i)).toBeInTheDocument();
    expect(screen.getByText('Dental Health & Oral Care')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'anxiety' } });
    expect(screen.getByText(/Matched symptom → Mental Health & Psychology/i)).toBeInTheDocument();
    expect(screen.getByText('Mental Health & Psychology')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'ambulance' } });
    expect(screen.getByText(/Matched symptom → 24×7 Ambulance & Emergency Dispatch/i)).toBeInTheDocument();
    expect(screen.getByText('24×7 Ambulance & EMS Transport')).toBeInTheDocument();
  });

  it('opens VisitInfoAndCallModal from OverviewSection Call and Visit Info buttons on active en-route visit', () => {
    const activeVisit: VisitRecord = {
      id: 'vis-call-info-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: 'doctor-visit',
      serviceName: 'Doorstep Doctor Visit',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior General Physician',
      scheduledAt: new Date(Date.now() + 900_000).toISOString(),
      address: 'Indiranagar, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      symptomsNote: 'Fever check',
      status: 'en_route',
      amountPaidInr: 499,
      walletFeeState: 'held_until_delivered',
      patientDebitInr: 0,
      staffDebitInr: 0,
      paymentId: 'pay_test_1',
      paymentMethod: 'UPI',
      facilitiesFeeInr: 0,
      selectedFacilities: [],
      memberDiscountApplied: false,
      reminderSent: false,
      routeMetrics: {
        distanceKm: 2.1,
        etaMinutes: 11,
        trafficCondition: 'Moderate',
        trafficDelayMinutes: 2,
        fareInr: 499,
        staffNetPayoutInr: 499,
        advisory: 'Moderate corridor traffic along Indiranagar',
        updatedAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    };

    render(
      <LanguageProvider>
        <OverviewSection
          services={[]}
          facilitiesCatalog={[]}
          selectedFacilityIds={[]}
          staffList={[]}
          visits={[activeVisit]}
          walletTransactions={[]}
          settlementSummary={null}
          dailyPerformance={[]}
          reviewReelsCount={0}
          recordsCount={0}
          currentUser={buildPatientUser()}
          onBookService={vi.fn()}
          onBookSpecialist={vi.fn()}
          onToggleFacility={vi.fn()}
          onActivateCarePass={vi.fn()}
          onTopUpWallet={vi.fn()}
          onToggleSubscriptionDemo={vi.fn(async () => {})}
          onRotateSafetyPin={vi.fn(async () => {})}
          onToggleWalletLock={vi.fn(async () => {})}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onTrackVisit={vi.fn()}
          onMessageStaff={vi.fn()}
          onSendReminder={vi.fn(async () => {})}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onSubmitVisitFeedback={vi.fn(async () => {})}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    const priorityBanner = screen.getByTestId('home-priority-active-visit');
    fireEvent.click(within(priorityBanner).getByRole('button', { name: /Call Dr\. Meera Nair/i }));
    expect(screen.getByTestId('voice-call-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Close dialog/i }));
    expect(screen.queryByTestId('voice-call-modal')).not.toBeInTheDocument();

    fireEvent.click(within(priorityBanner).getByRole('button', { name: /Visit Info/i }));
    expect(screen.getByTestId('visit-info-modal')).toBeInTheDocument();
  });

  it('enables photo-free Dual-Side Digital E-Consent payout release when both Patient and Staff sign digitally', () => {
    const signedVisit: VisitRecord = {
      id: 'vis-econsent-1',
      patientId: 'user-patient-1',
      patientName: 'Aarav Sharma',
      serviceId: 'dental-health',
      serviceName: 'Dental Health & Oral Care',
      staffId: 'staff-dental-1',
      staffName: 'Dr. Ananya Rao, BDS',
      staffRole: 'Dental Surgeon',
      scheduledAt: new Date().toISOString(),
      address: 'Indiranagar, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      symptomsNote: 'Molar checkup',
      status: 'in_progress',
      amountPaidInr: 499,
      walletFeeState: 'held_until_delivered',
      patientDebitInr: 0,
      staffDebitInr: 0,
      paymentId: 'pay_dental_1',
      paymentMethod: 'UPI',
      facilitiesFeeInr: 0,
      selectedFacilities: [],
      memberDiscountApplied: false,
      reminderSent: false,
      treatmentConsent: {
        consentId: 'EC-2026-01',
        title: 'Dual Digital Treatment E-Consent',
        summary: 'Zero-Negligence digital attestation without paper photo requirements.',
        patientCopyTitle: 'Patient Copy',
        staffCopyTitle: 'Clinician Copy',
        signedByPatientAt: new Date().toISOString(),
        signedByStaffAt: new Date().toISOString(),
        zeroNegligenceAttestedByPatientAt: new Date().toISOString(),
        zeroNegligenceAttestedByStaffAt: new Date().toISOString(),
        noPhotoRequired: true,
        patientCopyPhotoUrl: null,
        staffCopyPhotoUrl: null,
        patientPhotoUploadedAt: null,
        staffPhotoUploadedAt: null,
        confirmedForPayoutAt: null,
        payoutReleasedToStaffInr: 0,
      },
      createdAt: new Date().toISOString(),
    };

    const onConfirmConsentPayout = vi.fn(async () => {});
    render(
      <TreatmentConsentCard
        visit={signedVisit}
        viewerRole="patient"
        viewerUserId="user-patient-1"
        onSignConsent={vi.fn(async () => {})}
        onUploadConsentPhoto={vi.fn(async () => {})}
        onConfirmConsentPayout={onConfirmConsentPayout}
      />,
    );

    expect(screen.getByText(/Both Digital E-Consents Confirmed/i)).toBeInTheDocument();
    const releaseBtn = screen.getByRole('button', { name: /Confirm & Release ₹499 to Account/i });
    expect(releaseBtn).toBeEnabled();
    fireEvent.click(releaseBtn);
    expect(onConfirmConsentPayout).toHaveBeenCalledWith('vis-econsent-1');
  });

  it('renders YouTube-style Soul, Faith & Healing video theater, Subscribe, Save, and Up Next queue', () => {
    render(
      <LanguageProvider>
        <SpiritualEmotionalMediaSection currentUser={buildPatientUser()} compact />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('soul-video-stage')).toBeInTheDocument();
    expect(screen.getByTestId('soul-up-next-queue')).toBeInTheDocument();

    const subscribeBtn = screen.getByRole('button', { name: /^Subscribe$/i });
    fireEvent.click(subscribeBtn);
    expect(screen.getByRole('button', { name: /^Subscribed$/i })).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /^Save$/i });
    fireEvent.click(saveBtn);
    expect(screen.getByRole('button', { name: /^Saved$/i })).toBeInTheDocument();

    const playBtn = screen.getByRole('button', { name: /^Play video$/i });
    fireEvent.click(playBtn);
    expect(screen.getByRole('button', { name: /^Pause video$/i })).toBeInTheDocument();

    const speedBtn = screen.getByRole('button', { name: /Change playback speed/i });
    expect(speedBtn).toHaveTextContent('1x');
    fireEvent.click(speedBtn);
    expect(speedBtn).toHaveTextContent('1.25x');

    const autoplayBtn = screen.getByTestId('soul-autoplay-toggle');
    expect(autoplayBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(autoplayBtn);
    expect(autoplayBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('soul-clip-btn'));
    expect(screen.getByTestId('soul-clip-drawer')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search soul and faith clips/i);
    fireEvent.change(searchInput, { target: { value: 'Temple' } });
    expect(screen.getByLabelText(/Clear clip search/i)).toBeInTheDocument();
  });

  it('supports dedicated Ambulance Owner sign-in tab with demo quick login and RTO permit fields', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/request-otp')) {
        return new Response(
          JSON.stringify({ ok: true, sandboxOtpPreview: '123456', expiresInSeconds: 300 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <LanguageProvider>
        <OtpAuthModal
          open
          initialPortal="ambulance"
          onClose={vi.fn()}
          onAuthenticated={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByRole('button', { name: /^Ambulance Owner$/i })).toBeInTheDocument();
    expect(screen.getByText(/Demo Ambulance Owner · Vikram Rathore/i)).toBeInTheDocument();
    expect(screen.getByText(/Applicant Ambulance · Rajesh Shetty/i)).toBeInTheDocument();
    expect(screen.getByText(/Vehicle Reg\. \/ RTO Permit No\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Demo Ambulance Owner · Vikram Rathore/i));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth/request-otp',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    });
    const reqCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/api/auth/request-otp'));
    const body = JSON.parse(String(reqCall?.[1]?.body || '{}'));
    expect(body.phone).toBe('+919845111108');
    expect(body.role).toBe('staff');
    expect(body.discipline).toBe('ambulance');
  });

  it('renders Ambulance Fleet & Safety Document checklist and submits ambulance verification documents in DoctorStaffPortalSection', async () => {
    const ambulanceStaff: StaffMember = {
      id: 'staff-amb-pending-1',
      growLifeUserId: 'GRW-AM-2019',
      name: 'Rajesh Shetty · Lifeguard Ambulance',
      roleTitle: 'Basic Life Support & Oxygen Ambulance',
      serviceIds: ['ambulance-service'],
      discipline: 'ambulance',
      qualificationLevel: 'allied',
      qualificationDegree: 'RTO EMS Permit · BLS Oxygen Van',
      specializations: ['Oxygen Support Ambulance'],
      presentAvailabilityLabel: 'Pending Document Verification',
      registrationNumber: 'KA05-AMB-9920',
      experienceYears: 6,
      rating: 4.8,
      completedVisits: 0,
      conductStrikes: 0,
      homeVisitFeeInr: 799,
      videoRatePerMinInr: 19,
      verificationStatus: 'pending',
      verifiedAt: null,
      currentLocation: {
        lat: 12.925,
        lng: 77.5938,
        headingDeg: 0,
        speedKmh: 0,
        etaMinutes: 9,
        statusLabel: 'Verification Pending',
        updatedAt: new Date().toISOString(),
      },
      documents: [
        {
          id: 'doc-amb-p1',
          type: 'Ambulance Registration & Permit',
          fileName: 'lifeguard_rc_permit.pdf',
          fileSizeKb: 420,
          checksumSha256: 'sha256-amb-p1',
          documentNumber: 'KA05-AMB-9920',
          vehicleNumber: 'KA-05-G-9920',
          expiryDate: '2029-10-31',
          status: 'verified',
          uploadedAt: new Date().toISOString(),
        },
      ],
      dutyStatus: 'offline',
      availableSlots: [
        { id: 'slot-1', label: '24×7 Emergency Standby', startHm: '00:00', endHm: '23:59', enabled: true },
      ],
      avatarUrl: '',
    };

    const ambulanceUser: UserProfile = {
      id: 'user-ambulance-pending-1',
      growLifeUserId: 'GRW-AM-2019',
      phone: '+919845111109',
      name: 'Rajesh Shetty · Lifeguard Ambulance',
      role: 'staff',
      staffId: 'staff-amb-pending-1',
      address: 'Jayanagar, Bengaluru',
      coords: { lat: 12.925, lng: 77.5938 },
      walletBalanceInr: 0,
      walletSafetyPin: '6677',
      walletLocked: false,
      conductStrikes: 0,
      subscription: {
        status: 'inactive',
        planName: 'Care Pass',
        monthlyFeeInr: 49,
        renewsAt: null,
        lastOrderId: null,
        lastPaymentId: null,
      },
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/staff/documents')) {
        return new Response(
          JSON.stringify({
            document: {
              id: 'doc-new-ins',
              type: 'Vehicle Insurance & Fitness Certificate',
              fileName: 'ka05_fitness.pdf',
              status: 'pending',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onRefreshStaff = vi.fn(async () => {});

    render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={ambulanceUser}
          authToken="tok_amb_pending"
          mapsApiKey=""
          quotaExceeded={false}
          services={[]}
          staffList={[ambulanceStaff]}
          visits={[]}
          focusedVisitRequest={{ subTab: 'credentials', nonce: 1 }}
          onRefreshStaff={onRefreshStaff}
          onVisitDispatchDecision={vi.fn(async () => {})}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={vi.fn()}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );

    expect(screen.getByText(/Ambulance Verification Pending/i)).toBeInTheDocument();
    expect(screen.getByText(/Ambulance Fleet & Safety Document Verification/i)).toBeInTheDocument();
    expect(screen.getByText(/1\s*\/\s*6 Verified/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Document Category/i), {
      target: { value: 'Vehicle Insurance & Fitness Certificate' },
    });
    fireEvent.change(screen.getByPlaceholderText(/KA03-AMB-PERMIT-4410/i), {
      target: { value: 'INS-9920-2027' },
    });
    fireEvent.change(screen.getByPlaceholderText(/KA-03-G-4410/i), {
      target: { value: 'KA-05-G-9920' },
    });
    fireEvent.change(screen.getByPlaceholderText(/ambulance_rc_permit\.pdf/i), {
      target: { value: 'ka05_fitness.pdf' },
    });

    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/staff/documents',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    const uploadCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/api/staff/documents'));
    const uploadedBody = JSON.parse(String(uploadCall?.[1]?.body || '{}'));
    expect(uploadedBody.staffId).toBe('staff-amb-pending-1');
    expect(uploadedBody.type).toBe('Vehicle Insurance & Fitness Certificate');
    expect(uploadedBody.documentNumber).toBe('INS-9920-2027');
    expect(uploadedBody.vehicleNumber).toBe('KA-05-G-9920');
    expect(onRefreshStaff).toHaveBeenCalled();
  });

  it('filters Ambulance Owners in AdminControlCenterSection and approves per-document verification', async () => {
    const adminUser: UserProfile = {
      id: 'user-admin-1',
      growLifeUserId: 'GRW-AD-9001',
      phone: '+919900000001',
      name: 'Verification Officer',
      role: 'admin',
      address: 'HQ, Bengaluru',
      coords: { lat: 12.9716, lng: 77.5946 },
      walletBalanceInr: 0,
      walletSafetyPin: '9001',
      walletLocked: false,
      conductStrikes: 0,
      subscription: {
        status: 'active',
        planName: 'Admin',
        monthlyFeeInr: 0,
        renewsAt: null,
        lastOrderId: null,
        lastPaymentId: null,
      },
    };

    const mockOverview: AdminOverviewPayload = {
      generatedAt: new Date().toISOString(),
      stats: {
        totalUsers: 2,
        patientsCount: 1,
        staffAccountsCount: 2,
        adminsCount: 1,
        activeSubscribersCount: 1,
        totalStaffDirectory: 2,
        verifiedStaffCount: 1,
        pendingVerificationCount: 1,
        totalVisits: 0,
        activeVisitsCount: 0,
        completedVisitsCount: 0,
        cancelledVisitsCount: 0,
        openSupportTicketsCount: 0,
        reviewReelsCount: 0,
        socialPostsCount: 0,
        pendingDeletionRequestsCount: 0,
        totalWalletFloatInr: 0,
        grossVisitVolumeInr: 0,
      },
      users: [],
      staff: [
        {
          id: 'staff-doc-1',
          name: 'Dr. Meera Nair, MD',
          roleTitle: 'General Physician',
          serviceIds: ['doctor-visit'],
          discipline: 'allopathic',
          qualificationLevel: 'postgraduate',
          qualificationDegree: 'MBBS, MD',
          specializations: ['Fever'],
          presentAvailabilityLabel: 'On Duty',
          registrationNumber: 'KMC-84920',
          experienceYears: 8,
          rating: 4.9,
          completedVisits: 50,
          conductStrikes: 0,
          homeVisitFeeInr: 599,
          videoRatePerMinInr: 25,
          verificationStatus: 'verified',
          verifiedAt: new Date().toISOString(),
          currentLocation: {
            lat: 12.97,
            lng: 77.64,
            headingDeg: 0,
            speedKmh: 0,
            etaMinutes: 12,
            statusLabel: 'On Duty',
            updatedAt: new Date().toISOString(),
          },
          documents: [],
          dutyStatus: 'on_duty',
          availableSlots: [],
          avatarUrl: '',
        },
        {
          id: 'staff-amb-pending-1',
          growLifeUserId: 'GRW-AM-2019',
          name: 'Rajesh Shetty · Lifeguard Ambulance',
          roleTitle: 'Basic Life Support & Oxygen Ambulance',
          serviceIds: ['ambulance-service'],
          discipline: 'ambulance',
          qualificationLevel: 'allied',
          qualificationDegree: 'RTO EMS Permit · BLS Oxygen Van',
          specializations: ['Oxygen Support Ambulance'],
          presentAvailabilityLabel: 'Pending Review',
          registrationNumber: 'KA05-AMB-9920',
          experienceYears: 6,
          rating: 4.8,
          completedVisits: 0,
          conductStrikes: 0,
          homeVisitFeeInr: 799,
          videoRatePerMinInr: 19,
          verificationStatus: 'pending',
          verifiedAt: null,
          currentLocation: {
            lat: 12.92,
            lng: 77.59,
            headingDeg: 0,
            speedKmh: 0,
            etaMinutes: 9,
            statusLabel: 'Verification Pending',
            updatedAt: new Date().toISOString(),
          },
          documents: [
            {
              id: 'doc-amb-p2',
              type: 'Vehicle Insurance & Fitness Certificate',
              fileName: 'ka05_fitness.pdf',
              fileSizeKb: 310,
              checksumSha256: 'sha256-amb-p2',
              documentNumber: 'INS-9920',
              vehicleNumber: 'KA-05-G-9920',
              expiryDate: '2028-03-31',
              status: 'pending',
              uploadedAt: new Date().toISOString(),
            },
          ],
          dutyStatus: 'offline',
          availableSlots: [],
          avatarUrl: '',
        },
      ],
      visits: [],
      supportTickets: [],
      reels: [],
      socialPosts: [],
      walletTransactions: [],
      auditLogs: [],
      deletionRequests: [],
      videoSessions: [],
      launchReadiness: {
        isPublicLaunchReady: false,
        readyCount: 3,
        totalChecks: 8,
        verdictSummary: 'Test',
        checks: [],
      },
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/admin/overview')) {
        return new Response(JSON.stringify(mockOverview), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/staff/staff-amb-pending-1/documents/doc-amb-p2/review')) {
        return new Response(
          JSON.stringify({
            document: {
              ...mockOverview.staff[1].documents![0],
              status: 'verified',
              verifiedByName: 'Verification Officer',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <LanguageProvider>
        <AdminControlCenterSection
          currentUser={adminUser}
          authToken="tok_admin"
          dailySettlementBatch={null}
          onRunDailySettlement={vi.fn(async () => {})}
          onToggleAutoDailySettlement={vi.fn(async () => {})}
          onRefreshApp={vi.fn(async () => {})}
        />
      </LanguageProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Clinicians & KYC/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Clinicians & KYC/i }));

    fireEvent.change(screen.getByLabelText(/Filter partners by category/i), {
      target: { value: 'ambulance' },
    });

    expect(screen.getByText(/Rajesh Shetty · Lifeguard Ambulance/i)).toBeInTheDocument();
    expect(screen.queryByText(/Dr\. Meera Nair, MD/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Approve$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/staff/staff-amb-pending-1/documents/doc-amb-p2/review',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('shows Live Fleet Map only to verified ambulance owners & admins, gates pending ambulance owners, and renders live vehicle markers and dispatch actions', async () => {
    const verifiedAmbUser: UserProfile = {
      id: 'user-ambulance-1',
      growLifeUserId: 'GRW-AM-2017',
      phone: '+919845111108',
      name: 'Vikram Rathore · Rapid ALS Ambulance',
      role: 'staff',
      staffId: 'staff-amb-1',
      specialty: 'ambulance-service',
      registrationNumber: 'KA03-AMB-4410',
      address: 'CMH Road, Indiranagar, Bengaluru',
      coords: { lat: 12.9789, lng: 77.6321 },
      walletBalanceInr: 250,
      walletSafetyPin: '4410',
      walletLocked: false,
      conductStrikes: 0,
      subscription: {
        status: 'active',
        planName: 'Care Pass',
        monthlyFeeInr: 49,
        renewsAt: null,
        lastOrderId: null,
        lastPaymentId: null,
      },
    };

    const verifiedAmbStaff: StaffMember = {
      id: 'staff-amb-1',
      growLifeUserId: 'GRW-AM-2017',
      name: 'Vikram Rathore · Rapid ALS Ambulance',
      roleTitle: '24×7 Ambulance Operator & Certified EMT',
      discipline: 'ambulance',
      qualificationLevel: 'allied',
      qualificationDegree: 'ALS EMT',
      specializations: ['Cardiac & Stroke Emergency Transfer'],
      presentAvailabilityLabel: 'On Standby Now',
      serviceIds: ['ambulance-service'],
      registrationNumber: 'KA03-AMB-4410',
      experienceYears: 8,
      rating: 4.92,
      completedVisits: 412,
      verificationStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      dutyStatus: 'on_duty',
      currentLocation: {
        lat: 12.9789,
        lng: 77.6321,
        headingDeg: 65,
        speedKmh: 34,
        etaMinutes: 8,
        statusLabel: 'En route on CMH Road',
        updatedAt: new Date().toISOString(),
      },
      documents: [],
    };

    const doctorUser: UserProfile = {
      ...verifiedAmbUser,
      id: 'user-staff-1',
      name: 'Dr. Meera Nair, MD',
      staffId: 'staff-doc-1',
      specialty: 'doctor-visit',
    };
    const doctorStaff: StaffMember = {
      ...verifiedAmbStaff,
      id: 'staff-doc-1',
      name: 'Dr. Meera Nair, MD',
      discipline: 'allopathic',
      serviceIds: ['doctor-visit'],
    };

    const pendingAmbUser: UserProfile = {
      ...verifiedAmbUser,
      id: 'user-ambulance-pending-1',
      name: 'Rajesh Shetty · Lifeguard Ambulance',
      staffId: 'staff-amb-pending-1',
    };
    const pendingAmbStaff: StaffMember = {
      ...verifiedAmbStaff,
      id: 'staff-amb-pending-1',
      name: 'Rajesh Shetty · Lifeguard Ambulance',
      verificationStatus: 'pending',
      verifiedAt: null,
    };

    const mockFleetPayload: AmbulanceFleetPayload = {
      generatedAt: new Date().toISOString(),
      viewerRole: 'ambulance_owner',
      viewerStaffId: 'staff-amb-1',
      vehicles: [
        {
          staffId: 'staff-amb-1',
          growLifeUserId: 'GRW-AM-2017',
          name: 'Vikram Rathore · Rapid ALS Ambulance',
          roleTitle: '24×7 Ambulance Operator & Certified EMT',
          vehicleNumber: 'KA-03-G-4410',
          unitType: 'ALS ICU',
          registrationNumber: 'KA03-AMB-4410',
          verificationStatus: 'verified',
          dutyStatus: 'on_duty',
          presentAvailabilityLabel: 'On Standby Now',
          rating: 4.92,
          completedVisits: 412,
          currentLocation: verifiedAmbStaff.currentLocation,
          activeCallId: 'visit-amb-1006',
          verifiedDocsCount: 5,
          totalDocsCount: 5,
        },
        {
          staffId: 'staff-amb-2',
          growLifeUserId: 'GRW-AM-2018',
          name: 'Suresh Gowda · CareLine BLS Ambulance',
          roleTitle: 'Patient Transport & Oxygen Ambulance',
          vehicleNumber: 'KA-01-G-7821',
          unitType: 'BLS Oxygen',
          registrationNumber: 'KA01-AMB-7821',
          verificationStatus: 'verified',
          dutyStatus: 'on_duty',
          presentAvailabilityLabel: 'On Duty Now',
          rating: 4.85,
          completedVisits: 289,
          currentLocation: {
            lat: 12.9668,
            lng: 77.6494,
            headingDeg: 310,
            speedKmh: 30,
            etaMinutes: 11,
            statusLabel: 'Ready near Domlur Ring Rd',
            updatedAt: new Date().toISOString(),
          },
          activeCallId: null,
          verifiedDocsCount: 2,
          totalDocsCount: 2,
        },
      ],
      activeCalls: [
        {
          id: 'visit-amb-1006',
          serviceId: 'ambulance-service',
          serviceName: 'Ambulance & Emergency Shift (ALS ICU)',
          staffId: 'staff-amb-1',
          staffName: 'Vikram Rathore · Rapid ALS Ambulance',
          vehicleNumber: 'KA-03-G-4410',
          patientDisplayName: 'Meera Deshmukh',
          isAssignedToCaller: true,
          status: 'scheduled',
          dispatchDecision: 'pending',
          scheduledAt: new Date().toISOString(),
          areaLabel: '58 HAL 3rd Stage, Indiranagar, Bengaluru',
          patientCoords: { lat: 12.9718, lng: 77.6512 },
          symptomsSummary: 'Chest discomfort & breathlessness; ALS transfer needed.',
          amountPaidInr: 999,
          routeMetrics: {
            distanceKm: 2.3,
            etaMinutes: 7,
            trafficCondition: 'Moderate',
            trafficDelayMinutes: 2,
            fareInr: 999,
            staffNetPayoutInr: 999,
            advisory: 'Moderate corridor traffic.',
            updatedAt: new Date().toISOString(),
          },
          createdAt: new Date().toISOString(),
        },
      ],
      summary: {
        totalFleet: 2,
        verifiedCount: 2,
        enRouteUnitsCount: 0,
        standbyUnitsCount: 2,
        pendingDispatchCount: 1,
        activeCallsCount: 1,
      },
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/ambulance/fleet')) {
        return new Response(JSON.stringify(mockFleetPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/staff/staff-amb-1/simulate-step')) {
        return new Response(
          JSON.stringify({
            staffId: 'staff-amb-1',
            location: { ...verifiedAmbStaff.currentLocation, lat: 12.975, etaMinutes: 5 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Non-ambulance clinician should NOT see the Live Fleet Map tab
    const { unmount: unmountDoc } = render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={doctorUser}
          authToken="tok_doc"
          mapsApiKey=""
          quotaExceeded={false}
          services={[]}
          staffList={[doctorStaff]}
          visits={[]}
          onRefreshStaff={vi.fn(async () => {})}
          onVisitDispatchDecision={vi.fn(async () => {})}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={vi.fn()}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );
    expect(screen.queryByRole('button', { name: /Live Fleet Map/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Your Care Stories & (?:Daily|Emotional) Check-In/i)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: /Daily Care Stories/i })).toBeInTheDocument();
    expect(screen.getByTestId('home-ritual-expand-toggle')).toBeInTheDocument();
    unmountDoc();

    // 2. Pending ambulance owner sees KYC gate inside Live Fleet Map tab
    const { unmount: unmountPending } = render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={pendingAmbUser}
          authToken="tok_pending_amb"
          mapsApiKey=""
          quotaExceeded={false}
          services={[]}
          staffList={[pendingAmbStaff]}
          visits={[]}
          focusedVisitRequest={{ subTab: 'fleet', nonce: 1 }}
          onRefreshStaff={vi.fn(async () => {})}
          onVisitDispatchDecision={vi.fn(async () => {})}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={vi.fn()}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );
    expect(
      screen.getByText(/Ambulance Document Verification Required for Live Fleet Map/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Complete Ambulance Verification/i }));
    expect(await screen.findByText(/Ambulance Fleet & Safety Document Verification/i)).toBeInTheDocument();
    unmountPending();

    // 3. Verified ambulance owner sees Live Fleet Map with markers, calls, filters, and dispatch controls
    const onDecision = vi.fn(async () => {});
    render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={verifiedAmbUser}
          authToken="tok_amb_verified"
          mapsApiKey=""
          quotaExceeded={false}
          wsConnected
          services={[]}
          staffList={[verifiedAmbStaff]}
          visits={[]}
          onRefreshStaff={vi.fn(async () => {})}
          onVisitDispatchDecision={onDecision}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={vi.fn()}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Live Fleet Map/i }));

    expect(
      await screen.findByText(/Live Ambulance Fleet Tracking Map/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('fleet-vehicle-marker-staff-amb-1')).toBeInTheDocument();
    expect(screen.getByTestId('fleet-vehicle-marker-staff-amb-2')).toBeInTheDocument();
    expect(screen.getByTestId('fleet-call-marker-visit-amb-1006')).toBeInTheDocument();
    expect(screen.getAllByText(/KA-03-G-4410/i).length).toBeGreaterThan(0);

    // Accept pending emergency dispatch
    fireEvent.click(screen.getByRole('button', { name: /Accept Dispatch/i }));
    await waitFor(() => {
      expect(onDecision).toHaveBeenCalledWith('visit-amb-1006', 'accept', undefined);
    });

    // Simulate live fleet step
    fireEvent.click(screen.getByRole('button', { name: /Simulate Fleet Step/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/staff/staff-amb-1/simulate-step',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('opens Live Ambulance Fleet Map inside AdminControlCenterSection and allows dispatcher reassignment', async () => {
    const adminUser: UserProfile = {
      id: 'user-admin-1',
      growLifeUserId: 'GRW-AD-9001',
      phone: '+919900000001',
      name: 'Verification Officer',
      role: 'admin',
      address: 'HQ, Bengaluru',
      coords: { lat: 12.9716, lng: 77.5946 },
      walletBalanceInr: 0,
      walletSafetyPin: '9001',
      walletLocked: false,
      conductStrikes: 0,
      subscription: {
        status: 'active',
        planName: 'Admin',
        monthlyFeeInr: 0,
        renewsAt: null,
        lastOrderId: null,
        lastPaymentId: null,
      },
    };

    const mockOverview: AdminOverviewPayload = {
      generatedAt: new Date().toISOString(),
      stats: {
        totalUsers: 2,
        patientsCount: 1,
        staffAccountsCount: 2,
        adminsCount: 1,
        activeSubscribersCount: 1,
        totalStaffDirectory: 2,
        verifiedStaffCount: 2,
        pendingVerificationCount: 0,
        totalVisits: 1,
        activeVisitsCount: 1,
        completedVisitsCount: 0,
        cancelledVisitsCount: 0,
        openSupportTicketsCount: 0,
        reviewReelsCount: 0,
        socialPostsCount: 0,
        pendingDeletionRequestsCount: 0,
        totalWalletFloatInr: 0,
        grossVisitVolumeInr: 999,
      },
      users: [],
      staff: [],
      visits: [],
      supportTickets: [],
      reels: [],
      socialPosts: [],
      walletTransactions: [],
      auditLogs: [],
      deletionRequests: [],
      videoSessions: [],
      launchReadiness: {
        isPublicLaunchReady: false,
        readyCount: 3,
        totalChecks: 8,
        verdictSummary: 'Test',
        checks: [],
      },
    };

    const adminFleetPayload: AmbulanceFleetPayload = {
      generatedAt: new Date().toISOString(),
      viewerRole: 'admin',
      vehicles: [
        {
          staffId: 'staff-amb-1',
          name: 'Vikram Rathore · Rapid ALS Ambulance',
          roleTitle: 'ALS EMT',
          vehicleNumber: 'KA-03-G-4410',
          unitType: 'ALS ICU',
          registrationNumber: 'KA03-AMB-4410',
          verificationStatus: 'verified',
          dutyStatus: 'on_duty',
          presentAvailabilityLabel: 'On Duty',
          rating: 4.92,
          completedVisits: 412,
          currentLocation: {
            lat: 12.9789,
            lng: 77.6321,
            headingDeg: 65,
            speedKmh: 36,
            etaMinutes: 7,
            statusLabel: 'En route',
            updatedAt: new Date().toISOString(),
          },
          activeCallId: 'visit-amb-1006',
          verifiedDocsCount: 5,
          totalDocsCount: 5,
        },
        {
          staffId: 'staff-amb-2',
          name: 'Suresh Gowda · CareLine BLS Ambulance',
          roleTitle: 'BLS Oxygen',
          vehicleNumber: 'KA-01-G-7821',
          unitType: 'BLS Oxygen',
          registrationNumber: 'KA01-AMB-7821',
          verificationStatus: 'verified',
          dutyStatus: 'on_duty',
          presentAvailabilityLabel: 'On Standby',
          rating: 4.85,
          completedVisits: 289,
          currentLocation: {
            lat: 12.9668,
            lng: 77.6494,
            headingDeg: 310,
            speedKmh: 28,
            etaMinutes: 11,
            statusLabel: 'On Standby',
            updatedAt: new Date().toISOString(),
          },
          activeCallId: null,
          verifiedDocsCount: 2,
          totalDocsCount: 2,
        },
      ],
      activeCalls: [
        {
          id: 'visit-amb-1006',
          serviceId: 'ambulance-service',
          serviceName: 'Ambulance & Emergency Shift (ALS ICU)',
          staffId: 'staff-amb-1',
          staffName: 'Vikram Rathore · Rapid ALS Ambulance',
          vehicleNumber: 'KA-03-G-4410',
          patientDisplayName: 'Meera Deshmukh',
          isAssignedToCaller: true,
          status: 'en_route',
          dispatchDecision: 'accepted',
          scheduledAt: new Date().toISOString(),
          areaLabel: '58 HAL 3rd Stage, Indiranagar, Bengaluru',
          patientCoords: { lat: 12.9718, lng: 77.6512 },
          symptomsSummary: 'Cardiac ALS transfer requested.',
          amountPaidInr: 999,
          routeMetrics: {
            distanceKm: 2.1,
            etaMinutes: 6,
            trafficCondition: 'Moderate',
            trafficDelayMinutes: 2,
            fareInr: 999,
            staffNetPayoutInr: 999,
            advisory: 'Moderate traffic.',
            updatedAt: new Date().toISOString(),
          },
          createdAt: new Date().toISOString(),
        },
      ],
      summary: {
        totalFleet: 2,
        verifiedCount: 2,
        enRouteUnitsCount: 1,
        standbyUnitsCount: 1,
        pendingDispatchCount: 0,
        activeCallsCount: 1,
      },
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/admin/overview')) {
        return new Response(JSON.stringify(mockOverview), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/ambulance/fleet')) {
        return new Response(JSON.stringify(adminFleetPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/admin/visits/visit-amb-1006')) {
        return new Response(JSON.stringify({ overview: mockOverview }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <LanguageProvider>
        <AdminControlCenterSection
          currentUser={adminUser}
          authToken="tok_admin"
          dailySettlementBatch={null}
          onRunDailySettlement={vi.fn(async () => {})}
          onToggleAutoDailySettlement={vi.fn(async () => {})}
          onRefreshApp={vi.fn(async () => {})}
        />
      </LanguageProvider>,
    );

    const fleetNavBtn = await screen.findByRole('button', { name: /Live Ambulance Fleet/i });
    fireEvent.click(fleetNavBtn);

    expect(
      await screen.findByText(/Live Ambulance Fleet Tracking Map/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();

    const reassignSelect = screen.getByLabelText(/Reassign ambulance for visit-amb-1006/i);
    fireEvent.change(reassignSelect, { target: { value: 'staff-amb-2' } });
    fireEvent.click(screen.getByRole('button', { name: /Reassign Ambulance/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/visits/visit-amb-1006',
        expect.objectContaining({ method: 'PATCH' }),
      );
    });
  });

  it('gives Verification Admin 1-click access to all user features and APK service/broadcast controls', async () => {
    const adminUser: UserProfile = {
      id: 'user-admin-1',
      growLifeUserId: 'GRW-AD-9001',
      phone: '+919900000001',
      name: 'Meenakshi Sundaram',
      role: 'admin',
      address: 'HQ Admin Desk',
      coords: { lat: 12.9716, lng: 77.5946 },
      walletBalanceInr: 500,
      walletLocked: false,
      walletSafetyPin: '4829',
      preferredLanguage: 'English',
      subscription: {
        planName: 'Grow-Life Care Pass (Monthly)',
        monthlyFeeInr: 49,
        status: 'active',
        renewsAt: new Date(Date.now() + 86400000 * 30).toISOString(),
        lastOrderId: null,
        lastPaymentId: null,
      },
    };

    const mockOverview: AdminOverviewPayload = {
      generatedAt: new Date().toISOString(),
      stats: {
        totalUsers: 4,
        patientsCount: 2,
        staffAccountsCount: 1,
        adminsCount: 1,
        activeSubscribersCount: 3,
        totalStaffDirectory: 2,
        verifiedStaffCount: 2,
        pendingVerificationCount: 0,
        totalVisits: 2,
        activeVisitsCount: 1,
        completedVisitsCount: 1,
        cancelledVisitsCount: 0,
        openSupportTicketsCount: 1,
        reviewReelsCount: 2,
        socialPostsCount: 2,
        pendingDeletionRequestsCount: 0,
        medicationsCount: 4,
        wellnessGoalsCount: 2,
        encryptedRecordsCount: 3,
        totalWalletFloatInr: 1200,
        grossVisitVolumeInr: 1499,
      },
      users: [],
      staff: [],
      visits: [],
      supportTickets: [],
      reels: [],
      socialPosts: [],
      walletTransactions: [],
      auditLogs: [],
      deletionRequests: [],
      videoSessions: [],
      services: [
        {
          id: 'dental-health',
          name: 'Dental Health & Oral Care',
          shortName: 'Dental Health',
          tagline: 'Doorstep BDS & MDS dentists',
          durationMinutes: 45,
          standardPriceInr: 449,
          memberPriceInr: 449,
          imageUrl: '/src/assets/images/fresh_care_dental_health_1797331426656.jpg',
          includes: ['Toothache triage'],
        },
      ],
      sponsorships: [],
      launchReadiness: {
        readyCount: 2,
        totalChecks: 8,
        isPublicLaunchReady: false,
        verdictSummary: 'Pilot Ready',
        checks: [],
      },
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/admin/overview')) {
        return new Response(JSON.stringify(mockOverview), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/admin/services/dental-health')) {
        return new Response(JSON.stringify({ overview: mockOverview }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/admin/notifications/broadcast')) {
        return new Response(JSON.stringify({ sentCount: 2, overview: mockOverview }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const onSwitchWorkspace = vi.fn();
    render(
      <LanguageProvider>
        <AdminControlCenterSection
          currentUser={adminUser}
          authToken="tok_admin"
          dailySettlementBatch={null}
          onRunDailySettlement={vi.fn(async () => {})}
          onToggleAutoDailySettlement={vi.fn(async () => {})}
          onRefreshApp={vi.fn(async () => {})}
          onSwitchWorkspace={onSwitchWorkspace}
        />
      </LanguageProvider>,
    );

    // Command Overview renders 1-click user feature matrix
    const medLaunchBtn = await screen.findByRole('button', { name: /Medications & Goals/i });
    fireEvent.click(medLaunchBtn);
    expect(onSwitchWorkspace).toHaveBeenCalledWith('medications');

    // Open All Portals & Editor management workspace
    const apkTabBtns = screen.getAllByRole('button', { name: /All Portals & Editor/i });
    fireEvent.click(apkTabBtns[0]);

    expect(await screen.findByText(/Service Catalog Editor/i)).toBeInTheDocument();
    expect(screen.getByText(/Live Portal Announcement Banner/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit Service/i }));
    const stdInput = screen.getByLabelText(/Standard Price \(₹\)/i);
    fireEvent.change(stdInput, { target: { value: '515' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Service/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/services/dental-health',
        expect.objectContaining({ method: 'PATCH' }),
      );
    });

    // Send live broadcast alert
    fireEvent.change(screen.getByPlaceholderText(/Alert headline/i), {
      target: { value: 'Free Dental Checkup Camp' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Broadcast message body/i), {
      target: { value: 'Book your doorstep dentist slot today.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send Live Broadcast/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/notifications/broadcast',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('plays distinctive hi-lo siren alert sound and renders flashing visual dispatch banner for incoming ambulance calls', async () => {
    const linearRampSpy = vi.fn();
    const oscStartSpy = vi.fn();
    const fakeAudioParam = () => ({
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: linearRampSpy,
      exponentialRampToValueAtTime: vi.fn(),
    });
    class MockAudioContext {
      currentTime = 0;
      state: AudioContextState = 'running';
      destination = {};
      resume = vi.fn(async () => {});
      createOscillator = vi.fn(() => ({
        type: 'sine' as OscillatorType,
        frequency: fakeAudioParam(),
        connect: vi.fn(),
        start: oscStartSpy,
        stop: vi.fn(),
      }));
      createBiquadFilter = vi.fn(() => ({
        type: 'lowpass' as BiquadFilterType,
        frequency: fakeAudioParam(),
        Q: fakeAudioParam(),
        connect: vi.fn(),
      }));
      createGain = vi.fn(() => ({
        gain: fakeAudioParam(),
        connect: vi.fn(),
      }));
    }
    vi.stubGlobal('AudioContext', MockAudioContext);

    const ambOwnerUser: UserProfile = {
      id: 'user-ambulance-1',
      growLifeUserId: 'GRW-AM-2017',
      phone: '+919820111911',
      name: 'Vikram Rathore · Rapid ALS Ambulance',
      role: 'staff',
      staffId: 'staff-amb-1',
      specialty: 'ambulance-service',
      address: 'HAL 2nd Stage, Bengaluru',
      coords: { lat: 12.9718, lng: 77.6412 },
      walletBalanceInr: 1400,
      walletSafetyPin: '4410',
      walletLocked: false,
      conductStrikes: 0,
      subscription: {
        status: 'active',
        planName: 'Ambulance Partner Plan',
        monthlyFeeInr: 0,
        renewsAt: null,
        lastOrderId: null,
        lastPaymentId: null,
      },
    };

    const ambOwnerStaff: StaffMember = {
      id: 'staff-amb-1',
      growLifeUserId: 'GRW-AM-2017',
      name: 'Vikram Rathore · Rapid ALS Ambulance',
      roleTitle: '24×7 Ambulance Operator & Certified EMT',
      discipline: 'ambulance',
      qualificationLevel: 'allied',
      qualificationDegree: 'ALS ICU + Ventilator',
      qualificationBadge: 'ALS ICU + Ventilator & Oxygen Ambulance',
      specializations: ['ALS ICU Emergency Transfer', '24×7 Cardiac Oxygen Support'],
      presentAvailabilityLabel: 'On Standby Indiranagar',
      experienceYears: 9,
      registrationNumber: 'KA03-AMB-4410',
      serviceIds: ['ambulance-service'],
      rating: 4.94,
      completedVisits: 412,
      walletBalanceInr: 1400,
      verificationStatus: 'verified',
      dutyStatus: 'on_duty',
      currentLocation: {
        lat: 12.9789,
        lng: 77.6321,
        headingDeg: 140,
        speedKmh: 0,
        etaMinutes: 6,
        statusLabel: 'On Standby Indiranagar',
        updatedAt: new Date().toISOString(),
      },
      verifiedAt: new Date().toISOString(),
    };

    const incomingAmbVisit: VisitRecord = {
      id: 'visit-amb-urgent-99',
      patientId: 'user-patient-2',
      patientGrowLifeUserId: 'GRW-PT-1002',
      patientName: 'Meera Deshmukh',
      serviceId: 'ambulance-service',
      serviceName: 'Ambulance & Emergency Shift (ALS ICU)',
      staffId: 'staff-amb-1',
      staffName: 'Vikram Rathore · Rapid ALS Ambulance',
      staffRole: '24×7 Ambulance Operator',
      scheduledAt: new Date().toISOString(),
      address: '58 HAL 3rd Stage, Indiranagar, Bengaluru',
      patientCoords: { lat: 12.9718, lng: 77.6512 },
      status: 'scheduled',
      dispatchDecision: 'pending',
      amountPaidInr: 999,
      memberDiscountApplied: false,
      paymentId: 'pay_amb_99',
      paymentMethod: 'UPI (Grow-Life Pay)',
      symptomsNote: 'Acute chest discomfort; ALS cardiac monitor + oxygen transfer requested.',
      reminderSent: true,
      createdAt: new Date().toISOString(),
      routeMetrics: {
        distanceKm: 2.4,
        etaMinutes: 7,
        trafficCondition: 'Moderate',
        trafficDelayMinutes: 2,
        fareInr: 999,
        staffNetPayoutInr: 999,
        advisory: 'Clear emergency lane on 100ft Rd.',
        updatedAt: new Date().toISOString(),
      },
    };

    const onVisitDispatchDecision = vi.fn(async () => {});

    const { unmount } = render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={ambOwnerUser}
          authToken="tok_amb"
          mapsApiKey=""
          quotaExceeded={false}
          services={[]}
          staffList={[ambOwnerStaff]}
          visits={[incomingAmbVisit]}
          onRefreshStaff={vi.fn(async () => {})}
          onVisitDispatchDecision={onVisitDispatchDecision}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={vi.fn()}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );

    const banner = await screen.findByTestId('ambulance-emergency-siren-banner');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveAttribute('data-siren-active', 'true');
    expect(banner.textContent).toContain('INCOMING EMERGENCY DISPATCH');
    expect(banner.textContent).toContain('Meera Deshmukh');
    expect(banner.textContent).toContain('ETA 7 min');
    expect(isAmbulanceSirenActive()).toBe(true);
    expect(oscStartSpy).toHaveBeenCalled();
    // Verifies alternating hi-lo EMS siren frequencies (720 Hz and 1080 Hz)
    expect(linearRampSpy).toHaveBeenCalledWith(1080, expect.any(Number));
    expect(linearRampSpy).toHaveBeenCalledWith(720, expect.any(Number));

    // Manual Test Siren button plays burst immediately
    const callsBeforeTest = oscStartSpy.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /Test emergency siren sound/i }));
    expect(oscStartSpy.mock.calls.length).toBeGreaterThan(callsBeforeTest);

    // Mute Siren stops active siren loop while keeping flashing banner visible
    fireEvent.click(screen.getByRole('button', { name: /Mute siren alert sound/i }));
    expect(isAmbulanceSirenActive()).toBe(false);
    expect(banner).toHaveAttribute('data-siren-muted', 'true');

    // Re-enable siren
    fireEvent.click(screen.getByRole('button', { name: /Enable siren alert sound/i }));
    expect(isAmbulanceSirenActive()).toBe(true);

    // Accept emergency dispatch from flashing banner
    fireEvent.click(screen.getByTestId('siren-banner-accept-btn'));
    await waitFor(() => {
      expect(onVisitDispatchDecision).toHaveBeenCalledWith('visit-amb-urgent-99', 'accept', undefined);
    });
    expect(isAmbulanceSirenActive()).toBe(false);

    unmount();
    stopAmbulanceSirenLoop();
    expect(playAmbulanceSirenBurst({ force: true })).toBe(true);
  });

  it('Voice Assistance modal helps elderly & low-literacy users hear screens, toggle slow voice guide, and speak Hindi/Haryanvi/English commands', async () => {
    const speakMock = vi.fn((utterance: { text: string; lang: string; rate: number }) => utterance);
    const cancelMock = vi.fn();
    class FakeUtterance {
      text: string;
      lang = 'en-IN';
      rate = 1;
      pitch = 1;
      voice: null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: speakMock,
        cancel: cancelMock,
        getVoices: () => [],
      },
    });

    const recognizerHolder: {
      current: {
        onstart: (() => void) | null;
        onresult: ((e: unknown) => void) | null;
        onend: (() => void) | null;
        start: ReturnType<typeof vi.fn>;
        stop: ReturnType<typeof vi.fn>;
        abort: ReturnType<typeof vi.fn>;
      } | null;
    } = { current: null };

    class FakeSpeechRecognition {
      lang = 'en-IN';
      interimResults = false;
      continuous = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn(() => {
        this.onstart?.();
      });
      stop = vi.fn(() => {
        this.onend?.();
      });
      abort = vi.fn();
      constructor() {
        recognizerHolder.current = this;
      }
    }

    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: FakeSpeechRecognition,
    });

    try {
      // 1. Multilingual natural voice intent parsing checks (Hindi, Haryanvi, Hinglish, English)
      expect(parseVoiceCommand('mujhe bukhar hai doctor bulao', 'Hindi')).toMatchObject({
        type: 'book_service',
        serviceId: 'doctor-visit',
      });
      expect(parseVoiceCommand('daant me dard ho raha hai', 'Hindi')).toMatchObject({
        type: 'book_service',
        serviceId: 'dental-health',
      });
      expect(parseVoiceCommand('आज की दवाई बताओ', 'Hindi')).toMatchObject({
        type: 'read_medications',
      });
      expect(parseVoiceCommand('गाड़ी बुलाओ एम्बुलेंस', 'Haryanvi')).toMatchObject({
        type: 'book_service',
        serviceId: 'ambulance-service',
      });
      expect(parseVoiceCommand('doctor kahan pahunche track karo', 'English')).toMatchObject({
        type: 'open_tab',
        tab: 'track',
      });

      const summary = buildScreenSummarySpeech({
        activeTab: 'overview',
        language: 'English',
        userName: 'Ramesh Verma',
        pendingMedsCount: 2,
        medications: [],
      });
      expect(summary).toContain('Hello Ramesh.');
      expect(summary).toContain('2 pending medicines for today');

      // 2. Android hardware back closes Voice modal before drawer/tabs
      expect(
        resolveAndroidBackAction({
          hasPaymentOrder: false,
          bookingModalOpen: false,
          dpModalOpen: false,
          idQrModalOpen: false,
          authModalOpen: false,
          notificationsOpen: false,
          voiceModalOpen: true,
          drawerOpen: false,
          activeTab: 'track',
          rootTab: 'overview',
          chatReturnTab: 'overview',
        }),
      ).toEqual({ type: 'close_voice_modal' });

      // 3. Render modal and exercise voice read-aloud, speaker preview, slow mode & ASR command routing
      const onBookService = vi.fn();
      const onSelectTab = vi.fn();
      const onShowToast = vi.fn();
      const onClose = vi.fn();
      const onChangeVoiceGuide = vi.fn();
      const onChangeVoiceSpeed = vi.fn();

      const meds: MedicationPlan[] = [
        {
          id: 'med-elder-1',
          patientId: 'user-patient-elder',
          patientName: 'Savitri Devi',
          medicineName: 'Amlodipine 5mg',
          dosage: '1 tablet',
          frequency: 'once_daily',
          mealTiming: 'after_food',
          reminderTimes: ['08:00'],
          instructions: 'Take after breakfast for BP',
          pushEnabled: true,
          active: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      render(
        <LanguageProvider initialLanguage="English">
          <VoiceAssistantModal
            open={true}
            activeTab="overview"
            userName="Savitri Devi"
            medications={meds}
            pendingMedsCount={1}
            voiceGuideEnabled={false}
            voiceSpeed="slow"
            onChangeVoiceGuide={onChangeVoiceGuide}
            onChangeVoiceSpeed={onChangeVoiceSpeed}
            onBookService={onBookService}
            onSelectTab={onSelectTab}
            onShowToast={onShowToast}
            onClose={onClose}
          />
        </LanguageProvider>,
      );

      expect(screen.getByTestId('voice-assistant-modal')).toBeInTheDocument();

      // Read Current Screen Aloud at slow senior pace (0.82x)
      fireEvent.click(screen.getByTestId('voice-read-screen-btn'));
      expect(speakMock).toHaveBeenCalled();
      const lastScreenCall = speakMock.mock.calls[speakMock.mock.calls.length - 1][0];
      expect(lastScreenCall.text).toContain('Hello Savitri.');
      expect(lastScreenCall.rate).toBeCloseTo(0.82, 2);

      // Hear Today's Medicines
      fireEvent.click(screen.getByTestId('voice-read-meds-btn'));
      const lastMedCall = speakMock.mock.calls[speakMock.mock.calls.length - 1][0];
      expect(lastMedCall.text).toContain('Amlodipine 5mg');

      // Hear description of a button without opening it
      fireEvent.click(screen.getByTestId('voice-tile-hear-tile-doctor'));
      const hearTileCall = speakMock.mock.calls[speakMock.mock.calls.length - 1][0];
      expect(hearTileCall.text).toContain('home doctor booking');
      expect(onBookService).not.toHaveBeenCalled();

      // Toggle voice speed & auto-read guide
      fireEvent.click(screen.getByTestId('voice-speed-toggle'));
      expect(onChangeVoiceSpeed).toHaveBeenCalledWith('normal');

      fireEvent.click(screen.getByTestId('voice-guide-toggle'));
      expect(onChangeVoiceGuide).toHaveBeenCalledWith(true);

      // Simulate microphone voice recognition result ("ambulance bulao")
      fireEvent.click(screen.getByTestId('voice-mic-btn'));
      expect(recognizerHolder.current).not.toBeNull();
      expect(recognizerHolder.current?.start).toHaveBeenCalled();

      recognizerHolder.current?.onresult?.({
        results: {
          length: 1,
          0: {
            isFinal: true,
            0: { transcript: 'ambulance bulao' },
          },
        },
      });

      await waitFor(() => {
        expect(screen.getByTestId('voice-transcript-display')).toHaveTextContent('ambulance bulao');
      });
      expect(onBookService).toHaveBeenCalledWith('ambulance-service');
      expect(onClose).toHaveBeenCalled();

      // Fallback typed simple word command ("tooth pain")
      onBookService.mockClear();
      onClose.mockClear();
      fireEvent.change(screen.getByTestId('voice-command-input'), {
        target: { value: 'tooth pain' },
      });
      fireEvent.click(screen.getByTestId('voice-command-submit'));
      expect(onBookService).toHaveBeenCalledWith('dental-health');

      // Stop Voice button cancels active speech
      fireEvent.click(screen.getByTestId('voice-stop-btn'));
      expect(cancelMock).toHaveBeenCalled();

      // 4. App shell exposes voice-assist-toggle button and opens Voice Helper modal on click
      window.localStorage.setItem(
        VOICE_ASSIST_STORAGE_KEY,
        JSON.stringify({ voiceGuideEnabled: false, voiceSpeed: 'slow' }),
      );
      render(<App />);
      const toggleBtn = await screen.findByTestId('voice-assist-toggle');
      expect(toggleBtn).toBeInTheDocument();
      fireEvent.click(toggleBtn);
      await waitFor(() => {
        expect(screen.getAllByTestId('voice-assistant-modal').length).toBeGreaterThanOrEqual(2);
      });
    } finally {
      vi.unstubAllGlobals();
      delete (window as unknown as Record<string, unknown>).SpeechRecognition;
      delete (window as unknown as Record<string, unknown>).speechSynthesis;
    }
  });

  it('streamlines the Home screen flow with compact welcome/summary bars, collapsed daily ritual details, and service category filters', () => {
    const sampleServices: ServiceOffering[] = [
      {
        id: 'doctor-visit',
        name: 'Doctor Visit & Medication',
        shortName: 'Doctor Visit',
        tagline: 'Verified doctor consultation at home',
        durationMinutes: 45,
        standardPriceInr: 399,
        memberPriceInr: 399,
        imageUrl: '/src/assets/images/fresh_care_doctor_visit.jpg',
        includes: ['Vitals check', 'Prescription'],
      },
      {
        id: 'dental-health',
        name: 'Dental Health & Oral Care',
        shortName: 'Dental Care',
        tagline: 'At-home dental checkup & scaling',
        durationMinutes: 45,
        standardPriceInr: 499,
        memberPriceInr: 499,
        imageUrl: '/src/assets/images/fresh_care_dental_1797251003537.jpg',
        includes: ['Oral exam', 'Scaling guidance'],
      },
      {
        id: 'psychology-therapy',
        name: 'Mental Health & Psychology',
        shortName: 'Mental Health',
        tagline: 'Confidential counseling & therapy',
        durationMinutes: 50,
        standardPriceInr: 599,
        memberPriceInr: 599,
        imageUrl: '/src/assets/images/fresh_care_psychology_1797251003681.jpg',
        includes: ['1:1 Counseling', 'Stress plan'],
      },
      {
        id: 'ambulance-service',
        name: '24×7 Emergency Ambulance',
        shortName: 'Ambulance',
        tagline: 'BLS & ICU emergency dispatch',
        durationMinutes: 20,
        standardPriceInr: 999,
        memberPriceInr: 999,
        imageUrl: '/src/assets/images/fresh_care_ambulance_1797251005161.jpg',
        includes: ['Oxygen support', 'Live GPS'],
      },
      {
        id: 'nursing-care',
        name: 'Nursing Care',
        shortName: 'Nursing',
        tagline: 'Injections, vitals & post-op care',
        durationMinutes: 60,
        standardPriceInr: 399,
        memberPriceInr: 399,
        imageUrl: '/src/assets/images/fresh_care_nursing_1797251001869.jpg',
        includes: ['Wound dressing', 'IV & vitals'],
      },
    ];

    render(
      <LanguageProvider>
        <OverviewSection
          services={sampleServices}
          facilitiesCatalog={[]}
          selectedFacilityIds={[]}
          staffList={[]}
          visits={[]}
          walletTransactions={[]}
          settlementSummary={null}
          dailyPerformance={[]}
          reviewReelsCount={3}
          recordsCount={2}
          currentUser={buildPatientUser()}
          onBookService={vi.fn()}
          onBookSpecialist={vi.fn()}
          onToggleFacility={vi.fn()}
          onActivateCarePass={vi.fn()}
          onTopUpWallet={vi.fn()}
          onToggleSubscriptionDemo={vi.fn().mockResolvedValue(undefined)}
          onRotateSafetyPin={vi.fn().mockResolvedValue(undefined)}
          onToggleWalletLock={vi.fn().mockResolvedValue(undefined)}
          onOpenVideoConsult={vi.fn()}
          onOpenReviewReels={vi.fn()}
          onOpenPolicies={vi.fn()}
          onOpenDpCapture={vi.fn()}
          onTrackVisit={vi.fn()}
          onMessageStaff={vi.fn()}
          onSendReminder={vi.fn().mockResolvedValue(undefined)}
          onUpdateVisitStatus={vi.fn().mockResolvedValue(undefined)}
          onSubmitVisitFeedback={vi.fn().mockResolvedValue(undefined)}
          onOpenAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    // Compact Welcome bar & 1-row care summary replace bulky duplicated hero blocks
    const welcomeBar = screen.getByTestId('streamlined-home-welcome');
    expect(welcomeBar).toHaveTextContent('Aarav');
    expect(screen.getByTestId('streamlined-care-summary')).toBeInTheDocument();
    expect(screen.getByTestId('home-priority-top-services')).toBeInTheDocument();
    expect(screen.getByTestId('care-command-hub')).toBeInTheDocument();
    expect(screen.getByTestId('fresh-care-banner-carousel')).toBeInTheDocument();

    // Redundant duplicate hero 8-service prompt should no longer clutter Home
    expect(screen.queryByText(/Tap a service below for instant booking/i)).not.toBeInTheDocument();

    // Daily Check-In & Prayer details start tucked cleanly on Home and expand on demand
    const ritualToggle = screen.getByTestId('home-ritual-expand-toggle');
    expect(ritualToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Today's Daily Rituals/i)).not.toBeInTheDocument();
    fireEvent.click(ritualToggle);
    expect(ritualToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Today's Daily Rituals/i)).toBeInTheDocument();

    // Service category filters filter #home-all-services accurately
    const filterGroup = screen.getByTestId('home-service-category-filters');
    const catalog = document.getElementById('home-all-services') as HTMLElement;
    expect(within(catalog).getByText('Doctor Visit & Medication')).toBeInTheDocument();
    expect(within(catalog).getByText('Dental Health & Oral Care')).toBeInTheDocument();

    fireEvent.click(within(filterGroup).getByRole('button', { name: /Dental & Mind/i }));
    expect(within(catalog).getByText('Dental Health & Oral Care')).toBeInTheDocument();
    expect(within(catalog).getByText('Mental Health & Psychology')).toBeInTheDocument();
    expect(within(catalog).queryByText('Doctor Visit & Medication')).not.toBeInTheDocument();

    fireEvent.click(within(filterGroup).getByRole('button', { name: /Medical & EMS/i }));
    expect(within(catalog).getByText('Doctor Visit & Medication')).toBeInTheDocument();
    expect(within(catalog).getByText('24×7 Emergency Ambulance')).toBeInTheDocument();
    expect(within(catalog).queryByText('Dental Health & Oral Care')).not.toBeInTheDocument();

    fireEvent.click(within(filterGroup).getByRole('button', { name: /All Services/i }));
    expect(within(catalog).getByText('Nursing Care')).toBeInTheDocument();
  });

  it('prompts for optional 30-second pre-visit vitals and displays readings & old Rx photo to the arriving clinician', async () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const sampleVisit: VisitRecord = {
      id: 'visit-pre-vitals-1',
      patientId: 'user-patient-1',
      patientGrowLifeUserId: 'GRW-PT-1001',
      patientName: 'Aarav Sharma',
      staffId: 'staff-amb-1',
      staffName: 'ALS Cardiac Unit 04',
      staffRole: 'Emergency Ambulance & EMT',
      serviceId: 'ambulance-service',
      serviceName: '24×7 Emergency Ambulance',
      scheduledAt: new Date(Date.now() + 1800_000).toISOString(),
      address: '42 Indiranagar 100ft Rd, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      symptomsNote: 'Breathing difficulty since evening',
      amountPaidInr: 999,
      memberDiscountApplied: true,
      paymentId: 'pay_amb_001',
      paymentMethod: 'upi',
      status: 'en_route',
      reminderSent: false,
      createdAt: new Date().toISOString(),
    };

    const { unmount } = render(
      <PreVisitVitalsModal
        open={true}
        visit={sampleVisit}
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByTestId('pre-visit-vitals-modal')).toBeInTheDocument();
    expect(screen.getByText(/Optional 30-Second Check-In/i)).toBeInTheDocument();

    // Quick-tap presets populate Temp, BP, and low SpO2 (which triggers urgent clinician notice)
    fireEvent.click(screen.getByRole('button', { name: '102.0°F' }));
    fireEvent.click(screen.getByRole('button', { name: '145/92' }));
    fireEvent.click(screen.getByRole('button', { name: '91%' }));

    expect(
      screen.getByText(/SpO₂ below 94% flagged urgently for ALS Cardiac Unit 04 with onboard oxygen priority/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Breathlessness' }));
    fireEvent.change(screen.getByLabelText(/Pulse heart rate bpm/i), { target: { value: '104' } });
    fireEvent.change(screen.getByPlaceholderText(/Took paracetamol/i), {
      target: { value: 'Uses Budecort inhaler twice daily' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Share with Arriving Clinician/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('visit-pre-vitals-1', {
        temperatureF: '102.0',
        bloodPressure: '145/92',
        spo2Pct: 91,
        heartRateBpm: 104,
        symptomTags: ['Breathlessness'],
        notes: 'Uses Budecort inhaler twice daily',
        prescriptionPhotoDataUrl: undefined,
        prescriptionPhotoName: undefined,
      });
    });

    // Skip button remains an immediate 1-tap exit
    fireEvent.click(screen.getByRole('button', { name: /Skip for Now/i }));
    expect(onClose).toHaveBeenCalled();

    unmount();

    // Verify clinician sees submitted vitals & expandable prescription photo before stepping inside
    const visitWithVitals: VisitRecord = {
      ...sampleVisit,
      preVisitVitals: {
        temperatureF: '102.0',
        bloodPressure: '145/92',
        spo2Pct: 91,
        heartRateBpm: 104,
        symptomTags: ['Breathlessness'],
        notes: 'Uses Budecort inhaler twice daily',
        prescriptionPhotoDataUrl:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        prescriptionPhotoName: 'pulmo-old-rx.png',
        submittedAt: new Date().toISOString(),
      },
    };

    render(<PreVisitVitalsCard visit={visitWithVitals} viewerRole="clinician" />);

    expect(
      screen.getByText(/Patient Pre-Visit Vitals & Old Rx \(Before Arrival\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Low SpO₂')).toBeInTheDocument();
    expect(screen.getByText('102.0°F')).toBeInTheDocument();
    expect(screen.getByText('145/92')).toBeInTheDocument();
    expect(screen.getByText('91%')).toBeInTheDocument();
    expect(screen.getByText('104 bpm')).toBeInTheDocument();
    expect(screen.getByText('pulmo-old-rx.png')).toBeInTheDocument();

    // Clinician can inspect full prescription photo in lightbox
    fireEvent.click(screen.getByTestId(`pre-visit-rx-thumb-${visitWithVitals.id}`));
    expect(
      screen.getByRole('dialog', { name: /Full previous prescription photo/i }),
    ).toBeInTheDocument();
  });

  it('resolves native background GPS server URL, bridges Capacitor Foreground Service, and toggles continuous watchPosition inside PatientGpsNavigationPanel', async () => {
    // 1. Server URL resolution: localhost (Capacitor WebView) falls back to native API origin
    expect(resolveBackgroundGpsServerBaseUrl()).toBe(getNativeApiBaseOrigin());

    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL('https://care.growlifecare.in/clinician'),
    });
    expect(resolveBackgroundGpsServerBaseUrl()).toBe('https://care.growlifecare.in');
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: origLocation,
    });

    // 2. Native Android runtime: verify Capacitor plugin bridge startTracking / stopTracking
    const isNativeSpy = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const getPlatformSpy = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const startSpy = vi
      .spyOn(clinicianBackgroundGpsBridge, 'startTracking')
      .mockResolvedValue({
        active: true,
        foregroundService: true,
        backgroundPermissionGranted: true,
      });
    const stopSpy = vi
      .spyOn(clinicianBackgroundGpsBridge, 'stopTracking')
      .mockResolvedValue({ active: false });
    const addListenerSpy = vi
      .spyOn(clinicianBackgroundGpsBridge, 'addListener')
      .mockResolvedValue({ remove: vi.fn() } as never);

    const nativeStatus = await clinicianBackgroundGps.startTracking({
      staffId: 'staff-amb-1',
      authToken: 'tok-staff-native',
      visitId: 'visit-gps-1',
      patientName: 'Aarav Sharma',
      targetLat: 12.9784,
      targetLng: 77.6408,
    });

    expect(nativeStatus.active).toBe(true);
    expect(nativeStatus.mode).toBe('android_foreground_service');
    expect(startSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        staffId: 'staff-amb-1',
        authToken: 'tok-staff-native',
        serverBaseUrl: getNativeApiBaseOrigin(),
        visitId: 'visit-gps-1',
        patientName: 'Aarav Sharma',
        targetLat: 12.9784,
        targetLng: 77.6408,
      }),
    );

    await clinicianBackgroundGps.stopTracking();
    expect(stopSpy).toHaveBeenCalled();

    addListenerSpy.mockRestore();
    stopSpy.mockRestore();
    startSpy.mockRestore();
    isNativeSpy.mockRestore();
    getPlatformSpy.mockRestore();

    // 3. UI & continuous watchPosition test inside PatientGpsNavigationPanel
    let watchCallback: ((pos: GeolocationPosition) => void) | null = null;
    const clearWatchMock = vi.fn();
    const watchPositionMock = vi.fn((cb: (pos: GeolocationPosition) => void) => {
      watchCallback = cb;
      return 77;
    });

    const origGeo = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: watchPositionMock,
        clearWatch: clearWatchMock,
        getCurrentPosition: vi.fn(),
      },
    });

    const onBroadcastLocation = vi.fn().mockResolvedValue(undefined);
    const staffMember: StaffMember = {
      id: 'staff-doc-1',
      growLifeUserId: 'GRW-MD-2001',
      name: 'Dr. Meera Nair, MD',
      roleTitle: 'Senior Physician',
      discipline: 'allopathic',
      qualificationLevel: 'postgraduate',
      qualificationDegree: 'MBBS, MD',
      isDoctor: true,
      specializations: ['General Medicine'],
      serviceIds: ['doctor-visit'],
      presentAvailabilityLabel: 'On Duty Now',
      completedVisits: 340,
      experienceYears: 9,
      rating: 4.9,
      ratingCount: 120,
      languagesSpoken: ['English', 'Hindi'],
      registrationNumber: 'KMC-84920',
      verificationStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      dutyStatus: 'on_duty',
      walletBalanceInr: 200,
      currentLocation: {
        lat: 12.9716,
        lng: 77.5946,
        etaMinutes: 14,
        headingDeg: 45,
        speedKmh: 22,
        statusLabel: 'On duty',
        updatedAt: new Date().toISOString(),
      },
    };
    const activeVisit: VisitRecord = {
      id: 'visit-gps-ui-1',
      patientId: 'user-patient-1',
      patientGrowLifeUserId: 'GRW-PT-1001',
      patientName: 'Aarav Sharma',
      staffId: 'staff-doc-1',
      staffName: 'Dr. Meera Nair, MD',
      staffRole: 'Senior Physician',
      serviceId: 'doctor-visit',
      serviceName: 'Doorstep Doctor Visit',
      scheduledAt: new Date().toISOString(),
      address: '42 Indiranagar 100ft Rd, Bengaluru',
      patientCoords: { lat: 12.9784, lng: 77.6408 },
      symptomsNote: 'High fever',
      amountPaidInr: 499,
      memberDiscountApplied: true,
      paymentId: 'pay_doc_1',
      paymentMethod: 'upi',
      status: 'en_route',
      reminderSent: false,
      createdAt: new Date().toISOString(),
    };

    render(
      <PatientGpsNavigationPanel
        mapsApiKey=""
        quotaExceeded={true}
        authToken="token-staff-1"
        staffMember={staffMember}
        staffList={[staffMember]}
        assignedVisits={[activeVisit]}
        onBroadcastLocation={onBroadcastLocation}
      />,
    );

    expect(screen.getByTestId('clinician-background-gps-card')).toBeInTheDocument();
    const toggleBtn = screen.getByTestId('toggle-background-gps-btn');
    expect(toggleBtn).toHaveTextContent(/Start Background GPS \(Minimized OK\)/i);

    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(watchPositionMock).toHaveBeenCalledTimes(1);
      expect(toggleBtn).toHaveTextContent(/Stop Background GPS/i);
    });

    // Simulate OS delivering a fresh GPS coordinate fix
    const invokeWatch = watchCallback as ((pos: GeolocationPosition) => void) | null;
    invokeWatch?.({
      coords: {
        latitude: 12.97512,
        longitude: 77.62105,
        accuracy: 8,
        altitude: null,
        altitudeAccuracy: null,
        heading: 60,
        speed: 8.5,
        toJSON: () => ({}),
      },
      timestamp: Date.now(),
      toJSON: () => ({}),
    } as GeolocationPosition);

    await waitFor(() => {
      expect(onBroadcastLocation).toHaveBeenCalledWith(
        'staff-doc-1',
        expect.objectContaining({
          lat: 12.97512,
          lng: 77.62105,
        }),
      );
      expect(screen.getByTestId('clinician-background-gps-card')).toHaveTextContent(
        /12\.9751, 77\.621[01] · ETA \d+ min · 1 fixes sent/i,
      );
    });

    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(clearWatchMock).toHaveBeenCalledWith(77);
      expect(toggleBtn).toHaveTextContent(/Start Background GPS \(Minimized OK\)/i);
    });

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: origGeo,
    });
  });

  it('uploads large (>3.5 MB) Creator Studio videos via chunked CDN upload session and publishes streaming Reel without base64 bloat', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/media/cdn-status')) {
        return new Response(
          JSON.stringify({
            provider: 'origin_range_stream',
            providerLabel: 'Managed Origin Video Vault (HTTP 206 Byte-Range Streaming)',
            cdnConfigured: false,
            cdnBaseUrl: null,
            maxUploadMb: 100,
            chunkSizeBytes: 2 * 1024 * 1024,
            supportsByteRangeStreaming: true,
            supportsAdaptiveHls: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/media/videos/upload-session')) {
        return new Response(
          JSON.stringify({
            sessionId: 'up_test_large_video',
            assetId: 'vid_test_large_asset',
            uploadMode: 'origin_chunked',
            uploadUrl: '/api/media/videos/sessions/up_test_large_video/chunk',
            uploadMethod: 'PUT',
            chunkSizeBytes: 2 * 1024 * 1024,
            streamUrl: '/api/media/videos/vid_test_large_asset/stream',
            provider: 'origin_range_stream',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/media/videos/sessions/up_test_large_video/chunk')) {
        return new Response(
          JSON.stringify({ receivedBytes: 2 * 1024 * 1024, expectedBytes: 4_500_000 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/media/videos/sessions/up_test_large_video/complete')) {
        return new Response(
          JSON.stringify({
            asset: {
              id: 'vid_test_large_asset',
              streamUrl: '/api/media/videos/vid_test_large_asset/stream',
              provider: 'origin_range_stream',
              sizeBytes: 4_500_000,
              durationSec: 54,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/reels') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body || '{}')) as Record<string, unknown>;
        expect(parsed.videoAssetId).toBe('vid_test_large_asset');
        expect(parsed.videoUrl).toBe('/api/media/videos/vid_test_large_asset/stream');
        expect(String(parsed.mediaDataUrl || '')).not.toContain('data:video/');
        return new Response(
          JSON.stringify({
            reel: {
              id: 'reel-cdn-ui-1',
              patientId: 'user-patient-1',
              patientName: 'Aarav Sharma',
              authorId: 'user-patient-1',
              authorName: 'Aarav Sharma',
              authorRole: 'patient',
              staffId: '',
              staffName: 'Aarav Sharma',
              staffRole: 'Community Health Creator',
              serviceName: 'Fitness & Mobility',
              contentType: 'fitness_reel',
              topicTag: 'Fitness & Mobility',
              mediaType: 'video',
              coverImageUrl: '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
              videoUrl: '/api/media/videos/vid_test_large_asset/stream',
              videoAssetId: 'vid_test_large_asset',
              videoStorageProvider: 'origin_range_stream',
              videoSizeBytes: 4_500_000,
              rating: 5,
              title: String(parsed.title || ''),
              caption: String(parsed.caption || ''),
              durationSec: 54,
              likesCount: 1,
              likedByUserIds: ['user-patient-1'],
              createdAt: new Date().toISOString(),
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    vi.stubGlobal('fetch', fetchMock);

    const onRefreshReels = vi.fn().mockResolvedValue(undefined);
    const patientUser = buildPatientUser();

    render(
      <LanguageProvider>
        <ReviewReelsSection
          reels={[]}
          socialPosts={[]}
          staffList={[]}
          visits={[]}
          currentUser={patientUser}
          authToken="tok-patient-cdn"
          onRefreshReels={onRefreshReels}
          onRefreshSocialPosts={vi.fn().mockResolvedValue(undefined)}
          onRequireAuth={vi.fn()}
        />
      </LanguageProvider>,
    );

    // Open Creator Studio and switch to Reel / Edu Video mode
    fireEvent.click(screen.getByTestId('reels-open-studio-btn'));
    fireEvent.click(await screen.findByRole('button', { name: /Reel \/ Edu Video/i }));

    // Upload a 4.5 MB MP4 file (> old 3.5 MB base64 cap) -> triggers chunked upload
    const largeBytes = new Uint8Array(4_500_000);
    const largeFile = new File([largeBytes], 'post-op-physio-walk.mp4', {
      type: 'video/mp4',
    });
    const fileInput = screen.getByTestId('reels-media-file-input');
    fireEvent.change(fileInput, { target: { files: [largeFile] } });

    const readyBanner = await screen.findByTestId('uploaded-media-ready-banner', {}, { timeout: 4000 });
    expect(readyBanner).toHaveTextContent(/Hosted stream ready: post-op-physio-walk\.mp4/i);
    expect(readyBanner).toHaveTextContent(/Origin HTTP 206 Byte-Range/i);

    // Verify chunk PUT endpoints were invoked across 3 chunks for 4.5 MB (2 MB chunk size)
    const chunkCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes('/api/media/videos/sessions/up_test_large_video/chunk'),
    );
    expect(chunkCalls.length).toBe(3);

    fireEvent.change(screen.getByPlaceholderText(/stretches to decompress/i), {
      target: { value: 'Daily Post-Op Hallway Walk Drill' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Explain steps clearly/i), {
      target: { value: 'Steady 3-minute indoor recovery walk after knee physiotherapy.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Publish Video Reel/i }));

    await waitFor(() => {
      expect(onRefreshReels).toHaveBeenCalledTimes(1);
    });

    vi.unstubAllGlobals();
  });

  it('renders GrowthHubModal with WhatsApp referral share, code redemption, and Ask-a-Doctor Q&A booking CTA', async () => {
    const mockUser = {
      ...buildPatientUser(),
      id: 'user-ref-ui',
      name: 'Rohan Mehta',
      walletBalanceInr: 250,
    };
    const mockQna = [
      {
        id: 'qna-ui-1',
        authorUserId: 'user-other',
        authorDisplayName: 'Sunita V.',
        category: 'general_fever',
        title: 'Day 3 fever in Gurgaon — home dengue test?',
        question: 'My husband has persistent fever for 3 days. Should we book a blood test at home?',
        cityTag: 'Gurgaon NCR',
        helpfulUserIds: [],
        answers: [
          {
            id: 'ans-ui-1',
            staffId: 'staff-doc-1',
            authorUserId: 'user-staff-1',
            authorName: 'Dr. Meera Nair, MD',
            authorTitle: 'Senior Allopathic Physician',
            isVerifiedClinician: true,
            body: 'A home CBC + Dengue NS1 test is sensible on Day 3 of persistent fever.',
            recommendedServiceId: 'lab-test',
            createdAt: '2026-11-26T09:15:00.000Z',
          },
        ],
        createdAt: '2026-11-26T07:40:00.000Z',
        updatedAt: '2026-11-26T09:15:00.000Z',
      },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = (init?.method || 'GET').toUpperCase();
      if (url.includes('/api/growth/referral/validate/')) {
        return new Response(
          JSON.stringify({
            valid: true,
            referralCode: 'GL-PRIY-99AA',
            referrerFirstName: 'Priya',
            bonusInr: 100,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/growth/referral') && method === 'GET') {
        return new Response(
          JSON.stringify({
            referralCode: 'GL-ROHA-44BB',
            shareUrl: 'https://growlife.care/?ref=GL-ROHA-44BB',
            rewardPerInviteInr: 100,
            maxRewardedInvites: 20,
            totalReferred: 2,
            remainingRewards: 18,
            totalEarnedInr: 200,
            alreadyRedeemedCode: null,
            recentInvites: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/growth/referral/apply') && method === 'POST') {
        return new Response(
          JSON.stringify({
            message: '₹100 added to both your wallet and Priya\'s wallet!',
            walletBalanceInr: 350,
            summary: {
              referralCode: 'GL-ROHA-44BB',
              shareUrl: 'https://growlife.care/?ref=GL-ROHA-44BB',
              rewardPerInviteInr: 100,
              maxRewardedInvites: 20,
              totalReferred: 2,
              remainingRewards: 18,
              totalEarnedInr: 200,
              alreadyRedeemedCode: 'GL-PRIY-99AA',
              recentInvites: [],
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/growth/qna') && method === 'GET') {
        return new Response(JSON.stringify({ items: mockQna }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/growth/qna/qna-ui-1/helpful') && method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'qna-ui-1',
            voted: true,
            helpfulCount: 1,
            item: { ...mockQna[0], helpfulUserIds: [mockUser.id] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const onBookService = vi.fn();
    const onWalletChanged = vi.fn();
    const onNotify = vi.fn();

    render(
      <GrowthHubModal
        open={true}
        initialTab="referrals"
        initialRefCode="GL-PRIY-99AA"
        currentUser={mockUser}
        authToken="tok-ref-ui"
        onClose={vi.fn()}
        onOpenAuth={vi.fn()}
        onBookService={onBookService}
        onOpenVideoConsult={vi.fn()}
        onWalletChanged={onWalletChanged}
        onNotify={onNotify}
      />,
    );

    expect(await screen.findByText(/Priya invited you to Grow-Life/i)).toBeInTheDocument();
    expect(screen.getByTestId('referral-code-value')).toHaveTextContent('GL-ROHA-44BB');
    expect(screen.getByTestId('referral-whatsapp-link')).toHaveAttribute(
      'href',
      expect.stringContaining('https://wa.me/?text='),
    );

    fireEvent.click(screen.getByTestId('referral-apply-btn'));
    await waitFor(() => {
      expect(onWalletChanged).toHaveBeenCalledWith(350);
      expect(screen.getByText(/already redeemed/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('growth-tab-qna'));
    expect(await screen.findByText(/Day 3 fever in Gurgaon/i)).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Meera Nair, MD/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('qna-helpful-qna-ui-1'));
    await waitFor(() => {
      expect(screen.getByTestId('qna-helpful-qna-ui-1')).toHaveTextContent('(1)');
    });

    fireEvent.click(screen.getByTestId('qna-book-qna-ui-1'));
    expect(onBookService).toHaveBeenCalledWith('lab-test');

    vi.unstubAllGlobals();
  });

  it('runs 5-second Camera/Mic/Internet check and activates low-bandwidth audio fallback on weak signal', async () => {
    // 1. Unit check network classifier tiers
    expect(
      classifyNetworkQuality({
        online: true,
        rttMs: 85,
        effectiveType: '4g',
        downlinkMbps: 10,
        saveData: false,
      }),
    ).toMatchObject({ tier: 'good', shouldFallbackToAudio: false });

    expect(
      classifyNetworkQuality({
        online: true,
        rttMs: 420,
        effectiveType: '3g',
        downlinkMbps: 0.9,
        saveData: false,
      }),
    ).toMatchObject({ tier: 'weak', shouldFallbackToAudio: true });

    expect(
      classifyNetworkQuality({
        online: false,
        rttMs: null,
        effectiveType: null,
        downlinkMbps: null,
        saveData: false,
      }),
    ).toMatchObject({ tier: 'poor', shouldFallbackToAudio: true });

    // 2. Mock weak /api/health probe & live media check
    const mockStop = vi.fn();
    const mockStream = {
      getTracks: () => [{ stop: mockStop }],
      getVideoTracks: () => [{ stop: mockStop }],
      getAudioTracks: () => [{ stop: mockStop }],
    } as unknown as MediaStream;

    const origMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/health')) {
        return new Response(JSON.stringify({ ok: false }), { status: 503 });
      }
      if (url.includes('/api/video-calls/start')) {
        return new Response(
          JSON.stringify({
            session: {
              id: 'vid-test-weak-1',
              patientId: 'user-patient-1',
              staffId: 'staff-doc-1',
              staffName: 'Dr. Meera Nair, MD',
              qualificationBadge: 'MD Medicine',
              ratePerMinInr: 22,
              status: 'active',
              startedAt: new Date().toISOString(),
              durationMinutes: 1,
              totalChargeInr: 22,
              messages: [],
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const patient = { ...buildPatientUser(), walletBalanceInr: 500, walletLocked: false };
    const doctor = {
      id: 'staff-doc-1',
      name: 'Dr. Meera Nair, MD',
      roleTitle: 'Senior Physician',
      discipline: 'allopathic' as const,
      qualificationLevel: 'postgraduate' as const,
      isDoctor: true,
      qualificationDegree: 'MBBS, MD',
      qualificationBadge: 'MD Medicine',
      specializations: ['General Medicine'],
      serviceIds: ['doctor-visit' as const],
      registrationNumber: 'KMC-84920',
      experienceYears: 9,
      rating: 4.9,
      ratingCount: 120,
      completedVisits: 340,
      presentAvailabilityLabel: 'On Duty Now',
      verificationStatus: 'verified' as const,
      verifiedAt: new Date().toISOString(),
      walletBalanceInr: 200,
      videoRatePerMinInr: 22,
      currentLocation: {
        lat: 12.9784,
        lng: 77.6408,
        headingDeg: 90,
        speedKmh: 20,
        etaMinutes: 12,
        statusLabel: 'On duty',
        updatedAt: new Date().toISOString(),
      },
    };

    try {
      window.localStorage.clear();
      render(
        <LanguageProvider>
          <VideoConsultationSection
            currentUser={patient}
            authToken="tok-vid-test"
            staffList={[doctor]}
            sessions={[]}
            onRefreshAll={vi.fn().mockResolvedValue(undefined)}
            onTopUpWallet={vi.fn()}
            onActivateCarePass={vi.fn()}
            onRequireAuth={vi.fn()}
          />
        </LanguageProvider>,
      );

      // Low-bandwidth fallback toggle defaults ON and persists preference
      const toggle = screen.getByTestId('low-bandwidth-toggle');
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(window.localStorage.getItem('grow_life_video_auto_audio_fallback')).toBe('false');
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', 'true');

      // Open 5-second Camera/Mic/Internet check
      fireEvent.click(screen.getByTestId('precall-check-open-btn'));
      expect(await screen.findByTestId('video-precall-modal')).toBeInTheDocument();
      expect(await screen.findByTestId('precall-camera-status')).toHaveTextContent('Ready');
      expect(await screen.findByTestId('precall-mic-status')).toHaveTextContent('Ready');
      expect(await screen.findByTestId('precall-audio-advice')).toBeInTheDocument();

      // Join via HD Video button -> auto fallback engages because signal is poor
      fireEvent.click(screen.getByTestId('precall-join-video-btn'));
      expect(await screen.findByTestId('auto-audio-fallback-banner')).toBeInTheDocument();
      expect(screen.getByTestId('active-call-network-status')).toHaveTextContent('Audio-Only');
      expect(screen.getByTestId('active-audio-only-toggle')).toHaveTextContent(/Audio-Only Active/i);

      // Stop tracks called cleanly when closing pre-call modal
      expect(mockStop).toHaveBeenCalled();

      // Switch manually back to video via Audio-Only toggle
      fireEvent.click(screen.getByTestId('active-audio-only-toggle'));
      await waitFor(() => {
        expect(screen.getByTestId('active-audio-only-toggle')).toHaveTextContent(
          /Switch to Audio-Only Mode/i,
        );
      });
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
      vi.unstubAllGlobals();
    }
  });

  it('renders Admin Referrals & Ask-a-Doctor moderation panel with burst alerts, reversal, pin, assign, and spam deletion', async () => {
    const initialPayload = {
      summary: {
        totalReferrals: 3,
        totalPayoutInr: 600,
        flaggedCount: 1,
        reversedCount: 0,
        burstAlertsCount: 1,
        totalQuestions: 2,
        unansweredCount: 1,
        pinnedCount: 0,
      },
      referrals: [
        {
          id: 'ref-burst-1',
          referralCode: 'GL-BURST-1',
          referrerUserId: 'u-ref',
          referrerName: 'Kavita',
          refereeUserId: 'u-r3',
          refereeFirstName: 'Amit',
          rewardPerPartyInr: 100,
          status: 'flagged',
          networkSignalHash: 'aabbccddeeff',
          deviceSignalHash: '112233445566',
          flaggedReason: 'Burst detected: 3 redemptions from same device in 24h',
          createdAt: new Date().toISOString(),
        },
      ],
      burstAlerts: [
        {
          signalType: 'device',
          signalHash: '112233445566',
          count: 3,
          referralCodes: ['GL-BURST-1'],
          totalPayoutExposureInr: 600,
          latestAt: new Date().toISOString(),
        },
      ],
      qnaItems: [
        {
          id: 'qna-u-1',
          authorUserId: 'u-p1',
          authorDisplayName: 'Rohan (Gurgaon)',
          category: 'general_fever',
          title: 'Mild fever lasting two days?',
          question: 'Should we check dengue panel or rest at home with fluids?',
          cityTag: 'Gurgaon',
          helpfulUserIds: [],
          answers: [],
          pinned: false,
          assignedStaffId: undefined as string | undefined,
          assignedStaffName: undefined as string | undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      onDutyDoctors: [
        {
          id: 'staff-doc-1',
          name: 'Dr. Meera Nair, MD',
          roleTitle: 'Senior Physician',
          discipline: 'allopathic',
          dutyStatus: 'on_duty',
        },
      ],
    };

    const calls: Array<{ url: string; method: string; body?: string }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || 'GET';
        calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });
        if (url === '/api/admin/growth' && method === 'GET') {
          return new Response(JSON.stringify(initialPayload), { status: 200 });
        }
        if (url === '/api/admin/growth/referrals/ref-burst-1' && method === 'PATCH') {
          const next = {
            ...initialPayload,
            summary: { ...initialPayload.summary, totalPayoutInr: 400, flaggedCount: 0, reversedCount: 1 },
            referrals: [{ ...initialPayload.referrals[0], status: 'reversed' }],
          };
          return new Response(JSON.stringify({ growth: next }), { status: 200 });
        }
        if (url === '/api/admin/growth/qna/qna-u-1' && method === 'PATCH') {
          const parsed = JSON.parse(String(init?.body || '{}'));
          const next = {
            ...initialPayload,
            qnaItems: [
              {
                ...initialPayload.qnaItems[0],
                pinned: parsed.pinned ?? initialPayload.qnaItems[0].pinned,
                assignedStaffId: parsed.assignStaffId ?? initialPayload.qnaItems[0].assignedStaffId,
                assignedStaffName: parsed.assignStaffId ? 'Dr. Meera Nair, MD' : undefined,
              },
            ],
          };
          return new Response(JSON.stringify({ growth: next }), { status: 200 });
        }
        if (url === '/api/admin/growth/qna/qna-u-1' && method === 'DELETE') {
          return new Response(
            JSON.stringify({ deleted: true, growth: { ...initialPayload, qnaItems: [] } }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 200 });
      }),
    );

    const toast = vi.fn();
    try {
      render(<AdminGrowthModerationPanel authToken="tok-admin" onShowToast={toast} />);

      expect(await screen.findByTestId('growth-kpi-payout')).toHaveTextContent('₹600');
      const burstBox = screen.getByTestId('growth-burst-alerts');
      expect(burstBox).toBeInTheDocument();
      expect(within(burstBox).getByText(/3 redemptions/i)).toBeInTheDocument();

      // Reverse flagged payout (2-step confirm)
      fireEvent.click(screen.getByTestId('reverse-referral-ref-burst-1'));
      fireEvent.click(screen.getByTestId('confirm-reverse-ref-burst-1'));
      await waitFor(() => {
        expect(screen.getByTestId('growth-kpi-payout')).toHaveTextContent('₹400');
      });

      // Assign unanswered question to on-duty doctor
      fireEvent.click(screen.getByTestId('assign-doctor-btn-qna-u-1'));
      expect(await screen.findByText(/Assigned to Dr\. Meera Nair, MD/i)).toBeInTheDocument();

      // Pin Q&A item
      fireEvent.click(screen.getByTestId('pin-qna-qna-u-1'));
      await waitFor(() => {
        expect(screen.getByTestId('pin-qna-qna-u-1')).toHaveTextContent(/Unpin/i);
      });

      // Remove spam Q&A (2-step confirm)
      fireEvent.click(screen.getByTestId('delete-qna-qna-u-1'));
      fireEvent.click(screen.getByTestId('confirm-delete-qna-qna-u-1'));
      await waitFor(() => {
        expect(screen.queryByTestId('admin-qna-row-qna-u-1')).not.toBeInTheDocument();
      });

      expect(calls.some((c) => c.method === 'DELETE' && c.url.includes('/api/admin/growth/qna/qna-u-1'))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('uses the patient services card theme in the Doctor & Staff Portal Book Visit for Yourself tab', async () => {
    const onBookSelfService = vi.fn();
    const staffUser: UserProfile = {
      ...buildPatientUser(),
      id: 'user-doc-theme',
      role: 'staff',
      staffId: 'staff-doc-theme',
      name: 'Dr. Kavita Rao',
      walletBalanceInr: 400,
    };
    const staffProfile: StaffMember = {
      id: 'staff-doc-theme',
      name: 'Dr. Kavita Rao',
      roleTitle: 'Senior Physician',
      discipline: 'allopathic',
      qualificationLevel: 'postgraduate',
      isDoctor: true,
      qualificationDegree: 'MBBS, MD',
      qualificationBadge: 'MD Medicine',
      specializations: ['General Medicine'],
      serviceIds: ['doctor-visit'],
      registrationNumber: 'DMC-90112',
      experienceYears: 11,
      rating: 4.9,
      ratingCount: 95,
      completedVisits: 210,
      presentAvailabilityLabel: 'On Duty Now',
      verificationStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      walletBalanceInr: 400,
      currentLocation: {
        lat: 28.4595,
        lng: 77.0266,
        headingDeg: 0,
        speedKmh: 0,
        etaMinutes: 10,
        statusLabel: 'On duty',
        updatedAt: new Date().toISOString(),
      },
    };
    const mockServices: ServiceOffering[] = [
      {
        id: 'lab-test',
        name: 'Home Lab Test',
        shortName: 'Lab Test',
        tagline: 'Certified phlebotomist sample pickup at home',
        imageUrl: '/src/assets/images/fresh_care_lab_diagnostics_1797251001103.jpg',
        standardPriceInr: 699,
        memberPriceInr: 499,
        durationMinutes: 25,
        includes: ['Home sample pickup', 'Digital report'],
      },
      {
        id: 'nursing-care',
        name: 'Home Nursing Care',
        shortName: 'Nursing',
        tagline: 'ICU-trained nurse for injections, IV & elderly care',
        imageUrl: '/src/assets/images/fresh_care_nursing_1797251001869.jpg',
        standardPriceInr: 599,
        memberPriceInr: 399,
        durationMinutes: 60,
        includes: ['Vitals check', 'Medication support'],
      },
    ];

    render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={staffUser}
          authToken="tok-doc-theme"
          mapsApiKey=""
          quotaExceeded={false}
          services={mockServices}
          staffList={[staffProfile]}
          visits={[]}
          onRefreshStaff={vi.fn(async () => {})}
          onVisitDispatchDecision={vi.fn(async () => {})}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={onBookSelfService}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );

    // Switch to Book Visit for Myself tab
    fireEvent.click(
      screen.getAllByRole('button', { name: /Book.*Yourself|Book Visit for Myself/i })[0],
    );

    const labCard = await screen.findByTestId('self-book-card-lab-test');
    expect(labCard).toHaveClass('grow-life-service-card', 'rounded-3xl');
    expect(within(labCard).getByText('₹499')).toBeInTheDocument();
    expect(within(labCard).getByText('₹699')).toBeInTheDocument();
    expect(within(labCard).getByRole('img', { name: 'Home Lab Test' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('self-book-btn-lab-test'));
    expect(onBookSelfService).toHaveBeenCalledWith('lab-test');

    fireEvent.click(screen.getByTestId('self-book-nursing-tier-full-care-12h'));
    expect(onBookSelfService).toHaveBeenCalledWith('nursing-care', undefined, 'full-care-12h');
  });

  it('renders accessible live progress bars on AppointmentProgressStepper and personal booked visits', async () => {
    const { rerender } = render(<AppointmentProgressStepper status="en_route" />);

    const bar = screen.getByRole('progressbar', { name: /Visit progress: Doctor Dispatched/i });
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuenow', '33');
    expect(screen.getByTestId('visit-stepper-progress-fill')).toBeInTheDocument();
    expect(screen.getByTestId('visit-stepper-live-pulse')).toBeInTheDocument();

    rerender(<AppointmentProgressStepper status="completed" />);
    const doneBar = screen.getByRole('progressbar', { name: /Visit progress: Completed/i });
    expect(doneBar).toHaveAttribute('aria-valuenow', '100');
    expect(screen.queryByTestId('visit-stepper-live-pulse')).not.toBeInTheDocument();

    const onTrackPersonalService = vi.fn();
    const staffUser: UserProfile = {
      ...buildPatientUser(),
      id: 'user-doc-track',
      role: 'staff',
      staffId: 'staff-doc-track',
      name: 'Dr. Kavita Rao',
      walletBalanceInr: 400,
    };
    const staffProfile: StaffMember = {
      id: 'staff-doc-track',
      name: 'Dr. Kavita Rao',
      roleTitle: 'Senior Physician',
      discipline: 'allopathic',
      qualificationLevel: 'postgraduate',
      isDoctor: true,
      qualificationDegree: 'MBBS, MD',
      qualificationBadge: 'MD Medicine',
      specializations: ['General Medicine'],
      serviceIds: ['doctor-visit'],
      registrationNumber: 'DMC-90112',
      experienceYears: 11,
      rating: 4.9,
      ratingCount: 95,
      completedVisits: 210,
      presentAvailabilityLabel: 'On Duty Now',
      verificationStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      walletBalanceInr: 400,
      currentLocation: {
        lat: 28.4595,
        lng: 77.0266,
        headingDeg: 0,
        speedKmh: 0,
        etaMinutes: 10,
        statusLabel: 'On duty',
        updatedAt: new Date().toISOString(),
      },
    };
    const visitingClinician: StaffMember = {
      ...staffProfile,
      id: 'staff-nurse-coming',
      name: 'Nurse Sunita Verma',
      roleTitle: 'Senior Home Care Nurse',
      isDoctor: false,
      serviceIds: ['nursing-care'],
    };
    const personalVisit: VisitRecord = {
      id: 'visit-personal-track-1',
      patientId: staffUser.id,
      patientName: staffUser.name,
      serviceId: 'nursing-care',
      serviceName: 'Home Nursing Care',
      staffId: visitingClinician.id,
      staffName: visitingClinician.name,
      staffRole: visitingClinician.roleTitle,
      scheduledAt: new Date().toISOString(),
      address: staffUser.address,
      patientCoords: staffUser.coords,
      status: 'en_route',
      amountPaidInr: 399,
      memberDiscountApplied: true,
      paymentId: 'pay_personal_1',
      paymentMethod: 'UPI',
      symptomsNote: 'IV drip follow-up',
      reminderSent: true,
      createdAt: new Date().toISOString(),
    };

    render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={staffUser}
          authToken="tok-doc-track"
          mapsApiKey=""
          quotaExceeded={false}
          services={[]}
          staffList={[staffProfile, visitingClinician]}
          visits={[personalVisit]}
          onRefreshStaff={vi.fn(async () => {})}
          onVisitDispatchDecision={vi.fn(async () => {})}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={onTrackPersonalService}
          onBookSelfService={vi.fn()}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );

    fireEvent.click(
      screen.getAllByRole('button', { name: /Book.*Yourself|Book Visit for Myself/i })[0],
    );

    const card = await screen.findByTestId('personal-visit-card-visit-personal-track-1');
    const visitProgressBar = within(card).getByRole('progressbar', {
      name: /Visit progress: Doctor Dispatched/i,
    });
    expect(visitProgressBar).toHaveAttribute('aria-valuenow', '33');

    fireEvent.click(within(card).getByRole('button', { name: /Track Coming Clinician/i }));
    expect(onTrackPersonalService).toHaveBeenCalledWith('staff-nurse-coming');
  });

  it('supports patient-portal time-of-day checklist, status filters, view switching, and error feedback in MedicationTrackerPanel', async () => {
    const patient = buildPatientUser();
    const now = new Date();
    const morningSlotIso = '08:00';

    const meds: MedicationPlan[] = [
      {
        id: 'med-am-1',
        patientId: patient.id,
        patientName: patient.name,
        medicineName: 'Pantoprazole',
        dosage: '40 mg',
        frequency: 'once_daily',
        mealTiming: 'before_food',
        reminderTimes: ['08:00'],
        pushEnabled: true,
        active: true,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'med-pm-1',
        patientId: patient.id,
        patientName: patient.name,
        medicineName: 'Metformin',
        dosage: '500 mg',
        frequency: 'twice_daily',
        mealTiming: 'after_food',
        reminderTimes: ['20:00', '22:00'],
        pushEnabled: true,
        active: true,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ];

    const logs: MedicationIntakeLog[] = [
      {
        id: 'log-am-taken',
        medicationId: 'med-am-1',
        patientId: patient.id,
        medicineName: 'Pantoprazole',
        dosage: '40 mg',
        scheduledTime: morningSlotIso,
        status: 'taken',
        takenAt: now.toISOString(),
        loggedByName: patient.name,
      },
    ];

    const onLogIntake = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network offline while saving dose'))
      .mockResolvedValue(undefined);

    const onUpdateMedication = vi.fn().mockResolvedValue(undefined);
    const onDeleteMedication = vi.fn().mockResolvedValue(undefined);

    render(
      <LanguageProvider>
        <MedicationTrackerPanel
          currentUser={patient}
          medications={meds}
          medicationLogs={logs}
          pushPermission="granted"
          onRequestPushPermission={vi.fn().mockResolvedValue(undefined)}
          onAddMedication={vi.fn().mockResolvedValue(undefined)}
          onUpdateMedication={onUpdateMedication}
          onDeleteMedication={onDeleteMedication}
          onUpdateMedicationPhoto={vi.fn().mockResolvedValue(undefined)}
          onTogglePush={vi.fn().mockResolvedValue(undefined)}
          onToggleActive={vi.fn().mockResolvedValue(undefined)}
          onLogIntake={onLogIntake}
          onTriggerTestPush={vi.fn().mockResolvedValue(undefined)}
        />
      </LanguageProvider>,
    );

    // Adherence progress bar reflects 1/3 scheduled doses taken today (33%)
    const adherenceBar = screen.getByRole('progressbar');
    expect(adherenceBar).toHaveAttribute('aria-valuenow', '33');
    expect(screen.getByTestId('med-adherence-progress-fill')).toBeInTheDocument();

    // Checklist groups doses by Morning / Evening / Night
    const checklist = screen.getByTestId('med-today-checklist');
    expect(within(checklist).getByText('Morning')).toBeInTheDocument();
    expect(within(checklist).getByText('Evening')).toBeInTheDocument();
    expect(within(checklist).getByText('Night')).toBeInTheDocument();

    // Filter to Taken shows only morning Pantoprazole row
    fireEvent.click(screen.getByTestId('med-status-filter-taken'));
    expect(screen.getByTestId('med-checklist-row-med-am-1-08:00')).toBeInTheDocument();
    expect(screen.queryByTestId('med-checklist-row-med-pm-1-20:00')).not.toBeInTheDocument();

    // Next dose quick-take surfaces error alert on rejection
    fireEvent.click(screen.getByTestId('med-next-dose-take-btn'));
    const alert = await screen.findByTestId('med-action-error');
    expect(alert).toHaveTextContent(/Network offline while saving dose/i);
    expect(onLogIntake).toHaveBeenCalledWith('med-pm-1', 'taken', '20:00');

    // 7-day calendar strip highlights today and switches views cleanly
    expect(screen.getByTestId('med-day-btn-today')).toHaveAttribute('aria-pressed', 'true');

    // Switching to My Prescriptions supports edit modal and inline delete confirm
    fireEvent.click(screen.getByTestId('med-view-tab-medicines'));
    expect(screen.queryByTestId('med-today-checklist')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('med-edit-btn-med-am-1'));
    const editDialog = screen.getByRole('dialog', { name: /Edit medicine schedule/i });
    const dosageInput = within(editDialog).getByLabelText(/Dosage/i);
    fireEvent.change(dosageInput, { target: { value: '20 mg' } });
    fireEvent.click(within(editDialog).getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(onUpdateMedication).toHaveBeenCalledWith(
        'med-am-1',
        expect.objectContaining({ medicineName: 'Pantoprazole', dosage: '20 mg' }),
      );
    });

    fireEvent.click(screen.getByTestId('med-delete-btn-med-pm-1'));
    fireEvent.click(screen.getByTestId('med-confirm-delete-med-pm-1'));
    await waitFor(() => {
      expect(onDeleteMedication).toHaveBeenCalledWith('med-pm-1');
    });

    // Switching to Dose History hides checklist and displays Export CSV
    fireEvent.click(screen.getByTestId('med-view-tab-history'));
    expect(screen.queryByTestId('med-today-checklist')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export CSV/i })).toBeInTheDocument();
  });

  it('mounts the Medication Tracker inside the Doctor & Staff Portal with assigned patient prescribing', async () => {
    const onAddMedication = vi.fn().mockResolvedValue(undefined);
    const staffUser: UserProfile = {
      ...buildPatientUser(),
      id: 'user-doc-meds',
      role: 'staff',
      staffId: 'staff-doc-meds',
      name: 'Dr. Kavita Rao',
      walletBalanceInr: 400,
    };
    const staffProfile: StaffMember = {
      id: 'staff-doc-meds',
      name: 'Dr. Kavita Rao',
      roleTitle: 'Senior Physician',
      discipline: 'allopathic',
      qualificationLevel: 'postgraduate',
      isDoctor: true,
      qualificationDegree: 'MBBS, MD',
      qualificationBadge: 'MD Medicine',
      specializations: ['General Medicine'],
      serviceIds: ['doctor-visit'],
      registrationNumber: 'DMC-90112',
      experienceYears: 11,
      rating: 4.9,
      ratingCount: 95,
      completedVisits: 210,
      presentAvailabilityLabel: 'On Duty Now',
      verificationStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      walletBalanceInr: 400,
      currentLocation: {
        lat: 28.4595,
        lng: 77.0266,
        headingDeg: 0,
        speedKmh: 0,
        etaMinutes: 10,
        statusLabel: 'On duty',
        updatedAt: new Date().toISOString(),
      },
    };
    const assignedVisit: VisitRecord = {
      id: 'visit-assigned-med-1',
      patientId: 'patient-arjun-99',
      patientName: 'Arjun Patel',
      serviceId: 'doctor-visit',
      serviceName: 'Doctor Home Visit',
      staffId: staffProfile.id,
      staffName: staffProfile.name,
      staffRole: staffProfile.roleTitle,
      scheduledAt: new Date().toISOString(),
      address: 'Indiranagar, Bengaluru',
      patientCoords: staffUser.coords,
      status: 'in_progress',
      amountPaidInr: 799,
      memberDiscountApplied: false,
      paymentId: 'pay_med_assigned_1',
      paymentMethod: 'UPI',
      symptomsNote: 'BP follow-up',
      reminderSent: true,
      createdAt: new Date().toISOString(),
    };

    render(
      <LanguageProvider>
        <DoctorStaffPortalSection
          currentUser={staffUser}
          authToken="tok-doc-meds"
          mapsApiKey=""
          quotaExceeded={false}
          services={[]}
          staffList={[staffProfile]}
          visits={[assignedVisit]}
          medications={[]}
          medicationLogs={[]}
          pushPermission="granted"
          onAddMedication={onAddMedication}
          onRefreshStaff={vi.fn(async () => {})}
          onVisitDispatchDecision={vi.fn(async () => {})}
          onUpdateVisitStatus={vi.fn(async () => {})}
          onBroadcastLocation={vi.fn(async () => {})}
          onTrackPersonalService={vi.fn()}
          onBookSelfService={vi.fn()}
          onSignConsent={vi.fn(async () => {})}
          onUploadConsentPhoto={vi.fn(async () => {})}
          onConfirmConsentPayout={vi.fn(async () => {})}
          onAuthenticated={vi.fn()}
          onOpenIdQr={vi.fn()}
          onOpenDpCapture={vi.fn()}
        />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByTestId('staff-portal-meds-tab'));
    expect(await screen.findByTestId('staff-portal-medications-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('med-add-btn'));
    const patientSelect = screen.getByTestId('med-target-patient-select') as HTMLSelectElement;
    expect(within(patientSelect).getByRole('option', { name: 'Arjun Patel' })).toBeInTheDocument();

    fireEvent.change(patientSelect, { target: { value: 'patient-arjun-99' } });
    fireEvent.change(screen.getByPlaceholderText(/Metformin 500mg/i), {
      target: { value: 'Amlodipine 5mg' },
    });
    fireEvent.change(screen.getByPlaceholderText(/1 tablet/i), {
      target: { value: '1 tablet' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Medicine/i }));

    await waitFor(() => {
      expect(onAddMedication).toHaveBeenCalledWith(
        expect.objectContaining({
          medicineName: 'Amlodipine 5mg',
          dosage: '1 tablet',
          patientId: 'patient-arjun-99',
        }),
      );
    });
  });

  it('renders city-personalized Festival & Seasonal Health Alerts with season switching, tips checklist, dismiss/restore, and 1-tap booking', () => {
    window.localStorage.removeItem('grow_life_seasonal_city_v1');
    window.localStorage.removeItem('grow_life_seasonal_dismissed_v1');
    const onBookService = vi.fn();
    const onOpenVideoConsult = vi.fn();

    render(
      <SeasonalHealthAlertsStrip
        userAddress="Indiranagar, Bengaluru"
        onBookService={onBookService}
        onOpenVideoConsult={onOpenVideoConsult}
      />,
    );

    expect(screen.getByTestId('seasonal-health-alerts-strip')).toBeInTheDocument();
    expect(screen.getByText(/Festival & Seasonal Health Alerts/i)).toBeInTheDocument();

    // Switch city to Delhi NCR
    const citySelect = screen.getByTestId('seasonal-city-select') as HTMLSelectElement;
    expect(citySelect.value).toBe('bengaluru');
    fireEvent.change(citySelect, { target: { value: 'delhi-ncr' } });
    expect(screen.getByText(/Delhi NCR ·/i)).toBeInTheDocument();

    // Switch season lens to Monsoon -> Dengue alert + 1-tap lab booking
    fireEvent.click(screen.getByRole('button', { name: 'Monsoon' }));
    expect(screen.getByText(/Delhi NCR Dengue & Fever Alert/i)).toBeInTheDocument();

    // Expand preventive tips
    const tipButtons = screen.getAllByRole('button', { name: /3 quick preventive tips/i });
    fireEvent.click(tipButtons[0]);
    expect(screen.getByText(/Empty balcony trays/i)).toBeInTheDocument();

    // 1-tap booking triggers lab-test
    fireEvent.click(screen.getByRole('button', { name: /Book Dengue NS1 \/ CBC/i }));
    expect(onBookService).toHaveBeenCalledWith('lab-test');

    // Switch to Festivals lens -> Diwali smoke alert & video consult trigger
    fireEvent.click(screen.getByRole('button', { name: 'Festivals' }));
    expect(screen.getByText(/Delhi NCR Firecracker Smoke & Eye Care/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Video consult for Delhi NCR Firecracker Smoke/i }),
    );
    expect(onOpenVideoConsult).toHaveBeenCalledTimes(1);

    // Dismiss & restore
    fireEvent.click(
      screen.getByRole('button', { name: /Dismiss Delhi NCR Firecracker Smoke/i }),
    );
    expect(screen.getByRole('button', { name: /Show 1 hidden/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show 1 hidden/i }));
    expect(screen.getByText(/Delhi NCR Firecracker Smoke & Eye Care/i)).toBeInTheDocument();

    // Custom festival image is used instead of generic service card photo
    const diwaliImg = screen.getByAltText(/Delhi NCR Firecracker Smoke & Eye Care/i) as HTMLImageElement;
    expect(diwaliImg.getAttribute('src')).toContain('seasonal_diwali_smoke_');

    // Section-level Hide & Show toggle
    fireEvent.click(screen.getByTestId('seasonal-hide-section-btn'));
    expect(screen.getByTestId('seasonal-show-section-btn')).toBeInTheDocument();
    expect(screen.queryByText(/Delhi NCR Firecracker Smoke & Eye Care/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('seasonal-show-section-btn'));
    expect(screen.getByText(/Delhi NCR Firecracker Smoke & Eye Care/i)).toBeInTheDocument();
  });

  it('slims AppTopBar gently on scroll and triggers PullToRefresh on swipe-down past threshold', async () => {
    const originalRaf = window.requestAnimationFrame;
    const originalCancelRaf = window.cancelAnimationFrame;
    let rafQueue: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return rafQueue.length;
    };
    window.cancelAnimationFrame = () => {
      rafQueue = [];
    };
    const flushRaf = () => {
      const pending = rafQueue;
      rafQueue = [];
      for (const cb of pending) cb(0);
    };
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });

    try {
      render(
        <LanguageProvider>
          <AppTopBar
            theme="light"
            activeTab="overview"
            activeNavMeta={{
              id: 'overview',
              label: 'Home',
              subtitle: 'Doorstep Care',
              icon: <span />,
              iconBg: 'bg-emerald-50',
              activeGradient: 'from-emerald-700 to-teal-600',
              dotColor: 'bg-emerald-500',
            }}
            currentUser={null}
            isAdminSignedIn={false}
            canShowDoctorStaffUi={false}
            seniorMode={false}
            unreadCount={0}
            alertSoundMode="all"
            onOpenDrawer={vi.fn()}
            onSelectTab={vi.fn()}
            onOpenAuth={vi.fn()}
            onBookCare={vi.fn()}
            onOpenDpCapture={vi.fn()}
            onOpenIdQr={vi.fn()}
            onToggleTheme={vi.fn()}
            onCycleSoundMode={vi.fn()}
            onOpenNotifications={vi.fn()}
            onLogout={vi.fn()}
            onActivateCarePass={vi.fn()}
          />
        </LanguageProvider>,
      );

      const header = screen.getByTestId('app-top-bar');
      expect(header).toHaveAttribute('data-scrolled', 'false');

      Object.defineProperty(window, 'scrollY', { value: 96, configurable: true, writable: true });
      fireEvent.scroll(window);
      await waitFor(() => {
        flushRaf();
        expect(header).toHaveAttribute('data-scrolled', 'true');
      });

      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
      fireEvent.scroll(window);
      await waitFor(() => {
        flushRaf();
        expect(header).toHaveAttribute('data-scrolled', 'false');
      });
    } finally {
      window.requestAnimationFrame = originalRaf;
      window.cancelAnimationFrame = originalCancelRaf;
    }

    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(
      <PullToRefresh enabled={true} onRefresh={onRefresh} refreshingLabel="Syncing care data…">
        <div data-testid="ptr-content">Home feed</div>
      </PullToRefresh>,
    );

    const content = screen.getByTestId('ptr-content');
    expect(screen.getByTestId('pull-to-refresh-indicator')).toHaveAttribute(
      'data-ptr-state',
      'idle',
    );

    // Pull past threshold (160px * 0.46 = 73.6px >= 58px)
    fireEvent.touchStart(content, { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 120, clientY: 260 }] });
    expect(screen.getByTestId('pull-to-refresh-indicator')).toHaveAttribute(
      'data-ptr-state',
      'armed',
    );
    fireEvent.touchEnd(content);

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    // Disabled tabs hide the indicator and ignore touch pulls
    rerender(
      <PullToRefresh enabled={false} onRefresh={onRefresh}>
        <div data-testid="ptr-content">Other tab</div>
      </PullToRefresh>,
    );
    expect(screen.queryByTestId('pull-to-refresh-indicator')).not.toBeInTheDocument();
    fireEvent.touchStart(screen.getByTestId('ptr-content'), {
      touches: [{ clientX: 120, clientY: 100 }],
    });
    fireEvent.touchMove(screen.getByTestId('ptr-content'), {
      touches: [{ clientX: 120, clientY: 280 }],
    });
    fireEvent.touchEnd(screen.getByTestId('ptr-content'));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('dismisses SwipeDismissSheet on drag-down past threshold and ignores short drags', () => {
    const onClose = vi.fn();
    render(
      <SwipeDismissSheet
        onClose={onClose}
        ariaLabel="Sample bottom sheet"
        testId="sample-sheet"
        handleTestId="sample-sheet-handle"
      >
        <div className="p-4">Sheet body</div>
      </SwipeDismissSheet>,
    );

    const handle = screen.getByTestId('sample-sheet-handle');
    const sheetPanel = handle.parentElement as HTMLElement;

    // Short drag should not dismiss
    fireEvent.touchStart(handle, { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchMove(handle, { touches: [{ clientX: 120, clientY: 132 }] });
    expect(sheetPanel).toHaveAttribute('data-drag-state', 'dragging');
    expect(sheetPanel).toHaveAttribute('data-dismiss-armed', 'false');
    fireEvent.touchEnd(handle);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheetPanel).toHaveAttribute('data-drag-state', 'idle');

    // Drag past dismiss threshold (>= 88px) arms and closes on release
    fireEvent.touchStart(handle, { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchMove(handle, { touches: [{ clientX: 120, clientY: 225 }] });
    expect(sheetPanel).toHaveAttribute('data-dismiss-armed', 'true');
    fireEvent.touchEnd(handle);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders custom offline-safe care illustrations in CareEmptyState for visits, medications, and tracking', () => {
    const { rerender } = render(
      <CareEmptyState
        illustration="visits"
        testId="empty-visits-card"
        title="No upcoming visits right now."
        description="Book a doorstep visit whenever you need care."
        action={<button type="button">Book a Visit</button>}
      />,
    );

    expect(within(screen.getByTestId('empty-visits-card')).getByRole('img')).toHaveAttribute(
      'src',
      '/src/assets/images/empty_upcoming_visits.jpg',
    );

    rerender(
      <CareEmptyState
        illustration="medications"
        testId="empty-meds-card"
        title="No active medicines scheduled"
      />,
    );
    expect(within(screen.getByTestId('empty-meds-card')).getByRole('img')).toHaveAttribute(
      'src',
      '/src/assets/images/empty_saved_meds.jpg',
    );

    rerender(
      <CareEmptyState
        illustration="tracking"
        layout="split"
        testId="empty-tracking-card"
        title="Sign in to see your upcoming visit"
      />,
    );
    expect(within(screen.getByTestId('empty-tracking-card')).getByRole('img')).toHaveAttribute(
      'src',
      '/src/assets/images/empty_guest_tracking.jpg',
    );
  });

  it('triggers distinct haptic patterns and spawns soft tap ripples on annotated buttons', () => {
    const vibrateSpy = vi.fn();
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: vibrateSpy,
    });

    triggerHapticTap('selection');
    expect(vibrateSpy).toHaveBeenLastCalledWith(6);

    triggerHapticTap('success');
    expect(vibrateSpy).toHaveBeenLastCalledWith([10, 38, 16]);

    triggerHapticTap('warning');
    expect(vibrateSpy).toHaveBeenLastCalledWith([12, 48, 18]);

    installGlobalTapRipple();
    render(
      <div>
        <button type="button" data-ripple="emerald" className="grow-life-ripple">
          Mark Taken
        </button>
        <button type="button" data-ripple="emerald" disabled className="grow-life-ripple">
          Disabled Action
        </button>
      </div>,
    );

    const activeBtn = screen.getByRole('button', { name: 'Mark Taken' });
    fireEvent.pointerDown(activeBtn, { button: 0, clientX: 20, clientY: 12 });
    const ripple = activeBtn.querySelector('.grow-life-tap-ripple--emerald');
    expect(ripple).toBeTruthy();

    const disabledBtn = screen.getByRole('button', { name: 'Disabled Action' });
    fireEvent.pointerDown(disabledBtn, { button: 0, clientX: 20, clientY: 12 });
    expect(disabledBtn.querySelector('.grow-life-tap-ripple')).toBeNull();
  });

  it('tracks forward, backward, and neutral screen transition directions across tabs', () => {
    expect(getTabSlideDirection('overview', 'track', 'patient')).toBe('forward');
    expect(getTabSlideDirection('reels', 'medications', 'patient')).toBe('forward');
    expect(getTabSlideDirection('medications', 'overview', 'patient')).toBe('backward');
    expect(getTabSlideDirection('overview', 'policies', 'patient')).toBe('neutral');
    expect(getTabSlideDirection('track', 'verify', 'staff')).toBe('forward');
    expect(getTabSlideDirection('verify', 'overview', 'staff')).toBe('backward');

    const { rerender } = render(
      <TabTransitionStage activeTab="overview" roleMode="patient">
        <div>Home screen</div>
      </TabTransitionStage>,
    );

    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-active-tab', 'overview');
    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-tab-direction', 'neutral');

    rerender(
      <TabTransitionStage activeTab="reels" roleMode="patient">
        <div>Reels screen</div>
      </TabTransitionStage>,
    );
    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-active-tab', 'reels');
    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-tab-direction', 'forward');

    rerender(
      <TabTransitionStage activeTab="track" roleMode="patient">
        <div>Track screen</div>
      </TabTransitionStage>,
    );
    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-active-tab', 'track');
    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-tab-direction', 'backward');

    rerender(
      <TabTransitionStage activeTab="vault" roleMode="patient">
        <div>Vault screen</div>
      </TabTransitionStage>,
    );
    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-active-tab', 'vault');
    expect(screen.getByTestId('tab-transition-stage')).toHaveAttribute('data-tab-direction', 'neutral');
  });

  it('walks through the 3 illustrated welcome tour slides, supports skip/back/get started, and respects Android back and persistence', () => {
    window.localStorage.clear();
    expect(shouldAutoOpenWelcomeTour()).toBe(true);

    expect(
      resolveAndroidBackAction({
        welcomeTourOpen: true,
        hasPaymentOrder: false,
        bookingModalOpen: false,
        dpModalOpen: false,
        idQrModalOpen: false,
        authModalOpen: false,
        notificationsOpen: false,
        drawerOpen: false,
        activeTab: 'overview',
        rootTab: 'overview',
        chatReturnTab: 'overview',
      }),
    ).toEqual({ type: 'close_welcome_tour' });

    const onComplete = vi.fn();
    render(<WelcomeTourModal open onComplete={onComplete} />);

    const modal = screen.getByTestId('welcome-tour-modal');
    expect(modal).toHaveAttribute('data-active-slide', 'doorstep');
    expect(screen.getByText('Trusted care at your doorstep')).toBeTruthy();

    fireEvent.click(screen.getByTestId('welcome-tour-next'));
    expect(modal).toHaveAttribute('data-active-slide', 'tracking');
    expect(screen.getByText('Follow every arrival live')).toBeTruthy();

    fireEvent.click(screen.getByTestId('welcome-tour-back'));
    expect(modal).toHaveAttribute('data-active-slide', 'doorstep');

    fireEvent.click(screen.getByTestId('welcome-tour-dot-2'));
    expect(modal).toHaveAttribute('data-active-slide', 'medications');
    expect(screen.getByText('Stay steady with daily doses')).toBeTruthy();

    fireEvent.click(screen.getByTestId('welcome-tour-get-started'));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(WELCOME_TOUR_STORAGE_KEY)).toBe('true');
    expect(shouldAutoOpenWelcomeTour()).toBe(false);
  });

  it('parses Android and PWA home-screen shortcut links for Book Visit, Track Live, and Medicines', () => {
    expect(
      parseGrowLifeDeepLinkUrl('health.growlife.app://open?tab=overview&action=book'),
    ).toEqual({ tab: 'overview', action: 'book' });
    expect(parseGrowLifeDeepLinkUrl('health.growlife.app://open?tab=track')).toEqual({
      tab: 'track',
      action: undefined,
    });
    expect(parseGrowLifeDeepLinkUrl('health.growlife.app://open?tab=medications')).toEqual({
      tab: 'medications',
      action: undefined,
    });
    expect(parseGrowLifeDeepLinkUrl('https://growlifecare.in/?action=book')).toEqual({
      tab: undefined,
      action: 'book',
    });
    expect(parseGrowLifeDeepLinkUrl('health.growlife.app://open?tab=unknown')).toBeNull();
    expect(parseGrowLifeDeepLinkUrl('not a url')).toBeNull();
  });

  it('computes clamped shared-card zoom offsets and marks expanding surfaces with origin metadata', () => {
    clearCardOrigin();
    const offset = computeSharedCardOffset(
      { left: 20, top: 40, width: 160, height: 180, cx: 100, cy: 130 },
      { cx: 200, cy: 420, width: 420, height: 520 },
    );
    expect(offset.x).toBe(-100);
    expect(offset.y).toBe(-220);
    expect(offset.scale).toBeGreaterThanOrEqual(0.68);
    expect(offset.scale).toBeLessThanOrEqual(0.92);

    recordCardOriginRect({ left: 24, top: 80, width: 160, height: 160 });
    render(
      <SharedCardExpandMotion testId="shared-expand-box">
        <div>Expanded detail</div>
      </SharedCardExpandMotion>,
    );
    expect(screen.getByTestId('shared-expand-box')).toHaveAttribute('data-shared-card-expand', 'true');
    expect(consumeCardOrigin()).toBeNull();

    render(
      <SharedCardExpandMotion testId="shared-expand-fallback">
        <div>Fallback detail</div>
      </SharedCardExpandMotion>,
    );
    expect(screen.getByTestId('shared-expand-fallback')).toHaveAttribute(
      'data-shared-card-expand',
      'false',
    );
  });
});




