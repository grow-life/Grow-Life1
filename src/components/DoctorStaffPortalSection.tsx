import React, { useEffect, useMemo, useState } from 'react';
import {
  Ambulance,
  ArrowRight,
  CalendarPlus,
  Camera,
  FileCheck2,
  Navigation,
  Pill,
  QrCode,
  ShieldCheck,
  Siren,
  Stethoscope,
  TrendingUp,
} from 'lucide-react';
import { VisitInfoAndCallModal } from './VisitInfoAndCallModal.tsx';
import { MedicationTrackerPanel } from './MedicationTrackerPanel.tsx';
import { AdminDailySettlementPanel } from './AdminDailySettlementPanel.tsx';
import { AmbulanceFleetMapSection } from './AmbulanceFleetMapSection.tsx';
import {
  AmbulanceEmergencyAlertBanner,
  type IncomingEmergencyDispatchItem,
} from './AmbulanceEmergencyAlertBanner.tsx';
import { playAmbulanceSirenBurst } from '../utils/alertSoundEngine.ts';
import { MotionSection } from './MotionCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { PatientGpsNavigationPanel } from './PatientGpsNavigationPanel.tsx';
import { type SaveConsultationSummaryInput } from './ClinicalConsultationSummaryCard.tsx';
import { DoctorPortalAuthView } from './doctor-portal/DoctorPortalAuthView.tsx';
import { DoctorVisitsQueueTab } from './doctor-portal/DoctorVisitsQueueTab.tsx';
import { DoctorPersonalCareTab } from './doctor-portal/DoctorPersonalCareTab.tsx';
import { DoctorAnalyticsAndDocsTab } from './doctor-portal/DoctorAnalyticsAndDocsTab.tsx';
import { InstagramCareHomeHeader } from './InstagramCareHomeHeader.tsx';
import type {
  CancellationDetails,
  ClinicianDutySlot,
  ClinicianDutyStatus,
  DailySettlementBatch,
  MedicationFrequency,
  MedicationIntakeLog,
  MedicationIntakeStatus,
  MedicationMealTiming,
  MedicationPlan,
  NursingCareDuration,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  UserIdLookupResult,
  UserProfile,
  VisitRecord,
  WellnessGoal,
} from '../types/grow-life.ts';

export interface DoctorStaffPortalSectionProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  mapsApiKey: string;
  quotaExceeded: boolean;
  wsConnected?: boolean;
  services: ServiceOffering[];
  staffList: StaffMember[];
  visits: VisitRecord[];
  focusedVisitRequest?: {
    visitId?: string | null;
    subTab?: 'monitor' | 'navigation' | 'fleet' | 'credentials' | 'medications';
    nonce: number;
  } | null;
  medications?: MedicationPlan[];
  medicationLogs?: MedicationIntakeLog[];
  wellnessGoals?: WellnessGoal[];
  reviewReelsCount?: number;
  onOpenVideoConsult?: (staffId?: string) => void;
  onOpenReviewReels?: () => void;
  onOpenWellnessGoals?: () => void;
  onQuickIncrementGoal?: (goalId: string) => Promise<void>;
  pushPermission?: NotificationPermission | 'unsupported';
  bgPushSupported?: boolean;
  bgPushDeviceCount?: number;
  offlineUpdatedAt?: string | null;
  onRequestPushPermission?: () => Promise<void>;
  onAddMedication?: (payload: {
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
  }) => Promise<void>;
  onUpdateMedication?: (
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
  ) => Promise<void>;
  onDeleteMedication?: (medicationId: string) => Promise<void>;
  onUpdateMedicationPhoto?: (medicationId: string, packagingPhotoUrl: string | null) => Promise<void>;
  onToggleMedicationPush?: (medicationId: string, pushEnabled: boolean) => Promise<void>;
  onToggleMedicationActive?: (medicationId: string, active: boolean) => Promise<void>;
  onLogMedicationIntake?: (
    medicationId: string,
    status: MedicationIntakeStatus,
    scheduledTime?: string,
    note?: string,
  ) => Promise<void>;
  onTriggerMedicationPush?: (medicationId: string) => Promise<void>;
  dailySettlementBatch?: DailySettlementBatch | null;
  onRunDailySettlement?: () => Promise<void>;
  onToggleAutoDailySettlement?: () => Promise<void>;
  onRefreshStaff: () => Promise<void>;
  onVisitDispatchDecision: (
    visitId: string,
    action: 'accept' | 'reject',
    reason?: string,
  ) => Promise<void>;
  onUpdateVisitStatus: (visitId: string, status: VisitRecord['status']) => Promise<void>;
  onUpdateDuty?: (
    staffId: string,
    payload: {
      dutyStatus: ClinicianDutyStatus;
      dutyNote?: string;
      availableSlots?: ClinicianDutySlot[];
    },
  ) => Promise<void>;
  onUpdatePackageSession?: (
    visitId: string,
    sessionNumber: number,
    payload: {
      status?: 'completed' | 'pending';
      clinicianNotes?: string;
      patientAcknowledge?: boolean;
    },
  ) => Promise<void>;
  onSaveConsultationSummary?: (
    visitId: string,
    payload: SaveConsultationSummaryInput,
  ) => Promise<void>;
  onBroadcastLocation: (
    staffId: string,
    coords: { lat: number; lng: number; etaMinutes: number; statusLabel: string },
  ) => Promise<void>;
  onTrackPersonalService: (staffId: string) => void;
  onBookSelfService: (
    serviceId: ServiceCategoryId,
    staffId?: string,
    nursingPlan?: NursingCareDuration,
  ) => void;
  onCancelPersonalVisit?: (
    visitId: string,
    reasonCode: CancellationDetails['reasonCode'],
    reasonLabel?: string,
  ) => Promise<void>;
  onOpenVisitChat?: (opts: { staffId: string; patientId?: string; visitId?: string }) => void;
  onSignConsent: (visitId: string, side?: 'patient' | 'staff') => Promise<void>;
  onUploadConsentPhoto: (
    visitId: string,
    photoDataUrl: string,
    side?: 'patient' | 'staff',
  ) => Promise<void>;
  onConfirmConsentPayout: (visitId: string) => Promise<void>;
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
  favoritePatientIds?: string[];
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onToggleFavoritePatient?: (patientId: string) => Promise<void> | void;
  onLookupUserId?: (userId: string) => Promise<UserIdLookupResult | null>;
  onAuthenticated: (token: string, user: UserProfile) => Promise<void> | void;
  onOpenIdQr: () => void;
  onOpenDpCapture: () => void;
  onBackToPatientHome?: () => void;
  onOpenAdminConsole?: () => void;
}

export const DoctorStaffPortalSection: React.FC<DoctorStaffPortalSectionProps> = ({
  currentUser,
  authToken,
  mapsApiKey,
  quotaExceeded,
  wsConnected = false,
  services,
  staffList,
  visits,
  focusedVisitRequest,
  medications = [],
  medicationLogs = [],
  wellnessGoals = [],
  reviewReelsCount = 0,
  onOpenVideoConsult,
  onOpenReviewReels,
  onOpenWellnessGoals,
  onQuickIncrementGoal,
  pushPermission = 'unsupported',
  bgPushSupported = false,
  bgPushDeviceCount = 0,
  offlineUpdatedAt = null,
  onRequestPushPermission,
  onAddMedication,
  onUpdateMedication,
  onDeleteMedication,
  onUpdateMedicationPhoto,
  onToggleMedicationPush,
  onToggleMedicationActive,
  onLogMedicationIntake,
  onTriggerMedicationPush,
  dailySettlementBatch,
  onRunDailySettlement,
  onToggleAutoDailySettlement,
  onRefreshStaff,
  onVisitDispatchDecision,
  onUpdateVisitStatus,
  onUpdateDuty,
  onUpdatePackageSession,
  onSaveConsultationSummary,
  onBroadcastLocation,
  onTrackPersonalService,
  onBookSelfService,
  onCancelPersonalVisit,
  onOpenVisitChat,
  onSignConsent,
  onUploadConsentPhoto,
  onConfirmConsentPayout,
  onGenerateConsentQrToken,
  onExchangeConsentQr,
  favoriteStaffIds = [],
  favoritePatientIds = [],
  onToggleFavoriteStaff,
  onToggleFavoritePatient,
  onLookupUserId,
  onAuthenticated,
  onOpenIdQr,
  onOpenDpCapture,
  onBackToPatientHome,
  onOpenAdminConsole,
}) => {
  const { t } = useLanguage();
  const [activeSubTab, setActiveSubTab] = useState<
    'monitor' | 'book-self' | 'medications' | 'navigation' | 'fleet' | 'credentials'
  >('monitor');
  const [visitFilter, setVisitFilter] = useState<'all' | 'pending' | 'active' | 'completed'>('all');
  const [visitSearch, setVisitSearch] = useState('');
  const [selectedNavVisitId, setSelectedNavVisitId] = useState<string | undefined>(undefined);
  const [expandedVisitId, setExpandedVisitId] = useState<string | null>(null);
  const [callPatientVisit, setCallPatientVisit] = useState<VisitRecord | null>(null);
  const [dispatchBusyId, setDispatchBusyId] = useState<string | null>(null);
  const [rejectReasonVisitId, setRejectReasonVisitId] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!focusedVisitRequest) return;
    setActiveSubTab(focusedVisitRequest.subTab || 'monitor');
    setVisitFilter('all');
    setVisitSearch('');
    if (focusedVisitRequest.visitId) {
      setExpandedVisitId(focusedVisitRequest.visitId);
      setSelectedNavVisitId(focusedVisitRequest.visitId);
    }
  }, [focusedVisitRequest]);

  const isAdmin = currentUser?.role === 'admin';
  const isStaff = currentUser?.role === 'staff';
  const isClinicianSignedIn = Boolean(currentUser && (isStaff || isAdmin));

  const ownStaffProfile = useMemo(
    () => (currentUser?.staffId ? staffList.find((s) => s.id === currentUser.staffId) : undefined),
    [currentUser?.staffId, staffList],
  );

  // Clinician-only patient visits (strictly excludes visits the clinician booked for themselves)
  const clinicianVisits = useMemo(() => {
    if (!currentUser) return [];
    if (isAdmin) return visits;
    if (isStaff) {
      return visits.filter((v) => v.staffId === currentUser.staffId && v.patientId !== currentUser.id);
    }
    return [];
  }, [currentUser, isAdmin, isStaff, visits]);

  // Self-booked personal care visits (strictly separate from assigned patient visits)
  const personalBookedVisits = useMemo(() => {
    if (!currentUser) return [];
    return visits.filter((v) => v.patientId === currentUser.id);
  }, [currentUser, visits]);

  const activePersonalVisits = useMemo(
    () => personalBookedVisits.filter((v) => v.status !== 'completed' && v.status !== 'cancelled'),
    [personalBookedVisits],
  );

  const activePatientNavVisits = useMemo(
    () => clinicianVisits.filter((v) => v.status !== 'completed' && v.status !== 'cancelled'),
    [clinicianVisits],
  );

  const pendingDecisionCount = useMemo(
    () =>
      clinicianVisits.filter(
        (v) =>
          v.status !== 'completed' &&
          v.status !== 'cancelled' &&
          v.dispatchDecision !== 'accepted',
      ).length,
    [clinicianVisits],
  );

  const completedVisitsCount = useMemo(
    () => clinicianVisits.filter((v) => v.status === 'completed').length,
    [clinicianVisits],
  );

  const incomingAmbulanceDispatchCalls = useMemo<IncomingEmergencyDispatchItem[]>(() => {
    if (!isClinicianSignedIn || ownStaffProfile?.discipline !== 'ambulance') return [];
    return clinicianVisits
      .filter(
        (v) =>
          v.serviceId === 'ambulance-service' &&
          v.status !== 'completed' &&
          v.status !== 'cancelled' &&
          v.dispatchDecision !== 'accepted',
      )
      .map((v) => {
        const matchedUnit = staffList.find((s) => s.id === v.staffId);
        const vehicleNumber =
          matchedUnit?.documents?.find((d) => d.vehicleNumber)?.vehicleNumber ||
          matchedUnit?.registrationNumber;
        return {
          id: v.id,
          staffId: v.staffId,
          patientName: v.familyMemberName
            ? `${v.familyMemberName} (c/o ${v.patientName})`
            : v.patientName,
          serviceName: v.serviceName,
          address: v.address,
          symptomsSummary: v.symptomsNote,
          amountPaidInr: v.amountPaidInr,
          etaMinutes: v.routeMetrics?.etaMinutes,
          distanceKm: v.routeMetrics?.distanceKm,
          vehicleNumber,
          canRespond: Boolean(isStaff && v.staffId === currentUser?.staffId),
        };
      });
  }, [
    clinicianVisits,
    currentUser?.staffId,
    isClinicianSignedIn,
    isStaff,
    ownStaffProfile?.discipline,
    staffList,
  ]);

  const triggerDispatchDecision = async (
    visitId: string,
    action: 'accept' | 'reject',
    reason?: string,
  ) => {
    setDispatchBusyId(visitId);
    setFeedback(null);
    try {
      await onVisitDispatchDecision(visitId, action, reason);
      if (action === 'reject') {
        setRejectReasonVisitId(null);
        setRejectReasonText('');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Dispatch decision failed.');
    } finally {
      setDispatchBusyId(null);
    }
  };

  if (!isClinicianSignedIn) {
    return (
      <DoctorPortalAuthView
        currentUser={currentUser}
        staffList={staffList}
        onAuthenticated={onAuthenticated}
        onBackToPatientHome={onBackToPatientHome}
      />
    );
  }

  return (
    <div className="space-y-6">
      {(isAdmin || (currentUser?.role === 'staff' && (currentUser.adminPermissions?.length || 0) > 0)) &&
        onOpenAdminConsole && (
          <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/40 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold text-emerald-950 dark:text-emerald-100">
                {isAdmin
                  ? 'Admin All-Access Active · Manage all users, wallets, visits, staff access, support tickets, moderation & APK readiness in Master Admin Console.'
                  : `Limited Admin Access Enabled · ${currentUser?.adminPermissions?.length || 0} assigned console section(s) ready for you.`}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAdminConsole}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[38px]"
            >
              {isAdmin ? 'Open Admin Control Center' : 'Open Staff Ops Console'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {ownStaffProfile?.discipline === 'ambulance' &&
        activeSubTab !== 'fleet' &&
        incomingAmbulanceDispatchCalls.length > 0 && (
          <AmbulanceEmergencyAlertBanner
            calls={incomingAmbulanceDispatchCalls}
            busyKey={dispatchBusyId}
            inspectButtonLabel="Open Live Fleet Map"
            onShowToast={(msg) => setFeedback(msg)}
            onInspectCall={(alertCall) => {
              setSelectedNavVisitId(alertCall.id);
              setExpandedVisitId(alertCall.id);
              setActiveSubTab('fleet');
            }}
            onAcceptDispatch={async (alertCall) => {
              await triggerDispatchDecision(alertCall.id, 'accept');
            }}
            onDeclineDispatch={async (alertCall) => {
              await triggerDispatchDecision(
                alertCall.id,
                'reject',
                'Unit assisting another critical call; auto-shift to nearest standby unit.',
              );
            }}
          />
        )}

      {ownStaffProfile?.discipline === 'ambulance' &&
        ownStaffProfile.verificationStatus !== 'verified' && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50/85 dark:bg-amber-950/40 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <Ambulance className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span className="font-semibold text-amber-950 dark:text-amber-100">
                Ambulance Verification {ownStaffProfile.verificationStatus === 'rejected' ? 'Rejected' : 'Pending'} · Upload RC Permit, Motor Insurance &amp; Fitness, Driver Commercial DL/EMT, and Oxygen Checklist to unlock live dispatch.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubTab('credentials')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[38px]"
            >
              Verify Ambulance Docs
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {isAdmin &&
        dailySettlementBatch &&
        onRunDailySettlement &&
        onToggleAutoDailySettlement && (
          <AdminDailySettlementPanel
            batch={dailySettlementBatch}
            onRunDailySettlement={onRunDailySettlement}
            onToggleAutoBatch={onToggleAutoDailySettlement}
          />
        )}

      <MotionSection
        delayIndex={0}
        className="relative overflow-hidden rounded-3xl border border-[#DCE5DF] bg-gradient-to-br from-white via-emerald-50/45 to-sky-50/55 p-5 sm:p-6 shadow-sm dark:border-slate-700/80 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/35"
      >
        <div
          aria-hidden="true"
          className="h-1 w-full rounded-full bg-gradient-to-r from-emerald-500 via-sky-500 to-amber-400 opacity-85 mb-4"
        />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-14 w-14 rounded-2xl overflow-hidden border-2 border-emerald-400/70 bg-emerald-100 shrink-0 flex items-center justify-center shadow-xs dark:border-emerald-500/50 dark:bg-emerald-950">
              {ownStaffProfile?.avatarUrl || currentUser?.avatarUrl ? (
                <img
                  src={ownStaffProfile?.avatarUrl || currentUser?.avatarUrl || ''}
                  alt={ownStaffProfile?.name || currentUser?.name || 'Clinician'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  {(ownStaffProfile?.name || currentUser?.name || 'DR').slice(0, 2)}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-emerald-700 dark:text-emerald-400 font-bold">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{isAdmin ? t.headerStatus.roleAdmin : t.portal.kicker}</span>
                {(ownStaffProfile?.growLifeUserId || currentUser?.growLifeUserId) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      ID: {ownStaffProfile?.growLifeUserId || currentUser?.growLifeUserId}
                    </span>
                  </>
                )}
              </div>
              <h1 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white truncate">
                {ownStaffProfile?.name || currentUser?.name}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {ownStaffProfile
                  ? `${ownStaffProfile.qualificationBadge || ownStaffProfile.roleTitle} · Reg ${ownStaffProfile.registrationNumber} · ★ ${ownStaffProfile.rating.toFixed(2)}`
                  : 'Verified Care Operations'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {ownStaffProfile?.discipline === 'ambulance' &&
              (activeSubTab === 'fleet' || incomingAmbulanceDispatchCalls.length === 0) && (
                <button
                  type="button"
                  onClick={() => {
                    playAmbulanceSirenBurst({ force: true, loud: true });
                    setFeedback('Emergency ambulance siren alert sound tested.');
                  }}
                  className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-600/60 dark:bg-amber-950/50 dark:text-amber-200 min-h-[40px]"
                >
                  <Siren className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  Test Siren
                </button>
              )}
            <button
              type="button"
              onClick={onOpenIdQr}
              className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-950/50 dark:text-sky-200 min-h-[40px]"
            >
              <QrCode className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {t.actions.myIdQr}
            </button>
            <button
              type="button"
              onClick={onOpenDpCapture}
              className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50 min-h-[40px]"
            >
              <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t.overview.updateLiveDp}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setActiveSubTab('monitor')}
            className="grow-life-card-lift rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/85 to-white p-3.5 text-left hover:border-emerald-400 transition-all dark:border-emerald-500/35 dark:from-emerald-950/40 dark:to-slate-900"
          >
            <span className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
              Own Patient Visits
            </span>
            <span className="mt-1 block font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {clinicianVisits.length} Total
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {pendingDecisionCount} pending · {activePatientNavVisits.length} active
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('book-self')}
            className="grow-life-card-lift rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50/85 to-white p-3.5 text-left hover:border-sky-400 transition-all dark:border-sky-500/35 dark:from-sky-950/40 dark:to-slate-900"
          >
            <span className="block text-[11px] font-bold text-sky-700 dark:text-sky-400">
              Booked for Myself
            </span>
            <span className="mt-1 block font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {personalBookedVisits.length} Visit{personalBookedVisits.length === 1 ? '' : 's'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {activePersonalVisits.length > 0
                ? `${activePersonalVisits[0].staffName} en route`
                : 'Book care for yourself →'}
            </span>
          </button>

          <div className="grow-life-card-lift rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/85 to-white p-3.5 dark:border-amber-500/35 dark:from-amber-950/35 dark:to-slate-900">
            <span className="block text-[11px] font-bold text-amber-700 dark:text-amber-400">
              Wallet &amp; Settled Payouts
            </span>
            <span className="mt-1 block font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              ₹{ownStaffProfile?.walletBalanceInr ?? currentUser?.walletBalanceInr ?? 0}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              ₹{ownStaffProfile?.settledPayoutsInr ?? 0} settled · 0% comm.
            </span>
          </div>

          <div className="grow-life-card-lift rounded-2xl border border-rose-200/90 bg-gradient-to-br from-rose-50/85 to-white p-3.5 dark:border-rose-500/35 dark:from-rose-950/35 dark:to-slate-900">
            <span className="block text-[11px] font-bold text-rose-700 dark:text-rose-400">
              Completed &amp; Flow Share
            </span>
            <span className="mt-1 block font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {completedVisitsCount + (ownStaffProfile?.completedVisits ?? 0)} Visits
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {ownStaffProfile?.patientFlowSharePct ?? 18}% flow · {ownStaffProfile?.patientFlowTier || 'Priority Flow'}
            </span>
          </div>
        </div>
      </MotionSection>

      <nav
        aria-label="Doctor and staff workspace tabs"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar rounded-2xl border border-[#DCE5DF] bg-white p-1.5 shadow-xs dark:border-slate-700/80 dark:bg-slate-900"
      >
        <button
          type="button"
          aria-pressed={activeSubTab === 'monitor'}
          onClick={() => setActiveSubTab('monitor')}
          className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-all ${
            activeSubTab === 'monitor'
              ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Stethoscope className="w-3.5 h-3.5" />
          {t.portal.ownMonitorTitle} ({clinicianVisits.length}
          {pendingDecisionCount > 0 ? ` · ${pendingDecisionCount}` : ''})
        </button>

        <button
          type="button"
          aria-pressed={activeSubTab === 'book-self'}
          onClick={() => setActiveSubTab('book-self')}
          className={`grow-life-press grow-life-backlit-sky inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-all ${
            activeSubTab === 'book-self'
              ? 'bg-gradient-to-r from-sky-600 to-cyan-500 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <CalendarPlus className="w-3.5 h-3.5" />
          {t.portal.bookSelfTitle} ({personalBookedVisits.length})
        </button>

        <button
          type="button"
          data-testid="staff-portal-meds-tab"
          aria-pressed={activeSubTab === 'medications'}
          onClick={() => setActiveSubTab('medications')}
          className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-all ${
            activeSubTab === 'medications'
              ? 'bg-[#0F766E] text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Pill className="w-3.5 h-3.5" />
          Medications ({medications.length})
        </button>

        <button
          type="button"
          aria-pressed={activeSubTab === 'navigation'}
          onClick={() => setActiveSubTab('navigation')}
          className={`grow-life-press grow-life-backlit-amber inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-all ${
            activeSubTab === 'navigation'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Navigation className="w-3.5 h-3.5" />
          Patient GPS &amp; Live Traffic ({activePatientNavVisits.length})
        </button>

        {(isAdmin || ownStaffProfile?.discipline === 'ambulance') && (
          <button
            type="button"
            aria-pressed={activeSubTab === 'fleet'}
            onClick={() => setActiveSubTab('fleet')}
            className={`grow-life-press grow-life-backlit-rose inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-all ${
              activeSubTab === 'fleet'
                ? 'bg-gradient-to-r from-rose-600 to-red-500 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Ambulance className="w-3.5 h-3.5" />
            Live Fleet Map
          </button>
        )}

        <button
          type="button"
          aria-pressed={activeSubTab === 'credentials'}
          onClick={() => setActiveSubTab('credentials')}
          className={`grow-life-press grow-life-backlit-indigo inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] transition-all ${
            activeSubTab === 'credentials'
              ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          Ratings, Flow &amp; Credentials ({staffList.length})
        </button>
      </nav>

      {feedback && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {activeSubTab === 'monitor' && (
        <div className="space-y-6">
          <InstagramCareHomeHeader
            compactHome
            currentUser={currentUser}
            staffList={staffList}
            medications={medications}
            medicationLogs={medicationLogs}
            wellnessGoals={wellnessGoals}
            reviewReelsCount={reviewReelsCount}
            onBookService={(serviceId) => onBookSelfService(serviceId)}
            onOpenVideoConsult={(staffId) =>
              onOpenVideoConsult ? onOpenVideoConsult(staffId) : onBookSelfService('doctor-visit', staffId)
            }
            onOpenReviewReels={() => {
              if (onOpenReviewReels) onOpenReviewReels();
            }}
            onOpenWellnessGoals={onOpenWellnessGoals}
            onOpenMedications={() => setActiveSubTab('medications')}
            onQuickIncrementGoal={onQuickIncrementGoal}
          />
          <DoctorVisitsQueueTab
            currentUser={currentUser}
            staffList={staffList}
            ownStaffProfile={ownStaffProfile}
            isAdmin={isAdmin}
            isStaff={isStaff}
            clinicianVisits={clinicianVisits}
            activePatientNavVisitsCount={activePatientNavVisits.length}
            pendingDecisionCount={pendingDecisionCount}
            completedVisitsCount={completedVisitsCount}
            medicationsCount={medications.length}
            personalBookedVisitsCount={personalBookedVisits.length}
            visitFilter={visitFilter}
            setVisitFilter={setVisitFilter}
            visitSearch={visitSearch}
            setVisitSearch={setVisitSearch}
            expandedVisitId={expandedVisitId}
            setExpandedVisitId={setExpandedVisitId}
            dispatchBusyId={dispatchBusyId}
            onTriggerDispatchDecision={triggerDispatchDecision}
            rejectReasonVisitId={rejectReasonVisitId}
            setRejectReasonVisitId={setRejectReasonVisitId}
            rejectReasonText={rejectReasonText}
            setRejectReasonText={setRejectReasonText}
            onNavigateTab={setActiveSubTab}
            onSelectNavVisitId={setSelectedNavVisitId}
            onCallPatient={(v) => setCallPatientVisit(v)}
            onUpdateVisitStatus={onUpdateVisitStatus}
            onUpdateDuty={onUpdateDuty}
            onUpdatePackageSession={onUpdatePackageSession}
            onSaveConsultationSummary={onSaveConsultationSummary}
            onOpenVisitChat={onOpenVisitChat}
            onSignConsent={onSignConsent}
            onUploadConsentPhoto={onUploadConsentPhoto}
            onConfirmConsentPayout={onConfirmConsentPayout}
            onGenerateConsentQrToken={onGenerateConsentQrToken}
            onExchangeConsentQr={onExchangeConsentQr}
            onBookSelfService={onBookSelfService}
            favoriteStaffIds={favoriteStaffIds}
            favoritePatientIds={favoritePatientIds}
            onToggleFavoriteStaff={onToggleFavoriteStaff}
            onToggleFavoritePatient={onToggleFavoritePatient}
            onLookupUserId={onLookupUserId}
            onFeedback={setFeedback}
          />
        </div>
      )}

      {activeSubTab === 'book-self' && (
        <DoctorPersonalCareTab
          currentUser={currentUser}
          services={services}
          staffList={staffList}
          visits={visits}
          personalBookedVisits={personalBookedVisits}
          favoriteStaffIds={favoriteStaffIds}
          onBookSelfService={onBookSelfService}
          onTrackPersonalService={onTrackPersonalService}
          onCancelPersonalVisit={onCancelPersonalVisit}
          onOpenVisitChat={onOpenVisitChat}
        />
      )}

      {activeSubTab === 'medications' && currentUser && (
        <div data-testid="staff-portal-medications-panel">
          <MedicationTrackerPanel
            currentUser={currentUser}
            medications={medications}
            medicationLogs={medicationLogs}
            pushPermission={pushPermission}
            bgPushSupported={bgPushSupported}
            bgPushDeviceCount={bgPushDeviceCount}
            offlineUpdatedAt={offlineUpdatedAt}
            patientChoices={Array.from(
              new Map(
                [
                  [currentUser!.id, { id: currentUser!.id, name: currentUser!.name }],
                  ...clinicianVisits.map((v) => [
                    v.patientId,
                    { id: v.patientId, name: v.patientName },
                  ] as const),
                ],
              ).values(),
            )}
            onRequestPushPermission={onRequestPushPermission || (async () => {})}
            onAddMedication={
              onAddMedication ||
              (async () => {
                throw new Error('Medication prescribing is unavailable right now.');
              })
            }
            onUpdateMedication={onUpdateMedication}
            onDeleteMedication={onDeleteMedication}
            onUpdateMedicationPhoto={
              onUpdateMedicationPhoto ||
              (async () => {
                throw new Error('Packaging photo upload is unavailable right now.');
              })
            }
            onTogglePush={
              onToggleMedicationPush ||
              (async () => {
                throw new Error('Alert toggle is unavailable right now.');
              })
            }
            onToggleActive={
              onToggleMedicationActive ||
              (async () => {
                throw new Error('Course status update is unavailable right now.');
              })
            }
            onLogIntake={
              onLogMedicationIntake ||
              (async () => {
                throw new Error('Dose logging is unavailable right now.');
              })
            }
            onTriggerTestPush={
              onTriggerMedicationPush ||
              (async () => {
                throw new Error('Test reminder alert is unavailable right now.');
              })
            }
          />
        </div>
      )}

      {activeSubTab === 'navigation' && (
        <PatientGpsNavigationPanel
          mapsApiKey={mapsApiKey}
          quotaExceeded={quotaExceeded}
          authToken={authToken}
          staffMember={ownStaffProfile || staffList[0] || null}
          staffList={staffList}
          assignedVisits={clinicianVisits}
          selectedVisitId={selectedNavVisitId}
          onSelectVisitId={setSelectedNavVisitId}
          onBroadcastLocation={onBroadcastLocation}
          onMarkArrived={async (visitId) => {
            await onUpdateVisitStatus(visitId, 'in_progress');
          }}
        />
      )}

      {activeSubTab === 'fleet' && (isAdmin || ownStaffProfile?.discipline === 'ambulance') && (
        isAdmin || ownStaffProfile?.verificationStatus === 'verified' ? (
          <AmbulanceFleetMapSection
            currentUser={currentUser}
            authToken={authToken}
            mapsApiKey={mapsApiKey}
            quotaExceeded={quotaExceeded}
            wsConnected={wsConnected}
            staffList={staffList}
            visits={visits}
            onVisitDispatchDecision={onVisitDispatchDecision}
            onUpdateVisitStatus={onUpdateVisitStatus}
            onBroadcastLocation={onBroadcastLocation}
            onOpenCredentials={() => setActiveSubTab('credentials')}
            onRefreshParent={onRefreshStaff}
            onShowToast={(msg) => setFeedback(msg)}
          />
        ) : (
          <MotionSection
            delayIndex={1}
            className="rounded-3xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4"
          >
            <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center">
              <FileCheck2 className="w-6 h-6 text-amber-700 dark:text-amber-300" />
            </div>
            <div className="space-y-1.5 max-w-lg mx-auto">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Ambulance Document Verification Required for Live Fleet Map
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Your ambulance unit ({ownStaffProfile?.registrationNumber || 'Applicant'}) currently has KYC status{' '}
                <span className="font-semibold uppercase">{ownStaffProfile?.verificationStatus || 'pending'}</span>. Complete RTO Permit, Insurance &amp; Fitness, Commercial Driver/EMT License, and Oxygen Checklist verification to unlock live emergency dispatch map access.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubTab('credentials')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white min-h-[42px] whitespace-nowrap"
            >
              <FileCheck2 className="w-4 h-4" />
              Complete Ambulance Verification
            </button>
          </MotionSection>
        )
      )}

      {activeSubTab === 'credentials' && (
        <DoctorAnalyticsAndDocsTab
          currentUser={currentUser}
          authToken={authToken}
          staffList={staffList}
          ownStaffProfile={ownStaffProfile}
          isAdmin={isAdmin}
          onRefreshStaff={onRefreshStaff}
          onFeedback={setFeedback}
        />
      )}

      <VisitInfoAndCallModal
        open={Boolean(callPatientVisit)}
        mode="voice_call"
        visit={callPatientVisit}
        staff={
          callPatientVisit
            ? staffList.find((s) => s.id === callPatientVisit.staffId) || null
            : null
        }
        currentUser={currentUser}
        onClose={() => setCallPatientVisit(null)}
        onSwitchMode={() => {}}
        onOpenChat={
          onOpenVisitChat
            ? (staffId, visitId, patientId) =>
                onOpenVisitChat({
                  staffId,
                  visitId,
                  patientId: patientId || callPatientVisit?.patientId || '',
                })
            : undefined
        }
      />
    </div>
  );
};
