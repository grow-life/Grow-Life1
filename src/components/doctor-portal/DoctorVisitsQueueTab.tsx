import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Heart,
  MapPin,
  MessageSquare,
  Navigation,
  PhoneCall,
  Plus,
  Power,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  DoctorStaffFloatingBanner,
  type StaffPortalBannerTarget,
} from '../DoctorStaffFloatingBanner.tsx';
import {
  AnimatedStatusLabel,
  DoorstepVisitStatusBadge,
  LivePulseIndicator,
  MotionCard,
  MotionSection,
} from '../MotionCard.tsx';
import { FAMILY_RELATIONSHIP_LABELS } from '../FamilyProfilesBar.tsx';
import { TherapyPackageTrackerCard } from '../TherapyPackageTrackerCard.tsx';
import { TreatmentConsentCard } from '../TreatmentConsentCard.tsx';
import { PreVisitVitalsCard } from '../PreVisitVitalsCard.tsx';
import {
  ClinicalConsultationSummaryCard,
  type SaveConsultationSummaryInput,
} from '../ClinicalConsultationSummaryCard.tsx';
import type {
  ClinicianDutySlot,
  ClinicianDutyStatus,
  NursingCareDuration,
  ServiceCategoryId,
  StaffMember,
  UserIdLookupResult,
  UserProfile,
  VisitRecord,
} from '../../types/grow-life.ts';

export interface DoctorVisitsQueueTabProps {
  currentUser: UserProfile | null;
  staffList: StaffMember[];
  ownStaffProfile?: StaffMember;
  isAdmin: boolean;
  isStaff: boolean;
  clinicianVisits: VisitRecord[];
  activePatientNavVisitsCount: number;
  pendingDecisionCount: number;
  completedVisitsCount: number;
  medicationsCount: number;
  personalBookedVisitsCount: number;
  visitFilter: 'all' | 'pending' | 'active' | 'completed';
  setVisitFilter: React.Dispatch<React.SetStateAction<'all' | 'pending' | 'active' | 'completed'>>;
  visitSearch: string;
  setVisitSearch: React.Dispatch<React.SetStateAction<string>>;
  expandedVisitId: string | null;
  setExpandedVisitId: React.Dispatch<React.SetStateAction<string | null>>;
  dispatchBusyId: string | null;
  onTriggerDispatchDecision: (
    visitId: string,
    action: 'accept' | 'reject',
    reason?: string,
  ) => Promise<void>;
  rejectReasonVisitId: string | null;
  setRejectReasonVisitId: React.Dispatch<React.SetStateAction<string | null>>;
  rejectReasonText: string;
  setRejectReasonText: React.Dispatch<React.SetStateAction<string>>;
  onNavigateTab: (
    tab: 'monitor' | 'book-self' | 'medications' | 'navigation' | 'fleet' | 'credentials',
  ) => void;
  onSelectNavVisitId: (visitId: string) => void;
  onCallPatient: (visit: VisitRecord) => void;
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
  onBookSelfService: (
    serviceId: ServiceCategoryId,
    staffId?: string,
    nursingPlan?: NursingCareDuration,
  ) => void;
  favoriteStaffIds: string[];
  favoritePatientIds: string[];
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onToggleFavoritePatient?: (patientId: string) => Promise<void> | void;
  onLookupUserId?: (userId: string) => Promise<UserIdLookupResult | null>;
  onFeedback: (msg: string | null) => void;
}

export const DoctorVisitsQueueTab: React.FC<DoctorVisitsQueueTabProps> = ({
  currentUser,
  staffList,
  ownStaffProfile,
  isAdmin,
  isStaff,
  clinicianVisits,
  activePatientNavVisitsCount,
  pendingDecisionCount,
  completedVisitsCount,
  medicationsCount,
  personalBookedVisitsCount,
  visitFilter,
  setVisitFilter,
  visitSearch,
  setVisitSearch,
  expandedVisitId,
  setExpandedVisitId,
  dispatchBusyId,
  onTriggerDispatchDecision,
  rejectReasonVisitId,
  setRejectReasonVisitId,
  rejectReasonText,
  setRejectReasonText,
  onNavigateTab,
  onSelectNavVisitId,
  onCallPatient,
  onUpdateVisitStatus,
  onUpdateDuty,
  onUpdatePackageSession,
  onSaveConsultationSummary,
  onOpenVisitChat,
  onSignConsent,
  onUploadConsentPhoto,
  onConfirmConsentPayout,
  onGenerateConsentQrToken,
  onExchangeConsentQr,
  onBookSelfService,
  favoriteStaffIds,
  favoritePatientIds,
  onToggleFavoriteStaff,
  onToggleFavoritePatient,
  onLookupUserId,
  onFeedback,
}) => {
  const [dutyManageStaffId, setDutyManageStaffId] = useState<string>(
    currentUser?.staffId || staffList[0]?.id || '',
  );
  const [dutyBusy, setDutyBusy] = useState(false);
  const [dutyNoteDraft, setDutyNoteDraft] = useState('');
  const [slotEditorOpen, setSlotEditorOpen] = useState(true);
  const [newSlotLabel, setNewSlotLabel] = useState('');
  const [newSlotStart, setNewSlotStart] = useState('17:00');
  const [newSlotEnd, setNewSlotEnd] = useState('19:30');

  const [lookupInput, setLookupInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<UserIdLookupResult | null>(null);

  const managedDutyStaff =
    ownStaffProfile ||
    (isAdmin
      ? staffList.find((s) => s.id === dutyManageStaffId) ||
        staffList.find((s) => s.verificationStatus === 'verified') ||
        staffList[0]
      : undefined);

  useEffect(() => {
    if (currentUser?.staffId) {
      setDutyManageStaffId(currentUser.staffId);
    }
  }, [currentUser?.staffId]);

  useEffect(() => {
    setDutyNoteDraft(managedDutyStaff?.dutyNote || '');
  }, [managedDutyStaff?.id, managedDutyStaff?.dutyNote]);

  const handleSetDutyStatus = async (nextDuty: ClinicianDutyStatus) => {
    if (!managedDutyStaff || !onUpdateDuty || dutyBusy) return;
    setDutyBusy(true);
    onFeedback(null);
    try {
      await onUpdateDuty(managedDutyStaff.id, {
        dutyStatus: nextDuty,
        dutyNote: dutyNoteDraft.trim() || undefined,
        availableSlots: managedDutyStaff.availableSlots,
      });
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to update duty status.');
    } finally {
      setDutyBusy(false);
    }
  };

  const handleToggleDutySlot = async (slotId: string) => {
    if (!managedDutyStaff || !onUpdateDuty || dutyBusy) return;
    const baseSlots = managedDutyStaff.availableSlots || [];
    const nextSlots = baseSlots.map((sl) =>
      sl.id === slotId ? { ...sl, enabled: !sl.enabled } : sl,
    );
    setDutyBusy(true);
    onFeedback(null);
    try {
      await onUpdateDuty(managedDutyStaff.id, {
        dutyStatus: managedDutyStaff.dutyStatus || 'on_duty',
        dutyNote: dutyNoteDraft.trim() || undefined,
        availableSlots: nextSlots,
      });
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to update home-visit slot.');
    } finally {
      setDutyBusy(false);
    }
  };

  const handleAddDutySlot = async () => {
    if (!managedDutyStaff || !onUpdateDuty || dutyBusy) return;
    const startHm = newSlotStart.trim();
    const endHm = newSlotEnd.trim();
    if (!startHm || !endHm || startHm >= endHm) {
      onFeedback('End time must be after start time (e.g. 17:00 to 19:30).');
      return;
    }
    const baseSlots = managedDutyStaff.availableSlots || [];
    if (baseSlots.length >= 8) {
      onFeedback('Maximum of 8 time windows reached. Remove an old slot first.');
      return;
    }
    const newSlot: ClinicianDutySlot = {
      id: `slot-${Date.now().toString(36)}`,
      label: newSlotLabel.trim() || `Custom (${startHm}–${endHm})`,
      startHm,
      endHm,
      enabled: true,
    };
    setDutyBusy(true);
    onFeedback(null);
    try {
      await onUpdateDuty(managedDutyStaff.id, {
        dutyStatus: managedDutyStaff.dutyStatus || 'on_duty',
        dutyNote: dutyNoteDraft.trim() || undefined,
        availableSlots: [...baseSlots, newSlot],
      });
      setNewSlotLabel('');
      onFeedback(`Added open home-visit window ${newSlot.label} (${startHm}–${endHm}).`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to add time window.');
    } finally {
      setDutyBusy(false);
    }
  };

  const handleRemoveDutySlot = async (slotId: string) => {
    if (!managedDutyStaff || !onUpdateDuty || dutyBusy) return;
    const baseSlots = managedDutyStaff.availableSlots || [];
    if (baseSlots.length <= 1) {
      onFeedback('Keep at least 1 time window configured.');
      return;
    }
    const nextSlots = baseSlots.filter((sl) => sl.id !== slotId);
    setDutyBusy(true);
    onFeedback(null);
    try {
      await onUpdateDuty(managedDutyStaff.id, {
        dutyStatus: managedDutyStaff.dutyStatus || 'on_duty',
        dutyNote: dutyNoteDraft.trim() || undefined,
        availableSlots: nextSlots,
      });
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to remove slot.');
    } finally {
      setDutyBusy(false);
    }
  };

  const handleStaffUserIdLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim();
    if (!cleaned || !onLookupUserId) return;
    setLookupBusy(true);
    setLookupError(null);
    try {
      const result = await onLookupUserId(cleaned);
      if (!result) {
        setLookupResult(null);
        setLookupError(`No Grow-Life profile found for User ID "${cleaned.toUpperCase()}".`);
      } else {
        setLookupResult(result);
      }
    } catch (err) {
      setLookupResult(null);
      setLookupError(err instanceof Error ? err.message : 'User ID lookup failed.');
    } finally {
      setLookupBusy(false);
    }
  };

  const filteredPatientVisits = useMemo(() => {
    const q = visitSearch.trim().toLowerCase();
    const list = clinicianVisits.filter((v) => {
      if (visitFilter === 'pending') {
        if (v.status === 'completed' || v.status === 'cancelled' || v.dispatchDecision === 'accepted') {
          return false;
        }
      } else if (visitFilter === 'active') {
        if (v.status === 'completed' || v.status === 'cancelled' || v.dispatchDecision !== 'accepted') {
          return false;
        }
      } else if (visitFilter === 'completed') {
        if (v.status !== 'completed') return false;
      }
      if (!q) return true;
      return (
        v.patientName.toLowerCase().includes(q) ||
        (v.patientGrowLifeUserId || '').toLowerCase().includes(q) ||
        v.serviceName.toLowerCase().includes(q) ||
        v.address.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q)
      );
    });
    const statusOrder = (s: VisitRecord['status']) =>
      s === 'in_progress' ? 0 : s === 'en_route' ? 1 : s === 'scheduled' ? 2 : s === 'completed' ? 3 : 4;
    return [...list].sort((a, b) => {
      const rankDiff = statusOrder(a.status) - statusOrder(b.status);
      if (rankDiff !== 0) return rankDiff;
      const aTime = new Date(a.scheduledAt).getTime();
      const bTime = new Date(b.scheduledAt).getTime();
      return a.status === 'completed' || a.status === 'cancelled' ? bTime - aTime : aTime - bTime;
    });
  }, [clinicianVisits, visitFilter, visitSearch]);

  const visitCountByPatient = useMemo(
    () =>
      clinicianVisits.reduce<Record<string, number>>((acc, v) => {
        acc[v.patientId] = (acc[v.patientId] || 0) + 1;
        return acc;
      }, {}),
    [clinicianVisits],
  );

  return (
    <div className="space-y-5">
      <DoctorStaffFloatingBanner
        mode="signed-in"
        clinicianName={ownStaffProfile?.name || currentUser?.name}
        totalVisits={clinicianVisits.length}
        pendingDecisions={pendingDecisionCount}
        activeNavVisits={activePatientNavVisitsCount}
        medicationsCount={medicationsCount}
        personalBookingsCount={personalBookedVisitsCount}
        verifiedStaffCount={staffList.filter((s) => s.verificationStatus === 'verified').length}
        showFleet={Boolean(isAdmin || ownStaffProfile?.discipline === 'ambulance')}
        onNavigate={(target: StaffPortalBannerTarget) => {
          if (target === 'sign-in') return;
          if (target === 'fleet' && !(isAdmin || ownStaffProfile?.discipline === 'ambulance')) {
            onNavigateTab('credentials');
            return;
          }
          onNavigateTab(target);
          if (target === 'monitor' && pendingDecisionCount > 0) {
            setVisitFilter('pending');
          }
        }}
      />

      {managedDutyStaff && onUpdateDuty && (
        <MotionSection
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] bg-white p-4 sm:p-5 space-y-4 dark:border-slate-700/80 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Power className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Clinician Duty Status &amp; Home-Visit Slot Calendar
                </h3>
                <span
                  data-testid="clinician-duty-status-badge"
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors duration-200 ${
                    managedDutyStaff.dutyStatus === 'offline'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                      : managedDutyStaff.dutyStatus === 'on_break'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  <LivePulseIndicator
                    tone={
                      managedDutyStaff.dutyStatus === 'offline'
                        ? 'offline'
                        : managedDutyStaff.dutyStatus === 'on_break'
                          ? 'break'
                          : 'live'
                    }
                    size="xs"
                    testId="clinician-duty-live-pulse"
                  />
                  <AnimatedStatusLabel statusKey={`duty-${managedDutyStaff.dutyStatus || 'on_duty'}`}>
                    {managedDutyStaff.dutyStatus === 'offline'
                      ? 'Offline'
                      : managedDutyStaff.dutyStatus === 'on_break'
                        ? 'On Break'
                        : 'On Duty'}
                  </AnimatedStatusLabel>
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Patients only book open windows for {managedDutyStaff.name}, reducing auto-reassignments.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && !ownStaffProfile && (
                <select
                  value={managedDutyStaff.id}
                  onChange={(e) => setDutyManageStaffId(e.target.value)}
                  aria-label="Select clinician to manage duty status"
                  className="rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {staffList
                    .filter((s) => s.verificationStatus === 'verified')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.dutyStatus === 'offline' ? 'Offline' : s.dutyStatus === 'on_break' ? 'On Break' : 'On Duty'})
                      </option>
                    ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setSlotEditorOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-[#F9FBFA] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Slot Calendar ({(managedDutyStaff.availableSlots || []).filter((s) => s.enabled).length}/
                {(managedDutyStaff.availableSlots || []).length} open)
                {slotEditorOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            <div className="lg:col-span-6 grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'on_duty', label: 'On Duty', activeClass: 'border-emerald-600 bg-emerald-600 text-white shadow-xs' },
                  { id: 'on_break', label: 'On Break', activeClass: 'border-amber-500 bg-amber-500 text-white shadow-xs' },
                  { id: 'offline', label: 'Offline', activeClass: 'border-rose-600 bg-rose-600 text-white shadow-xs' },
                ] as const
              ).map((opt) => {
                const isActive = (managedDutyStaff.dutyStatus || 'on_duty') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={dutyBusy}
                    onClick={() => void handleSetDutyStatus(opt.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] disabled:opacity-60 ${
                      isActive
                        ? opt.activeClass
                        : 'border-[#DCE5DF] bg-[#F9FBFA] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-6 flex items-center gap-2 min-w-0">
              <input
                type="text"
                value={dutyNoteDraft}
                onChange={(e) => setDutyNoteDraft(e.target.value)}
                placeholder="Optional note (e.g. In surgery till 2 PM, West Zone only)…"
                maxLength={120}
                className="flex-1 min-w-0 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={dutyBusy}
                onClick={() =>
                  void handleSetDutyStatus(managedDutyStaff.dutyStatus || 'on_duty')
                }
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 min-h-[38px] shrink-0"
              >
                Save Note
              </button>
            </div>
          </div>

          {slotEditorOpen && (
            <div className="rounded-2xl border border-[#DCE5DF] bg-[#F9FBFA] p-3.5 space-y-3 dark:border-slate-700/80 dark:bg-slate-800/70">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(managedDutyStaff.availableSlots || []).map((slot) => (
                  <div
                    key={slot.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                      slot.enabled
                        ? 'border-emerald-300 bg-white dark:border-emerald-700/70 dark:bg-slate-900'
                        : 'border-amber-200 bg-amber-50/75 opacity-85 dark:border-amber-700/60 dark:bg-amber-950/35'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={dutyBusy}
                      onClick={() => void handleToggleDutySlot(slot.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {slot.label}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {slot.startHm} – {slot.endHm}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={dutyBusy}
                        onClick={() => void handleToggleDutySlot(slot.id)}
                        className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${
                          slot.enabled
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                        }`}
                      >
                        {slot.enabled ? 'OPEN' : 'PAUSED'}
                      </button>
                      {(managedDutyStaff.availableSlots || []).length > 1 && (
                        <button
                          type="button"
                          disabled={dutyBusy}
                          onClick={() => void handleRemoveDutySlot(slot.id)}
                          aria-label={`Remove ${slot.label}`}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-end gap-2 border-t border-[#DCE5DF] pt-3 dark:border-slate-700/80">
                <label className="flex-1 min-w-[150px]">
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Custom Window Label
                  </span>
                  <input
                    type="text"
                    value={newSlotLabel}
                    onChange={(e) => setNewSlotLabel(e.target.value)}
                    placeholder="e.g. Late Evening Express"
                    maxLength={40}
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label>
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Start
                  </span>
                  <input
                    type="time"
                    value={newSlotStart}
                    onChange={(e) => setNewSlotStart(e.target.value)}
                    className="mt-1 rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label>
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    End
                  </span>
                  <input
                    type="time"
                    value={newSlotEnd}
                    onChange={(e) => setNewSlotEnd(e.target.value)}
                    className="mt-1 rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <button
                  type="button"
                  disabled={dutyBusy}
                  onClick={() => void handleAddDutySlot()}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 min-h-[34px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Window
                </button>
              </div>
            </div>
          )}
        </MotionSection>
      )}

      <MotionSection
        delayIndex={2}
        className="rounded-3xl border border-[#DCE5DF] bg-white p-4 sm:p-5 space-y-4 dark:border-slate-700/80 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: `All (${clinicianVisits.length})` },
                { id: 'pending', label: `Needs Action (${pendingDecisionCount})` },
                { id: 'active', label: 'Active / En Route' },
                { id: 'completed', label: `Completed (${completedVisitsCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVisitFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  visitFilter === tab.id
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={visitSearch}
              onChange={(e) => setVisitSearch(e.target.value)}
              placeholder="Filter patient name, GRW-PT-ID, area..."
              className="w-full rounded-xl border border-[#DCE5DF] bg-[#F9FBFA] pl-8 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900 min-h-[38px]"
            />
          </div>
        </div>

        {onLookupUserId && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5 space-y-2.5">
            <form onSubmit={handleStaffUserIdLookup} className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Lookup Patient User ID (GRW-PT-1001) or Staff ID (GRW-NR-2007)"
                  className="w-full rounded-xl border border-[#DCE5DF] bg-[#F9FBFA] pl-8 pr-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 min-h-[40px]"
                />
              </div>
              <button
                type="submit"
                disabled={lookupBusy}
                className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-60 whitespace-nowrap min-h-[40px]"
              >
                {lookupBusy ? 'Checking…' : 'Lookup User ID'}
              </button>
            </form>

            {lookupError && (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{lookupError}</p>
            )}

            {lookupResult && (
              <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex flex-wrap items-center justify-between gap-3 dark:border-emerald-500/35 dark:bg-emerald-950/35">
                {lookupResult.kind === 'patient' && lookupResult.patient ? (
                  <>
                    <div className="min-w-0 flex-1 basis-[210px]">
                      <p className="text-xs font-bold text-slate-900 dark:text-white break-words">
                        <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">
                          {lookupResult.growLifeUserId}
                        </span>
                        · {lookupResult.patient.name}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                        {lookupResult.priorVisitCount > 0
                          ? `Returning Patient · ${lookupResult.priorVisitCount} visit(s) with you`
                          : 'Registered Grow-Life Patient · First visit'}
                        {lookupResult.patient.address ? ` · ${lookupResult.patient.address}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {onOpenVisitChat && (currentUser?.staffId || ownStaffProfile?.id) && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenVisitChat({
                              staffId: currentUser?.staffId || ownStaffProfile!.id,
                              patientId: lookupResult.patient!.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 min-h-[40px]"
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                          Profile &amp; Chat
                        </button>
                      )}
                      {onToggleFavoritePatient && (
                        <button
                          type="button"
                          onClick={() => void onToggleFavoritePatient(lookupResult.patient!.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold min-h-[40px] ${
                            favoritePatientIds.includes(lookupResult.patient.id)
                              ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300'
                              : 'border-[#DCE5DF] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 shrink-0 ${
                              favoritePatientIds.includes(lookupResult.patient.id)
                                ? 'fill-rose-500 text-rose-500'
                                : ''
                            }`}
                          />
                          {favoritePatientIds.includes(lookupResult.patient.id)
                            ? 'Saved Patient'
                            : 'Save Patient'}
                        </button>
                      )}
                    </div>
                  </>
                ) : lookupResult.staff ? (
                  <>
                    <div className="min-w-0 flex-1 basis-[210px]">
                      <p className="text-xs font-bold text-slate-900 dark:text-white break-words">
                        <span className="font-mono text-sky-700 dark:text-sky-400 mr-1.5">
                          {lookupResult.growLifeUserId}
                        </span>
                        · {lookupResult.staff.name}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                        {lookupResult.staff.roleTitle} · ★ {lookupResult.staff.rating.toFixed(1)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {onOpenVisitChat && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenVisitChat({
                              staffId: lookupResult.staff!.id,
                              patientId: currentUser?.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 min-h-[40px]"
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                          Chat
                        </button>
                      )}
                      {onToggleFavoriteStaff && (
                        <button
                          type="button"
                          onClick={() => void onToggleFavoriteStaff(lookupResult.staff!.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 min-h-[40px]"
                        >
                          <Heart
                            className={`w-3.5 h-3.5 shrink-0 ${
                              favoriteStaffIds.includes(lookupResult.staff.id)
                                ? 'fill-rose-500 text-rose-500'
                                : ''
                            }`}
                          />
                          {favoriteStaffIds.includes(lookupResult.staff.id) ? 'Saved' : 'Save Fav'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onBookSelfService(
                            lookupResult.staff!.serviceIds[0] || 'doctor-visit',
                            lookupResult.staff!.id,
                          )
                        }
                        className="rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap min-h-[40px]"
                      >
                        Book for Myself
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            )}
          </div>
        )}
      </MotionSection>

      {filteredPatientVisits.length === 0 ? (
        <MotionSection
          delayIndex={3}
          className="rounded-3xl border border-[#DCE5DF] bg-white p-8 text-center space-y-2 dark:border-slate-700/80 dark:bg-slate-900"
        >
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No matching patient visits right now
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Assigned home care bookings or auto-shifted dispatches will appear here with distance, traffic, and payout details.
          </p>
        </MotionSection>
      ) : (
        <MotionCard
          delayIndex={3}
          className="rounded-3xl border border-[#DCE5DF] bg-white divide-y divide-slate-100 shadow-xs dark:border-slate-700/80 dark:bg-slate-900 dark:divide-slate-800 overflow-hidden"
        >
          {filteredPatientVisits.map((visit) => {
            const metrics = visit.routeMetrics;
            const trafficBadgeClasses =
              metrics?.trafficCondition === 'Heavy'
                ? 'text-rose-600 dark:text-rose-400'
                : metrics?.trafficCondition === 'Moderate'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400';
            const canDecideDispatch =
              (isAdmin || (isStaff && visit.staffId === currentUser?.staffId)) &&
              visit.status !== 'completed' &&
              visit.status !== 'cancelled';
            const isExpanded = expandedVisitId === visit.id;
            const isLiveActiveDispatch =
              visit.status === 'en_route' || visit.status === 'in_progress';

            return (
              <article
                key={visit.id}
                className={`relative transition-colors duration-200 ${
                  isLiveActiveDispatch ? 'bg-emerald-50/35 dark:bg-emerald-950/20' : ''
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedVisitId((cur) => (cur === visit.id ? null : visit.id))}
                  className={`w-full px-4 py-3.5 sm:px-5 sm:py-4 text-left flex items-center justify-between gap-3 min-h-[60px] transition-colors ${
                    isExpanded
                      ? 'bg-[#F9FBFA] dark:bg-slate-800/70'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                        {visit.familyMemberName
                          ? `${visit.familyMemberName} (c/o ${visit.patientName})`
                          : visit.patientName}
                      </h3>
                      <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                        {visit.patientGrowLifeUserId || visit.patientId}
                      </span>
                      {visit.familyMemberName && (
                        <span className="inline-flex items-center rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900 dark:bg-sky-950/60 dark:text-sky-300">
                          {visit.familyRelationship
                            ? FAMILY_RELATIONSHIP_LABELS[visit.familyRelationship]
                            : 'Family Profile'}
                        </span>
                      )}
                      {visit.therapyPackage && (
                        <span className="inline-flex items-center rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 tabular-nums">
                          {visit.therapyPackage.completedSessions}/{visit.therapyPackage.totalSessions} Sessions
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <DoorstepVisitStatusBadge
                        status={visit.status}
                        label={
                          visit.status === 'cancelled'
                            ? 'Cancelled'
                            : visit.status === 'completed'
                              ? 'Completed & Paid'
                              : visit.status === 'in_progress'
                                ? 'Arrived · Doorstep Care'
                                : visit.status === 'en_route'
                                  ? 'Dispatched · En Route'
                                  : visit.dispatchDecision === 'accepted'
                                    ? 'Accepted (scheduled)'
                                    : 'Pending Acceptance'
                        }
                        size="xs"
                        testId={`doctor-visit-status-badge-${visit.id}`}
                        pulseTestId={
                          isLiveActiveDispatch ? `doctor-visit-live-pulse-${visit.id}` : undefined
                        }
                      />
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {visit.serviceName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {new Date(visit.scheduledAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {visit.selectedSlotLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            {visit.selectedSlotLabel}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right">
                      <span className="block font-mono text-xs sm:text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        ₹{metrics?.fareInr ?? visit.amountPaidInr}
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

                {isExpanded && (
                  <div className="px-4 pb-5 pt-4 sm:px-6 sm:pb-6 space-y-4 border-t border-slate-100 dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-950/65">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{visit.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(visit.scheduledAt).toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {visit.serviceName}
                          {visit.nursingCarePlanLabel ? ` (${visit.nursingCarePlanLabel})` : ''}
                          {visit.selectedSlotLabel ? ` · ${visit.selectedSlotLabel}` : ''}
                        </p>
                      </div>

                      <div className="w-full sm:w-auto min-w-0 max-w-full flex flex-wrap items-center gap-2 sm:justify-end">
                        {onToggleFavoritePatient && isStaff && (
                          <button
                            type="button"
                            onClick={() => void onToggleFavoritePatient(visit.patientId)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold min-h-[42px] ${
                              favoritePatientIds.includes(visit.patientId)
                                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300'
                                : 'border-[#DCE5DF] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                favoritePatientIds.includes(visit.patientId)
                                  ? 'fill-rose-500 text-rose-500'
                                  : ''
                              }`}
                            />
                            {favoritePatientIds.includes(visit.patientId)
                              ? 'Saved Patient'
                              : 'Save Patient'}
                          </button>
                        )}

                        {visit.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => onCallPatient(visit)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-800 dark:text-emerald-200 whitespace-nowrap min-h-[42px]"
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            Call Patient
                          </button>
                        )}

                        {onOpenVisitChat && visit.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenVisitChat({
                                staffId: visit.staffId,
                                patientId: visit.patientId,
                                visitId: visit.id,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 whitespace-nowrap min-h-[42px]"
                          >
                            <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            Profile &amp; Chat
                          </button>
                        )}

                        {canDecideDispatch && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectNavVisitId(visit.id);
                                onNavigateTab('navigation');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap min-h-[42px]"
                            >
                              <Navigation className="w-4 h-4" />
                              Patient GPS &amp; Traffic
                            </button>

                            {visit.dispatchDecision !== 'accepted' && (
                              <button
                                type="button"
                                disabled={dispatchBusyId === visit.id}
                                onClick={() => void onTriggerDispatchDecision(visit.id, 'accept')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-60 whitespace-nowrap min-h-[42px]"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                {dispatchBusyId === visit.id ? 'Updating…' : 'Accept Visit'}
                              </button>
                            )}

                            {visit.status === 'en_route' && (
                              <button
                                type="button"
                                disabled={dispatchBusyId === visit.id}
                                onClick={() => void onUpdateVisitStatus(visit.id, 'in_progress')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200 whitespace-nowrap min-h-[42px]"
                              >
                                Mark Arrived
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={dispatchBusyId === visit.id}
                              onClick={() =>
                                setRejectReasonVisitId(
                                  rejectReasonVisitId === visit.id ? null : visit.id,
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200 whitespace-nowrap min-h-[42px]"
                            >
                              <ArrowRightLeft className="w-4 h-4" />
                              Reject &amp; Auto-Shift
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {rejectReasonVisitId === visit.id && canDecideDispatch && (
                      <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between dark:border-rose-500/40 dark:bg-rose-950/35">
                        <div className="flex-1 space-y-1">
                          <span className="block text-xs font-bold text-rose-950 dark:text-rose-100">
                            Reject &amp; Automatically Shift to Nearest Verified Doctor / Staff
                          </span>
                          <input
                            type="text"
                            value={rejectReasonText}
                            onChange={(e) => setRejectReasonText(e.target.value)}
                            placeholder="Optional reason (e.g., busy in ongoing home procedure)"
                            className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-rose-500/40 dark:bg-slate-900 dark:text-slate-100 min-h-[40px]"
                          />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRejectReasonVisitId(null);
                              setRejectReasonText('');
                            }}
                            className="rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 min-h-[40px]"
                          >
                            Keep Visit
                          </button>
                          <button
                            type="button"
                            disabled={dispatchBusyId === visit.id}
                            onClick={() =>
                              void onTriggerDispatchDecision(
                                visit.id,
                                'reject',
                                rejectReasonText.trim() || undefined,
                              )
                            }
                            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 min-h-[40px]"
                          >
                            {dispatchBusyId === visit.id ? 'Shifting…' : 'Confirm Auto-Shift'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 border-b border-slate-100 dark:border-slate-800 pb-4 text-xs">
                      <div className="min-w-0">
                        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Patient ID &amp; Visit History
                        </span>
                        <span className="mt-0.5 block font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {visit.patientGrowLifeUserId || visit.patientId}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                          {(visitCountByPatient[visit.patientId] || 1) > 1
                            ? `Returning Patient · ${visitCountByPatient[visit.patientId]} visits`
                            : 'First Visit'}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Symptoms / Care Note
                        </span>
                        <p className="mt-0.5 text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug">
                          {visit.symptomsNote || 'Standard consultation requested'}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <MapPin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          Patient Doorstep Address
                        </span>
                        <p className="mt-0.5 text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug">
                          {visit.address}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {visit.patientCoords.lat.toFixed(4)}, {visit.patientCoords.lng.toFixed(4)}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Assigned Clinician
                        </span>
                        <p className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white">
                          {visit.staffName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          {visit.staffRole}
                        </p>
                      </div>
                    </div>

                    {visit.status !== 'cancelled' && (
                      <PreVisitVitalsCard visit={visit} viewerRole="clinician" />
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-2xl border border-[#DCE5DF] bg-white p-3.5 dark:border-slate-700/80 dark:bg-slate-900">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <Navigation className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                          <span>Distance &amp; Travel ETA</span>
                        </div>
                        <p className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                          {metrics ? `${metrics.distanceKm} km` : '—'}
                        </p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                          {metrics ? `Est. arrival ${metrics.etaMinutes} min` : 'Computing route'}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[#DCE5DF] bg-white p-3.5 dark:border-slate-700/80 dark:bg-slate-900">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>Real-Time Traffic</span>
                        </div>
                        <p className={`mt-1 text-sm font-bold tabular-nums ${trafficBadgeClasses}`}>
                          {metrics
                            ? `${metrics.trafficCondition} (+${metrics.trafficDelayMinutes} min)`
                            : 'Moderate'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                          {metrics?.advisory || 'Plan arrival buffer accordingly'}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[#DCE5DF] bg-white p-3.5 dark:border-slate-700/80 dark:bg-slate-900">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Visit Fare &amp; Payout</span>
                        </div>
                        <p className="mt-1 font-mono text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          ₹{metrics?.fareInr ?? visit.amountPaidInr} Fare
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                          Net ₹{metrics?.staffNetPayoutInr ?? visit.amountPaidInr} (0% comm.)
                        </p>
                      </div>
                    </div>

                    {visit.reassignmentHistory && visit.reassignmentHistory.length > 0 && (
                      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-950 space-y-1 dark:border-sky-500/40 dark:bg-sky-950/35 dark:text-sky-200">
                        <span className="font-semibold block">
                          Automatic Clinician Shift History ({visit.reassignmentHistory.length})
                        </span>
                        {visit.reassignmentHistory.map((entry, idx) => (
                          <div key={`${visit.id}-shift-${idx}`} className="text-[11px]">
                            Shifted from <strong>{entry.fromStaffName}</strong> to{' '}
                            <strong>{entry.toStaffName}</strong> ({entry.reason}) ·{' '}
                            <span className="tabular-nums">
                              {new Date(entry.at).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {visit.therapyPackage &&
                      visit.status !== 'cancelled' &&
                      currentUser &&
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

                    {visit.status !== 'cancelled' && currentUser && (
                      <ClinicalConsultationSummaryCard
                        visit={visit}
                        canEdit={
                          currentUser.role === 'admin' ||
                          (currentUser.role === 'staff' &&
                            currentUser.staffId === visit.staffId)
                        }
                        onSaveSummary={onSaveConsultationSummary}
                      />
                    )}

                    {visit.status !== 'cancelled' && currentUser && (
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
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </MotionCard>
      )}
    </div>
  );
};
