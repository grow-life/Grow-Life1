import React, { useEffect, useRef, useState } from 'react';
import {
  Ambulance,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { StaffMember, UserProfile, VisitRecord } from '../types/grow-life.ts';
import { triggerHapticTap } from '../utils/haptics.ts';
import { DoorstepVisitStatusBadge, LivePulseIndicator } from './MotionCard.tsx';

export type VisitModalMode = 'visit_info' | 'voice_call';

interface VisitInfoAndCallModalProps {
  open: boolean;
  mode: VisitModalMode;
  visit: VisitRecord | null;
  staff?: StaffMember | null;
  currentUser: UserProfile | null;
  helplinePhone?: string;
  onClose: () => void;
  onSwitchMode: (mode: VisitModalMode) => void;
  onTrackVisit?: (staffId: string) => void;
  onOpenChat?: (staffId: string, visitId?: string, patientId?: string) => void;
  onJumpToVisitsTab?: (visitId: string) => void;
}

function formatCallDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VisitInfoAndCallModal: React.FC<VisitInfoAndCallModalProps> = ({
  open,
  mode,
  visit,
  staff,
  currentUser,
  helplinePhone = '+91-80-4568-9201',
  onClose,
  onSwitchMode,
  onTrackVisit,
  onOpenChat,
  onJumpToVisitsTab,
}) => {
  const [callState, setCallState] = useState<'connecting' | 'connected' | 'ended'>('connecting');
  const [callSeconds, setCallSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const redialTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (redialTimerRef.current !== null) {
      window.clearTimeout(redialTimerRef.current);
      redialTimerRef.current = null;
    }
    if (!open || mode !== 'voice_call') {
      setCallState('connecting');
      setCallSeconds(0);
      setIsMuted(false);
      setIsSpeakerOn(true);
      return;
    }
    setCallState('connecting');
    setCallSeconds(0);
    const connectTimer = window.setTimeout(() => {
      setCallState('connected');
    }, 1100);
    return () => {
      window.clearTimeout(connectTimer);
      if (redialTimerRef.current !== null) {
        window.clearTimeout(redialTimerRef.current);
        redialTimerRef.current = null;
      }
    };
  }, [open, mode, visit?.id, staff?.id]);

  useEffect(() => {
    if (!open || mode !== 'voice_call' || callState !== 'connected') return;
    const tick = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [open, mode, callState]);

  if (!open) return null;

  const partnerName =
    currentUser?.role === 'staff' && visit?.patientName && visit.staffId === currentUser.staffId
      ? visit.patientName
      : staff?.name || visit?.staffName || 'Care Coordinator';

  const partnerSubtitle =
    currentUser?.role === 'staff' && visit?.patientName && visit.staffId === currentUser.staffId
      ? `${visit.serviceName} · ${visit.address}`
      : currentUser?.role === 'admin' && visit?.patientName
        ? `${visit.serviceName} · Patient: ${visit.patientName} · ${visit.address}`
        : staff?.roleTitle || visit?.staffRole || visit?.serviceName || 'Grow-Life Verified Care';

  const targetStaffId = staff?.id || visit?.staffId || '';
  const consentSignedPatient = Boolean(visit?.treatmentConsent?.signedByPatientAt);
  const consentSignedStaff = Boolean(visit?.treatmentConsent?.signedByStaffAt);
  const arrivalPin = visit ? String(1000 + (parseInt(visit.id.replace(/\D/g, '').slice(-4) || '4829', 10) % 9000)) : '4829';

  const sanitizedDialTel = helplinePhone.replace(/[^+\d]/g, '') || '+918045689201';
  const isEmergencyAmbulance = visit?.serviceId === 'ambulance-service';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'voice_call' ? `Call ${partnerName}` : `Visit Details ${visit?.serviceName || ''}`}
      data-testid={mode === 'voice_call' ? 'voice-call-modal' : 'visit-info-modal'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 bg-gradient-to-r from-emerald-50/80 via-white to-teal-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/35">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shrink-0">
              {mode === 'voice_call' ? (
                <PhoneCall className="w-4 h-4" />
              ) : (
                <CalendarClock className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                {mode === 'voice_call' ? 'Private Care Voice Call' : 'Live Visit Details'}
              </p>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {mode === 'voice_call' ? partnerName : visit?.serviceName || 'Doorstep Care Visit'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {mode === 'voice_call' ? (
            <div className="space-y-5">
              {/* Live In-App Masked Voice Call Stage */}
              <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-950 p-6 text-center text-white space-y-3 border border-emerald-500/25 shadow-inner">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-xl font-bold text-emerald-200 relative">
                  {partnerName
                    .replace(/^(Dr\.|Vaidya)\s+/i, '')
                    .split(' ')
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join('')}
                  {callState !== 'ended' && (
                    <span className="absolute -bottom-1 -right-1">
                      <LivePulseIndicator tone="live" size="sm" />
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white">{partnerName}</h3>
                  <p className="text-xs text-emerald-200/90 mt-0.5">{partnerSubtitle}</p>
                </div>

                <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-1.5 text-xs font-mono tabular-nums text-emerald-100">
                  {callState === 'connecting' && <span>Connecting encrypted voice bridge…</span>}
                  {callState === 'connected' && (
                    <>
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Connected · {formatCallDuration(callSeconds)}</span>
                    </>
                  )}
                  {callState === 'ended' && <span>Call ended · {formatCallDuration(callSeconds)}</span>}
                </div>

                <p className="text-[11px] text-slate-300 max-w-sm mx-auto leading-relaxed">
                  Masked privacy relay protects personal phone numbers for both Patient and Clinician/Staff.
                </p>

                {/* Voice Controls */}
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticTap('light');
                      setIsMuted((m) => !m);
                    }}
                    aria-pressed={isMuted}
                    className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold min-h-[44px] transition-colors ${
                      isMuted
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    {isMuted ? 'Muted' : 'Mute'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticTap('light');
                      setIsSpeakerOn((s) => !s);
                    }}
                    aria-pressed={isSpeakerOn}
                    className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold min-h-[44px] transition-colors ${
                      isSpeakerOn
                        ? 'bg-emerald-500/30 border border-emerald-400/50 text-white'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    {isSpeakerOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    {isSpeakerOn ? 'Speaker On' : 'Earpiece'}
                  </button>

                  {callState !== 'ended' ? (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHapticTap('medium');
                        setCallState('ended');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-600 hover:bg-rose-500 px-4 py-2.5 text-xs font-bold text-white min-h-[44px]"
                    >
                      <PhoneOff className="w-4 h-4" />
                      End Call
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHapticTap('medium');
                        setCallSeconds(0);
                        setCallState('connecting');
                        if (redialTimerRef.current !== null) {
                          window.clearTimeout(redialTimerRef.current);
                        }
                        redialTimerRef.current = window.setTimeout(() => {
                          redialTimerRef.current = null;
                          setCallState('connected');
                        }, 900);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white min-h-[44px]"
                    >
                      <Phone className="w-4 h-4" />
                      Redial
                    </button>
                  )}
                </div>
              </div>

              {/* Direct Carrier Phone Dialer & Emergency / Chat Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={`tel:${sanitizedDialTel}`}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 min-h-[46px]"
                >
                  <Phone className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  Dial Care Relay ({helplinePhone})
                </a>

                {isEmergencyAmbulance ? (
                  <a
                    href="tel:108"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-600 hover:bg-rose-500 px-4 py-3 text-xs font-bold text-white min-h-[46px]"
                  >
                    <Ambulance className="w-4 h-4 shrink-0" />
                    Call National 108 Emergency
                  </a>
                ) : (
                  targetStaffId &&
                  onOpenChat && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenChat(targetStaffId, visit?.id, visit?.patientId);
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 min-h-[46px]"
                    >
                      <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      Open Text Chat Instead
                    </button>
                  )
                )}
              </div>

              {visit && (
                <button
                  type="button"
                  onClick={() => onSwitchMode('visit_info')}
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
                >
                  View Full Visit Details &amp; E-Consent →
                </button>
              )}
            </div>
          ) : visit ? (
            <div className="space-y-4">
              {/* Visit Status & ETA Banner */}
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <DoorstepVisitStatusBadge
                    status={visit.status}
                    label={
                      visit.status === 'in_progress'
                        ? 'Arrived · In Progress'
                        : visit.status === 'en_route'
                          ? `En Route · ${visit.routeMetrics?.etaMinutes ?? 14} min away`
                          : visit.status === 'completed'
                            ? 'Completed'
                            : visit.status === 'cancelled'
                              ? 'Cancelled'
                              : 'Confirmed & Scheduled'
                    }
                    size="sm"
                  />
                  <p className="text-sm font-bold text-slate-900 dark:text-white pt-1">
                    {visit.staffName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {visit.staffRole} · Visit ID <span className="font-mono">{visit.id}</span>
                  </p>
                </div>

                {(visit.status === 'en_route' || visit.status === 'in_progress') && (
                  <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-center shrink-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Arrival PIN
                    </span>
                    <span className="font-mono text-lg font-extrabold tracking-widest text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {arrivalPin}
                    </span>
                  </div>
                )}
              </div>

              {/* Key Dispatch Facts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-3 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Schedule &amp; Route
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {new Date(visit.scheduledAt).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                  {visit.routeMetrics && (
                    <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {visit.routeMetrics.distanceKm} km · {visit.routeMetrics.trafficCondition} Traffic ({visit.routeMetrics.etaMinutes}m ETA)
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-3 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Care Recipient &amp; Fee
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {visit.familyMemberName
                      ? `${visit.familyMemberName} (via ${visit.patientName})`
                      : visit.patientName}
                  </p>
                  <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                    ₹{visit.amountPaidInr} · {visit.walletFeeState === 'debited_on_delivery' ? 'Delivery confirmed' : '₹5 shield active'}
                  </p>
                </div>

                <div className="sm:col-span-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-3 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Doorstep Address &amp; Care Notes
                  </span>
                  <p className="font-medium text-slate-900 dark:text-white">{visit.address}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {visit.symptomsNote || 'Standard consultation / doorstep protocol'}
                  </p>
                </div>
              </div>

              {/* Dual-Side Photo-Free E-Consent Summary */}
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-800/60 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <FileCheck2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    Digital E-Consent (No Photo Required)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Zero-Negligence Guard
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 px-2.5 py-2 flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        consentSignedPatient ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Patient: {consentSignedPatient ? 'Signed' : 'Pending'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 px-2.5 py-2 flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        consentSignedStaff ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Staff: {consentSignedStaff ? 'Signed' : 'Pending'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Primary Action Row */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {onTrackVisit && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onTrackVisit(visit.staffId);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white min-h-[44px]"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Track Live
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSwitchMode('voice_call')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-2.5 text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 min-h-[44px]"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Call Now
                </button>

                {onOpenChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChat(visit.staffId, visit.id, visit.patientId);
                    }}
                    className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 min-h-[44px]"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Care Chat
                  </button>
                )}
              </div>

              {onJumpToVisitsTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onJumpToVisitsTab(visit.id);
                  }}
                  className="w-full rounded-2xl bg-slate-900 dark:bg-emerald-800 hover:bg-slate-800 dark:hover:bg-emerald-700 py-3 text-xs font-bold text-white min-h-[44px]"
                >
                  Open Visit E-Consent &amp; Complete Care Actions →
                </button>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No active visit selected right now.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
