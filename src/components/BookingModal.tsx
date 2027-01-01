import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, CheckCircle2, Edit3, MapPin, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { SwipeDismissSheet } from './navigation/SwipeDismissSheet.tsx';
import { triggerHapticTap } from '../utils/haptics.ts';
import type {
  CareFacilityAddon,
  DetailedFacilityItem,
  NursingCareDuration,
  NursingCarePlanOption,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  TherapyPackageDays,
  UserProfile,
} from '../types/grow-life.ts';
import { FAMILY_RELATIONSHIP_LABELS } from './FamilyProfilesBar.tsx';

const PACKAGE_ELIGIBLE_SERVICES: ServiceCategoryId[] = [
  'physiotherapy',
  'nursing-care',
  'panchakarma',
];

const EMPTY_FACILITY_IDS: string[] = [];
const EMPTY_DETAILED_FACILITIES: DetailedFacilityItem[] = [];

const DEFAULT_NURSING_PLANS: NursingCarePlanOption[] = [
  {
    id: 'one-time',
    label: 'One-Time Nursing Visit',
    shortLabel: 'One-Time Visit',
    durationHoursLabel: 'Single Visit (Up to 60 min)',
    durationHours: 1,
    priceInr: 399,
    summary: 'Single visit for IV drip, injection, sterile dressing, catheter care, or vitals review.',
  },
  {
    id: 'full-care-12h',
    label: 'Full Care · 12 Hrs Shift',
    shortLabel: 'Full Care (12 Hrs)',
    durationHoursLabel: '12 Hours (Day / Night Shift)',
    durationHours: 12,
    priceInr: 1499,
    summary: 'Continuous 12-hour bedside nursing with medication schedule, vitals, and assisted hygiene.',
  },
  {
    id: 'full-care-24h',
    label: 'Full Care · 24 Hrs Continuous',
    shortLabel: 'Full Care (24 Hrs)',
    durationHoursLabel: '24 Hours (Round-the-Clock)',
    durationHours: 24,
    priceInr: 2699,
    summary: 'Complete 24-hour bedside nursing coverage across coordinated 12h clinical shifts.',
  },
];

interface BookingModalProps {
  open: boolean;
  initialServiceId: ServiceCategoryId;
  initialStaffId?: string;
  initialProcedureId?: string;
  initialFacilityIds?: string[];
  initialNursingPlan?: NursingCareDuration;
  initialFamilyMemberId?: string;
  initialAddress?: string;
  initialClinicianName?: string;
  expressRebook?: boolean;
  services: ServiceOffering[];
  facilitiesCatalog: CareFacilityAddon[];
  detailedFacilities?: DetailedFacilityItem[];
  staffList: StaffMember[];
  currentUser: UserProfile;
  authToken: string;
  onClose: () => void;
  onActivateCarePass: () => void;
  onTopUpWallet: (amountInr: number) => void;
  onOpenPolicies?: () => void;
  onStartPaymentOrder: (payload: {
    orderId: string;
    amountInr: number;
    amountPaise: number;
    kind: 'booking';
    signature: string;
    label: string;
    provider?: 'razorpay' | 'cashfree' | 'sandbox';
    providerOrderId?: string;
    paymentSessionId?: string;
    razorpayKeyId?: string;
    cashfreeEnv?: 'sandbox' | 'production';
    pendingBooking: {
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
    };
  }) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  open,
  initialServiceId,
  initialStaffId,
  initialProcedureId,
  initialFacilityIds = EMPTY_FACILITY_IDS,
  initialNursingPlan,
  initialFamilyMemberId,
  initialAddress,
  initialClinicianName,
  expressRebook = false,
  services,
  facilitiesCatalog,
  detailedFacilities = EMPTY_DETAILED_FACILITIES,
  staffList,
  currentUser,
  authToken,
  onClose,
  onActivateCarePass,
  onTopUpWallet,
  onOpenPolicies,
  onStartPaymentOrder,
}) => {
  const [serviceId, setServiceId] = useState<ServiceCategoryId>(initialServiceId);
  const [procedureId, setProcedureId] = useState<string>(initialProcedureId || '');
  const [nursingCarePlan, setNursingCarePlan] = useState<NursingCareDuration>(
    initialNursingPlan || 'one-time',
  );
  const [packageDays, setPackageDays] = useState<TherapyPackageDays>(1);
  const [selectedFacilityIds, setSelectedFacilityIds] = useState<string[]>(initialFacilityIds);
  const [familyMemberId, setFamilyMemberId] = useState<string>(initialFamilyMemberId || 'self');
  const [showFullDetails, setShowFullDetails] = useState<boolean>(!expressRebook);

  const verifiedStaff = useMemo(
    () =>
      staffList
        .filter(
          (s) =>
            s.verificationStatus === 'verified' &&
            s.serviceIds.includes(serviceId) &&
            s.id !== currentUser.staffId,
        )
        .sort((a, b) => {
          const rank = (s: StaffMember) =>
            s.dutyStatus === 'offline' ? 2 : s.dutyStatus === 'on_break' ? 1 : 0;
          const diff = rank(a) - rank(b);
          return diff !== 0 ? diff : b.rating - a.rating;
        }),
    [currentUser.staffId, staffList, serviceId],
  );
  const [staffId, setStaffId] = useState<string>(initialStaffId || verifiedStaff[0]?.id || '');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [safetyPin, setSafetyPin] = useState('');
  const [safetyAck, setSafetyAck] = useState(
    Boolean(currentUser.policyConsent?.zeroNegligenceAck),
  );
  const toLocalDateHm = (hm: string, currentLocal?: string) => {
    const baseDate =
      currentLocal && /^\d{4}-\d{2}-\d{2}T/.test(currentLocal)
        ? currentLocal.slice(0, 10)
        : new Date().toLocaleDateString('en-CA');
    return `${baseDate}T${hm}`;
  };
  const [scheduledLocal, setScheduledLocal] = useState<string>(() => {
    const dt = new Date(Date.now() + 1000 * 60 * 120);
    return `${dt.toLocaleDateString('en-CA')}T${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  });
  const [address, setAddress] = useState(currentUser.address);
  const [symptomsNote, setSymptomsNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setServiceId(initialServiceId);
      setProcedureId(initialProcedureId || '');
      setNursingCarePlan(initialNursingPlan || 'one-time');
      setPackageDays(1);
      setSelectedFacilityIds(initialFacilityIds);
      setFamilyMemberId(initialFamilyMemberId && initialFamilyMemberId !== 'all' ? initialFamilyMemberId : 'self');
      setShowFullDetails(!expressRebook);
      if (initialStaffId) {
        setStaffId(initialStaffId);
      } else {
        setStaffId('');
      }
      setAddress(initialAddress?.trim() || currentUser.address);
      setSymptomsNote('');
      setSafetyPin('');
      setError(null);
    }
  }, [
    initialServiceId,
    initialStaffId,
    initialProcedureId,
    initialFacilityIds,
    initialNursingPlan,
    initialFamilyMemberId,
    initialAddress,
    expressRebook,
    open,
    currentUser.address,
  ]);

  const resolvedStaffIdPre = verifiedStaff.some((s) => s.id === staffId)
    ? staffId
    : verifiedStaff[0]?.id || '';
  const selectedStaffPre = verifiedStaff.find((s) => s.id === resolvedStaffIdPre) || null;
  const preEnabledSlots = useMemo(
    () => (selectedStaffPre?.availableSlots || []).filter((sl) => sl.enabled),
    [selectedStaffPre],
  );

  useEffect(() => {
    if (!open || !selectedStaffPre) return;
    if (preEnabledSlots.length === 0) {
      setSelectedSlotId('');
      return;
    }
    const existing = preEnabledSlots.find((sl) => sl.id === selectedSlotId);
    if (!existing) {
      const first = preEnabledSlots[0];
      setSelectedSlotId(first.id);
      setScheduledLocal((prev) => toLocalDateHm(first.startHm, prev));
    }
  }, [open, selectedStaffPre, preEnabledSlots, selectedSlotId]);

  if (!open) return null;

  const selectedService = services.find((s) => s.id === serviceId) || services[0];
  const nursingPlans = selectedService.nursingPlanOptions || DEFAULT_NURSING_PLANS;
  const selectedNursingPlan =
    nursingPlans.find((p) => p.id === nursingCarePlan) || nursingPlans[0];
  const isNursingService = selectedService.id === 'nursing-care';

  const serviceProcedures = detailedFacilities.filter(
    (item) => item.serviceId === selectedService.id,
  );
  const selectedProcedure =
    serviceProcedures.find((item) => item.id === procedureId) || null;
  const resolvedStaffId = resolvedStaffIdPre;
  const selectedStaff = selectedStaffPre;
  const selectedStaffSlots = selectedStaff?.availableSlots || [];
  const enabledStaffSlots = preEnabledSlots;
  const isSelectedStaffOffline = selectedStaff?.dutyStatus === 'offline';
  const currentScheduledHm = scheduledLocal.slice(11, 16);
  const matchedTimeSlot = enabledStaffSlots.find(
    (sl) => currentScheduledHm >= sl.startHm && currentScheduledHm <= sl.endHm,
  );
  const isTimeInsideOpenWindow =
    enabledStaffSlots.length === 0 ? false : Boolean(matchedTimeSlot);
  const isMember = currentUser.subscription.status === 'active';
  const walletLow = (currentUser.walletBalanceInr ?? 0) < 5;
  const qualificationDoctorFee =
    selectedStaff?.isDoctor && typeof selectedStaff.homeVisitFeeInr === 'number'
      ? selectedStaff.homeVisitFeeInr
      : null;

  const basePriceInr = isNursingService
    ? nursingCarePlan === 'one-time'
      ? selectedProcedure?.priceInr ?? selectedNursingPlan.priceInr
      : selectedNursingPlan.priceInr
    : selectedProcedure
      ? selectedProcedure.priceInr
      : qualificationDoctorFee ?? selectedService.standardPriceInr;

  const facilitiesFeeInr = selectedFacilityIds.reduce((sum, id) => {
    const addon = facilitiesCatalog.find((f) => f.id === id);
    if (!addon || addon.includedServiceIds?.includes(selectedService.id)) return sum;
    return sum + addon.priceInr;
  }, 0);

  const singleSessionTotalInr = Number((basePriceInr + facilitiesFeeInr).toFixed(2));
  const isPackageEligible = PACKAGE_ELIGIBLE_SERVICES.includes(selectedService.id);
  const activePackageDays: TherapyPackageDays = isPackageEligible ? packageDays : 1;
  const bundleDiscountPct =
    activePackageDays === 10 ? 12 : activePackageDays === 5 ? 8 : 0;
  const grossBundleInr = singleSessionTotalInr * activePackageDays;
  const payableInr =
    activePackageDays > 1
      ? Number((grossBundleInr * (1 - bundleDiscountPct / 100)).toFixed(2))
      : singleSessionTotalInr;
  const bundleSavingsInr = Number((grossBundleInr - payableInr).toFixed(2));

  const toggleFacility = (id: string) => {
    setSelectedFacilityIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectSlotWindow = (slotId: string, startHm: string) => {
    setSelectedSlotId(slotId);
    setScheduledLocal((prev) => toLocalDateHm(startHm, prev));
    setError(null);
  };

  const handleScheduledLocalChange = (val: string) => {
    setScheduledLocal(val);
    const hm = val.slice(11, 16);
    const match = enabledStaffSlots.find((sl) => hm >= sl.startHm && hm <= sl.endHm);
    setSelectedSlotId(match ? match.id : '');
    if (match) setError(null);
  };

  const handleProceedToPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMember) {
      triggerHapticTap('warning');
      setError('Monthly ₹49 recharge is required before booking a visit.');
      return;
    }
    if (walletLow) {
      triggerHapticTap('warning');
      setError('Minimum ₹5 wallet reserve required (debited ONLY upon delivery — ₹0 if provider fails).');
      return;
    }
    if (currentUser.walletLocked && safetyPin.trim().length !== 4) {
      triggerHapticTap('warning');
      setError('Your wallet is locked. Enter your 4-digit Verification Safety Lock Code.');
      return;
    }
    if (!safetyAck) {
      triggerHapticTap('warning');
      setError('Please acknowledge the Patient Zero-Negligence & Emergency 108 safety terms.');
      return;
    }
    if (!resolvedStaffId) {
      triggerHapticTap('warning');
      setError('No verified specialist is available for this service right now.');
      return;
    }
    if (isSelectedStaffOffline) {
      triggerHapticTap('warning');
      setError(`${selectedStaff?.name} is currently Offline. Select an On-Duty clinician to avoid reassignments.`);
      return;
    }
    triggerHapticTap('success');
    if (enabledStaffSlots.length === 0) {
      setError(`${selectedStaff?.name} has no open home-visit time windows right now. Please select another clinician.`);
      return;
    }
    if (!isTimeInsideOpenWindow) {
      setError(`Selected time (${currentScheduledHm || '--:--'}) is outside ${selectedStaff?.name}'s open home-visit windows. Pick an open slot below.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const effectiveSlot =
        matchedTimeSlot || enabledStaffSlots.find((sl) => sl.id === selectedSlotId);
      const selectedFamily = (currentUser.familyMembers || []).find(
        (m) => m.id === familyMemberId,
      );
      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          kind: 'booking',
          serviceId: selectedService.id,
          staffId: resolvedStaffId,
          procedureId: selectedProcedure?.id,
          nursingCarePlan: isNursingService ? nursingCarePlan : undefined,
          packageDays: activePackageDays,
          facilityIds: selectedFacilityIds,
          slotId: effectiveSlot?.id,
          scheduledLocalHm: currentScheduledHm,
          familyMemberId: selectedFamily?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start booking payment.');
      }
      const orderTitleBase = isNursingService
        ? `${selectedProcedure ? selectedProcedure.name : selectedService.name} (${selectedNursingPlan.shortLabel})`
        : selectedProcedure
          ? selectedProcedure.name
          : selectedService.name;
      const withPackage =
        activePackageDays > 1 ? `${orderTitleBase} · ${activePackageDays}-Day Pack` : orderTitleBase;
      const orderTitle = selectedFamily ? `${withPackage} · For ${selectedFamily.name}` : withPackage;
      onStartPaymentOrder({
        orderId: data.orderId,
        amountInr: data.amountInr,
        amountPaise: data.amountPaise,
        kind: 'booking',
        signature: data.signature,
        label: facilitiesFeeInr > 0 ? `${orderTitle} + Facilities` : orderTitle,
        provider: data.provider,
        providerOrderId: data.providerOrderId,
        paymentSessionId: data.paymentSessionId,
        razorpayKeyId: data.razorpayKeyId,
        cashfreeEnv: data.cashfreeEnv,
        pendingBooking: {
          serviceId: selectedService.id,
          staffId: resolvedStaffId,
          scheduledAt: new Date(scheduledLocal).toISOString(),
          address: address.trim() || currentUser.address,
          symptomsNote: symptomsNote.trim() || 'Doorstep visit requested.',
          safetyPin: currentUser.walletLocked ? safetyPin.trim() : undefined,
          slotId: effectiveSlot?.id,
          slotLabel: effectiveSlot
            ? `${effectiveSlot.label} (${effectiveSlot.startHm}–${effectiveSlot.endHm})`
            : undefined,
          scheduledLocalHm: currentScheduledHm,
          familyMemberId: selectedFamily?.id,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SwipeDismissSheet
      onClose={onClose}
      backdropClassName="bg-slate-950/55 backdrop-blur-sm"
      ariaLabel="Book a home visit"
      testId="booking-modal-sheet"
      handleTestId="booking-sheet-drag-handle"
      handleBgClassName="bg-white dark:bg-slate-900 rounded-t-3xl"
      className="w-full max-w-lg max-h-[92vh] sm:max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
    >
      <div className="flex-auto min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-7 pt-3 sm:pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px),var(--grow-life-safe-bottom,0px))]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {expressRebook && !showFullDetails && (
                <RotateCcw className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              )}
              {expressRebook && !showFullDetails ? 'Book Again · Express Rebook' : 'Book a Home Visit'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {expressRebook && !showFullDetails
                ? 'Clinician, home address, and care profile pre-filled. Just pick a time slot and confirm payment.'
                : 'Choose a service, customize facilities, and confirm your verified specialist.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-emerald-50 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isMember && (
          <div className="mt-4 rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-amber-950 dark:text-amber-200">
              Monthly ₹49 recharge required to continue booking visits.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onActivateCarePass();
              }}
              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500"
            >
              Recharge ₹49/mo
            </button>
          </div>
        )}

        {walletLow && (
          <div className="mt-3 rounded-2xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-red-900 dark:text-red-200">
              Wallet balance (₹{currentUser.walletBalanceInr}) is below ₹5 service debit.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onTopUpWallet(50);
              }}
              className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Add ₹50 Now
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleProceedToPay} className="mt-5 space-y-4">
          {expressRebook && !showFullDetails && (() => {
            const matchedMember = (currentUser.familyMembers || []).find(
              (m) => m.id === familyMemberId,
            );
            const careProfileLabel = matchedMember
              ? `${matchedMember.name} · ${FAMILY_RELATIONSHIP_LABELS[matchedMember.relationship]} (${matchedMember.ageYears}y)`
              : `Self (${currentUser.name})`;
            return (
              <div
                data-testid="booking-rebook-summary"
                className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/55 dark:bg-emerald-950/35 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                    Pre-Filled Care Details
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowFullDetails(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-800 min-h-[32px]"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit Details
                  </button>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                    <dt className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Clinician &amp; Service
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">
                      {selectedStaff?.name || initialClinicianName || 'Verified Clinician'}
                    </dd>
                    <dd className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">
                      {selectedService.shortName}
                      {isNursingService ? ` (${selectedNursingPlan.shortLabel})` : ''}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                    <dt className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Care Profile &amp; Address
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">
                      {careProfileLabel}
                    </dd>
                    <dd className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {address}
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })()}

          {(!expressRebook || showFullDetails) && (
            <>
          {(currentUser.familyMembers || []).length > 0 && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/45 dark:bg-emerald-950/30 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Care Recipient (1 Wallet · 1 Care Pass)
                </span>
                <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                  Billed to {currentUser.name}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFamilyMemberId('self')}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors min-h-[34px] ${
                    familyMemberId === 'self'
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Self ({currentUser.name.split(' ')[0]})
                </button>
                {(currentUser.familyMembers || []).map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setFamilyMemberId(member.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors min-h-[34px] ${
                      familyMemberId === member.id
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {member.name} · {FAMILY_RELATIONSHIP_LABELS[member.relationship]} ({member.ageYears}y)
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200 block mb-2">1. Select Service</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {services.map((svc) => (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => {
                    setServiceId(svc.id);
                    setProcedureId('');
                    if (!PACKAGE_ELIGIBLE_SERVICES.includes(svc.id)) {
                      setPackageDays(1);
                    }
                  }}
                  className={`rounded-2xl border px-3.5 py-2.5 text-left transition-colors min-h-[46px] ${
                    serviceId === svc.id
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/45 dark:border-emerald-500'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-emerald-50/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{svc.shortName}</div>
                  <div className="mt-0.5 text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                    {svc.id === 'doctor-visit'
                      ? `From ₹399 by degree · ${svc.durationMinutes} min`
                      : svc.id === 'nursing-care'
                        ? '₹399 (1x) · ₹1,499 (12h) · ₹2,699 (24h)'
                        : `₹${svc.standardPriceInr} · ${svc.durationMinutes} min`}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {isNursingService && (
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-emerald-50/55 dark:bg-slate-800/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Nursing Care Duration &amp; Shift Charges
                </span>
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  One-Time / 12 Hrs / 24 Hrs
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {nursingPlans.map((plan) => {
                  const active = nursingCarePlan === plan.id;
                  const displayCharge =
                    plan.id === 'one-time' && selectedProcedure
                      ? selectedProcedure.priceInr
                      : plan.priceInr;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setNursingCarePlan(plan.id)}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 dark:border-emerald-500 shadow-xs'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{plan.shortLabel}</div>
                      <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                        {plan.durationHoursLabel}
                      </div>
                      <div className="mt-1.5 font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        ₹{displayCharge}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedNursingPlan.summary}
              </p>
            </div>
          )}

          {isPackageEligible && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/45 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Multi-Session Recovery Package
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Session-by-session check-off tracker
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      days: 1 as TherapyPackageDays,
                      title: 'Single Session',
                      subtitle: 'Pay per visit',
                      discount: null,
                    },
                    {
                      days: 5 as TherapyPackageDays,
                      title: '5-Day Bundle',
                      subtitle: '5 home sessions',
                      discount: 'Save 8%',
                    },
                    {
                      days: 10 as TherapyPackageDays,
                      title: '10-Day Bundle',
                      subtitle: '10 home sessions',
                      discount: 'Save 12%',
                    },
                  ]
                ).map((tier) => {
                  const active = activePackageDays === tier.days;
                  const rate = tier.days === 10 ? 0.88 : tier.days === 5 ? 0.92 : 1;
                  const tierPrice = Number((singleSessionTotalInr * tier.days * rate).toFixed(2));
                  return (
                    <button
                      key={tier.days}
                      type="button"
                      data-ripple="emerald"
                      onClick={() => {
                        triggerHapticTap('selection');
                        setPackageDays(tier.days);
                      }}
                      className={`grow-life-ripple grow-life-press rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-600 bg-white dark:bg-slate-900 dark:border-emerald-500 shadow-xs'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-white/85 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {tier.title}
                        </span>
                        {tier.discount && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                            {tier.discount}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                        {tier.subtitle}
                      </div>
                      <div className="mt-1 font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        ₹{tierPrice}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {serviceProcedures.length > 0 && (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {isNursingService
                  ? 'Nursing Focus or Procedure (Optional)'
                  : 'Specific Test, Care Type or Therapy (Optional)'}
              </span>
              <select
                value={selectedProcedure?.id || ''}
                onChange={(e) => setProcedureId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
              >
                <option value="">
                  {isNursingService
                    ? `General ${selectedNursingPlan.shortLabel} (₹${selectedNursingPlan.priceInr})`
                    : `Standard ${selectedService.shortName} (₹${qualificationDoctorFee ?? selectedService.standardPriceInr})`}
                </option>
                {serviceProcedures.map((proc) => (
                  <option key={proc.id} value={proc.id}>
                    {proc.name} —{' '}
                    {isNursingService && nursingCarePlan !== 'one-time'
                      ? `Included in ${selectedNursingPlan.shortLabel} (₹${selectedNursingPlan.priceInr})`
                      : `₹${proc.priceInr} (${proc.durationMinutes} min)`}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="space-y-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                2. Verified Specialist (Charges Scale by Doctor Qualification)
              </span>
              <select
                value={resolvedStaffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
              >
                {verifiedStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.dutyStatus === 'offline'
                      ? '[Offline] '
                      : s.dutyStatus === 'on_break'
                        ? '[On Break] '
                        : ''}
                    {s.name} — {s.roleTitle} ({s.qualificationLevel === 'postgraduate' ? 'Post-Grad' : s.qualificationLevel === 'graduate' ? 'Graduate' : 'Allied'})
                    {s.isDoctor && s.homeVisitFeeInr ? ` · ₹${s.homeVisitFeeInr}` : ''} · ★ {s.rating.toFixed(1)}
                  </option>
                ))}
              </select>
            </label>

            {selectedStaff && (
              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-emerald-50/55 dark:bg-slate-800/70 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-11 w-11 rounded-xl overflow-hidden bg-emerald-100 dark:bg-emerald-950 shrink-0 flex items-center justify-center">
                    {selectedStaff.avatarUrl ? (
                      <img
                        src={selectedStaff.avatarUrl}
                        alt={selectedStaff.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                        {selectedStaff.name.slice(0, 2)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {selectedStaff.qualificationDegree}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          selectedStaff.dutyStatus === 'offline'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : selectedStaff.dutyStatus === 'on_break'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {selectedStaff.dutyStatus === 'offline'
                          ? 'Offline'
                          : selectedStaff.dutyStatus === 'on_break'
                            ? 'On Break'
                            : 'On Duty'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {selectedStaff.specializations.join(' · ')}
                    </div>
                    {selectedStaff.dutyNote && (
                      <div className="text-[10px] text-amber-700 dark:text-amber-300 truncate mt-0.5">
                        Note: {selectedStaff.dutyNote}
                      </div>
                    )}
                  </div>
                </div>
                {selectedStaff.isDoctor && selectedStaff.homeVisitFeeInr && (
                  <div className="text-right shrink-0">
                    <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">Qualification Fee</span>
                    <span className="font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
                      ₹{selectedStaff.homeVisitFeeInr}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Adjust Charges With Facilities */}
          {facilitiesCatalog.length > 0 && (
            <div>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 block mb-2">
                3. Care Facilities (Charges Adjust Transparently)
              </span>
              <div className="space-y-1.5">
                {facilitiesCatalog.map((facility) => {
                  const included = facility.includedServiceIds?.includes(selectedService.id);
                  const checked = included || selectedFacilityIds.includes(facility.id);
                  return (
                    <button
                      key={facility.id}
                      type="button"
                      disabled={included}
                      onClick={() => toggleFacility(facility.id)}
                      className={`w-full rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-3 transition-colors ${
                        checked
                          ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/40 dark:border-emerald-500'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-emerald-50/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border shrink-0 ${
                            checked
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                          {facility.label}
                        </span>
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                        {included ? 'Included' : `+₹${facility.priceInr}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
            </>
          )}

          {selectedStaff && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Available Home-Visit Windows ({enabledStaffSlots.length} open)
                </span>
                {selectedStaffSlots.some((s) => !s.enabled) && (
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Paused windows hidden to avoid reassignments
                  </span>
                )}
              </div>

              {isSelectedStaffOffline ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-200">
                  {selectedStaff.name} is currently Offline. Switch to an On-Duty clinician above.
                </div>
              ) : enabledStaffSlots.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200">
                  No open home-visit windows active for {selectedStaff.name} right now. Select another clinician.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {enabledStaffSlots.map((slot) => {
                    const active = matchedTimeSlot?.id === slot.id || selectedSlotId === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => handleSelectSlotWindow(slot.id, slot.startHm)}
                        className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 dark:border-emerald-500'
                            : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-emerald-50/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                          {slot.label}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] tabular-nums text-emerald-700 dark:text-emerald-400">
                          {slot.startHm} – {slot.endHm}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className={`grid grid-cols-1 ${!expressRebook || showFullDetails ? 'sm:grid-cols-2' : ''} gap-3`}>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {expressRebook && !showFullDetails ? 'Select Time Slot & Date' : '4. Date & Time'}
              </span>
              <div className="mt-1.5 flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 focus-within:border-emerald-600">
                <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mr-2 shrink-0" />
                <input
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => handleScheduledLocalChange(e.target.value)}
                  className="w-full bg-transparent py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  required
                />
              </div>
              {!isSelectedStaffOffline && enabledStaffSlots.length > 0 && !isTimeInsideOpenWindow && (
                <span className="mt-1 block text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  Selected hour ({currentScheduledHm}) is outside open windows — tap an available window above.
                </span>
              )}
            </label>

            {(!expressRebook || showFullDetails) && (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">5. Home Address</span>
              <div className="mt-1.5 flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 focus-within:border-emerald-600">
                <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mr-2 shrink-0" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-transparent py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  required
                />
              </div>
            </label>
            )}
          </div>

          {(!expressRebook || showFullDetails) && (
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Symptoms or Special Requests (Optional)</span>
            <textarea
              rows={2}
              value={symptomsNote}
              onChange={(e) => setSymptomsNote(e.target.value)}
              placeholder="E.g. mild fever, blood sugar fasting test, knee pain…"
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            />
          </label>
          )}

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-emerald-50/70 dark:bg-slate-800/70 px-4 py-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {activePackageDays > 1
                    ? `${activePackageDays}-Day ${selectedService.shortName} Package (${bundleDiscountPct}% Saved)`
                    : isNursingService
                      ? `${selectedNursingPlan.label}${facilitiesFeeInr > 0 ? ' + Facilities' : ''}`
                      : qualificationDoctorFee && !selectedProcedure
                        ? `${selectedStaff?.qualificationLevel === 'postgraduate' ? 'Post-Graduate' : 'Graduate'} Doctor Visit + Facilities`
                        : 'Standard Service + Facilities'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  100% settles to clinician · 0% commission · ₹49/mo is platform access only
                </div>
              </div>
              <div className="text-right">
                <div className="text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-300">₹{payableInr}</div>
                {activePackageDays > 1 ? (
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums font-medium">
                    {activePackageDays} × ₹{singleSessionTotalInr} · Saved ₹{bundleSavingsInr}
                  </div>
                ) : (
                  facilitiesFeeInr > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      ₹{basePriceInr} base + ₹{facilitiesFeeInr} facilities
                    </div>
                  )
                )}
              </div>
            </div>
            <div className="border-t border-[#DCE5DF] dark:border-slate-700 pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <span>Platform fee (held · debited on delivery)</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                ₹5 you + ₹5 provider (₹10 total) · Wallet: ₹{currentUser.walletBalanceInr}
              </span>
            </div>
          </div>

          {currentUser.walletLocked && (
            <label className="block rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/40 p-3.5">
              <span className="text-xs font-semibold text-amber-950 dark:text-amber-200 block">
                Wallet Locked · Enter 4-Digit Verification Safety Lock Code
              </span>
              <input
                type="password"
                maxLength={4}
                value={safetyPin}
                onChange={(e) => setSafetyPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4-digit Safety Lock Code"
                className="mt-2 w-full rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-mono tracking-widest text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                required
              />
            </label>
          )}

          <label className="flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={safetyAck}
              onChange={(e) => setSafetyAck(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-600"
            />
            <span>
              I confirm accurate symptom &amp; allergy disclosure, understand Grow-Life is non-ICU doorstep care (call 108/112 for emergencies), and accept the{' '}
              {onOpenPolicies ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPolicies();
                  }}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 underline"
                >
                  Zero-Negligence Policy
                </button>
              ) : (
                'Zero-Negligence Policy'
              )}
              .
            </span>
          </label>

          <button
            type="submit"
            data-ripple="emerald"
            disabled={
              submitting ||
              !isMember ||
              walletLow ||
              isSelectedStaffOffline ||
              enabledStaffSlots.length === 0 ||
              !isTimeInsideOpenWindow
            }
            className="grow-life-ripple grow-life-press flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 py-3.5 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 transition-colors min-h-[48px]"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting ? 'Preparing Checkout…' : `Continue to Pay ₹${payableInr}`}
          </button>
        </form>
      </div>
    </SwipeDismissSheet>
  );
};
