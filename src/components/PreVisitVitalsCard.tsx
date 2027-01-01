import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  HeartPulse,
  Image as ImageIcon,
  Stethoscope,
  Thermometer,
  X,
} from 'lucide-react';
import type { VisitRecord } from '../types/grow-life.ts';

interface PreVisitVitalsCardProps {
  visit: VisitRecord;
  viewerRole: 'patient' | 'clinician';
  onEditVitals?: (visit: VisitRecord) => void;
}

export const PRE_VISIT_ELIGIBLE_SERVICES = new Set([
  'doctor-visit',
  'nursing-care',
  'ambulance-service',
]);

export const PreVisitVitalsCard: React.FC<PreVisitVitalsCardProps> = ({
  visit,
  viewerRole,
  onEditVitals,
}) => {
  const [photoExpanded, setPhotoExpanded] = useState(false);
  const vitals = visit.preVisitVitals;
  const isEligibleService = PRE_VISIT_ELIGIBLE_SERVICES.has(visit.serviceId);
  const canEdit =
    viewerRole === 'patient' &&
    Boolean(onEditVitals) &&
    isEligibleService &&
    (visit.status === 'scheduled' || visit.status === 'en_route');

  if (!vitals && !canEdit) {
    return null;
  }

  if (!vitals && canEdit && onEditVitals) {
    return (
      <div
        data-testid={`pre-visit-vitals-cta-${visit.id}`}
        className="mt-2 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-dashed border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/50 dark:bg-emerald-950/25 px-3.5 py-2.5 text-xs"
      >
        <div className="min-w-0">
          <p className="font-semibold text-emerald-950 dark:text-emerald-200">
            Optional 30-Second Pre-Visit Vitals &amp; Old Rx
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Share Temp, BP, SpO₂, or a previous prescription photo so {visit.staffName} is ready before stepping inside.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onEditVitals(visit)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[44px] shrink-0"
        >
          <Camera className="w-3.5 h-3.5" />
          Add Vitals / Rx
        </button>
      </div>
    );
  }

  if (!vitals) return null;

  const lowSpo2 = vitals.spo2Pct !== undefined && vitals.spo2Pct < 94;

  return (
    <div
      data-testid={`pre-visit-vitals-card-${visit.id}`}
      className={`mt-2 rounded-2xl border p-3.5 text-xs space-y-2.5 ${
        lowSpo2
          ? 'border-rose-300 dark:border-rose-700/80 bg-rose-50/60 dark:bg-rose-950/30'
          : 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/45 dark:bg-emerald-950/25'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity
            className={`w-4 h-4 shrink-0 ${
              lowSpo2
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          />
          <span className="font-bold text-slate-900 dark:text-white">
            {viewerRole === 'clinician'
              ? 'Patient Pre-Visit Vitals & Old Rx (Before Arrival)'
              : 'Shared Pre-Visit Vitals & Rx'}
          </span>
          {lowSpo2 && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
              <AlertTriangle className="w-3 h-3" />
              Low SpO₂
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {new Date(vitals.submittedAt).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {canEdit && onEditVitals && (
            <button
              type="button"
              onClick={() => onEditVitals(visit)}
              className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[32px]"
            >
              Update
            </button>
          )}
        </div>
      </div>

      {/* Structured Vitals Grid */}
      {(vitals.temperatureF ||
        vitals.bloodPressure ||
        vitals.spo2Pct !== undefined ||
        vitals.heartRateBpm !== undefined) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {vitals.temperatureF && (
            <div className="rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2">
              <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <Thermometer className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                Temp
              </span>
              <span className="mt-0.5 block font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {vitals.temperatureF}°F
              </span>
            </div>
          )}

          {vitals.bloodPressure && (
            <div className="rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2">
              <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <HeartPulse className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                BP
              </span>
              <span className="mt-0.5 block font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {vitals.bloodPressure}
              </span>
            </div>
          )}

          {vitals.spo2Pct !== undefined && (
            <div
              className={`rounded-xl border px-2.5 py-2 ${
                lowSpo2
                  ? 'border-rose-300 dark:border-rose-700 bg-rose-100/70 dark:bg-rose-950/60'
                  : 'border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900'
              }`}
            >
              <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <Activity
                  className={`w-3 h-3 ${
                    lowSpo2
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-teal-600 dark:text-teal-400'
                  }`}
                />
                SpO₂
              </span>
              <span
                className={`mt-0.5 block font-mono text-sm font-bold tabular-nums ${
                  lowSpo2
                    ? 'text-rose-800 dark:text-rose-200'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {vitals.spo2Pct}%
              </span>
            </div>
          )}

          {vitals.heartRateBpm !== undefined && (
            <div className="rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2">
              <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <Stethoscope className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                Pulse
              </span>
              <span className="mt-0.5 block font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {vitals.heartRateBpm} bpm
              </span>
            </div>
          )}
        </div>
      )}

      {vitals.symptomTags && vitals.symptomTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {vitals.symptomTags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {vitals.notes && (
        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
          <span className="font-semibold text-slate-900 dark:text-white">Patient Note: </span>
          {vitals.notes}
        </p>
      )}

      {vitals.prescriptionPhotoDataUrl && (
        <div className="flex items-center gap-3 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5">
          <button
            type="button"
            onClick={() => setPhotoExpanded(true)}
            data-testid={`pre-visit-rx-thumb-${visit.id}`}
            className="h-14 w-14 rounded-lg overflow-hidden border border-[#D5E2DA] dark:border-slate-700 shrink-0 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <img
              src={vitals.prescriptionPhotoDataUrl}
              alt={vitals.prescriptionPhotoName || 'Previous prescription photo'}
              className="h-full w-full object-cover"
            />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <ImageIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">
                {vitals.prescriptionPhotoName || 'Previous Prescription Photo'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPhotoExpanded(true)}
              className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Tap to inspect full prescription
            </button>
          </div>
        </div>
      )}

      {photoExpanded && vitals.prescriptionPhotoDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full previous prescription photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setPhotoExpanded(false)}
        >
          <div
            className="relative max-w-2xl w-full rounded-2xl border border-slate-700 bg-slate-900 p-3 shadow-2xl space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-white truncate">
                {vitals.prescriptionPhotoName || 'Previous Prescription Photo'} · {visit.patientName}
              </span>
              <button
                type="button"
                onClick={() => setPhotoExpanded(false)}
                aria-label="Close prescription photo preview"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={vitals.prescriptionPhotoDataUrl}
              alt={vitals.prescriptionPhotoName || 'Previous prescription full view'}
              className="max-h-[78vh] w-full rounded-xl object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
