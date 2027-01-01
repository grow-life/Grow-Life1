import type { CancellationDetails, VisitRecord, VisitStatus } from '../types/grow-life.ts';

export const CANCELLATION_FEE_PERCENT = 3;
export const FREE_CANCELLATION_ALLOWANCE = 2;

export interface CancellationReasonOption {
  code: CancellationDetails['reasonCode'];
  label: string;
  tag: string;
  impactSummary: string;
  tone: 'provider' | 'justified' | 'unjustified';
  isStrongReason: boolean;
}

export const PATIENT_CANCELLATION_REASON_OPTIONS: CancellationReasonOption[] = [
  {
    code: 'rescheduled_early',
    label: 'Schedule Changed / Need to Reschedule',
    tag: '₹0 Within 2 Free Cancels · 3% Fee After',
    impactSummary:
      '100% refund on your first 2 early cancellations. Repeated cancellations or cancelling while en route incurs a 3% cancellation charge.',
    tone: 'justified',
    isStrongReason: false,
  },
  {
    code: 'incorrect_booking_details',
    label: 'Booked Wrong Time Slot, Service, or Address',
    tag: 'Booking Correction · 3% Fee After 2 Free Cancels',
    impactSummary:
      'Full refund within your first 2 early cancellations so you can rebook cleanly; 3% fee applies on frequent or post-dispatch cancellations.',
    tone: 'justified',
    isStrongReason: false,
  },
  {
    code: 'symptoms_resolved',
    label: 'Patient Recovered / Visit No Longer Needed',
    tag: '₹0 Within 2 Free Cancels · 3% Fee After',
    impactSummary:
      'Full refund prior to dispatch within your free allowance; 3% cancellation fee applies after 2 casual cancellations or while en route.',
    tone: 'justified',
    isStrongReason: false,
  },
  {
    code: 'medical_emergency_108',
    label: 'Medical Emergency / Hospital 108 Escalation',
    tag: 'Strong Reason · Always 100% Refund (0% Fee)',
    impactSummary:
      'Exempt strong medical reason — zero cancellation charge at any stage · 100% escrow refund.',
    tone: 'justified',
    isStrongReason: true,
  },
  {
    code: 'provider_delayed_over_30m',
    label: 'Clinician Delayed Over 30 Minutes',
    tag: 'Strong Provider Reason · 100% Refund (0% Fee)',
    impactSummary:
      '0% fee · ₹0 wallet fee debited · 100% instant refund · Provider penalized ₹50 & Strike.',
    tone: 'provider',
    isStrongReason: true,
  },
  {
    code: 'provider_no_show',
    label: 'Clinician No-Show / Unreachable',
    tag: 'Strong Provider Reason · 100% Refund (0% Fee)',
    impactSummary:
      '0% fee · ₹0 wallet fee debited · 100% instant refund · Provider penalized ₹50, -0.25 rating & Strike.',
    tone: 'provider',
    isStrongReason: true,
  },
  {
    code: 'random_reason',
    label: 'Changed Mind / Personal / Random Reason',
    tag: 'No Strong Reason · 3% Cancellation Charge',
    impactSummary:
      'Without a strong medical or provider reason, a 3% cancellation charge is deducted from the refund amount.',
    tone: 'unjustified',
    isStrongReason: false,
  },
  {
    code: 'last_minute_unjustified',
    label: 'Last-Minute Cancellation While Clinician En Route',
    tag: 'En-Route Cancel · 3% Cancellation Charge',
    impactSummary:
      '3% cancellation charge deducted from the refund amount when cancelling after dispatch without an emergency.',
    tone: 'unjustified',
    isStrongReason: false,
  },
];

export function isStrongExemptCancellationReason(
  reasonCode: CancellationDetails['reasonCode'],
): boolean {
  return (
    reasonCode === 'provider_no_show' ||
    reasonCode === 'provider_delayed_over_30m' ||
    reasonCode === 'clinician_cancelled' ||
    reasonCode === 'medical_emergency_108'
  );
}

export function countPriorPatientCasualCancellations(
  visits: VisitRecord[],
  patientId: string,
  excludeVisitId?: string,
): number {
  return visits.filter((v) => {
    if (excludeVisitId && v.id === excludeVisitId) return false;
    if (v.patientId !== patientId || v.status !== 'cancelled') return false;
    const info = v.cancellationInfo;
    if (!info) return false;
    if (info.cancelledByRole !== 'patient') return false;
    if (info.justification === 'provider_failure') return false;
    if (isStrongExemptCancellationReason(info.reasonCode)) return false;
    return true;
  }).length;
}

export interface CancellationOutcomePreview {
  penaltyInr: number;
  penaltyPercent: number;
  estimatedRefundInr: number;
  justification: CancellationDetails['justification'];
  exceedsFreeCancelAllowance: boolean;
  summaryText: string;
}

export function getCancellationOutcomePreview(
  reasonCode: CancellationDetails['reasonCode'],
  visitStatus: VisitStatus,
  amountPaidInr: number,
  priorPatientCasualCancellations = 0,
): CancellationOutcomePreview {
  const isProviderFailure =
    reasonCode === 'provider_no_show' ||
    reasonCode === 'provider_delayed_over_30m' ||
    reasonCode === 'clinician_cancelled';

  const isStrongReason = isStrongExemptCancellationReason(reasonCode);
  const isInTransit = visitStatus === 'en_route' || visitStatus === 'in_progress';
  const isRandomOrLastMinute =
    reasonCode === 'random_reason' ||
    reasonCode === 'last_minute_unjustified' ||
    reasonCode === 'patient_unavailable_on_arrival';
  const exceedsFreeCancelAllowance = priorPatientCasualCancellations >= FREE_CANCELLATION_ALLOWANCE;

  const isUnjustified =
    !isStrongReason && (isRandomOrLastMinute || isInTransit || exceedsFreeCancelAllowance);

  const penaltyInr = isUnjustified
    ? Number((Math.max(0, amountPaidInr) * (CANCELLATION_FEE_PERCENT / 100)).toFixed(2))
    : 0;
  const penaltyPercent = isUnjustified && penaltyInr > 0 ? CANCELLATION_FEE_PERCENT : 0;
  const estimatedRefundInr = Number(Math.max(0, amountPaidInr - penaltyInr).toFixed(2));
  const justification: CancellationDetails['justification'] = isProviderFailure
    ? 'provider_failure'
    : isUnjustified
      ? 'unjustified_patient'
      : 'justified';

  const summaryText = isProviderFailure
    ? `₹${estimatedRefundInr} full refund · 0% fee (Provider accountability enforced)`
    : isUnjustified
      ? exceedsFreeCancelAllowance
        ? `₹${estimatedRefundInr} auto-refund (${CANCELLATION_FEE_PERCENT}% charge ₹${penaltyInr} · repeat cancel #${priorPatientCasualCancellations + 1})`
        : reasonCode === 'random_reason'
          ? `₹${estimatedRefundInr} auto-refund (${CANCELLATION_FEE_PERCENT}% charge ₹${penaltyInr} · no strong reason)`
          : `₹${estimatedRefundInr} auto-refund (${CANCELLATION_FEE_PERCENT}% cancellation charge ₹${penaltyInr})`
      : `₹${estimatedRefundInr} full auto-refund · ₹0 penalty`;

  return {
    penaltyInr,
    penaltyPercent,
    estimatedRefundInr,
    justification,
    exceedsFreeCancelAllowance,
    summaryText,
  };
}
