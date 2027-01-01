import { useCallback } from 'react';
import type { PaymentOrderSummary } from '../components/PaymentCheckoutModal.tsx';
import {
  registerBackgroundPush,
  sendLockScreenTestAlert,
  unregisterBackgroundPush,
} from '../utils/webPushClient.ts';
import {
  isNativeAndroidRuntime,
  requestAndroidNotificationPermission,
} from '../utils/nativeAndroidBridge.ts';
import { clinicianBackgroundGps } from '../utils/backgroundGpsTracker.ts';
import type {
  AppNotification,
  CancellationDetails,
  CommunityProfileSummary,
  ConsentKey,
  DailySettlementBatch,
  FamilyCareSponsorship,
  FamilyRelationship,
  MedicationFrequency,
  MedicationIntakeStatus,
  MedicationMealTiming,
  ServiceCategoryId,
  StaffMember,
  SupportTicketCategory,
  SupportTicketStatus,
  UserIdLookupResult,
  UserProfile,
  VisitRecord,
  WellnessGoalCategory,
  WellnessGoalStatus,
} from '../types/grow-life.ts';
import type { CreateSponsorshipInput } from '../components/CareFromAfarSponsorPanel.tsx';
import type { SaveConsultationSummaryInput } from '../components/ClinicalConsultationSummaryCard.tsx';
import type { SavePreVisitVitalsInput } from '../components/PreVisitVitalsModal.tsx';

export interface PendingBookingPayload {
  serviceId: ServiceCategoryId;
  staffId: string;
  scheduledAt: string;
  address: string;
  symptomsNote: string;
  safetyPin?: string;
  slotId?: string;
  slotLabel?: string;
  scheduledLocalHm?: string;
  familyMemberId?: string;
}

interface UseCareActionsOptions {
  authToken: string | null;
  staffList: StaffMember[];
  visits: VisitRecord[];
  pushPermission: NotificationPermission | 'unsupported';
  bgPushSupported: boolean;
  bgPushDeviceCount: number;
  paymentOrder: PaymentOrderSummary | null;
  pendingBooking: PendingBookingPayload | null;
  refreshAuthenticatedData: (token: string) => Promise<void>;
  openAuthModal: (portal?: 'patient' | 'staff' | 'ambulance') => void;
  showToast: (msg: string) => void;
  chimeForNotification: (notif: AppNotification) => void;
  setPushPermission: React.Dispatch<React.SetStateAction<NotificationPermission | 'unsupported'>>;
  setBgPushDeviceCount: React.Dispatch<React.SetStateAction<number>>;
  setPaymentOrder: React.Dispatch<React.SetStateAction<PaymentOrderSummary | null>>;
  setPendingBooking: React.Dispatch<React.SetStateAction<PendingBookingPayload | null>>;
  setBookingModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPreVisitVitalsVisit?: React.Dispatch<React.SetStateAction<VisitRecord | null>>;
  setDailySettlementBatch: React.Dispatch<React.SetStateAction<DailySettlementBatch | null>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setStaffList: React.Dispatch<React.SetStateAction<StaffMember[]>>;
  setVisits: React.Dispatch<React.SetStateAction<VisitRecord[]>>;
  setActiveFamilyProfileId: React.Dispatch<React.SetStateAction<string>>;
  setFamilySponsorships?: React.Dispatch<React.SetStateAction<FamilyCareSponsorship[]>>;
  setCommunityProfiles?: React.Dispatch<React.SetStateAction<CommunityProfileSummary[]>>;
}

export function useCareActions({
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
}: UseCareActionsOptions) {
  const handleRequestPushPermission = async () => {
    try {
      const perm = await requestAndroidNotificationPermission();
      setPushPermission(perm);
      if (perm === 'granted') {
        if (authToken) {
          const regRes = await registerBackgroundPush(authToken);
          if (regRes.ok) {
            setBgPushDeviceCount(regRes.deviceCount);
            showToast(
              isNativeAndroidRuntime()
                ? 'Native Android FCM lock-screen alerts enabled on this device'
                : 'Lock-screen push alerts enabled on this device',
            );
            return;
          }
          if (isNativeAndroidRuntime() && regRes.reason) {
            showToast(regRes.reason);
            return;
          }
        }
        showToast('Device push alerts enabled');
      } else if (perm === 'denied') {
        showToast('Notifications permission denied — enable in Android App Info or browser settings.');
      }
    } catch {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setPushPermission(Notification.permission);
      }
    }
  };

  const handleDisableBackgroundPush = async () => {
    if (!authToken) return;
    const res = await unregisterBackgroundPush(authToken);
    setBgPushDeviceCount(res.deviceCount);
    showToast('Lock-screen background push paused on this device');
  };

  const handleTestLockScreenPush = async (kind: 'medication' | 'arrival' | 'chat') => {
    if (!authToken) {
      openAuthModal('patient');
      return;
    }
    if (pushPermission === 'granted' && bgPushDeviceCount === 0 && bgPushSupported) {
      const regRes = await registerBackgroundPush(authToken);
      if (regRes.ok) {
        setBgPushDeviceCount(regRes.deviceCount);
      }
    }
    const res = await sendLockScreenTestAlert(authToken, kind);
    await refreshAuthenticatedData(authToken);
    if (res.ok) {
      if (res.sentCount > 0) {
        showToast(
          `Sent lock-screen push to ${res.sentCount} device${res.sentCount === 1 ? '' : 's'}`,
        );
      } else if (isNativeAndroidRuntime() && res.fcmConfigured === false) {
        showToast(
          'Alert saved in Care Alerts. Configure Firebase FCM server credentials for closed-app lock-screen delivery.',
        );
      } else {
        showToast(res.title || 'Test lock-screen alert dispatched');
      }
    }
  };

  const handleActivateCarePass = async (currentUser: UserProfile | null) => {
    if (!currentUser || !authToken) {
      openAuthModal('patient');
      return;
    }
    const res = await fetch('/api/payments/create-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ kind: 'subscription' }),
    });
    const data = await res.json();
    if (res.ok) {
      setPendingBooking(null);
      setPaymentOrder({
        orderId: data.orderId,
        amountInr: data.amountInr,
        amountPaise: data.amountPaise,
        kind: 'subscription',
        signature: data.signature,
        label: 'Grow-Life Monthly APK Recharge (₹49/mo)',
        provider: data.provider,
        providerOrderId: data.providerOrderId,
        paymentSessionId: data.paymentSessionId,
        razorpayKeyId: data.razorpayKeyId,
        cashfreeEnv: data.cashfreeEnv,
      });
    } else {
      showToast(data.error || 'Could not start monthly recharge.');
    }
  };

  const handleTopUpWallet = async (currentUser: UserProfile | null, amountInr: number) => {
    if (!currentUser || !authToken) {
      openAuthModal('patient');
      return;
    }
    const res = await fetch('/api/payments/create-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ kind: 'wallet_topup', amountInr }),
    });
    const data = await res.json();
    if (res.ok) {
      setPendingBooking(null);
      setPaymentOrder({
        orderId: data.orderId,
        amountInr: data.amountInr,
        amountPaise: data.amountPaise,
        kind: 'wallet_topup',
        signature: data.signature,
        label: `Add ₹${amountInr} to Care Wallet`,
        provider: data.provider,
        providerOrderId: data.providerOrderId,
        paymentSessionId: data.paymentSessionId,
        razorpayKeyId: data.razorpayKeyId,
        cashfreeEnv: data.cashfreeEnv,
      });
    } else {
      showToast(data.error || 'Could not start wallet top-up.');
    }
  };

  const handleToggleSubscriptionDemo = async () => {
    if (!authToken) return;
    const res = await fetch('/api/subscription/toggle-demo', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      await refreshAuthenticatedData(authToken);
      const data = await res.json();
      showToast(
        data.subscription?.status === 'active'
          ? 'Monthly ₹49 recharge restored'
          : 'Monthly recharge set to inactive — recharge ₹49 to continue',
      );
    }
  };

  const handleRunDailySettlement = async () => {
    if (!authToken) return;
    const res = await fetch('/api/admin/daily-settlement/run', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.batch) {
        setDailySettlementBatch(data.batch);
      }
      await refreshAuthenticatedData(authToken);
      showToast(
        data.disbursedCount > 0
          ? `Disbursed ₹${data.disbursedAmountInr} across ${data.disbursedCount} completed visit${data.disbursedCount === 1 ? '' : 's'}`
          : 'No pending completed visits to disburse right now',
      );
    } else {
      showToast(data.error || 'Could not run daily settlement batch.');
    }
  };

  const handleToggleAutoDailySettlement = async () => {
    if (!authToken) return;
    const res = await fetch('/api/admin/daily-settlement/toggle-auto', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.batch) {
        setDailySettlementBatch(data.batch);
      }
      showToast(
        data.batch?.autoBatchEnabled
          ? 'Automated nightly settlement (23:59) enabled'
          : 'Automated nightly settlement paused',
      );
    } else {
      showToast(data.error || 'Could not update auto-batch setting.');
    }
  };

  const handleRotateSafetyPin = async () => {
    if (!authToken) return;
    const res = await fetch('/api/wallet/safety-code/rotate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.user) {
      setCurrentUser(data.user);
      showToast(`New Verification Safety Lock Code generated: ${data.walletSafetyPin}`);
    }
  };

  const handleToggleWalletLock = async (safetyPin?: string) => {
    if (!authToken) return;
    const res = await fetch('/api/wallet/lock-toggle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ safetyPin }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update wallet lock.');
    }
    if (data.user) {
      setCurrentUser(data.user);
    }
    showToast(data.walletLocked ? 'Patient wallet locked' : 'Patient wallet unlocked');
  };

  const handleLookupUserId = async (userIdInput: string): Promise<UserIdLookupResult | null> => {
    const trimmed = userIdInput.trim().toUpperCase();
    if (!trimmed) {
      throw new Error('Enter a Grow-Life User ID (e.g. GRW-DR-2001 or GRW-PT-1001).');
    }
    if (!authToken) {
      const localStaff = staffList.find(
        (s) => (s.growLifeUserId || '').trim().toUpperCase() === trimmed || s.id.toUpperCase() === trimmed,
      );
      if (localStaff) {
        const revisitVisits = visits.filter(
          (v) => v.staffId === localStaff.id && v.status === 'completed',
        );
        const latestVisit = revisitVisits.sort((a, b) =>
          (b.createdAt || '').localeCompare(a.createdAt || ''),
        )[0];
        return {
          kind: 'staff',
          growLifeUserId: localStaff.growLifeUserId || localStaff.id,
          priorVisitCount: revisitVisits.length,
          lastVisitAt: latestVisit?.createdAt || null,
          isFavorite: false,
          staff: localStaff,
        };
      }
      openAuthModal('patient');
      throw new Error('Sign in with OTP to look up member User IDs.');
    }

    const res = await fetch(`/api/users/lookup?userId=${encodeURIComponent(trimmed)}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Grow-Life User ID not found.');
    }
    return data as UserIdLookupResult;
  };

  const handleToggleFavoriteStaff = async (staffId: string) => {
    if (!authToken) {
      openAuthModal('patient');
      return;
    }
    const res = await fetch('/api/favorites/toggle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ targetType: 'staff', targetId: staffId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.user) {
      setCurrentUser(data.user);
      showToast(
        data.isFavorite
          ? 'Clinician saved to your Revisit & Rebook favorites'
          : 'Removed clinician from saved favorites',
      );
    } else {
      showToast(data.error || 'Could not update saved clinician.');
    }
  };

  const handleToggleFavoritePatient = async (patientId: string) => {
    if (!authToken) {
      openAuthModal('staff');
      return;
    }
    const res = await fetch('/api/favorites/toggle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ targetType: 'patient', targetId: patientId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.user) {
      setCurrentUser(data.user);
      showToast(
        data.isFavorite
          ? 'Patient saved to your Returning Patients list'
          : 'Removed patient from Returning Patients list',
      );
    } else {
      showToast(data.error || 'Could not update saved patient.');
    }
  };

  const handleToggleFollowAccount = async (targetKey: string) => {
    if (!authToken) {
      openAuthModal('patient');
      return;
    }
    const res = await fetch('/api/community/follow', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ targetKey }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (Array.isArray(data.profiles) && setCommunityProfiles) {
        setCommunityProfiles(data.profiles);
      }
      const targetName = data.targetProfile?.name || 'account';
      showToast(data.following ? `Now following ${targetName}` : `Unfollowed ${targetName}`);
    } else {
      showToast(data.error || 'Could not update follow status.');
    }
  };

  const handlePaymentSuccess = async (result: {
    orderId: string;
    paymentId: string;
    amountInr: number;
    paymentMethod: string;
  }) => {
    if (!authToken) return;
    const orderKind = paymentOrder?.kind;
    if (pendingBooking) {
      const res = await fetch('/api/visits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...pendingBooking,
          orderId: result.orderId,
          paymentId: result.paymentId,
          paymentMethod: result.paymentMethod,
        }),
      });
      const visitData = await res.json();
      if (res.ok) {
        showToast('Home visit confirmed · ₹5 wallet fee held (₹0 debited if provider fails)');
        setBookingModalOpen(false);
        const createdVisit = visitData?.visit as VisitRecord | undefined;
        if (
          createdVisit &&
          setPreVisitVitalsVisit &&
          (createdVisit.serviceId === 'doctor-visit' ||
            createdVisit.serviceId === 'nursing-care' ||
            createdVisit.serviceId === 'ambulance-service')
        ) {
          setPreVisitVitalsVisit(createdVisit);
        }
      } else {
        showToast(visitData.error || 'Could not confirm booking.');
      }
      setPendingBooking(null);
    } else if (orderKind === 'wallet_topup') {
      showToast(`Wallet credited (+₹${result.amountInr})`);
    } else {
      showToast('Monthly ₹49 recharge active — all Grow-Life APK features unlocked');
    }
    setPaymentOrder(null);
    await refreshAuthenticatedData(authToken);
  };

  const handleSendReminder = async (visitId: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/remind`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.notification) {
        setNotifications((prev) =>
          prev.some((n) => n.id === data.notification.id) ? prev : [data.notification, ...prev],
        );
        chimeForNotification(data.notification);
        showToast(`Reminder sent: ${data.notification.title}`);
      }
    }
  };

  const handleUpdateVisitStatus = async (visitId: string, status: VisitRecord['status']) => {
    if (!authToken) return;
    const targetVisit = visits.find((v) => v.id === visitId);
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || 'Could not update visit status.');
      return;
    }

    if (targetVisit) {
      if (status === 'en_route' && isNativeAndroidRuntime()) {
        void clinicianBackgroundGps
          .startTracking({
            staffId: targetVisit.staffId,
            authToken,
            visitId: targetVisit.id,
            patientName: targetVisit.patientName,
            targetLat: targetVisit.patientCoords.lat,
            targetLng: targetVisit.patientCoords.lng,
            statusLabel: `En route to ${targetVisit.patientName}`,
          })
          .catch(() => {});
      } else if (status === 'in_progress' || status === 'completed' || status === 'cancelled') {
        const hasOtherEnRoute = visits.some(
          (v) =>
            v.id !== visitId &&
            v.staffId === targetVisit.staffId &&
            v.status === 'en_route',
        );
        if (!hasOtherEnRoute) {
          void clinicianBackgroundGps.stopTracking();
        }
      }
    }

    await refreshAuthenticatedData(authToken);
    showToast(`Visit marked ${status.replace('_', ' ')}`);
  };

  const handleVisitDispatchDecision = async (
    visitId: string,
    action: 'accept' | 'reject',
    reason?: string,
  ) => {
    if (!authToken) return;
    const targetVisit = visits.find((v) => v.id === visitId);
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/dispatch-decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ action, reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update visit dispatch decision.');
    }

    if (action === 'accept' && targetVisit && isNativeAndroidRuntime()) {
      void clinicianBackgroundGps
        .startTracking({
          staffId: targetVisit.staffId,
          authToken,
          visitId: targetVisit.id,
          patientName: targetVisit.patientName,
          targetLat: targetVisit.patientCoords.lat,
          targetLng: targetVisit.patientCoords.lng,
          statusLabel: `En route to ${targetVisit.patientName}`,
        })
        .catch(() => {});
    } else if (action === 'reject') {
      void clinicianBackgroundGps.stopTracking();
    }

    await refreshAuthenticatedData(authToken);
    if (action === 'accept') {
      showToast('Visit accepted — distance & live traffic route locked');
    } else if (data.reassignedTo?.name) {
      showToast(`Visit auto-shifted to ${data.reassignedTo.name}`);
    } else {
      showToast('Visit rejected and processed cleanly');
    }
  };

  const handleUpdateStaffDuty = async (
    staffId: string,
    payload: {
      dutyStatus: NonNullable<StaffMember['dutyStatus']>;
      dutyNote?: string;
      availableSlots?: StaffMember['availableSlots'];
    },
  ) => {
    if (!authToken) return;
    const res = await fetch(`/api/staff/${encodeURIComponent(staffId)}/duty`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update clinician duty status.');
    }
    if (data.staff) {
      setStaffList((prev) => prev.map((s) => (s.id === data.staff.id ? data.staff : s)));
    }
    await refreshAuthenticatedData(authToken);
    const labelMap: Record<string, string> = {
      on_duty: 'On Duty',
      on_break: 'On Break',
      offline: 'Offline',
    };
    showToast(`Duty updated: ${labelMap[payload.dutyStatus] || payload.dutyStatus}`);
  };

  const handleUpdatePackageSession = async (
    visitId: string,
    sessionNumber: number,
    payload: {
      status?: 'completed' | 'pending';
      clinicianNotes?: string;
      patientAcknowledge?: boolean;
    },
  ) => {
    if (!authToken) return;
    const res = await fetch(
      `/api/visits/${encodeURIComponent(visitId)}/package-sessions/${sessionNumber}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update package session.');
    }
    if (data.visit) {
      setVisits((prev) => prev.map((v) => (v.id === data.visit.id ? data.visit : v)));
    }
    showToast(
      payload.patientAcknowledge
        ? `Session ${sessionNumber} confirmed`
        : payload.status === 'pending'
          ? `Session ${sessionNumber} marked pending`
          : `Session ${sessionNumber} checked off`,
    );
  };

  const handleSignTreatmentConsent = async (visitId: string, side?: 'patient' | 'staff') => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/consent/sign`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ side }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not sign treatment consent.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(data.signedSide === 'staff' ? 'Doctor/Staff copy signed' : 'Patient copy signed');
  };

  const handleUploadConsentPhoto = async (
    visitId: string,
    photoDataUrl: string,
    side?: 'patient' | 'staff',
  ) => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/consent/upload-photo`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ photoDataUrl, side }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not upload treatment consent photo.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(
      data.uploadedSide === 'staff'
        ? 'Doctor/Staff consent copy photo uploaded'
        : 'Patient consent copy photo uploaded',
    );
  };

  const handleConfirmConsentPayout = async (visitId: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/consent/confirm-payout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not confirm dual consent payout.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(
      `Both consent photos verified · ₹${data.payoutReleasedInr} credited to clinician account`,
    );
  };

  const handleGenerateConsentQrToken = async (
    visitId: string,
    side?: 'patient' | 'staff',
  ): Promise<{ token: string; side: 'patient' | 'staff'; consentId: string; expiresAt: string }> => {
    if (!authToken) {
      throw new Error('Please sign in first.');
    }
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/consent/qr-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ side }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not generate consent QR code.');
    }
    if (data.visit) {
      setVisits((prev) => prev.map((v) => (v.id === data.visit.id ? data.visit : v)));
    }
    return {
      token: data.token,
      side: data.side,
      consentId: data.consentId,
      expiresAt: data.expiresAt,
    };
  };

  const handleExchangeConsentQr = async (
    visitId: string,
    qrToken: string,
    side?: 'patient' | 'staff',
  ): Promise<{ qrExchangeCode: string; exchangedWithSide: 'patient' | 'staff' }> => {
    if (!authToken) {
      throw new Error('Please sign in first.');
    }
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/consent/qr-exchange`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ qrToken, side }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not verify scanned consent QR code.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(
      `Treatment consent confirmed & exchanged via QR (${data.qrExchangeCode || 'Verified'})`,
    );
    return {
      qrExchangeCode: data.qrExchangeCode,
      exchangedWithSide: data.exchangedWithSide,
    };
  };

  const handleSubmitVisitFeedback = async (
    visitId: string,
    rating: number,
    comment?: string,
  ) => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ rating, comment }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not submit rating.');
    }
    if (data.visit) {
      setVisits((prev) => prev.map((v) => (v.id === data.visit.id ? data.visit : v)));
    }
    showToast(`Thank you for rating your visit ${rating}/5!`);
  };

  const handleReportVisitDelay = async (
    visitId: string,
    delayMinutes: number,
    delayReason: string,
  ) => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/delay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ delayMinutes, delayReason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not report delay alert.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(`Updated arrival time shared (+${delayMinutes} min) · Free backup option ready`);
  };

  const handleAssignBackup = async (visitId: string, backupStaffId?: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/backup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ backupStaffId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not assign backup clinician.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(
      data.backupStaff?.name
        ? `Backup assigned: ${data.backupStaff.name} dispatched at ₹0 extra charge`
        : 'Backup professional assigned cleanly',
    );
  };

  const handleCancelVisit = async (
    visitId: string,
    reasonCode: CancellationDetails['reasonCode'],
    reasonLabel?: string,
  ) => {
    if (!authToken) return;
    const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ reasonCode, reasonLabel }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not process cancellation & refund.');
    }
    await refreshAuthenticatedData(authToken);
    const refundAmt = data.refundTracking?.netRefundedInr;
    showToast(
      refundAmt !== undefined
        ? `Cancelled · Automatic refund ₹${refundAmt} credited (${data.refundTracking.refundId})`
        : 'Visit cancelled and escrow refund processed',
    );
  };

  const handleCreateSupportTicket = async (payload: {
    category: SupportTicketCategory;
    visitId?: string;
    subject: string;
    message: string;
    callbackRequested: boolean;
  }) => {
    if (!authToken) return;
    const res = await fetch('/api/support/tickets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not assign human support coordinator.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(`Assigned to human officer: ${data.ticket?.assignedHumanAgentName || 'Care Desk'}`);
  };

  const handleReplySupportTicket = async (ticketId: string, text: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/support/tickets/${encodeURIComponent(ticketId)}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not send message.');
    }
    await refreshAuthenticatedData(authToken);
  };

  const handleUpdateTicketStatus = async (ticketId: string, status: SupportTicketStatus) => {
    if (!authToken) return;
    const res = await fetch(`/api/support/tickets/${encodeURIComponent(ticketId)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await refreshAuthenticatedData(authToken);
      showToast(`Support ticket marked ${status.replace('_', ' ')}`);
    }
  };

  const handleUpdateConsents = async (prefs: Partial<Record<ConsentKey, boolean>>) => {
    if (!authToken) return;
    const res = await fetch('/api/consents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(prefs),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.user) {
      setCurrentUser(data.user);
      showToast('Consent preferences saved to audit log');
    }
  };

  const handleVerifyConductLanguage = async (payload: {
    preferredLanguage?: string;
    conductPledgeAck?: boolean;
    sampleText?: string;
  }): Promise<{ passed: boolean; error?: string; flaggedTerm?: string }> => {
    if (!authToken) {
      return { passed: false, error: 'Sign in required.' };
    }
    const res = await fetch('/api/conduct/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      await refreshAuthenticatedData(authToken);
      return {
        passed: false,
        error: data.error || 'Blocked by Conduct & Language Policy.',
        flaggedTerm: data.flaggedTerm,
      };
    }
    if (data.user) {
      setCurrentUser(data.user);
    }
    if (payload.conductPledgeAck) {
      showToast(`Conduct pledge verified · Language: ${data.preferredLanguage}`);
    }
    return { passed: true };
  };

  const handleAddFamilyProfile = async (payload: {
    name: string;
    relationship: FamilyRelationship;
    ageYears: number;
    bloodGroup?: string;
    chronicNotes?: string;
  }) => {
    if (!authToken) return;
    const res = await fetch('/api/family-profiles', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not add family profile.');
    }
    if (data.user) setCurrentUser(data.user);
    if (data.familyMember?.id) {
      setActiveFamilyProfileId(data.familyMember.id);
    }
    showToast(`Care profile added: ${payload.name} (under 1 Care Pass & Wallet)`);
    await refreshAuthenticatedData(authToken);
  };

  const handleRemoveFamilyProfile = async (memberId: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/family-profiles/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not remove family profile.');
    }
    if (data.user) setCurrentUser(data.user);
    setActiveFamilyProfileId((cur) => (cur === memberId ? 'all' : cur));
    showToast('Family care profile removed');
    await refreshAuthenticatedData(authToken);
  };

  const handleAddMedication = async (payload: {
    medicineName: string;
    dosage: string;
    frequency: MedicationFrequency;
    mealTiming: MedicationMealTiming;
    reminderTimes: string[];
    pushEnabled: boolean;
    prescribedBy?: string;
    instructions?: string;
    packagingPhotoUrl?: string;
    patientId?: string;
    familyMemberId?: string;
  }) => {
    if (!authToken) throw new Error('Please sign in to save a medication schedule.');
    const res = await fetch('/api/medications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not save medication schedule.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(`Medication added: ${payload.medicineName}`);
  };

  const handleUpdateMedication = async (
    medicationId: string,
    payload: {
      medicineName?: string;
      dosage?: string;
      frequency?: MedicationFrequency;
      mealTiming?: MedicationMealTiming;
      reminderTimes?: string[];
      pushEnabled?: boolean;
      prescribedBy?: string;
      instructions?: string;
    },
  ) => {
    if (!authToken) throw new Error('Please sign in to update this medication.');
    const res = await fetch(`/api/medications/${encodeURIComponent(medicationId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update medication schedule.');
    }
    await refreshAuthenticatedData(authToken);
    showToast('Medication schedule updated');
  };

  const handleDeleteMedication = async (medicationId: string) => {
    if (!authToken) throw new Error('Please sign in to remove this medication.');
    const res = await fetch(`/api/medications/${encodeURIComponent(medicationId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not remove medication schedule.');
    }
    await refreshAuthenticatedData(authToken);
    showToast('Medication removed from your schedule');
  };

  const handleUpdateMedicationPhoto = async (
    medicationId: string,
    packagingPhotoUrl: string | null,
  ) => {
    if (!authToken) throw new Error('Please sign in to update packaging photos.');
    const res = await fetch(`/api/medications/${encodeURIComponent(medicationId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ packagingPhotoUrl }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update medication packaging photo.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(
      packagingPhotoUrl
        ? 'Medication packaging photo saved to Health Vault'
        : 'Medication packaging photo removed',
    );
  };

  const handleToggleMedicationPush = async (medicationId: string, pushEnabled: boolean) => {
    if (!authToken) throw new Error('Please sign in to update reminder alerts.');
    const res = await fetch(`/api/medications/${encodeURIComponent(medicationId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ pushEnabled }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update dose reminder alert setting.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(
      pushEnabled ? 'Daily dose push notifications enabled' : 'Daily dose push notifications paused',
    );
  };

  const handleToggleMedicationActive = async (medicationId: string, active: boolean) => {
    if (!authToken) throw new Error('Please sign in to update this medication.');
    const res = await fetch(`/api/medications/${encodeURIComponent(medicationId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ active }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update medication status.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(active ? 'Medication course resumed' : 'Medication course paused');
  };

  const handleLogMedicationIntake = async (
    medicationId: string,
    status: MedicationIntakeStatus,
    scheduledTime?: string,
    note?: string,
  ) => {
    if (!authToken) throw new Error('Please sign in to log this dose.');
    const res = await fetch(`/api/medications/${encodeURIComponent(medicationId)}/intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status, scheduledTime, note }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not log medication intake.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(
      status === 'taken'
        ? 'Dose marked as taken — synced to Doctor Health Vault'
        : 'Dose marked as skipped — synced to Doctor Health Vault',
    );
  };

  const handleTriggerMedicationPush = async (medicationId: string) => {
    if (!authToken) throw new Error('Please sign in to send a test reminder.');
    const res = await fetch(`/api/medications/${encodeURIComponent(medicationId)}/test-push`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not send test dose reminder.');
    }
    if (data.notification) {
      setNotifications((prev) =>
        prev.some((n) => n.id === data.notification.id) ? prev : [data.notification, ...prev],
      );
      chimeForNotification(data.notification);
      showToast(data.notification.title);
    }
    await refreshAuthenticatedData(authToken);
  };

  const handleAddWellnessGoal = async (payload: {
    title: string;
    category: WellnessGoalCategory;
    unitLabel: string;
    targetValue: number;
    currentValue?: number;
    weekLabel?: string;
    familyMemberId?: string;
  }) => {
    if (!authToken) return;
    const res = await fetch('/api/wellness-goals', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not create wellness goal.');
    }
    await refreshAuthenticatedData(authToken);
    showToast(`Weekly milestone saved: ${payload.title}`);
  };

  const handleUpdateWellnessGoalProgress = async (
    goalId: string,
    payload: {
      incrementBy?: number;
      currentValue?: number;
      status?: WellnessGoalStatus;
      note?: string;
      resetWeek?: boolean;
    },
  ) => {
    if (!authToken) return;
    const res = await fetch(`/api/wellness-goals/${encodeURIComponent(goalId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not update wellness goal progress.');
    }
    await refreshAuthenticatedData(authToken);
    const updated = data.goal;
    if (payload.resetWeek) {
      showToast('Weekly milestone reset for this week');
    } else if (updated?.status === 'completed') {
      showToast(`Milestone completed: ${updated.title}`);
    } else {
      showToast('Wellness milestone updated');
    }
  };

  const handleDeleteWellnessGoal = async (goalId: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/wellness-goals/${encodeURIComponent(goalId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Could not remove wellness goal.');
    }
    await refreshAuthenticatedData(authToken);
    showToast('Wellness goal removed');
  };

  const handleMarkOneNotificationRead = async (id: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    }
  };

  const handleClearReadNotifications = async () => {
    if (!authToken) return;
    const res = await fetch('/api/notifications/read', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setNotifications((prev) => prev.filter((n) => !n.read));
      showToast('Cleared read alerts');
    }
  };

  const handleBroadcastLocation = async (
    staffId: string,
    coords: { lat: number; lng: number; etaMinutes: number; statusLabel: string },
  ) => {
    if (!authToken) return;
    try {
      const res = await fetch(`/api/staff/${encodeURIComponent(staffId)}/location`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(coords),
      });
      if (res.ok) {
        const data = await res.json();
        setStaffList((prev) =>
          prev.map((s) => (s.id === staffId ? { ...s, currentLocation: data.location } : s)),
        );
        showToast(`Location updated · ${coords.etaMinutes} min away`);
      } else {
        const errData = await res.json().catch(() => ({}));
        if (errData.error) showToast(errData.error);
      }
    } catch {
      showToast('Connection interrupted. Could not update location.');
    }
  };

  const handleSimulateLocation = useCallback(
    async (staffId: string, target: { lat: number; lng: number }) => {
      if (!authToken) return;
      try {
        const res = await fetch(`/api/staff/${encodeURIComponent(staffId)}/simulate-step`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ targetLat: target.lat, targetLng: target.lng }),
        });
        if (res.ok) {
          const data = await res.json();
          setStaffList((prev) =>
            prev.map((s) => (s.id === staffId ? { ...s, currentLocation: data.location } : s)),
          );
        }
      } catch {
        // Ignore transient network/abort errors during periodic live tracking step
      }
    },
    [authToken, setStaffList],
  );

  const handleCreateSponsorship = async (
    input: CreateSponsorshipInput,
  ): Promise<FamilyCareSponsorship | null> => {
    if (!authToken) {
      openAuthModal('patient');
      return null;
    }
    try {
      const res = await fetch('/api/family-sponsorships', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(input),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.sponsorship) {
        showToast(data.error || 'Could not activate parent sponsorship.');
        return null;
      }
      const created = data.sponsorship as FamilyCareSponsorship;
      setFamilySponsorships?.((prev) =>
        prev.some((item) => item.id === created.id) ? prev : [created, ...prev],
      );
      await refreshAuthenticatedData(authToken);
      showToast(
        `${created.packageTitle} live for ${created.parentName} · WhatsApp ETA link ready`,
      );
      return created;
    } catch {
      showToast('Network error activating parent sponsorship.');
      return null;
    }
  };

  return {
    handleRequestPushPermission,
    handleDisableBackgroundPush,
    handleTestLockScreenPush,
    handleActivateCarePass,
    handleTopUpWallet,
    handleToggleSubscriptionDemo,
    handleRunDailySettlement,
    handleToggleAutoDailySettlement,
    handleRotateSafetyPin,
    handleToggleWalletLock,
    handleLookupUserId,
    handleToggleFavoriteStaff,
    handleToggleFavoritePatient,
    handlePaymentSuccess,
    handleSendReminder,
    handleUpdateVisitStatus,
    handleVisitDispatchDecision,
    handleUpdateStaffDuty,
    handleUpdatePackageSession,
    handleSignTreatmentConsent,
    handleUploadConsentPhoto,
    handleConfirmConsentPayout,
    handleGenerateConsentQrToken,
    handleExchangeConsentQr,
    handleSubmitVisitFeedback,
    handleReportVisitDelay,
    handleAssignBackup,
    handleCancelVisit,
    handleCreateSupportTicket,
    handleReplySupportTicket,
    handleUpdateTicketStatus,
    handleUpdateConsents,
    handleVerifyConductLanguage,
    handleAddFamilyProfile,
    handleRemoveFamilyProfile,
    handleAddMedication,
    handleUpdateMedication,
    handleDeleteMedication,
    handleUpdateMedicationPhoto,
    handleToggleMedicationPush,
    handleToggleMedicationActive,
    handleLogMedicationIntake,
    handleTriggerMedicationPush,
    handleAddWellnessGoal,
    handleUpdateWellnessGoalProgress,
    handleDeleteWellnessGoal,
    handleMarkOneNotificationRead,
    handleClearReadNotifications,
    handleBroadcastLocation,
    handleSimulateLocation,
    handleCreateSponsorship,
    handleToggleFollowAccount,
    handleSaveConsultationSummary: async (
      visitId: string,
      payload: SaveConsultationSummaryInput,
    ) => {
      if (!authToken) throw new Error('Sign in required.');
      const res = await fetch(
        `/api/visits/${encodeURIComponent(visitId)}/consultation-summary`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not save clinical consultation summary.');
      }
      await refreshAuthenticatedData(authToken);
      showToast('Clinical consultation summary saved & shared with patient');
    },
    handleSavePreVisitVitals: async (visitId: string, payload: SavePreVisitVitalsInput) => {
      if (!authToken) throw new Error('Sign in required.');
      const res = await fetch(
        `/api/visits/${encodeURIComponent(visitId)}/pre-visit-vitals`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not share pre-visit vitals.');
      }
      if (data.visit) {
        setVisits((prev) => prev.map((v) => (v.id === data.visit.id ? data.visit : v)));
      }
      await refreshAuthenticatedData(authToken);
      showToast('Pre-visit vitals & Rx shared with your arriving clinician');
    },
  };
}
