import React, { Suspense, useState } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry.ts';
import { motion } from 'motion/react';
import {
  ArrowRightLeft,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Headphones,
  Heart,
  Info,
  MapPin,
  MessageSquare,
  PhoneCall,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  CancellationDetails,
  FamilyRelationship,
  NursingCareDuration,
  ServiceCategoryId,
  UserProfile,
  VisitRecord,
} from '../../types/grow-life.ts';
import { CareEmptyState } from '../CareEmptyState.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import {
  ClinicalConsultationSummaryCard,
  resolveVisitConsultationSummary,
  type SaveConsultationSummaryInput,
} from '../ClinicalConsultationSummaryCard.tsx';
import { FAMILY_RELATIONSHIP_LABELS, FamilyProfilesBar } from '../FamilyProfilesBar.tsx';
import {
  AnimatedStatusLabel,
  DoorstepVisitStatusBadge,
  ENTRANCE_EASE,
  LivePulseIndicator,
  MotionSection,
} from '../MotionCard.tsx';
import { OfflineSavedNote } from '../OfflineSavedNote.tsx';
import { PostVisitFeedback } from '../PostVisitFeedback.tsx';
import { PreVisitVitalsCard } from '../PreVisitVitalsCard.tsx';
import { ConsentCardSkeleton, VisitListSkeleton } from '../SkeletonLoaders.tsx';
import { TherapyPackageTrackerCard } from '../TherapyPackageTrackerCard.tsx';
import {
  CANCELLATION_FEE_PERCENT,
  countPriorPatientCasualCancellations,
  FREE_CANCELLATION_ALLOWANCE,
  getCancellationOutcomePreview,
  PATIENT_CANCELLATION_REASON_OPTIONS,
} from '../../utils/cancellationReasons.ts';
import { AppointmentProgressStepper } from './AppointmentProgressStepper.tsx';

const TreatmentConsentCard = lazyWithRetry(() =>
  import('../TreatmentConsentCard.tsx').then((m) => ({
    default: m.TreatmentConsentCard,
  })),
);

interface OverviewVisitsWorkspaceProps {
  currentUser: UserProfile | null;
  upcomingVisits: VisitRecord[];
  completedVisits: VisitRecord[];
  priorPatientCancelCount?: number;
  visitTab: 'upcoming' | 'completed';
  showAllVisits: boolean;
  expandedVisitId: string | null;
  isVisitsLoading: boolean;
  offlineUpdatedAt?: string | null;
  activeFamilyProfileId?: string;
  onChangeVisitTab: (tab: 'upcoming' | 'completed') => void;
  onToggleShowAllVisits: () => void;
  onToggleExpandedVisit: (visitId: string) => void;
  onSelectFamilyProfile?: (profileId: string) => void;
  onAddFamilyProfile?: (payload: {
    name: string;
    relationship: FamilyRelationship;
    ageYears: number;
    bloodGroup?: string;
    chronicNotes?: string;
  }) => Promise<void>;
  onRemoveFamilyProfile?: (memberId: string) => Promise<void>;
  onOpenSupport?: () => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
  onBookService: (serviceId: ServiceCategoryId, nursingPlan?: NursingCareDuration) => void;
  onTrackVisit: (staffId: string) => void;
  onCallVisit?: (visit: VisitRecord) => void;
  onOpenVisitInfo?: (visit: VisitRecord) => void;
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
  onSaveConsultationSummary?: (
    visitId: string,
    payload: SaveConsultationSummaryInput,
  ) => Promise<void>;
  onOpenPreVisitVitals?: (visit: VisitRecord) => void;
  onShareRecoveryStory?: (visit: VisitRecord) => void;
  onBookAgain: (visit: VisitRecord) => void;
}

export const OverviewVisitsWorkspace: React.FC<OverviewVisitsWorkspaceProps> = ({
  currentUser,
  upcomingVisits,
  completedVisits,
  priorPatientCancelCount,
  visitTab,
  showAllVisits,
  expandedVisitId,
  isVisitsLoading,
  offlineUpdatedAt,
  activeFamilyProfileId = 'all',
  onChangeVisitTab,
  onToggleShowAllVisits,
  onToggleExpandedVisit,
  onSelectFamilyProfile,
  onAddFamilyProfile,
  onRemoveFamilyProfile,
  onOpenSupport,
  onOpenAuth,
  onBookService,
  onTrackVisit,
  onCallVisit,
  onOpenVisitInfo,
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
  onSaveConsultationSummary,
  onOpenPreVisitVitals,
  onShareRecoveryStory,
  onBookAgain,
}) => {
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [quickCancelVisitId, setQuickCancelVisitId] = useState<string | null>(null);
  const [quickCancelReason, setQuickCancelReason] =
    useState<CancellationDetails['reasonCode']>('rescheduled_early');
  const [quickCancelNote, setQuickCancelNote] = useState('');
  const [cancelErrorByVisitId, setCancelErrorByVisitId] = useState<Record<string, string>>({});
  const [fulfillmentBusyId, setFulfillmentBusyId] = useState<string | null>(null);

  const openVisitCancelPanel = (visit: VisitRecord, ensureExpanded = false) => {
    const isOpening = quickCancelVisitId !== visit.id;
    if (ensureExpanded && !isExpandedCheck(visit.id)) {
      onToggleExpandedVisit(visit.id);
    }
    if (isOpening) {
      setQuickCancelReason(
        visit.fulfillmentStatus === 'delayed' ? 'provider_delayed_over_30m' : 'rescheduled_early',
      );
      setQuickCancelNote('');
      setCancelErrorByVisitId((prev) => {
        if (!prev[visit.id]) return prev;
        const next = { ...prev };
        delete next[visit.id];
        return next;
      });
      setQuickCancelVisitId(visit.id);
    } else {
      setQuickCancelVisitId(null);
    }
  };
  const isExpandedCheck = (id: string) => expandedVisitId === id;

  const displayedVisits = visitTab === 'upcoming' ? upcomingVisits : completedVisits;
  const visibleVisits = showAllVisits ? displayedVisits : displayedVisits.slice(0, 3);

  const triggerReminder = async (visitId: string) => {
    triggerHapticTap('selection');
    setRemindingId(visitId);
    try {
      await onSendReminder(visitId);
      triggerHapticTap('success');
    } finally {
      setRemindingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Human Care Support, Backup Dispatch & Automatic Refund Protection Strip */}
      {onOpenSupport && (
        <MotionSection
          delayIndex={0}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
        >
          <div className="flex items-start gap-3">
            <Headphones className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Real Human Support (No Chatbots) · Zero-Debit Protection · Consent &amp; Conduct Verified
              </p>
              <h2 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                Support Desk, Delay Alerts, Backup Clinician &amp; Automatic Refunds
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                ₹5 wallet fee is debited ONLY upon confirmed delivery (₹0 debited if provider fails). Reach named human coordinators, dispatch free backup staff, track UTR refunds, or manage consents.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSupport}
            className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Open Support &amp; Refunds
          </button>
        </MotionSection>
      )}

      {currentUser && onSelectFamilyProfile && (
        <FamilyProfilesBar
          currentUser={currentUser}
          activeProfileId={activeFamilyProfileId}
          onSelectProfile={onSelectFamilyProfile}
          onAddProfile={onAddFamilyProfile}
          onRemoveProfile={onRemoveFamilyProfile}
          onRequireAuth={() => onOpenAuth('patient')}
        />
      )}

      {/* Simple Visit List */}
      <MotionSection
        delayIndex={1}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Your Visits</h2>
              <OfflineSavedNote updatedAt={offlineUpdatedAt} testId="visits-offline-saved-note" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              See who is coming, track arrival on the map, or message your doctor
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#ECF2EE] dark:bg-slate-800/85 p-1">
            <button
              type="button"
              onClick={() => onChangeVisitTab('upcoming')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[36px] ${
                visitTab === 'upcoming'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Upcoming ({currentUser ? upcomingVisits.length : 0})
            </button>
            <button
              type="button"
              onClick={() => onChangeVisitTab('completed')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[36px] ${
                visitTab === 'completed'
                  ? 'bg-gradient-to-r from-sky-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Completed ({currentUser ? completedVisits.length : 0})
            </button>
          </div>
        </div>

        {!currentUser ? (
          <div className="pt-5">
            <CareEmptyState
              illustration="visits"
              testId="visits-signin-empty-state"
              title="Sign in to see your appointments"
              description="Sign in with mobile OTP or your Grow-Life ID QR pass to view visits and live arrival updates."
              action={
                <button
                  type="button"
                  onClick={() => onOpenAuth('patient')}
                  className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
                >
                  Sign In
                </button>
              }
            />
          </div>
        ) : isVisitsLoading && displayedVisits.length === 0 ? (
          <div className="pt-4">
            <VisitListSkeleton count={3} />
          </div>
        ) : displayedVisits.length === 0 ? (
          <div className="pt-5">
            <CareEmptyState
              illustration="visits"
              testId="visits-empty-state"
              title={`No ${visitTab} visits right now.`}
              description={
                visitTab === 'upcoming'
                  ? 'Whenever you need a doctor, nurse, or therapist at home, your upcoming visit details will appear here.'
                  : 'Completed doorstep appointments and consultation summaries will stay organized here for easy follow-up.'
              }
              action={
                <button
                  type="button"
                  data-ripple="emerald"
                  onClick={() => {
                    triggerHapticTap('medium');
                    onBookService('doctor-visit');
                  }}
                  className="grow-life-ripple grow-life-press rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
                >
                  Book a Visit
                </button>
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleVisits.map((visit) => {
              const isExpanded = expandedVisitId === visit.id;
              const isLiveDispatch = visit.status === 'en_route' || visit.status === 'in_progress';
              const isScheduledActive = visit.status === 'scheduled';
              return (
                <div
                  key={visit.id}
                  data-testid={`visit-card-${visit.id}`}
                  className={`relative transition-colors ${
                    isLiveDispatch
                      ? 'my-1.5 overflow-hidden rounded-2xl border border-emerald-200/85 dark:border-emerald-800/65 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : ''
                  }`}
                >
                  {isLiveDispatch && (
                    <div
                      aria-hidden="true"
                      className="grow-life-live-card-glow pointer-events-none absolute -inset-3 bg-[radial-gradient(circle_at_12%_35%,rgba(16,185,129,0.12),transparent_48%),radial-gradient(circle_at_88%_30%,rgba(20,184,166,0.10),transparent_44%)]"
                    />
                  )}
                  {/* Short Scannable Patient / Visit Index Row */}
                  <div
                    className={`relative flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-2xl transition-colors ${
                      isExpanded
                        ? 'bg-emerald-50/75 dark:bg-emerald-950/35'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => onToggleExpandedVisit(visit.id)}
                      className="flex-1 min-w-0 py-3.5 px-3 text-left flex items-center justify-between gap-3 min-h-[58px]"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                            {visit.serviceName}
                            {visit.nursingCarePlanLabel ? ` (${visit.nursingCarePlanLabel})` : ''}
                          </span>
                          <DoorstepVisitStatusBadge
                            status={visit.status}
                            label={
                              visit.status === 'en_route'
                                ? 'Doctor Dispatched'
                                : visit.status === 'in_progress'
                                  ? 'Arrived · Doorstep Care'
                                  : visit.status === 'completed'
                                    ? 'Completed'
                                    : visit.status === 'cancelled'
                                      ? 'Cancelled'
                                      : 'Confirmed'
                            }
                            size="sm"
                            testId={`visit-status-badge-${visit.id}`}
                            pulseTestId={
                              isLiveDispatch
                                ? `visit-card-live-pulse-${visit.id}`
                                : isScheduledActive
                                  ? `visit-card-scheduled-pulse-${visit.id}`
                                  : undefined
                            }
                          />
                          {visit.therapyPackage && (
                            <span className="inline-flex items-center rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 tabular-nums">
                              {visit.therapyPackage.completedSessions}/{visit.therapyPackage.totalSessions} Sessions
                            </span>
                          )}
                          {visit.familyMemberName && (
                            <span className="inline-flex items-center rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
                              For {visit.familyMemberName}
                              {visit.familyRelationship
                                ? ` · ${FAMILY_RELATIONSHIP_LABELS[visit.familyRelationship]}`
                                : ''}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                            {visit.familyMemberName
                              ? `${visit.familyMemberName} (via ${visit.patientName})`
                              : visit.patientName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{visit.staffName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] tabular-nums">
                            {new Date(visit.scheduledAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {resolveVisitConsultationSummary(visit) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                Consultation Summary
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <span className="block font-mono text-xs sm:text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            ₹{visit.amountPaidInr}
                          </span>
                          <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {isExpanded ? 'Hide' : 'Details'}
                          </span>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </div>
                    </button>

                    {(visit.status === 'scheduled' ||
                      visit.status === 'en_route' ||
                      visit.status === 'in_progress') &&
                      onCancelVisitWithReason && (
                        <div className="pr-3 pb-3 sm:pb-0 shrink-0">
                          <button
                            type="button"
                            data-testid={`quick-cancel-trigger-${visit.id}`}
                            onClick={() => openVisitCancelPanel(visit, true)}
                            className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-700/80 bg-rose-50/90 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200 whitespace-nowrap min-h-[44px]"
                          >
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            Cancel Visit
                          </button>
                        </div>
                      )}

                    {visit.status === 'completed' && (
                      <div className="pr-3 pb-3 sm:pb-0 shrink-0">
                        <button
                          type="button"
                          data-ripple="emerald"
                          data-testid={`book-again-card-${visit.id}`}
                          onClick={() => {
                            triggerHapticTap('medium');
                            onBookAgain(visit);
                          }}
                          className="grow-life-ripple grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[44px]"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          Book Again
                        </button>
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0.4, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: ENTRANCE_EASE }}
                      className="pb-5 pt-3 space-y-3 border-t border-slate-100 dark:border-slate-800"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-3 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                              {visit.id}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {new Date(visit.scheduledAt).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </span>
                            {visit.selectedSlotLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  {visit.selectedSlotLabel}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-2xl bg-[#F4F8F5] dark:bg-slate-800/60 p-3.5 text-xs">
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {visit.familyMemberName ? 'Care Recipient & Account' : 'Patient Details'}
                              </div>
                              <div className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">
                                {visit.familyMemberName
                                  ? `${visit.familyMemberName}${
                                      visit.familyRelationship
                                        ? ` (${FAMILY_RELATIONSHIP_LABELS[visit.familyRelationship]})`
                                        : ''
                                    }`
                                  : visit.patientName}
                              </div>
                              <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {visit.familyMemberName ? `c/o ${visit.patientName} · ` : ''}
                                {visit.patientGrowLifeUserId || currentUser.growLifeUserId || visit.patientId}
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Doorstep Address
                              </div>
                              <div className="mt-0.5 font-medium text-slate-800 dark:text-slate-100 line-clamp-2">
                                {visit.address}
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Assigned Clinician
                              </div>
                              <div className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">
                                {visit.staffName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {visit.staffRole}
                              </div>
                            </div>

                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Care Note &amp; Fee
                              </div>
                              <div className="mt-0.5 font-medium text-slate-800 dark:text-slate-100 truncate">
                                {visit.symptomsNote || 'Standard consultation'}
                              </div>
                              <div className="mt-0.5 font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400">
                                ₹{visit.amountPaidInr} ·{' '}
                                {visit.walletFeeState === 'waived_provider_failure'
                                  ? '₹0 debited'
                                  : visit.walletFeeState === 'refunded'
                                    ? 'Refunded'
                                    : visit.walletFeeState === 'debited_on_delivery' ||
                                        (visit.patientDebitInr ?? 0) > 0
                                      ? `₹${visit.patientDebitInr ?? 5} + ₹${visit.staffDebitInr ?? 5} fee`
                                      : '₹5 held until delivery'}
                              </div>
                            </div>
                          </div>

                          {visit.routeMetrics && visit.status !== 'cancelled' && (
                            <div
                              data-testid={`clinician-dispatch-eta-card-${visit.id}`}
                              className={`relative overflow-hidden flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[11px] font-mono tabular-nums transition-colors duration-200 ${
                                isLiveDispatch
                                  ? 'bg-emerald-50/85 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                                  : 'bg-[#F4F8F5] dark:bg-slate-800/75 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                {isLiveDispatch && (
                                  <LivePulseIndicator
                                    tone={visit.status === 'in_progress' ? 'arrived' : 'live'}
                                    size="sm"
                                  />
                                )}
                                <span>Distance: {visit.routeMetrics.distanceKm} km</span>
                                <span aria-hidden="true">·</span>
                                <AnimatedStatusLabel
                                  statusKey={`eta-${visit.id}-${visit.routeMetrics.etaMinutes}-${visit.routeMetrics.trafficCondition}`}
                                  className={`font-semibold ${
                                    visit.routeMetrics.trafficCondition === 'Heavy'
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : visit.routeMetrics.trafficCondition === 'Moderate'
                                        ? 'text-amber-700 dark:text-amber-400'
                                        : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  Traffic: {visit.routeMetrics.trafficCondition} ({visit.routeMetrics.etaMinutes} min ETA)
                                </AnimatedStatusLabel>
                                <span aria-hidden="true">·</span>
                                <span>Fare: ₹{visit.routeMetrics.fareInr}</span>
                              </div>
                              {isLiveDispatch && (
                                <DoorstepVisitStatusBadge
                                  status={visit.status}
                                  label={
                                    visit.status === 'in_progress'
                                      ? 'Clinician Arrived'
                                      : `Live ETA · ${visit.routeMetrics.etaMinutes}m`
                                  }
                                  size="xs"
                                  testId={`clinician-arrival-badge-${visit.id}`}
                                />
                              )}
                            </div>
                          )}

                          {visit.reassignmentHistory && visit.reassignmentHistory.length > 0 && (
                            <p className="text-xs font-medium text-sky-800 dark:text-sky-300 pt-0.5">
                              Auto-Shifted: From {visit.reassignmentHistory[0].fromStaffName} to{' '}
                              {visit.reassignmentHistory[0].toStaffName} ({visit.reassignmentHistory[0].reason}).
                            </p>
                          )}

                          {visit.fulfillmentStatus === 'delayed' && visit.status !== 'cancelled' && (
                            <p className="text-xs font-medium text-sky-900 dark:text-sky-300 pt-0.5">
                              Schedule Update (+{visit.delayMinutes || 25} min):{' '}
                              {visit.delayReason || 'Arrival time adjusted — assign another verified specialist below if preferred.'}
                            </p>
                          )}

                          {visit.backupStaffName && (
                            <p className="text-xs font-medium text-sky-800 dark:text-sky-300 pt-0.5">
                              Backup Assigned: {visit.backupStaffName} replaced{' '}
                              {visit.originalStaffName || 'initial clinician'} at ₹0 extra charge.
                            </p>
                          )}

                          <PreVisitVitalsCard
                            visit={visit}
                            viewerRole="patient"
                            onEditVitals={onOpenPreVisitVitals}
                          />

                          <ClinicalConsultationSummaryCard
                            visit={visit}
                            offlineUpdatedAt={offlineUpdatedAt}
                            canEdit={
                              currentUser.role === 'admin' ||
                              (currentUser.role === 'staff' &&
                                currentUser.staffId === visit.staffId)
                            }
                            onSaveSummary={onSaveConsultationSummary}
                            onBookAgain={onBookAgain}
                          />

                          {visit.refundTracking && (
                            <div className="mt-2 rounded-xl bg-[#F4F8F5] dark:bg-slate-800/75 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                              <div className="font-semibold text-emerald-900 dark:text-emerald-300">
                                Auto Refund {visit.refundTracking.refundId} · +₹{visit.refundTracking.netRefundedInr} Credited (UTR {visit.refundTracking.utrReference})
                              </div>
                              {visit.cancellationInfo && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {visit.cancellationInfo.reasonLabel} · {visit.cancellationInfo.strictActionTaken}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="w-full lg:w-auto lg:max-w-[440px] flex flex-wrap items-center gap-2 lg:justify-end min-w-0">
                          {(visit.status === 'scheduled' ||
                            visit.status === 'en_route' ||
                            visit.status === 'in_progress') && (
                            <>
                              <button
                                type="button"
                                onClick={() => onTrackVisit(visit.staffId)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap min-h-[44px]"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                {currentUser.role === 'staff' ? 'Track Coming Person' : 'Track'}
                              </button>

                              {onCallVisit && (
                                <button
                                  type="button"
                                  onClick={() => onCallVisit(visit)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-slate-700 whitespace-nowrap min-h-[44px]"
                                >
                                  <PhoneCall className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  Call
                                </button>
                              )}

                              {onOpenVisitInfo && (
                                <button
                                  type="button"
                                  onClick={() => onOpenVisitInfo(visit)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap min-h-[44px]"
                                >
                                  <Info className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                  Visit Info
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onMessageStaff(visit.staffId, visit.id, visit.patientId)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 whitespace-nowrap min-h-[44px]"
                              >
                                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                Profile &amp; Chat
                              </button>

                              <button
                                type="button"
                                data-ripple="amber"
                                disabled={remindingId === visit.id}
                                onClick={() => void triggerReminder(visit.id)}
                                className="grow-life-ripple grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/40 px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap min-h-[44px]"
                              >
                                <BellRing className="w-3.5 h-3.5 text-amber-500" />
                                {remindingId === visit.id ? 'Sending…' : 'Remind Me'}
                              </button>

                              {onReportVisitDelay && (
                                <button
                                  type="button"
                                  disabled={fulfillmentBusyId === visit.id}
                                  onClick={async () => {
                                    setFulfillmentBusyId(visit.id);
                                    try {
                                      await onReportVisitDelay(
                                        visit.id,
                                        25,
                                        'Traffic delay reported — backup option unlocked',
                                      );
                                    } finally {
                                      setFulfillmentBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap min-h-[44px]"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                  Delay Alert
                                </button>
                              )}

                              {onAssignBackupStaff && (
                                <button
                                  type="button"
                                  disabled={fulfillmentBusyId === visit.id}
                                  onClick={async () => {
                                    setFulfillmentBusyId(visit.id);
                                    try {
                                      await onAssignBackupStaff(visit.id);
                                    } finally {
                                      setFulfillmentBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/50 px-3.5 py-2.5 text-xs font-semibold text-sky-900 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 whitespace-nowrap min-h-[44px]"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                  Backup
                                </button>
                              )}

                              {onCancelVisitWithReason && (
                                <button
                                  type="button"
                                  onClick={() => openVisitCancelPanel(visit, false)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 whitespace-nowrap min-h-[44px]"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Cancel
                                </button>
                              )}

                              {(currentUser.role === 'admin' ||
                                (currentUser.role === 'staff' &&
                                  currentUser.staffId === visit.staffId)) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onUpdateVisitStatus(
                                      visit.id,
                                      visit.status === 'scheduled'
                                        ? 'en_route'
                                        : visit.status === 'en_route'
                                          ? 'in_progress'
                                          : 'completed',
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 whitespace-nowrap min-h-[44px]"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {visit.status === 'scheduled'
                                    ? 'Dispatch'
                                    : visit.status === 'en_route'
                                      ? 'Mark Arrived'
                                      : 'Complete'}
                                </button>
                              )}
                            </>
                          )}
                          {visit.status === 'completed' && (
                            <>
                              <button
                                type="button"
                                data-testid={`book-again-expanded-${visit.id}`}
                                onClick={() => onBookAgain(visit)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap min-h-[44px]"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Book Again
                              </button>
                              <button
                                type="button"
                                onClick={() => onMessageStaff(visit.staffId, visit.id, visit.patientId)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 whitespace-nowrap min-h-[44px]"
                              >
                                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                Profile &amp; Chat
                              </button>
                              {onShareRecoveryStory && visit.patientId === currentUser.id && (
                                <button
                                  type="button"
                                  onClick={() => onShareRecoveryStory(visit)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-700 bg-rose-50/80 dark:bg-rose-950/45 px-4 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 whitespace-nowrap min-h-[44px]"
                                >
                                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                                  Share Recovery Story
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {quickCancelVisitId === visit.id &&
                        onCancelVisitWithReason &&
                        (() => {
                          const effectivePriorCancels =
                            typeof priorPatientCancelCount === 'number'
                              ? priorPatientCancelCount
                              : countPriorPatientCasualCancellations(
                                  completedVisits,
                                  visit.patientId,
                                  visit.id,
                                );
                          const outcomePreview = getCancellationOutcomePreview(
                            quickCancelReason,
                            visit.status,
                            visit.amountPaidInr,
                            effectivePriorCancels,
                          );
                          const cancelErr = cancelErrorByVisitId[visit.id];
                          return (
                            <div
                              data-testid={`visit-cancel-panel-${visit.id}`}
                              className="rounded-2xl border border-rose-200 dark:border-rose-700 bg-rose-50/75 dark:bg-rose-950/40 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-rose-950 dark:text-rose-200">
                                  Cancel Visit &amp; Automatic Escrow Refund
                                </span>
                                <span
                                  data-testid={`visit-cancel-preview-${visit.id}`}
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold font-mono tabular-nums ${
                                    outcomePreview.justification === 'unjustified_patient'
                                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/70 dark:text-rose-200'
                                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200'
                                  }`}
                                >
                                  {outcomePreview.summaryText}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                                Verified emergencies and clinician delays stay 100% free. After{' '}
                                {FREE_CANCELLATION_ALLOWANCE} casual cancellations or when cancelling
                                with a random/unjustified reason without a strong cause, a{' '}
                                <strong>{CANCELLATION_FEE_PERCENT}% cancellation charge</strong> applies
                                on the refund amount.
                              </p>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="block space-y-1">
                                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                    Reason for Cancellation
                                  </span>
                                  <select
                                    aria-label="Cancellation reason"
                                    data-testid={`visit-cancel-reason-select-${visit.id}`}
                                    value={quickCancelReason}
                                    onChange={(e) =>
                                      setQuickCancelReason(
                                        e.target.value as CancellationDetails['reasonCode'],
                                      )
                                    }
                                    className="w-full rounded-xl border border-rose-200 dark:border-rose-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
                                  >
                                    {PATIENT_CANCELLATION_REASON_OPTIONS.map((opt) => (
                                      <option key={opt.code} value={opt.code}>
                                        {opt.label} ({opt.tag})
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label className="block space-y-1">
                                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                    Additional Details (Optional)
                                  </span>
                                  <input
                                    type="text"
                                    data-testid={`visit-cancel-note-input-${visit.id}`}
                                    value={quickCancelNote}
                                    onChange={(e) => setQuickCancelNote(e.target.value)}
                                    maxLength={140}
                                    placeholder="E.g. Need evening slot instead, symptoms improved…"
                                    className="w-full rounded-xl border border-rose-200 dark:border-rose-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 min-h-[42px]"
                                  />
                                </label>
                              </div>

                              {cancelErr && (
                                <p
                                  role="alert"
                                  className="rounded-xl border border-rose-300 bg-rose-100/90 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200"
                                >
                                  {cancelErr}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setQuickCancelVisitId(null)}
                                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[42px]"
                                >
                                  Keep Visit
                                </button>
                                <button
                                  type="button"
                                  data-testid={`visit-cancel-confirm-${visit.id}`}
                                  disabled={fulfillmentBusyId === visit.id}
                                  onClick={async () => {
                                    setFulfillmentBusyId(visit.id);
                                    setCancelErrorByVisitId((prev) => {
                                      const next = { ...prev };
                                      delete next[visit.id];
                                      return next;
                                    });
                                    try {
                                      await onCancelVisitWithReason(
                                        visit.id,
                                        quickCancelReason,
                                        quickCancelNote.trim() || undefined,
                                      );
                                      setQuickCancelVisitId(null);
                                      setQuickCancelNote('');
                                    } catch (err) {
                                      setCancelErrorByVisitId((prev) => ({
                                        ...prev,
                                        [visit.id]:
                                          err instanceof Error
                                            ? err.message
                                            : 'Could not cancel visit right now.',
                                      }));
                                    } finally {
                                      setFulfillmentBusyId(null);
                                    }
                                  }}
                                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 min-h-[42px]"
                                >
                                  {fulfillmentBusyId === visit.id
                                    ? 'Processing Refund…'
                                    : 'Confirm Cancel'}
                                </button>
                              </div>
                            </div>
                          );
                        })()}

                      <AppointmentProgressStepper status={visit.status} />

                      {visit.therapyPackage &&
                        visit.status !== 'cancelled' &&
                        onUpdatePackageSession && (
                          <TherapyPackageTrackerCard
                            visitId={visit.id}
                            therapyPackage={visit.therapyPackage}
                            viewerRole={currentUser.role}
                            isAssignedStaff={
                              currentUser.role === 'staff' &&
                              currentUser.staffId === visit.staffId
                            }
                            isVisitOwnerPatient={visit.patientId === currentUser.id}
                            onUpdateSession={onUpdatePackageSession}
                          />
                        )}

                      {visit.status !== 'cancelled' &&
                        onSignConsent &&
                        onUploadConsentPhoto &&
                        onConfirmConsentPayout && (
                          <Suspense fallback={<ConsentCardSkeleton />}>
                            <TreatmentConsentCard
                              visit={visit}
                              viewerRole={currentUser.role}
                              viewerStaffId={currentUser.staffId}
                              viewerUserId={currentUser.id}
                              onSignConsent={onSignConsent}
                              onUploadConsentPhoto={onUploadConsentPhoto}
                              onConfirmConsentPayout={onConfirmConsentPayout}
                              onGenerateConsentQrToken={onGenerateConsentQrToken}
                              onExchangeConsentQr={onExchangeConsentQr}
                            />
                          </Suspense>
                        )}

                      {visit.status === 'completed' && (
                        <PostVisitFeedback
                          visitId={visit.id}
                          staffName={visit.staffName}
                          userRole={currentUser.role}
                          feedback={visit.feedback}
                          onSubmitFeedback={onSubmitVisitFeedback}
                        />
                      )}
                    </motion.div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {displayedVisits.length > 3 && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex justify-center">
            <button
              type="button"
              onClick={onToggleShowAllVisits}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[42px]"
            >
              {showAllVisits ? 'Show Latest 3 Visits' : `Show All ${displayedVisits.length} Visits`}
            </button>
          </div>
        )}
      </MotionSection>
    </div>
  );
};
