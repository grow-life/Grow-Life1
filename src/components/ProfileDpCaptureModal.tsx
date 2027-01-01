import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw, ShieldCheck, Upload, X } from 'lucide-react';
import { ensureCameraPermission } from '../utils/nativeAndroidBridge.ts';
import type { StaffMember, UserProfile } from '../types/grow-life.ts';

interface ProfileDpCaptureModalProps {
  open: boolean;
  currentUser: UserProfile | null;
  authToken: string | null;
  onClose: () => void;
  onUpdated: (user: UserProfile, staff?: StaffMember[]) => void;
}

export const ProfileDpCaptureModal: React.FC<ProfileDpCaptureModalProps> = ({
  open,
  currentUser,
  authToken,
  onClose,
  onUpdated,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentUser?.avatarUrl || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (open) {
      setPreviewUrl(currentUser?.avatarUrl || null);
      setError(null);
      setCameraError(null);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, currentUser?.avatarUrl]);

  if (!open || !currentUser || !authToken) return null;

  const startLiveCamera = async () => {
    setCameraError(null);
    setError(null);
    const permCheck = await ensureCameraPermission();
    if (!permCheck.granted) {
      setCameraError(
        permCheck.state === 'unsupported'
          ? 'Live camera unavailable on this device. Use Upload Photo instead.'
          : 'Camera permission denied. Allow Camera in Android App Info or use Upload Photo below.',
      );
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera unavailable on this browser. Use Upload Photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Camera permission denied or no webcam found. Choose Upload Photo below.');
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const size = 400;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vw = video.videoWidth || 400;
    const vh = video.videoHeight || 400;
    const minDim = Math.min(vw, vh);
    const sx = (vw - minDim) / 2;
    const sy = (vh - minDim) / 2;
    ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, size, size);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    setPreviewUrl(dataUrl);
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 400;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        setPreviewUrl(canvas.toDataURL('image/jpeg', 0.84));
        stopCamera();
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAvatar = async () => {
    if (!previewUrl || !previewUrl.startsWith('data:image/')) {
      setError('Capture a live camera snapshot or upload a photo first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ avatarDataUrl: previewUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not update profile picture.');
      }
      onUpdated(data.user, data.staff);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile photo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 transition-colors">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Real-Time Identity Verification · {currentUser.role === 'staff' ? 'Doctor / Care Staff' : currentUser.role === 'admin' ? 'Verification Officer' : 'Patient'} DP
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              Live Profile Picture (DP)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Capture a real-time selfie or upload a clear portrait so patients and clinicians can verify identity before every doorstep visit.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile picture modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-300">
            {error}
          </div>
        )}
        {cameraError && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200">
            {cameraError}
          </div>
        )}

        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-emerald-50/60 dark:bg-slate-800/70 p-4">
          {cameraActive ? (
            <div className="w-full space-y-3">
              <div className="mx-auto h-56 w-56 overflow-hidden rounded-full border-4 border-emerald-600 bg-slate-950">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover scale-x-[-1]"
                />
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={captureFromCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[42px]"
                >
                  <Camera className="w-4 h-4" />
                  Take Live Snapshot
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[42px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-3">
              <div className="h-44 w-44 overflow-hidden rounded-full border-4 border-white dark:border-slate-700 shadow-md bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`${currentUser.name} DP preview`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-3xl font-bold text-emerald-800 dark:text-emerald-300">
                    {currentUser.name
                      .split(' ')
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join('')}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startLiveCamera()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[42px] shadow-xs"
                >
                  <Camera className="w-4 h-4" />
                  {previewUrl ? 'Retake Live Camera' : 'Open Live Camera'}
                </button>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-emerald-950 dark:text-emerald-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]">
                  <Upload className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Upload Photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="user"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>
            Synced live to your Grow-Life profile &amp; clinician verification card to prevent impersonation.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[42px]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={saving || !previewUrl || !previewUrl.startsWith('data:image/')}
            onClick={() => void handleSaveAvatar()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-50 min-h-[42px] shadow-xs"
          >
            {saving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Saving DP…
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Save Real-Time DP
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
