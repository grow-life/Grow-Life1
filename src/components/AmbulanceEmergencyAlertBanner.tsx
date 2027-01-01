import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ambulance,
  CheckCircle2,
  MapPin,
  Navigation,
  Siren,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  playAmbulanceSirenBurst,
  startAmbulanceSirenLoop,
  stopAmbulanceSirenLoop,
} from '../utils/alertSoundEngine.ts';

export interface IncomingEmergencyDispatchItem {
  id: string;
  staffId: string;
  patientName: string;
  serviceName: string;
  address: string;
  symptomsSummary: string;
  amountPaidInr: number;
  etaMinutes?: number;
  distanceKm?: number;
  vehicleNumber?: string;
  canRespond: boolean;
}

interface AmbulanceEmergencyAlertBannerProps {
  calls: IncomingEmergencyDispatchItem[];
  busyKey?: string | null;
  onAcceptDispatch?: (call: IncomingEmergencyDispatchItem) => Promise<void>;
  onDeclineDispatch?: (call: IncomingEmergencyDispatchItem) => Promise<void>;
  onInspectCall?: (call: IncomingEmergencyDispatchItem) => void;
  inspectButtonLabel?: string;
  onShowToast?: (msg: string) => void;
}

export const AmbulanceEmergencyAlertBanner: React.FC<AmbulanceEmergencyAlertBannerProps> = ({
  calls,
  busyKey,
  onAcceptDispatch,
  onDeclineDispatch,
  onInspectCall,
  inspectButtonLabel = 'Open Fleet Map',
  onShowToast,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [sirenMuted, setSirenMuted] = useState(false);
  const [sirenActive, setSirenActive] = useState(false);
  const [sirenCycleCount, setSirenCycleCount] = useState(0);
  const prevCallIdsRef = useRef<Set<string>>(new Set());

  const callIdsSignature = useMemo(() => calls.map((c) => c.id).join('|'), [calls]);

  // Keep selected index valid when queue size shrinks
  useEffect(() => {
    if (calls.length === 0) {
      setSelectedIndex(0);
      return;
    }
    setSelectedIndex((prev) => (prev >= calls.length ? 0 : prev));
  }, [calls.length]);

  // Auto-rearm siren whenever a brand-new incoming emergency dispatch call arrives
  useEffect(() => {
    const currentIds = new Set(calls.map((c) => c.id));
    let hasNewCall = false;
    for (const id of currentIds) {
      if (!prevCallIdsRef.current.has(id)) {
        hasNewCall = true;
        break;
      }
    }
    prevCallIdsRef.current = currentIds;
    if (hasNewCall && calls.length > 0) {
      setSirenMuted(false);
      setSelectedIndex(0);
    }
  }, [callIdsSignature, calls]);

  // Manage high-priority repeating siren loop while unacknowledged calls are present & unmuted
  useEffect(() => {
    if (calls.length === 0 || sirenMuted) {
      stopAmbulanceSirenLoop();
      setSirenActive(false);
      return;
    }

    setSirenActive(true);
    const stopLoop = startAmbulanceSirenLoop({
      intervalMs: 2800,
      loud: true,
      onCycle: () => {
        setSirenCycleCount((c) => c + 1);
      },
    });

    return () => {
      stopLoop();
      setSirenActive(false);
    };
  }, [calls.length, sirenMuted, callIdsSignature]);

  if (calls.length === 0) {
    return null;
  }

  const activeCall = calls[selectedIndex] || calls[0];
  const isAcceptBusy = busyKey === `decision-${activeCall.id}-accept` || busyKey === activeCall.id;
  const isDeclineBusy = busyKey === `decision-${activeCall.id}-reject` || busyKey === activeCall.id;

  const handleToggleMute = () => {
    if (sirenMuted) {
      setSirenMuted(false);
      onShowToast?.('Emergency dispatch siren alert re-armed.');
    } else {
      stopAmbulanceSirenLoop();
      setSirenMuted(true);
      setSirenActive(false);
      onShowToast?.('Siren audio silenced for current queue. Flashing alert stays visible.');
    }
  };

  const handleTestSiren = () => {
    playAmbulanceSirenBurst({ force: true, loud: true });
    setSirenCycleCount((c) => c + 1);
    onShowToast?.('Emergency ambulance siren alert tested.');
  };

  return (
    <section
      role="alert"
      aria-live="assertive"
      aria-label="Incoming emergency ambulance dispatch alert"
      data-testid="ambulance-emergency-siren-banner"
      data-siren-active={sirenActive ? 'true' : 'false'}
      data-siren-muted={sirenMuted ? 'true' : 'false'}
      className="relative overflow-hidden rounded-2xl border-2 border-rose-600 dark:border-rose-500 bg-gradient-to-br from-rose-50 via-white to-amber-50/90 dark:from-[#2B0711] dark:via-slate-950 dark:to-[#241305] p-4 sm:p-5 shadow-md"
    >
      {/* Compositor-only flashing emergency perimeter + alert bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-inset ring-rose-500/80 dark:ring-rose-400/80 bg-gradient-to-r from-rose-500/14 via-amber-400/12 to-rose-500/14 dark:from-rose-500/20 dark:via-amber-500/15 dark:to-rose-500/20 grow-life-siren-banner-flash"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none relative mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-200 dark:bg-rose-950"
      >
        <div className="h-full w-full bg-gradient-to-r from-rose-600 via-amber-500 to-red-600 grow-life-siren-banner-flash" />
      </div>

      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Siren Beacon + Dispatch Details */}
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-600 text-white shadow-sm">
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-2xl border-2 border-rose-500 dark:border-rose-400 grow-life-siren-beacon-ring"
            />
            <Siren className="relative w-6 h-6" />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-rose-700 dark:text-rose-300">
              <span>
                INCOMING EMERGENCY DISPATCH
                {calls.length > 1 ? ` (${calls.length} QUEUED)` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-amber-800 dark:text-amber-300">
                {sirenMuted ? 'SIREN MUTED' : sirenActive ? `SIREN ACTIVE (${sirenCycleCount})` : 'PRIORITY ALERT'}
              </span>
              {activeCall.vehicleNumber && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    {activeCall.vehicleNumber}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {activeCall.patientName} · {activeCall.serviceName}
              </h3>
              <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                ₹{activeCall.amountPaidInr} · 0% comm.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1 font-medium">
                <MapPin className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                {activeCall.address}
              </span>
              {(activeCall.etaMinutes !== undefined || activeCall.distanceKm !== undefined) && (
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-rose-800 dark:text-rose-300 font-semibold">
                  <Navigation className="w-3.5 h-3.5 shrink-0" />
                  {activeCall.distanceKm !== undefined ? `${activeCall.distanceKm} km · ` : ''}
                  ETA {activeCall.etaMinutes ?? 10} min
                </span>
              )}
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeCall.symptomsSummary}
            </p>

            {calls.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {calls.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold font-mono transition-colors ${
                      idx === selectedIndex
                        ? 'bg-rose-700 text-white'
                        : 'border border-rose-300 dark:border-rose-700 bg-white/80 dark:bg-slate-900 text-rose-900 dark:text-rose-200 hover:bg-rose-100'
                    }`}
                  >
                    #{idx + 1} · {c.patientName.split(' ')[0]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Audio Controls + Immediate Dispatch Response */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTestSiren}
            aria-label="Test emergency siren sound"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 px-3 py-2 text-xs font-semibold text-amber-950 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 min-h-[42px] whitespace-nowrap shrink-0"
          >
            <Ambulance className="w-3.5 h-3.5" />
            Test Siren
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={sirenMuted}
            aria-label={sirenMuted ? 'Enable siren alert sound' : 'Mute siren alert sound'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px] whitespace-nowrap shrink-0"
          >
            {sirenMuted ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Enable Siren
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                Mute Siren
              </>
            )}
          </button>

          {onInspectCall && (
            <button
              type="button"
              onClick={() => onInspectCall(activeCall)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-rose-900 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/50 min-h-[42px] whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5" />
              {inspectButtonLabel}
            </button>
          )}

          {activeCall.canRespond && onDeclineDispatch && (
            <button
              type="button"
              data-testid="siren-banner-decline-btn"
              disabled={isAcceptBusy || isDeclineBusy}
              onClick={() => {
                stopAmbulanceSirenLoop();
                void onDeclineDispatch(activeCall);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400 dark:border-rose-600 bg-rose-100 dark:bg-rose-950/60 px-3.5 py-2 text-xs font-semibold text-rose-900 dark:text-rose-200 hover:bg-rose-200 dark:hover:bg-rose-900/60 min-h-[42px] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <XCircle className="w-3.5 h-3.5" />
              {isDeclineBusy ? 'Shifting…' : 'Shift to Backup'}
            </button>
          )}

          {activeCall.canRespond && onAcceptDispatch && (
            <button
              type="button"
              data-testid="siren-banner-accept-btn"
              disabled={isAcceptBusy || isDeclineBusy}
              onClick={() => {
                stopAmbulanceSirenLoop();
                void onAcceptDispatch(activeCall);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-sm min-h-[42px] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isAcceptBusy ? 'Dispatching…' : 'Confirm & Dispatch'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
