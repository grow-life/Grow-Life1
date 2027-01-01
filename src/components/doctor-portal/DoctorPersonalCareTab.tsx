import React, { useMemo, useState } from 'react';
import {
  MapPin,
  MessageSquare,
  XCircle,
} from 'lucide-react';
import {
  DoorstepVisitStatusBadge,
  MotionSection,
  MotionServiceCard,
  MotionServiceGrid,
} from '../MotionCard.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import {
  SERVICE_BUTTON_GRADIENTS,
  SERVICE_FALLBACK_GRADIENTS,
  SERVICE_ICONS as PATIENT_SERVICE_ICONS,
  SERVICE_ICON_BADGES,
  resolveCareServiceImage,
} from '../overview/overviewConstants.tsx';
import { AppointmentProgressStepper } from '../overview/AppointmentProgressStepper.tsx';
import {
  countPriorPatientCasualCancellations,
  getCancellationOutcomePreview,
  PATIENT_CANCELLATION_REASON_OPTIONS,
} from '../../utils/cancellationReasons.ts';
import type {
  CancellationDetails,
  NursingCareDuration,
  ServiceCategoryId,
  ServiceOffering,
  StaffMember,
  UserProfile,
  VisitRecord,
} from '../../types/grow-life.ts';

export interface DoctorPersonalCareTabProps {
  currentUser: UserProfile | null;
  services: ServiceOffering[];
  staffList: StaffMember[];
  visits: VisitRecord[];
  personalBookedVisits: VisitRecord[];
  favoriteStaffIds: string[];
  onBookSelfService: (
    serviceId: ServiceCategoryId,
    staffId?: string,
    nursingPlan?: NursingCareDuration,
  ) => void;
  onTrackPersonalService: (staffId: string) => void;
  onCancelPersonalVisit?: (
    visitId: string,
    reasonCode: CancellationDetails['reasonCode'],
    reasonLabel?: string,
  ) => Promise<void>;
  onOpenVisitChat?: (opts: { staffId: string; patientId?: string; visitId?: string }) => void;
}

export const DoctorPersonalCareTab: React.FC<DoctorPersonalCareTabProps> = ({
  currentUser,
  services,
  staffList,
  visits,
  personalBookedVisits,
  favoriteStaffIds,
  onBookSelfService,
  onTrackPersonalService,
  onCancelPersonalVisit,
  onOpenVisitChat,
}) => {
  const [serviceImgFailed, setServiceImgFailed] = useState<Record<string, boolean>>({});
  const [personalCancelVisitId, setPersonalCancelVisitId] = useState<string | null>(null);
  const [personalCancelReason, setPersonalCancelReason] =
    useState<CancellationDetails['reasonCode']>('rescheduled_early');
  const [personalCancelNote, setPersonalCancelNote] = useState('');
  const [personalCancelBusyId, setPersonalCancelBusyId] = useState<string | null>(null);
  const [personalCancelError, setPersonalCancelError] = useState<string | null>(null);

  const favoriteCliniciansForSelf = useMemo(
    () =>
      staffList.filter(
        (s) =>
          s.verificationStatus === 'verified' &&
          s.id !== currentUser?.staffId &&
          favoriteStaffIds.includes(s.id),
      ),
    [staffList, currentUser?.staffId, favoriteStaffIds],
  );

  return (
    <div className="space-y-6">
      <MotionSection
        delayIndex={1}
        className="rounded-3xl border border-[#DCE5DF] bg-white p-5 sm:p-6 space-y-5 shadow-xs dark:border-slate-700/80 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
              Self-Care Booking Desk · Separate from Your Patient Visits
            </p>
            <h2 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              Book a Doctor, Nurse, Physio or Lab Visit for Yourself
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            0% commission · Member Care Pass pricing
          </span>
        </div>

        <MotionServiceGrid
          key="self-book-service-catalog"
          staggerInterval={0.055}
          delayChildren={0.03}
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4"
        >
          {services.map((svc) => {
            const resolvedImageUrl = resolveCareServiceImage(svc);
            const includesHighlight =
              svc.includes && svc.includes.length > 0
                ? svc.includes.slice(0, 2).join(' · ')
                : null;
            const hasMemberDiscount =
              typeof svc.memberPriceInr === 'number' &&
              typeof svc.standardPriceInr === 'number' &&
              svc.memberPriceInr < svc.standardPriceInr;

            return (
              <MotionServiceCard
                key={`self-book-${svc.id}`}
                data-testid={`self-book-card-${svc.id}`}
                className="group flex flex-col justify-between rounded-3xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grow-life-bento-card grow-life-service-card"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {!serviceImgFailed[svc.id] ? (
                      <>
                        <img
                          src={resolvedImageUrl}
                          alt={svc.name}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setServiceImgFailed((prev) => ({ ...prev, [svc.id]: true }))
                          }
                          className="h-full w-full object-cover grow-life-media-zoom"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent transition-opacity duration-300 group-hover:from-slate-950/85"
                        />
                        <div aria-hidden="true" className="grow-life-media-sheen" />
                        <div className="pointer-events-none absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2 text-white">
                          <span className="text-[11px] font-medium tracking-tight text-white/95 truncate drop-shadow-xs">
                            {svc.includes?.[0] || svc.shortName}
                          </span>
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-200 whitespace-nowrap shrink-0">
                            {svc.id === 'nursing-care'
                              ? '1x · 12h · 24h'
                              : `${svc.durationMinutes} min`}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div
                        className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br ${SERVICE_FALLBACK_GRADIENTS[svc.id]} px-4 text-center text-white`}
                      >
                        <span
                          className={`flex h-11 w-11 items-center justify-center rounded-2xl ring-2 ring-white/30 ${SERVICE_ICON_BADGES[svc.id]}`}
                          aria-hidden="true"
                        >
                          {PATIENT_SERVICE_ICONS[svc.id]}
                        </span>
                        <span className="text-xs font-bold tracking-tight">{svc.name}</span>
                      </div>
                    )}
                    <span
                      className={`absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl shadow-md ring-2 ring-white/85 backdrop-blur-md transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3 ${SERVICE_ICON_BADGES[svc.id]}`}
                      aria-hidden="true"
                    >
                      {PATIENT_SERVICE_ICONS[svc.id]}
                    </span>
                  </div>

                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>
                        {svc.id === 'nursing-care'
                          ? '1x · 12h · 24h'
                          : `${svc.durationMinutes} mins`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {svc.id === 'doctor-visit'
                          ? '₹399–₹849 by qualification'
                          : svc.id === 'nursing-care'
                            ? '₹399 – ₹2,699 by care hours'
                            : `Member ₹${svc.memberPriceInr}`}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors">
                      {svc.name}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {svc.tagline}
                    </p>
                    {includesHighlight && (
                      <p className="mt-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {includesHighlight}
                      </p>
                    )}

                    {svc.id === 'nursing-care' && (
                      <div className="mt-3 grid grid-cols-3 gap-1.5">
                        {(
                          svc.nursingPlanOptions || [
                            { id: 'one-time' as const, shortLabel: 'One-Time', priceInr: 399 },
                            { id: 'full-care-12h' as const, shortLabel: 'Full 12 Hrs', priceInr: 1499 },
                            { id: 'full-care-24h' as const, shortLabel: 'Full 24 Hrs', priceInr: 2699 },
                          ]
                        ).map((tier) => (
                          <button
                            key={`self-${tier.id}`}
                            type="button"
                            data-testid={`self-book-nursing-tier-${tier.id}`}
                            onClick={() => {
                              triggerHapticTap('medium');
                              onBookSelfService('nursing-care', undefined, tier.id);
                            }}
                            className="rounded-xl border border-rose-200 dark:border-rose-700/70 bg-rose-50/70 dark:bg-rose-950/35 px-2 py-2 text-left hover:border-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-900/40 transition-colors grow-life-press"
                          >
                            <span className="block text-[10px] font-semibold text-rose-900 dark:text-rose-200 truncate">
                              {tier.shortLabel}
                            </span>
                            <span className="block font-mono text-xs font-bold tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
                              ₹{tier.priceInr}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between gap-2 bg-[#F9FBFA] dark:bg-slate-800/70">
                  <div className="min-w-0">
                    <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                      {svc.id === 'doctor-visit'
                        ? 'Starts at (MBBS/BHMS/BAMS)'
                        : svc.id === 'nursing-care'
                          ? 'One-Time to 24h Full Care'
                          : 'Member Care Pass Price'}
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {svc.id === 'doctor-visit'
                          ? '₹399 – ₹849'
                          : svc.id === 'nursing-care'
                            ? '₹399 – ₹2,699'
                            : `₹${svc.memberPriceInr}`}
                      </span>
                      {hasMemberDiscount &&
                        svc.id !== 'doctor-visit' &&
                        svc.id !== 'nursing-care' && (
                          <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 line-through">
                            ₹{svc.standardPriceInr}
                          </span>
                        )}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`self-book-btn-${svc.id}`}
                    onClick={() => {
                      triggerHapticTap('medium');
                      onBookSelfService(svc.id);
                    }}
                    className={`rounded-xl bg-gradient-to-r ${SERVICE_BUTTON_GRADIENTS[svc.id]} px-4 py-2.5 text-xs font-semibold text-white hover:brightness-105 shadow-sm transition-all min-h-[44px] whitespace-nowrap shrink-0 grow-life-press`}
                  >
                    Book Now
                  </button>
                </div>
              </MotionServiceCard>
            );
          })}
        </MotionServiceGrid>

        {favoriteCliniciansForSelf.length > 0 && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2.5">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              My Saved Favorite Care Staff for 1-Tap Personal Rebook ({favoriteCliniciansForSelf.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {favoriteCliniciansForSelf.map((fav) => (
                <div
                  key={`self-fav-${fav.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] bg-[#F9FBFA] px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {fav.growLifeUserId || fav.id}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">{fav.name}</span>
                  <button
                    type="button"
                    onClick={() => onBookSelfService(fav.serviceIds[0] || 'doctor-visit', fav.id)}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    Rebook
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </MotionSection>

      <MotionSection
        delayIndex={2}
        className="rounded-3xl border border-[#DCE5DF] bg-white p-5 sm:p-6 space-y-4 shadow-xs dark:border-slate-700/80 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Visits I Booked for Myself ({personalBookedVisits.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track clinicians coming to your doorstep on a separate live tracking map so patient navigation stays isolated.
            </p>
          </div>
        </div>

        {personalBookedVisits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCE5DF] bg-[#F9FBFA] p-6 text-center space-y-2 dark:border-slate-700 dark:bg-slate-800">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              You have not booked any personal visits yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Pick any service card above to book a trusted clinician to your own home.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {personalBookedVisits.map((pv) => {
              const isPvLive = pv.status === 'en_route' || pv.status === 'in_progress';
              const canCancelPv =
                (pv.status === 'scheduled' || pv.status === 'en_route' || pv.status === 'in_progress') &&
                Boolean(onCancelPersonalVisit);
              const isCancelPanelOpen = personalCancelVisitId === pv.id;
              const priorPersonalCancels = countPriorPatientCasualCancellations(
                visits,
                pv.patientId,
                pv.id,
              );
              const cancelPreview = getCancellationOutcomePreview(
                personalCancelReason,
                pv.status,
                pv.amountPaidInr,
                priorPersonalCancels,
              );
              return (
                <article
                  key={`personal-${pv.id}`}
                  data-testid={`personal-visit-card-${pv.id}`}
                  className={`overflow-hidden rounded-2xl border p-4 space-y-3 transition-colors duration-200 ${
                    isPvLive
                      ? 'border-emerald-300/85 bg-emerald-50/55 dark:border-emerald-700/70 dark:bg-emerald-950/30'
                      : 'border-[#DCE5DF] bg-[#F9FBFA] dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <DoorstepVisitStatusBadge
                          status={pv.status}
                          label={
                            pv.status === 'in_progress'
                              ? 'Arrived · At Doorstep'
                              : pv.status === 'en_route'
                                ? 'En Route · Live GPS'
                                : pv.status === 'completed'
                                  ? 'Completed'
                                  : pv.status === 'cancelled'
                                    ? 'Cancelled'
                                    : 'Confirmed'
                          }
                          size="xs"
                          testId={`personal-visit-status-badge-${pv.id}`}
                        />
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(pv.scheduledAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{pv.id}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {pv.serviceName} with {pv.staffName}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {pv.address} · ₹{pv.amountPaidInr}
                        {pv.routeMetrics ? ` · Coming in ~${pv.routeMetrics.etaMinutes} min (${pv.routeMetrics.distanceKm} km)` : ''}
                      </p>
                    </div>
                    <div className="w-full sm:w-auto min-w-0 flex flex-wrap items-center gap-2">
                      {onOpenVisitChat && pv.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenVisitChat({
                              staffId: pv.staffId,
                              patientId: pv.patientId,
                              visitId: pv.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 whitespace-nowrap min-h-[42px]"
                        >
                          <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Profile &amp; Chat
                        </button>
                      )}
                      {pv.status !== 'completed' && pv.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => onTrackPersonalService(pv.staffId)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2.5 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap min-h-[42px]"
                        >
                          <MapPin className="w-4 h-4" />
                          Track Coming Clinician →
                        </button>
                      )}
                      {canCancelPv && (
                        <button
                          type="button"
                          data-testid={`personal-cancel-trigger-${pv.id}`}
                          onClick={() => {
                            setPersonalCancelError(null);
                            if (isCancelPanelOpen) {
                              setPersonalCancelVisitId(null);
                            } else {
                              setPersonalCancelVisitId(pv.id);
                              setPersonalCancelReason('rescheduled_early');
                              setPersonalCancelNote('');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-700/80 dark:bg-rose-950/50 dark:text-rose-200 whitespace-nowrap min-h-[42px]"
                        >
                          <XCircle className="w-4 h-4" />
                          Cancel Visit
                        </button>
                      )}
                    </div>
                  </div>

                  <AppointmentProgressStepper status={pv.status} />

                  {isCancelPanelOpen && canCancelPv && onCancelPersonalVisit && (
                    <div
                      data-testid={`personal-cancel-panel-${pv.id}`}
                      className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 space-y-2.5 dark:border-rose-800/70 dark:bg-rose-950/35"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={`personal-cancel-reason-${pv.id}`}
                          className="text-xs font-semibold text-rose-900 dark:text-rose-200"
                        >
                          Select cancellation reason
                        </label>
                        <span
                          data-testid={`personal-cancel-preview-${pv.id}`}
                          className={`text-[11px] font-semibold tabular-nums ${
                            cancelPreview.penaltyInr > 0
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          {cancelPreview.summaryText}
                        </span>
                      </div>
                      <select
                        id={`personal-cancel-reason-${pv.id}`}
                        data-testid={`personal-cancel-reason-${pv.id}`}
                        value={personalCancelReason}
                        onChange={(e) =>
                          setPersonalCancelReason(
                            e.target.value as CancellationDetails['reasonCode'],
                          )
                        }
                        className="w-full rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
                      >
                        {PATIENT_CANCELLATION_REASON_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={personalCancelNote}
                        onChange={(e) => setPersonalCancelNote(e.target.value)}
                        maxLength={140}
                        placeholder="Optional details for your care record or clinician..."
                        className="w-full rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
                      />
                      {personalCancelError && (
                        <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                          {personalCancelError}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid={`personal-cancel-confirm-${pv.id}`}
                          disabled={personalCancelBusyId === pv.id}
                          onClick={async () => {
                            setPersonalCancelBusyId(pv.id);
                            setPersonalCancelError(null);
                            try {
                              await onCancelPersonalVisit(
                                pv.id,
                                personalCancelReason,
                                personalCancelNote.trim() || undefined,
                              );
                              setPersonalCancelVisitId(null);
                              setPersonalCancelNote('');
                            } catch (err) {
                              setPersonalCancelError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to cancel this visit right now.',
                              );
                            } finally {
                              setPersonalCancelBusyId(null);
                            }
                          }}
                          className="inline-flex items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
                        >
                          {personalCancelBusyId === pv.id ? 'Cancelling...' : 'Confirm Cancellation'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPersonalCancelVisitId(null);
                            setPersonalCancelError(null);
                          }}
                          className="inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
                        >
                          Keep Visit
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </MotionSection>
    </div>
  );
};
