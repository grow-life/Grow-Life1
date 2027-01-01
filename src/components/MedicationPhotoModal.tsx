import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, ImagePlus, RefreshCw, Trash2, Upload, X } from 'lucide-react';

interface MedicationPhotoModalProps {
  open: boolean;
  medicineLabel: string;
  initialPhotoUrl?: string | null;
  onClose: () => void;
  onSavePhoto: (photoDataUrl: string | null) => Promise<void> | void;
}

function resizeImageToJpegDataUrl(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
): string | null {
  const maxDim = 640;
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale = Math.min(1, maxDim / Math.max(safeW, safeH));
  const targetW = Math.max(1, Math.round(safeW * scale));
  const targetH = Math.max(1, Math.round(safeH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, safeW, safeH, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export const MedicationPhotoModal: React.FC<MedicationPhotoModalProps> = ({
  open,
  medicineLabel,
  initialPhotoUrl,
  onClose,
  onSavePhoto,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialPhotoUrl || null);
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
      setPreviewUrl(initialPhotoUrl || null);
      setError(null);
      setCameraError(null);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, initialPhotoUrl]);

  if (!open) return null;

  const startRearCamera = async () => {
    setCameraError(null);
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera unavailable in this browser. Choose Upload Packaging Photo below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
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
      setCameraError('Camera access was blocked or no camera was detected. Use Upload Packaging Photo below.');
    }
  };

  const handleCaptureSnapshot = () => {
    const video = videoRef.current;
    if (!video) return;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const dataUrl = resizeImageToJpegDataUrl(video, vw, vh);
    if (!dataUrl) {
      setError('Could not capture photo from camera feed.');
      return;
    }
    setPreviewUrl(dataUrl);
    stopCamera();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP photo of the medication packaging.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = resizeImageToJpegDataUrl(img, img.width, img.height);
        if (!dataUrl) {
          setError('Could not process selected image.');
          return;
        }
        setPreviewUrl(dataUrl);
        stopCamera();
      };
      img.onerror = () => {
        setError('Could not read the uploaded image file.');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmSave = async () => {
    if (!previewUrl) return;
    setSaving(true);
    setError(null);
    try {
      await onSavePhoto(previewUrl);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save medication packaging photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearPhoto = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSavePhoto(null);
      setPreviewUrl(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove packaging photo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 transition-colors">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Visual Medication Identification · Health Vault
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              Medication Packaging Photo
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Snap or upload a clear photo of the strip, bottle label, or box for{' '}
              <span className="font-semibold text-slate-900 dark:text-white">{medicineLabel}</span> so both you and your clinician can verify the exact medicine.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close packaging photo modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-emerald-50 dark:hover:bg-slate-800"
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

        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
          {cameraActive ? (
            <div className="w-full space-y-3">
              <div className="mx-auto aspect-[4/3] w-full max-w-sm overflow-hidden rounded-2xl border-2 border-emerald-600 bg-slate-950">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={handleCaptureSnapshot}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
                >
                  <Camera className="w-4 h-4" />
                  Snap Packaging Photo
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[44px]"
                >
                  Cancel Camera
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center gap-3">
              {previewUrl ? (
                <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900">
                  <img
                    src={previewUrl}
                    alt={`${medicineLabel} packaging preview`}
                    className="max-h-64 w-full object-contain bg-slate-100 dark:bg-slate-950"
                  />
                </div>
              ) : (
                <div className="flex h-44 w-full max-w-sm flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 gap-2 px-4 text-center">
                  <ImagePlus className="w-8 h-8 text-emerald-700 dark:text-emerald-400" />
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Point your device camera at the medicine strip or bottle label
                  </span>
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startRearCamera()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[44px] shadow-xs"
                >
                  {previewUrl ? <RefreshCw className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                  {previewUrl ? 'Retake With Camera' : 'Open Device Camera'}
                </button>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[44px]">
                  <Upload className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Upload Packaging Photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {initialPhotoUrl ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleClearPhoto()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-60 min-h-[44px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Photo
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              JPEG/PNG/WebP · Max 450 KB · Shared in Doctor Vault
            </span>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[44px]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving || !previewUrl || previewUrl === initialPhotoUrl}
              onClick={() => void handleConfirmSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-50 min-h-[44px] shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving Photo…' : 'Save Packaging Photo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
