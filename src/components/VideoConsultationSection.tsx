import React, { useEffect, useState } from 'react';
import {
  Clock,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Signal,
  SignalLow,
  SignalZero,
  Star,
  TrendingUp,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import type {
  ClinicianDiscipline,
  StaffMember,
  UserProfile,
  VideoConsultSession,
} from '../types/grow-life.ts';
import { MotionCard, MotionSection } from './MotionCard.tsx';
import { VideoPreCallCheckPanel } from './VideoPreCallCheckPanel.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  getBrowserConnection,
  loadAutoAudioFallbackPref,
  probeNetworkQuality,
  saveAutoAudioFallbackPref,
  type NetworkConnectionSnapshot,
} from '../utils/networkQualityProbe.ts';

interface VideoConsultationSectionProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  staffList: StaffMember[];
  sessions: VideoConsultSession[];
  initialStaffId?: string;
  onRefreshAll: () => Promise<void>;
  onTopUpWallet: (amountInr: number) => void;
  onActivateCarePass: () => void;
  onRequireAuth: () => void;
}

const DOCTOR_DISCIPLINES: ClinicianDiscipline[] = [
  'allopathic',
  'pediatrician',
  'gynecology',
  'ayurveda',
  'homeopathy',
  'dental',
  'psychology',
];

const MEDICAL_FIELD_TABS: { id: 'all' | ClinicianDiscipline; label: string }[] = [
  { id: 'all', label: 'All Clinical Fields' },
  { id: 'allopathic', label: 'Allopathic (MBBS / MD)' },
  { id: 'pediatrician', label: 'Pediatrician (MD / DCH)' },
  { id: 'gynecology', label: 'Gynecologist (MD / MS OB-GYN)' },
  { id: 'ayurveda', label: 'Ayurveda (BAMS / MD)' },
  { id: 'homeopathy', label: 'Homeopathy (BHMS / MD)' },
  { id: 'dental', label: 'Dental Health (BDS / MDS)' },
  { id: 'psychology', label: 'Mental Health & Psychology (RCI / M.Sc)' },
];

const DEGREE_LEVEL_TABS: { id: 'all' | 'graduate' | 'postgraduate'; label: string }[] = [
  { id: 'all', label: 'All Degrees' },
  { id: 'graduate', label: 'Graduation Level (MBBS / BAMS / BHMS / BDS / M.Sc)' },
  { id: 'postgraduate', label: 'Post-Graduation Level (MD / MS / DNB / MDS / M.Phil RCI)' },
];

const DISCIPLINE_DISPLAY: Record<ClinicianDiscipline, string> = {
  allopathic: 'Allopathic Doctor',
  pediatrician: 'Pediatrician (Child Specialist)',
  gynecology: 'Gynecologist (OB-GYN)',
  ayurveda: 'Ayurveda Doctor',
  homeopathy: 'Homeopathy Doctor',
  dental: 'Dental Health Doctor',
  nursing: 'Nurse',
  physiotherapy: 'Physiotherapist',
  panchakarma: 'Panchakarma Therapist',
  'lab-diagnostics': 'Doorstep Lab',
  psychology: 'Mental Health & Psychology (RCI)',
  ambulance: 'Ambulance & EMT Partner',
};

function checkContactSharingClient(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(trimmed)) {
    return 'Sharing email addresses is prohibited on video consultations.';
  }
  if (/\b[a-zA-Z0-9._-]{2,}@(okaxis|okhdfcbank|okicici|oksbi|ybl|paytm|ibl|axl|upi)\b/i.test(trimmed)) {
    return 'Sharing personal UPI IDs is prohibited on video consultations.';
  }
  const digitRuns = trimmed.match(/(?:\+?\d[\s\-().]*){8,}/g);
  if (digitRuns && digitRuns.some((run) => run.replace(/\D/g, '').length >= 8)) {
    return 'Sharing personal phone or mobile numbers is strictly prohibited on video consultations.';
  }
  if (
    /\b(whatsapp|what's\s*app|insta(?:gram)?|telegram|signal|my\s+number|call\s+me\s+(?:on|at)|reach\s+me\s+(?:on|at)|dm\s+me)\b/i.test(
      trimmed,
    )
  ) {
    return 'Sharing WhatsApp, social handles, or direct contact requests is prohibited on video consultations.';
  }
  return null;
}

export const VideoConsultationSection: React.FC<VideoConsultationSectionProps> = ({
  currentUser,
  authToken,
  staffList,
  sessions,
  initialStaffId,
  onRefreshAll,
  onTopUpWallet,
  onActivateCarePass,
  onRequireAuth,
}) => {
  const { t } = useLanguage();
  const verifiedDoctors = staffList.filter(
    (s) =>
      s.verificationStatus === 'verified' &&
      (s.isDoctor === true || DOCTOR_DISCIPLINES.includes(s.discipline)),
  );
  const [disciplineFilter, setDisciplineFilter] = useState<'all' | ClinicianDiscipline>('all');
  const [degreeFilter, setDegreeFilter] = useState<'all' | 'graduate' | 'postgraduate'>('all');

  const filteredDoctors = verifiedDoctors.filter((s) => {
    if (disciplineFilter !== 'all' && s.discipline !== disciplineFilter) return false;
    if (degreeFilter !== 'all') {
      const level =
        s.qualificationLevel ||
        (/\b(md|ms|dnb|dm|mch|mds)\b/i.test(s.qualificationDegree) ? 'postgraduate' : 'graduate');
      if (level !== degreeFilter) return false;
    }
    return true;
  });

  const [selectedStaffId, setSelectedStaffId] = useState(
    initialStaffId && verifiedDoctors.some((s) => s.id === initialStaffId)
      ? initialStaffId
      : verifiedDoctors[0]?.id || 'staff-doc-1',
  );
  const [activeSession, setActiveSession] = useState<VideoConsultSession | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [preCallOpen, setPreCallOpen] = useState(false);
  const [autoAudioFallback, setAutoAudioFallback] = useState<boolean>(() =>
    loadAutoAudioFallbackPref(),
  );
  const [audioOnlyMode, setAudioOnlyMode] = useState(false);
  const [autoSwitchedToAudio, setAutoSwitchedToAudio] = useState(false);
  const [liveNetwork, setLiveNetwork] = useState<NetworkConnectionSnapshot | null>(null);
  const [retryingVideo, setRetryingVideo] = useState(false);
  const [safetyPinInput, setSafetyPinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [ratingTargetId, setRatingTargetId] = useState<string | null>(null);
  const [ratingStars, setRatingStars] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState('');
  const [callMessageInput, setCallMessageInput] = useState('');
  const [contactGuardWarning, setContactGuardWarning] = useState<string | null>(null);
  const [sendingCallMessage, setSendingCallMessage] = useState(false);

  useEffect(() => {
    if (initialStaffId && verifiedDoctors.some((s) => s.id === initialStaffId)) {
      setSelectedStaffId(initialStaffId);
    }
  }, [initialStaffId, verifiedDoctors]);

  useEffect(() => {
    if (!activeSession) {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeSession]);

  // Monitor network quality during an active call and automatically switch to audio-only on weak 4G / lifts
  useEffect(() => {
    if (!activeSession) return;
    let cancelled = false;

    const evaluateNetwork = async () => {
      const snap = await probeNetworkQuality(2200);
      if (cancelled) return;
      setLiveNetwork(snap);
      if (autoAudioFallback && snap.shouldFallbackToAudio) {
        setAudioOnlyMode(true);
        setCamOff(true);
        setAutoSwitchedToAudio(true);
      }
    };

    const handleOffline = () => {
      if (cancelled) return;
      setLiveNetwork({
        tier: 'poor',
        rttMs: null,
        effectiveType: null,
        downlinkMbps: null,
        saveData: false,
        online: false,
        label: 'Offline / Elevator dead zone',
        shouldFallbackToAudio: true,
      });
      if (autoAudioFallback) {
        setAudioOnlyMode(true);
        setCamOff(true);
        setAutoSwitchedToAudio(true);
      }
    };

    const handleOnline = () => {
      void evaluateNetwork();
    };

    void evaluateNetwork();
    const interval = setInterval(() => {
      void evaluateNetwork();
    }, 8000);

    const conn = getBrowserConnection();
    const handleConnChange = () => {
      void evaluateNetwork();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    conn?.addEventListener?.('change', handleConnChange);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      conn?.removeEventListener?.('change', handleConnChange);
    };
  }, [activeSession, autoAudioFallback]);

  const selectedStaff =
    filteredDoctors.find((s) => s.id === selectedStaffId) ||
    verifiedDoctors.find((s) => s.id === selectedStaffId) ||
    filteredDoctors[0] ||
    verifiedDoctors[0] ||
    null;
  const ratePerMin = selectedStaff?.videoRatePerMinInr ?? 16;
  const billableMinutesLive = Math.max(1, Math.ceil(Math.max(1, elapsedSeconds) / 60));
  const runningChargeInr = billableMinutesLive * (activeSession?.ratePerMinInr ?? ratePerMin);

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleToggleAutoAudioFallback = (enabled: boolean) => {
    setAutoAudioFallback(enabled);
    saveAutoAudioFallbackPref(enabled);
    if (enabled && liveNetwork?.shouldFallbackToAudio && activeSession) {
      setAudioOnlyMode(true);
      setCamOff(true);
      setAutoSwitchedToAudio(true);
    }
  };

  const handleRetryHdVideo = async () => {
    setRetryingVideo(true);
    try {
      const snap = await probeNetworkQuality(2200);
      setLiveNetwork(snap);
      setAudioOnlyMode(false);
      setCamOff(false);
      setAutoSwitchedToAudio(false);
    } finally {
      setRetryingVideo(false);
    }
  };

  const handleStartCall = async (opts?: {
    audioOnly?: boolean;
    camOff?: boolean;
    network?: NetworkConnectionSnapshot | null;
  }) => {
    if (!currentUser || !authToken) {
      onRequireAuth();
      return;
    }
    if (!selectedStaff) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/video-calls/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          staffId: selectedStaff.id,
          safetyPin: safetyPinInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start video consultation.');
      }
      const startAudioOnly = Boolean(
        opts?.audioOnly || (autoAudioFallback && opts?.network?.shouldFallbackToAudio),
      );
      setActiveSession(data.session);
      setElapsedSeconds(0);
      setSafetyPinInput('');
      setAudioOnlyMode(startAudioOnly);
      setCamOff(Boolean(opts?.camOff || startAudioOnly));
      setAutoSwitchedToAudio(
        Boolean(!opts?.audioOnly && autoAudioFallback && opts?.network?.shouldFallbackToAudio),
      );
      if (opts?.network) setLiveNetwork(opts.network);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start call.');
    } finally {
      setBusy(false);
    }
  };

  const handleEndCall = async () => {
    if (!activeSession || !authToken) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/video-calls/${encodeURIComponent(activeSession.id)}/end`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ elapsedSeconds: Math.max(60, elapsedSeconds) }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to settle video call.');
      }
      setActiveSession(null);
      setAudioOnlyMode(false);
      setAutoSwitchedToAudio(false);
      setCamOff(false);
      setRatingTargetId(data.session.id);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not end call.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendCallMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !authToken) return;
    const text = callMessageInput.trim();
    if (!text) return;

    const clientBlockReason = checkContactSharingClient(text);
    if (clientBlockReason) {
      setContactGuardWarning(clientBlockReason);
      return;
    }

    setSendingCallMessage(true);
    setContactGuardWarning(null);
    try {
      const res = await fetch(
        `/api/video-calls/${encodeURIComponent(activeSession.id)}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ text }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setContactGuardWarning(
          data.error ||
            'Patient and Doctor are not allowed to share contact details during a video call.',
        );
        return;
      }
      if (data.session) {
        setActiveSession(data.session);
      }
      setCallMessageInput('');
    } catch (err) {
      setContactGuardWarning(
        err instanceof Error ? err.message : 'Unable to send in-call message.',
      );
    } finally {
      setSendingCallMessage(false);
    }
  };

  const handleSubmitRating = async (sessionId: string) => {
    if (!authToken) return;
    const commentCheck = checkContactSharingClient(ratingComment);
    if (commentCheck) {
      setError(commentCheck);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/video-calls/${encodeURIComponent(sessionId)}/rate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          rating: ratingStars,
          comment: ratingComment.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not submit consultation rating.');
        return;
      }
      setRatingTargetId(null);
      setRatingComment('');
      await onRefreshAll();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <MotionCard delayIndex={0} className="rounded-3xl border border-sky-200/80 dark:border-sky-800/70 bg-gradient-to-br from-white via-sky-50/45 to-cyan-50/45 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/30 p-5 sm:p-6 shadow-sm flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-500 text-white shadow-sm shadow-sky-500/25 shrink-0">
            <Video className="w-5 h-5" />
          </span>
          <div>
            <p className="text-xs font-bold bg-gradient-to-r from-sky-600 via-cyan-600 to-teal-600 bg-clip-text text-transparent dark:from-sky-400 dark:to-teal-400">
              {t.video.kicker}
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
              {t.video.title}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              {t.video.subtitle}
            </p>
          </div>
        </div>

        {currentUser && (
          <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-gradient-to-r from-amber-50/80 to-white dark:from-amber-950/35 dark:to-slate-900 px-4 py-2.5 text-xs shadow-xs">
            <span className="text-slate-600 dark:text-slate-300">{t.video.walletAvailable} </span>
            <span className="font-mono font-bold tabular-nums text-amber-800 dark:text-amber-300">
              ₹{currentUser.walletBalanceInr}
            </span>
          </div>
        )}
      </MotionCard>

      {/* Contact-Privacy Guard Banner */}
      <div className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/40 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200">
        <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">{t.video.privacyGuardLabel} </span>
          <span>
            {t.video.privacyGuardBody}
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Active Video Consultation Stage OR Clinician Picker */}
      {activeSession ? (
        <MotionSection delayIndex={1} className="rounded-3xl border border-slate-800 bg-slate-950 p-6 text-white space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-xs font-semibold text-emerald-300">
                Live Encrypted Consultation · {activeSession.qualificationBadge}
              </p>
              <h3 className="mt-0.5 text-lg font-bold text-white">{activeSession.staffName}</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums">
              <div
                data-testid="active-call-network-status"
                className={`rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5 ${
                  audioOnlyMode || liveNetwork?.tier === 'poor'
                    ? 'bg-amber-600/30 text-amber-200 border border-amber-400/40'
                    : liveNetwork?.tier === 'weak'
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-white/10 text-emerald-200'
                }`}
              >
                {liveNetwork?.tier === 'poor' ? (
                  <SignalZero className="w-3.5 h-3.5" />
                ) : liveNetwork?.tier === 'weak' ? (
                  <SignalLow className="w-3.5 h-3.5" />
                ) : (
                  <Signal className="w-3.5 h-3.5" />
                )}
                <span>
                  {audioOnlyMode
                    ? 'Audio-Only'
                    : liveNetwork?.rttMs !== null && liveNetwork?.rttMs !== undefined
                      ? `${liveNetwork.rttMs}ms`
                      : 'HD Link'}
                </span>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2 text-xs">
                <span className="text-white/60 mr-1.5">{t.video.timerLabel}</span>
                <span className="font-bold text-white">{formatTimer(elapsedSeconds)}</span>
              </div>
              <div className="rounded-xl bg-emerald-800/80 px-3.5 py-2 text-xs">
                <span className="text-emerald-200 mr-1.5">Meter (₹{activeSession.ratePerMinInr}/min)</span>
                <span className="font-bold text-white">₹{runningChargeInr}</span>
              </div>
            </div>
          </div>

          {autoSwitchedToAudio && audioOnlyMode && (
            <div
              role="status"
              data-testid="auto-audio-fallback-banner"
              className="rounded-2xl border border-amber-400/50 bg-amber-950/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100"
            >
              <div className="flex items-center gap-2.5">
                <Volume2 className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  <strong>Low-bandwidth protection active:</strong> Weak 4G or indoor signal detected — paused video to keep your doctor audio clear.
                </span>
              </div>
              <button
                type="button"
                data-testid="retry-hd-video-btn"
                disabled={retryingVideo}
                onClick={() => void handleRetryHdVideo()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 text-xs font-bold text-slate-950 shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${retryingVideo ? 'animate-spin' : ''}`} />
                Retry HD Video
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-slate-900 min-h-[260px] flex flex-col items-center justify-center p-6 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-800/60 border border-emerald-400/40 text-2xl font-bold text-emerald-100">
                {activeSession.staffName
                  .split(' ')
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')}
              </div>
              <p className="mt-3 text-sm font-semibold text-white">{activeSession.staffName}</p>
              <p className="mt-1 text-xs text-emerald-200">{activeSession.qualificationBadge}</p>
              <p className="mt-3 text-xs text-slate-300">
                {audioOnlyMode
                  ? 'Low-bandwidth audio-only stream active · Crystal-clear voice for weak 4G & lift zones'
                  : `Audio & HD video stream connected · 100% of ₹${activeSession.ratePerMinInr}/min fee settles directly to clinician`}
              </p>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-slate-900 p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-200">{t.video.yourPreview} ({currentUser?.name})</p>
                <div className="mt-3 rounded-xl bg-slate-800 h-32 flex items-center justify-center px-3 text-center text-xs text-slate-300">
                  {audioOnlyMode
                    ? 'Audio-only mode active (video paused to save signal)'
                    : camOff
                      ? t.video.cameraOff
                      : t.video.cameraActive}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMicMuted((m) => !m)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold min-h-[44px] ${
                    micMuted ? 'bg-amber-600 text-white' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {micMuted ? t.video.muted : t.video.micOn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextCamOff = !camOff;
                    setCamOff(nextCamOff);
                    if (!nextCamOff) {
                      setAudioOnlyMode(false);
                      setAutoSwitchedToAudio(false);
                    }
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold min-h-[44px] ${
                    camOff ? 'bg-amber-600 text-white' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                  {camOff ? t.video.camOff : t.video.camOn}
                </button>
                <button
                  type="button"
                  data-testid="active-audio-only-toggle"
                  onClick={() => {
                    const nextAudioOnly = !audioOnlyMode;
                    setAudioOnlyMode(nextAudioOnly);
                    setCamOff(nextAudioOnly);
                    setAutoSwitchedToAudio(false);
                  }}
                  className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold min-h-[44px] transition-colors ${
                    audioOnlyMode
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                  {audioOnlyMode ? 'Audio-Only Active · Switch to Video' : 'Switch to Audio-Only Mode'}
                </button>
              </div>
            </div>
          </div>

          {/* In-Call Encrypted Notes & Messages (Contact Sharing Strictly Blocked) */}
          <div className="rounded-2xl border border-white/10 bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <Lock className="w-3.5 h-3.5" />
                <span>In-Call Clinical Chat · Phone, Email, UPI &amp; WhatsApp Sharing Blocked</span>
              </div>
              {(activeSession.blockedShareAttempts ?? 0) > 0 && (
                <span className="text-[11px] font-semibold text-red-300 tabular-nums">
                  {activeSession.blockedShareAttempts} blocked contact attempt(s)
                </span>
              )}
            </div>

            {contactGuardWarning && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/50 bg-red-950/70 px-3.5 py-2 text-xs font-medium text-red-200"
              >
                {contactGuardWarning}
              </div>
            )}

            <div className="max-h-36 overflow-y-auto space-y-2 rounded-xl bg-slate-950 p-3">
              {(activeSession.messages || []).length === 0 ? (
                <p className="text-[11px] text-slate-300">
                  Send symptoms or prescription clarifications here. Any personal contact numbers, emails, or WhatsApp details are automatically blocked.
                </p>
              ) : (
                (activeSession.messages || []).map((m) => (
                  <div key={m.id} className="text-xs text-slate-200">
                    <span className="font-semibold text-emerald-300">{m.senderName}: </span>
                    <span>{m.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(e) => void handleSendCallMessage(e)} className="flex gap-2 min-w-0">
              <input
                type="text"
                value={callMessageInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setCallMessageInput(val);
                  const liveWarn = checkContactSharingClient(val);
                  setContactGuardWarning(liveWarn);
                }}
                placeholder="Type symptoms or clinical note (no phone/email/UPI)..."
                className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none min-h-[42px]"
              />
              <button
                type="submit"
                disabled={sendingCallMessage || Boolean(contactGuardWarning) || !callMessageInput.trim()}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap min-h-[42px]"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                Send
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-slate-300">
              Ending the call bills exact whole minutes at ₹{activeSession.ratePerMinInr}/min + ₹5 patient fee (provider also pays ₹5 = ₹10 total platform fee).
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEndCall()}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-xs font-semibold text-white hover:bg-red-700 min-h-[44px]"
            >
              <PhoneOff className="w-4 h-4" />
              {busy ? 'Settling Call…' : `End Call & Pay ₹${runningChargeInr}`}
            </button>
          </div>
        </MotionSection>
      ) : (
        <MotionSection delayIndex={1} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Select Registered Doctor (Graduation &amp; Post-Graduation)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Any verified medical field doctor (Allopathic, Ayurveda, Homeopathy, Dental) ranked by live patient ratings.
              </p>
            </div>
            {currentUser && currentUser.subscription.status !== 'active' && (
              <button
                type="button"
                onClick={onActivateCarePass}
                className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-xs font-semibold text-white hover:from-amber-400 hover:to-orange-500"
              >
                Recharge ₹49/mo to Call
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1">
              {DEGREE_LEVEL_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDegreeFilter(tab.id)}
                  className={`grow-life-press rounded-xl px-3 py-1.5 text-left sm:text-center text-xs font-semibold transition-all whitespace-normal sm:whitespace-nowrap min-h-[34px] ${
                    degreeFilter === tab.id
                      ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1">
              {MEDICAL_FIELD_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDisciplineFilter(tab.id)}
                  className={`grow-life-press rounded-xl px-3 py-1.5 text-left sm:text-center text-xs font-semibold transition-all whitespace-normal sm:whitespace-nowrap min-h-[34px] ${
                    disciplineFilter === tab.id
                      ? 'bg-gradient-to-r from-teal-600 via-cyan-600 to-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {filteredDoctors.map((staff) => {
              const isSelected = staff.id === selectedStaff?.id;
              const levelLabel =
                staff.qualificationLevel === 'postgraduate'
                  ? 'Post-Graduation'
                  : 'Graduation';
              return (
                <button
                  key={staff.id}
                  type="button"
                  onClick={() => setSelectedStaffId(staff.id)}
                  className={`grow-life-card-lift overflow-hidden min-w-0 rounded-2xl border p-4 text-left transition-all flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-sky-500 bg-gradient-to-br from-sky-50/85 via-white to-teal-50/75 dark:from-sky-950/55 dark:to-teal-950/35 shadow-sm shadow-sky-500/15'
                      : 'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-300 dark:hover:border-sky-600'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400">
                        <TrendingUp className="w-3.5 h-3.5" />
                        {levelLabel} · {staff.patientFlowSharePct ?? 20}% flow
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        {staff.rating.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-xl overflow-hidden border border-sky-200 dark:border-sky-800 bg-sky-100 dark:bg-sky-950 shrink-0 flex items-center justify-center">
                        {staff.avatarUrl ? (
                          <img
                            src={staff.avatarUrl}
                            alt={staff.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-bold text-sky-900 dark:text-sky-200">
                            {staff.name.slice(0, 2)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{staff.name}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {staff.qualificationDegree || staff.qualificationBadge || staff.roleTitle}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {staff.specializations?.join(' · ') || staff.roleTitle}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-2.5 text-xs">
                    <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      ₹{staff.videoRatePerMinInr ?? 16} / min
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate max-w-full">
                      {DISCIPLINE_DISPLAY[staff.discipline]} · {staff.registrationNumber}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Start Call Bar */}
          {selectedStaff && (
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Selected: {selectedStaff.name} ({selectedStaff.qualificationBadge || selectedStaff.roleTitle})
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    Rate: ₹{ratePerMin}/min + ₹5 patient fee (provider also pays ₹5 = ₹10 total) · 0% commission deducted from doctor
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {currentUser?.walletLocked && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 px-3 py-2">
                      <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <input
                        type="password"
                        maxLength={4}
                        value={safetyPinInput}
                        onChange={(e) => setSafetyPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="4-digit Safety Code"
                        className="w-32 bg-transparent text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {currentUser && currentUser.walletBalanceInr < ratePerMin + 5 && (
                    <button
                      type="button"
                      onClick={() => onTopUpWallet(100)}
                      className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[44px]"
                    >
                      + Add ₹100 to Wallet
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="precall-check-open-btn"
                    onClick={() => setPreCallOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-bold text-sky-800 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[44px]"
                  >
                    <Signal className="w-4 h-4" />
                    5s Check &amp; Join
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleStartCall()}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 whitespace-nowrap min-h-[44px]"
                  >
                    <Video className="w-4 h-4" />
                    {busy ? 'Connecting…' : `Start Video Call (₹${ratePerMin}/min)`}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 dark:border-slate-700 pt-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Volume2 className="w-4 h-4 text-[#0F766E] dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <span
                      id="low-bandwidth-fallback-label"
                      className="block text-xs font-bold text-slate-900 dark:text-white"
                    >
                      Low-bandwidth audio fallback
                    </span>
                    <span className="block text-xs text-slate-600 dark:text-slate-300">
                      Auto-switches to audio-only on weak 4G or elevator dead zones so calls never drop.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoAudioFallback}
                  aria-labelledby="low-bandwidth-fallback-label"
                  data-testid="low-bandwidth-toggle"
                  onClick={() => handleToggleAutoAudioFallback(!autoAudioFallback)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    autoAudioFallback
                      ? 'bg-[#0F766E] dark:bg-emerald-500'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                      autoAudioFallback ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}
        </MotionSection>
      )}

      {/* Video Consultation History + Rating */}
      <MotionSection delayIndex={2} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Video Consultation History</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rate your clinician after a call to adjust their platform rating and incoming patient flow.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            100% Per-Minute Fee to Clinician
          </span>
        </div>

        {!currentUser ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Sign in to view your video consultations or start a live call.
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No video calls completed yet. Start your first qualification-tiered video call above.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessions.map((sess) => (
              <div key={sess.id} className="py-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {sess.status === 'completed' ? 'Completed' : 'In Progress'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3 h-3" />
                        {sess.durationMinutes} min @ ₹{sess.ratePerMinInr}/min
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        ₹{sess.totalChargeInr}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{sess.staffName}</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{sess.qualificationBadge}</p>
                    {sess.reviewComment && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 italic">“{sess.reviewComment}”</p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {sess.rating ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                        <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                        Rated {sess.rating}/5
                      </span>
                    ) : sess.status === 'completed' ? (
                      <button
                        type="button"
                        onClick={() => setRatingTargetId(ratingTargetId === sess.id ? null : sess.id)}
                        className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 min-h-[38px]"
                      >
                        Rate Doctor
                      </button>
                    ) : null}
                  </div>
                </div>

                {ratingTargetId === sess.id && !sess.rating && (
                  <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatingStars(star)}
                          className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                            ratingStars >= star
                              ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>
                      ))}
                      <input
                        type="text"
                        value={ratingComment}
                        onChange={(e) => setRatingComment(e.target.value)}
                        placeholder="Optional consultation feedback..."
                        className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none min-w-[200px]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSubmitRating(sess.id)}
                      className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[38px]"
                    >
                      Submit Rating ({ratingStars}★)
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </MotionSection>

      {selectedStaff && (
        <VideoPreCallCheckPanel
          open={preCallOpen}
          doctorName={selectedStaff.name}
          ratePerMin={ratePerMin}
          autoAudioFallback={autoAudioFallback}
          onToggleAutoAudioFallback={handleToggleAutoAudioFallback}
          onClose={() => setPreCallOpen(false)}
          onProceed={(opts) => {
            setPreCallOpen(false);
            void handleStartCall(opts);
          }}
        />
      )}
    </div>
  );
};
