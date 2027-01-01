import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mic,
  RefreshCw,
  Signal,
  SignalLow,
  SignalZero,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
  probeNetworkQuality,
  type NetworkConnectionSnapshot,
} from '../utils/networkQualityProbe.ts';

type CheckDeviceStatus = 'checking' | 'ready' | 'denied' | 'unavailable';

interface VideoPreCallCheckPanelProps {
  open: boolean;
  doctorName: string;
  ratePerMin: number;
  autoAudioFallback: boolean;
  onToggleAutoAudioFallback: (enabled: boolean) => void;
  onProceed: (opts: { audioOnly: boolean; camOff: boolean; network: NetworkConnectionSnapshot | null }) => void;
  onClose: () => void;
}

const CHECK_DURATION_SECONDS = 5;

export const VideoPreCallCheckPanel: React.FC<VideoPreCallCheckPanelProps> = ({
  open,
  doctorName,
  ratePerMin,
  autoAudioFallback,
  onToggleAutoAudioFallback,
  onProceed,
  onClose,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(CHECK_DURATION_SECONDS);
  const [isRunning, setIsRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CheckDeviceStatus>('checking');
  const [micStatus, setMicStatus] = useState<CheckDeviceStatus>('checking');
  const [micLevel, setMicLevel] = useState(0);
  const [network, setNetwork] = useState<NetworkConnectionSnapshot | null>(null);
  const [networkChecking, setNetworkChecking] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupMedia = useCallback(() => {
    if (meterTimerRef.current) {
      clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore AudioContext close error
      }
      audioCtxRef.current = null;
    }
  }, []);

  const runDiagnostics = useCallback(async () => {
    cleanupMedia();
    setCompleted(false);
    setIsRunning(true);
    setSecondsLeft(CHECK_DURATION_SECONDS);
    setCameraStatus('checking');
    setMicStatus('checking');
    setMicLevel(0);
    setNetworkChecking(true);

    // Start 5-second visual countdown immediately
    countdownTimerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (countdownTimerRef.current) {
            clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setIsRunning(false);
          setCompleted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // 1. Internet latency & connection probe (non-blocking)
    const netPromise = probeNetworkQuality(2200)
      .then((snap) => {
        setNetwork(snap);
        setNetworkChecking(false);
      })
      .catch(() => {
        setNetwork({
          tier: 'poor',
          rttMs: null,
          effectiveType: null,
          downlinkMbps: null,
          saveData: false,
          online: false,
          label: 'Connection check timed out',
          shouldFallbackToAudio: true,
        });
        setNetworkChecking(false);
      });

    // 2. Combined Camera + Microphone check (single permission prompt)
    const mediaDevices =
      typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      setCameraStatus('unavailable');
      setMicStatus('unavailable');
      await netPromise;
      return;
    }

    try {
      const stream = await mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;

      const hasVideo = stream.getVideoTracks().length > 0;
      const hasAudio = stream.getAudioTracks().length > 0;
      setCameraStatus(hasVideo ? 'ready' : 'unavailable');
      setMicStatus(hasAudio ? 'ready' : 'unavailable');

      if (hasVideo && videoRef.current) {
        try {
          videoRef.current.srcObject = stream;
          void videoRef.current.play?.()?.catch(() => {
            // Autoplay might be muted/blocked in headless browsers or WebView
          });
        } catch {
          // Non-fatal preview attachment issue
        }
      }

      if (hasAudio && typeof AudioContext !== 'undefined') {
        try {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          meterTimerRef.current = setInterval(() => {
            analyser.getByteFrequencyData(bins);
            let sum = 0;
            for (let i = 0; i < bins.length; i++) sum += bins[i];
            const avg = bins.length > 0 ? sum / bins.length : 0;
            setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
          }, 120);
        } catch {
          setMicLevel(35);
        }
      }
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      const isDenied = errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
      setCameraStatus(isDenied ? 'denied' : 'unavailable');
      setMicStatus(isDenied ? 'denied' : 'unavailable');
    }

    await netPromise;
  }, [cleanupMedia]);

  useEffect(() => {
    if (!open) {
      cleanupMedia();
      return;
    }
    void runDiagnostics();
    return () => {
      cleanupMedia();
    };
  }, [open, runDiagnostics, cleanupMedia]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cleanupMedia();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, cleanupMedia, onClose]);

  if (!open) return null;

  const recommendedAudioOnly =
    (autoAudioFallback && Boolean(network?.shouldFallbackToAudio)) ||
    cameraStatus === 'denied' ||
    cameraStatus === 'unavailable';

  const handleJoin = (forceAudioOnly: boolean) => {
    cleanupMedia();
    onProceed({
      audioOnly: forceAudioOnly,
      camOff: forceAudioOnly,
      network,
    });
  };

  const statusText = (status: CheckDeviceStatus) => {
    if (status === 'checking') return 'Checking…';
    if (status === 'ready') return 'Ready';
    if (status === 'denied') return 'Permission blocked';
    return 'Not detected';
  };

  const netIcon =
    !network || network.tier === 'good' ? (
      <Signal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
    ) : network.tier === 'weak' ? (
      <SignalLow className="w-4 h-4 text-amber-600 dark:text-amber-400" />
    ) : (
      <SignalZero className="w-4 h-4 text-rose-600 dark:text-rose-400" />
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="precall-check-title"
      data-testid="video-precall-modal"
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-[#F4F8F6] dark:bg-slate-900">
          <div>
            <h3
              id="precall-check-title"
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white"
            >
              5-Second Pre-Call Check
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Testing camera, mic &amp; internet before calling <span className="font-semibold">{doctorName}</span> (₹{ratePerMin}/min).
            </p>
          </div>
          <button
            type="button"
            aria-label="Close pre-call check"
            onClick={() => {
              cleanupMedia();
              onClose();
            }}
            className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Preview + 5s timer */}
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 aspect-video max-h-48 w-full flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className={`h-full w-full object-cover scale-x-[-1] ${
                cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0 absolute'
              }`}
            />
            {cameraStatus !== 'ready' && (
              <div className="text-center px-4 space-y-1.5 text-slate-300">
                <Video className="w-8 h-8 mx-auto text-slate-500" />
                <p className="text-xs sm:text-sm font-medium">
                  {cameraStatus === 'checking'
                    ? 'Starting camera preview…'
                    : cameraStatus === 'denied'
                      ? 'Camera permission blocked — you can still join in Audio-Only mode.'
                      : 'No camera detected — Audio-Only mode is ready.'}
                </p>
              </div>
            )}
            <div
              data-testid="precall-countdown"
              className="absolute top-3 right-3 rounded-xl bg-slate-950/80 px-3 py-1.5 text-xs font-bold font-mono tabular-nums text-white border border-white/15"
            >
              {completed ? 'Check complete' : `Testing: ${secondsLeft}s`}
            </div>
          </div>

          {/* 3-row Diagnostic Results */}
          <div className="space-y-2.5">
            {/* Camera */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 px-3.5 py-2.5 bg-[#F9FBFA] dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <Video className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span className="text-sm font-semibold text-slate-900 dark:text-white">Camera</span>
              </div>
              <span
                data-testid="precall-camera-status"
                className={`text-xs font-bold inline-flex items-center gap-1 ${
                  cameraStatus === 'ready'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : cameraStatus === 'checking'
                      ? 'text-slate-600 dark:text-slate-300'
                      : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {cameraStatus === 'ready' && <CheckCircle2 className="w-3.5 h-3.5" />}
                {statusText(cameraStatus)}
              </span>
            </div>

            {/* Microphone + live bar */}
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 px-3.5 py-2.5 bg-[#F9FBFA] dark:bg-slate-800/60 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mic className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Microphone
                  </span>
                </div>
                <span
                  data-testid="precall-mic-status"
                  className={`text-xs font-bold inline-flex items-center gap-1 ${
                    micStatus === 'ready'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : micStatus === 'checking'
                        ? 'text-slate-600 dark:text-slate-300'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {micStatus === 'ready' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {statusText(micStatus)}
                </span>
              </div>
              {micStatus === 'ready' && (
                <div
                  aria-label="Live microphone level"
                  className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                >
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-150"
                    style={{ width: `${Math.max(8, micLevel)}%` }}
                  />
                </div>
              )}
            </div>

            {/* Internet Speed */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 px-3.5 py-2.5 bg-[#F9FBFA] dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5 min-w-0">
                {netIcon}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Internet</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {networkChecking ? 'Measuring latency…' : network?.label}
                  </p>
                </div>
              </div>
              <span
                data-testid="precall-network-status"
                className={`text-xs font-bold font-mono tabular-nums shrink-0 ${
                  networkChecking
                    ? 'text-slate-600 dark:text-slate-300'
                    : network?.tier === 'good'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : network?.tier === 'weak'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {networkChecking
                  ? 'Testing…'
                  : network?.rttMs !== null && network?.rttMs !== undefined
                    ? `${network.rttMs} ms`
                    : 'Offline'}
              </span>
            </div>
          </div>

          {/* Weak signal recommendation */}
          {!networkChecking && network?.shouldFallbackToAudio && (
            <div
              data-testid="precall-audio-advice"
              className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                Weak 4G / indoor signal detected. We recommend joining in <strong>Audio-Only Mode</strong> so your consultation stays clear inside lifts or basement areas.
              </span>
            </div>
          )}

          {/* Low-bandwidth auto fallback toggle */}
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 px-3.5 py-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                Auto low-bandwidth audio fallback
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Automatically pause video on weak 4G or elevator dead zones.
              </p>
            </div>
            <input
              type="checkbox"
              data-testid="precall-auto-fallback-checkbox"
              checked={autoAudioFallback}
              onChange={(e) => onToggleAutoAudioFallback(e.target.checked)}
              className="h-5 w-5 accent-[#0F766E] shrink-0"
            />
          </label>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="precall-retest-btn"
              onClick={() => void runDiagnostics()}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
              Retest
            </button>

            <button
              type="button"
              data-testid="precall-join-audio-btn"
              onClick={() => handleJoin(true)}
              className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-bold transition-colors ${
                recommendedAudioOnly
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
              }`}
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              Join Audio-Only
            </button>

            <button
              type="button"
              data-testid="precall-join-video-btn"
              onClick={() => handleJoin(false)}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-4 text-xs sm:text-sm font-bold text-white transition-colors"
            >
              <Video className="w-4 h-4 shrink-0" />
              {completed ? 'Join HD Video' : 'Skip & Join Video'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
