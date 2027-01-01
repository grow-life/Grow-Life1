import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileSignature,
  ImageUp,
  Lock,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type { UserRole, VisitRecord } from '../types/grow-life.ts';

interface TreatmentConsentCardProps {
  visit: VisitRecord;
  viewerRole: UserRole;
  viewerStaffId?: string;
  viewerUserId?: string;
  onSignConsent: (visitId: string, side?: 'patient' | 'staff') => Promise<void>;
  onUploadConsentPhoto: (
    visitId: string,
    photoDataUrl: string,
    side?: 'patient' | 'staff',
  ) => Promise<void>;
  onConfirmConsentPayout: (visitId: string) => Promise<void>;
  onGenerateConsentQrToken?: (
    visitId: string,
    side?: 'patient' | 'staff',
  ) => Promise<{ token: string; side: 'patient' | 'staff'; consentId: string; expiresAt: string }>;
  onExchangeConsentQr?: (
    visitId: string,
    qrToken: string,
    side?: 'patient' | 'staff',
  ) => Promise<{ qrExchangeCode: string; exchangedWithSide: 'patient' | 'staff' }>;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read selected image file.'));
    };
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image format. Use JPEG, PNG, or WebP.'));
    image.src = rawDataUrl;
  });

  const maxDim = 720;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(120, Math.round((img.width || 640) * scale));
  const targetH = Math.max(120, Math.round((img.height || 480) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image processing unavailable.');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  if (dataUrl.length > 740_000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.65);
  }
  return dataUrl;
}

async function decodeQrFromImageFile(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read selected QR image.'));
    };
    reader.onerror = () => reject(new Error('Could not read selected QR image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported image format. Use PNG, JPEG, or WebP.'));
    image.src = rawDataUrl;
  });

  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(64, Math.round((img.width || 320) * scale));
  const targetH = Math.max(64, Math.round((img.height || 320) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image decoder unavailable.');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  const decoded = jsQR(imageData.data, targetW, targetH, {
    inversionAttempts: 'attemptBoth',
  });

  if (!decoded?.data) {
    throw new Error('No readable consent QR code found in this image. Please try a clearer screenshot.');
  }
  return decoded.data.trim();
}

export const TreatmentConsentCard: React.FC<TreatmentConsentCardProps> = ({
  visit,
  viewerRole,
  viewerStaffId,
  viewerUserId,
  onSignConsent,
  onUploadConsentPhoto,
  onConfirmConsentPayout,
  onGenerateConsentQrToken,
  onExchangeConsentQr,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [qrSuccessMsg, setQrSuccessMsg] = useState<string | null>(null);

  // Physical copy camera state
  const [cameraTargetSide, setCameraTargetSide] = useState<'patient' | 'staff' | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Instant QR display + live camera QR scanner state
  const [adminSide, setAdminSide] = useState<'patient' | 'staff'>('staff');
  const [qrPass, setQrPass] = useState<{
    token: string;
    dataUrl: string;
    side: 'patient' | 'staff';
    consentId: string;
    expiresAt: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrScannerError, setQrScannerError] = useState<string | null>(null);
  const [manualQrToken, setManualQrToken] = useState('');

  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);
  const qrScanRafRef = useRef<number | null>(null);
  const qrHandlingScanRef = useRef(false);

  const consent = visit.treatmentConsent;
  const isCancelled = visit.status === 'cancelled';

  const canActAsPatient =
    !isCancelled &&
    (viewerRole === 'admin' ||
      (Boolean(viewerUserId) &&
        viewerUserId === visit.patientId &&
        !(viewerRole === 'staff' && viewerStaffId === visit.staffId)));
  const canActAsStaff =
    !isCancelled && (viewerRole === 'admin' || (viewerRole === 'staff' && viewerStaffId === visit.staffId));
  const canConfirmPayout = canActAsPatient || canActAsStaff;

  const activeSide: 'patient' | 'staff' =
    viewerRole === 'admin' ? adminSide : canActAsStaff ? 'staff' : 'patient';

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraTargetSide(null);
    setCameraError(null);
  }, []);

  const stopQrScanner = useCallback(() => {
    if (qrScanRafRef.current !== null) {
      cancelAnimationFrame(qrScanRafRef.current);
      qrScanRafRef.current = null;
    }
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((t) => t.stop());
      qrStreamRef.current = null;
    }
    if (qrVideoRef.current) {
      qrVideoRef.current.srcObject = null;
    }
    qrHandlingScanRef.current = false;
    setQrScannerOpen(false);
    setQrScannerError(null);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (qrScanRafRef.current !== null) {
        cancelAnimationFrame(qrScanRafRef.current);
        qrScanRafRef.current = null;
      }
      if (qrStreamRef.current) {
        qrStreamRef.current.getTracks().forEach((t) => t.stop());
        qrStreamRef.current = null;
      }
    };
  }, []);

  const submitScannedQrToken = useCallback(
    async (rawToken: string) => {
      const trimmed = rawToken.trim();
      if (!trimmed) {
        setErrorMsg('Please scan or paste a valid consent QR code.');
        return;
      }
      if (!onExchangeConsentQr) {
        setErrorMsg('QR consent verification is currently unavailable.');
        return;
      }

      setBusyAction('qr-exchange');
      setErrorMsg(null);
      setQrSuccessMsg(null);
      try {
        const result = await onExchangeConsentQr(
          visit.id,
          trimmed,
          viewerRole === 'admin' ? adminSide : activeSide,
        );
        stopQrScanner();
        setManualQrToken('');
        setQrSuccessMsg(
          `Consent verified & exchanged cleanly (${result.qrExchangeCode}) with ${
            result.exchangedWithSide === 'staff' ? 'Doctor/Staff' : 'Patient'
          } copy.`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to verify scanned QR consent code.';
        setErrorMsg(msg);
        setQrScannerError(msg);
        qrHandlingScanRef.current = false;
      } finally {
        setBusyAction(null);
      }
    },
    [activeSide, adminSide, onExchangeConsentQr, stopQrScanner, viewerRole, visit.id],
  );

  const openQrScanner = async () => {
    stopCamera();
    setErrorMsg(null);
    setQrSuccessMsg(null);
    setQrScannerError(null);
    qrHandlingScanRef.current = false;
    setQrScannerOpen(true);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Live camera is unavailable in this browser. Upload a QR screenshot or paste the code below.',
        );
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      qrStreamRef.current = stream;

      const video = qrVideoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }

      const scanFrame = () => {
        const streamObj = qrStreamRef.current;
        if (!streamObj) return;

        const vid = qrVideoRef.current;
        const canvas = qrCanvasRef.current;
        if (!vid || !canvas) {
          qrScanRafRef.current = requestAnimationFrame(scanFrame);
          return;
        }
        if (vid.srcObject !== streamObj) {
          vid.srcObject = streamObj;
          void vid.play().catch(() => {});
        }

        if (vid.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && vid.videoWidth > 0 && vid.videoHeight > 0) {
          const w = vid.videoWidth;
          const h = vid.videoHeight;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx && !qrHandlingScanRef.current) {
            ctx.drawImage(vid, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imageData.data, w, h, {
              inversionAttempts: 'dontInvert',
            });
            if (code?.data) {
              qrHandlingScanRef.current = true;
              void submitScannedQrToken(code.data);
              return;
            }
          }
        }
        qrScanRafRef.current = requestAnimationFrame(scanFrame);
      };

      qrScanRafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      setQrScannerError(
        err instanceof Error
          ? err.message
          : 'Could not start camera. Upload a QR screenshot or paste the code below.',
      );
    }
  };

  const handleGenerateQr = async (targetSide?: 'patient' | 'staff') => {
    if (!onGenerateConsentQrToken) return;
    const requestedSide = targetSide || activeSide;
    setBusyAction('qr-generate');
    setErrorMsg(null);
    setQrSuccessMsg(null);
    setCopiedToken(false);
    try {
      const generated = await onGenerateConsentQrToken(visit.id, requestedSide);
      const dataUrl = await QRCode.toDataURL(generated.token, {
        width: 240,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#064E3B',
          light: '#FFFFFF',
        },
      });
      setQrPass({
        token: generated.token,
        dataUrl,
        side: generated.side,
        consentId: generated.consentId,
        expiresAt: generated.expiresAt,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate consent QR code.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyQrToken = async () => {
    if (!qrPass?.token) return;
    try {
      await navigator.clipboard.writeText(qrPass.token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2500);
    } catch {
      setErrorMsg('Clipboard access unavailable. You can manually select and copy the token.');
    }
  };

  const handleQrImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyAction('qr-image');
    setErrorMsg(null);
    setQrScannerError(null);
    try {
      const decodedToken = await decodeQrFromImageFile(file);
      await submitScannedQrToken(decodedToken);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not decode QR from uploaded image.';
      setErrorMsg(msg);
      setQrScannerError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const openCameraForSide = async (side: 'patient' | 'staff') => {
    stopQrScanner();
    setErrorMsg(null);
    setCameraError(null);
    setCameraTargetSide(side);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera unavailable in this browser. Use Upload Photo instead.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Could not open camera. Please use Upload Photo instead.',
      );
    }
  };

  const captureFromCamera = async () => {
    if (!videoRef.current || !cameraTargetSide) return;
    const video = videoRef.current;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const maxDim = 720;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

    const side = cameraTargetSide;
    stopCamera();
    setBusyAction(`photo-${side}`);
    setErrorMsg(null);
    try {
      await onUploadConsentPhoto(visit.id, dataUrl, side);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload consent photo.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    side: 'patient' | 'staff',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyAction(`photo-${side}`);
    setErrorMsg(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      await onUploadConsentPhoto(visit.id, compressed, side);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload consent photo.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSign = async (side: 'patient' | 'staff') => {
    setBusyAction(`sign-${side}`);
    setErrorMsg(null);
    try {
      await onSignConsent(visit.id, side);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign treatment consent.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReleasePayout = async () => {
    setBusyAction('confirm-payout');
    setErrorMsg(null);
    try {
      await onConfirmConsentPayout(visit.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not release clinician payout.');
    } finally {
      setBusyAction(null);
    }
  };

  const netPayoutInr =
    visit.settlement?.staffNetPayoutInr ??
    visit.routeMetrics?.staffNetPayoutInr ??
    visit.amountPaidInr;

  const patientSigned = Boolean(consent?.signedByPatientAt);
  const staffSigned = Boolean(consent?.signedByStaffAt);
  const patientAttested = Boolean(
    consent?.zeroNegligenceAttestedByPatientAt || consent?.signedByPatientAt,
  );
  const staffAttested = Boolean(
    consent?.zeroNegligenceAttestedByStaffAt || consent?.signedByStaffAt,
  );
  const patientPhotoUploaded = Boolean(consent?.patientCopyPhotoUrl);
  const staffPhotoUploaded = Boolean(consent?.staffCopyPhotoUrl);
  const qrExchanged = Boolean(consent?.qrExchangedAt);

  const patientCopyVerified = patientSigned;
  const staffCopyVerified = staffSigned;
  const bothReady = patientSigned && staffSigned;
  const payoutReleased =
    Boolean(consent?.confirmedForPayoutAt) || visit.settlement?.settlementStatus === 'settled';

  const missingChecklist: string[] = [];
  if (!patientSigned) missingChecklist.push('Patient E-Consent');
  if (!staffSigned) missingChecklist.push('Doctor/Staff E-Consent');

  return (
    <section
      aria-label={`Dual-side digital e-consent for ${visit.serviceName}`}
      className="mt-3 rounded-2xl border border-emerald-200 dark:border-slate-800 bg-gradient-to-br from-emerald-50/70 via-white to-sky-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Mutual Digital E-Consent · Zero-Negligence Protocol · {consent?.consentId || `CONS-${visit.id.toUpperCase()}`}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {consent?.summary ||
              'Both Patient and Clinician confirm care scope, allergies, vitals check, and safe-care responsibility digitally — no photo upload required.'}
          </p>
        </div>

        <div className="text-right shrink-0">
          <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Escrow Net Payout</span>
          <span className="font-mono text-sm font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
            ₹{netPayoutInr} (0% Comm.)
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {qrSuccessMsg && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{qrSuccessMsg}</span>
        </div>
      )}

      {/* Optional Offline QR Exchange (No longer required to unlock care or payout) */}
      {!isCancelled && (canActAsPatient || canActAsStaff) && (onGenerateConsentQrToken || onExchangeConsentQr) && (
        <details className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4">
          <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white">
            <span className="inline-flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Optional: Device-to-Device QR Verification (Photo Not Required)</span>
            </span>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              {qrExchanged ? `QR Verified · ${consent?.qrExchangeCode}` : 'Optional · Expand'}
            </span>
          </summary>
          <div className="mt-3 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Instant Device-to-Device QR Exchange</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                {qrExchanged
                  ? `Both consent copies confirmed & exchanged (${consent?.qrExchangeCode}) at ${new Date(
                      consent!.qrExchangedAt!,
                    ).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.`
                  : 'One person shows their Consent QR code while the other scans it to confirm & exchange both records immediately.'}
              </p>
            </div>

            {qrExchanged ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                QR Verified · {consent?.qrExchangeCode}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 dark:text-sky-300 shrink-0">
                <ScanLine className="w-3.5 h-3.5" />
                Quick Confirm
              </span>
            )}
          </div>

          {viewerRole === 'admin' && !payoutReleased && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-3 py-2 text-[11px]">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Admin Active Device Role:</span>
              <button
                type="button"
                onClick={() => setAdminSide('patient')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  adminSide === 'patient'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-[#DCE5DF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                Patient Device
              </button>
              <button
                type="button"
                onClick={() => setAdminSide('staff')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  adminSide === 'staff'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-[#DCE5DF] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                Doctor/Staff Device
              </button>
            </div>
          )}

          {!payoutReleased && (
            <div className="flex flex-wrap items-center gap-2">
              {onGenerateConsentQrToken && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleGenerateQr(activeSide)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60 min-h-[40px]"
                >
                  {qrPass ? <RefreshCw className="w-3.5 h-3.5" /> : <QrCode className="w-3.5 h-3.5" />}
                  {busyAction === 'qr-generate'
                    ? 'Generating QR…'
                    : qrPass
                      ? 'Refresh My Consent QR'
                      : `Show My ${activeSide === 'staff' ? 'Staff' : 'Patient'} QR`}
                </button>
              )}

              {onExchangeConsentQr && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => (qrScannerOpen ? stopQrScanner() : void openQrScanner())}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 min-h-[40px]"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  {qrScannerOpen
                    ? 'Close QR Scanner'
                    : `Scan ${activeSide === 'staff' ? 'Patient' : 'Doctor/Staff'} QR`}
                </button>
              )}
            </div>
          )}

          {/* Generated Scannable QR Pass Card */}
          {qrPass && !payoutReleased && (
            <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-3.5 flex flex-col sm:flex-row items-center gap-4">
              <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white p-2 shrink-0 shadow-xs">
                <img
                  src={qrPass.dataUrl}
                  alt={`Scannable ${qrPass.side === 'staff' ? 'Doctor or Staff' : 'Patient'} consent QR code`}
                  className="h-40 w-40 object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                <div>
                  <span className="inline-block rounded-md bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                    {qrPass.side === 'staff' ? 'Doctor / Staff Copy QR' : 'Patient Copy QR'}
                  </span>
                  <h4 className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                    Present this QR to the {qrPass.side === 'staff' ? 'Patient' : 'Doctor/Staff'} to scan
                  </h4>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    Consent <span className="font-mono font-semibold">{qrPass.consentId}</span> · Signed &amp; valid until{' '}
                    <span className="tabular-nums font-medium">
                      {new Date(qrPass.expiresAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyQrToken()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px]"
                  >
                    {copiedToken ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Code Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Copy Verification Code
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrPass(null)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
                  >
                    Hide QR
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Live Camera + Image + Manual QR Code Scanner */}
          {qrScannerOpen && !payoutReleased && (
            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ScanLine className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs font-semibold text-emerald-100">
                    Scan {activeSide === 'staff' ? 'Patient’s' : 'Doctor/Staff’s'} Consent QR Code
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopQrScanner}
                  className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                  aria-label="Close QR scanner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {qrScannerError && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
                  {qrScannerError}
                </div>
              )}

              <div className="relative overflow-hidden rounded-xl bg-slate-950">
                <video
                  ref={qrVideoRef}
                  playsInline
                  muted
                  className="w-full max-h-64 object-cover"
                />
                <canvas ref={qrCanvasRef} className="hidden" />
                {/* Subtle aiming frame */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-40 w-40 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                <span>Hold the other device’s QR code steady inside the green frame.</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 min-h-[38px]">
                  <ImageUp className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{busyAction === 'qr-image' ? 'Reading QR…' : 'Scan QR Image'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busyAction !== null}
                    onChange={(e) => void handleQrImageFile(e)}
                    className="sr-only"
                  />
                </label>
              </div>

              {/* Paste fallback for desktop/non-camera testing */}
              <div className="border-t border-white/10 pt-3 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={manualQrToken}
                  onChange={(e) => setManualQrToken(e.target.value)}
                  placeholder="Or paste consent verification code (GRWLQR1...)"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none min-h-[40px]"
                />
                <button
                  type="button"
                  disabled={!manualQrToken.trim() || busyAction !== null}
                  onClick={() => void submitScannedQrToken(manualQrToken)}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 min-h-[40px] whitespace-nowrap"
                >
                  {busyAction === 'qr-exchange' ? 'Verifying…' : 'Confirm Code'}
                </button>
              </div>
            </div>
          )}
          </div>
        </details>
      )}

      {cameraTargetSide && (
        <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-white space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-200">
              Capture Signed {cameraTargetSide === 'staff' ? 'Doctor/Staff Copy' : 'Patient Copy'} Photo
            </span>
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {cameraError ? (
            <p className="text-xs text-amber-300">{cameraError}</p>
          ) : (
            <div className="space-y-3">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-h-64 rounded-xl bg-black object-cover"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void captureFromCamera()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 min-h-[40px]"
                >
                  <Camera className="w-4 h-4" />
                  Snap &amp; Upload Consent Photo
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dual-Side Digital E-Consent Cards: Patient Side & Clinician Side */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Side 1 — Patient Digital E-Consent */}
        <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Side 1 · Patient E-Consent</span>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  {consent?.patientCopyTitle || 'Patient Zero-Negligence E-Consent'}
                </h4>
              </div>
              {patientCopyVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Signed
                </span>
              ) : (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">Pending</span>
              )}
            </div>

            <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>Digital Signature:</span>
                <span
                  className={`font-semibold tabular-nums ${
                    patientSigned ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {patientSigned
                    ? `Signed ${new Date(consent!.signedByPatientAt!).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : 'Awaiting digital tap'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Negligence Shield:</span>
                <span
                  className={`font-semibold ${
                    patientAttested ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {patientAttested ? 'Verified (No Photo Needed)' : 'Attest via E-Consent'}
                </span>
              </div>
            </div>

            {consent?.patientCopyPhotoUrl && (
              <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 overflow-hidden">
                <img
                  src={consent.patientCopyPhotoUrl}
                  alt="Optional uploaded Patient consent backup"
                  className="h-24 w-full object-cover"
                />
              </div>
            )}
          </div>

          {canActAsPatient && !payoutReleased && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {!patientSigned ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSign('patient')}
                  data-testid={`sign-patient-consent-${visit.id}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap min-h-[42px]"
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  {busyAction === 'sign-patient' ? 'Signing E-Consent…' : 'Sign Patient E-Consent'}
                </button>
              ) : (
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Patient E-Consent recorded safely — zero paper or photo required.
                </p>
              )}

              <details className="text-[11px] text-slate-600 dark:text-slate-400">
                <summary className="cursor-pointer font-medium hover:text-slate-900 dark:hover:text-slate-200">
                  Optional paper backup (not required)
                </summary>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void openCameraForSide('patient')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60"
                  >
                    <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Camera
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{busyAction === 'photo-patient' ? 'Saving…' : 'Backup File'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      disabled={busyAction !== null}
                      onChange={(e) => void handleFileChange(e, 'patient')}
                      className="sr-only"
                    />
                  </label>
                </div>
              </details>
            </div>
          )}
        </div>

        {/* Side 2 — Doctor / Staff Digital E-Consent */}
        <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">Side 2 · Clinician E-Consent</span>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  {consent?.staffCopyTitle || 'Doctor / Staff Safety E-Consent'}
                </h4>
              </div>
              {staffCopyVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Signed
                </span>
              ) : (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">Pending</span>
              )}
            </div>

            <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>Digital Signature:</span>
                <span
                  className={`font-semibold tabular-nums ${
                    staffSigned ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {staffSigned
                    ? `Signed ${new Date(consent!.signedByStaffAt!).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : 'Awaiting digital tap'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Negligence Shield:</span>
                <span
                  className={`font-semibold ${
                    staffAttested ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {staffAttested ? 'Verified (No Photo Needed)' : 'Attest via E-Consent'}
                </span>
              </div>
            </div>

            {consent?.staffCopyPhotoUrl && (
              <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 overflow-hidden">
                <img
                  src={consent.staffCopyPhotoUrl}
                  alt="Optional uploaded Doctor or Staff consent backup"
                  className="h-24 w-full object-cover"
                />
              </div>
            )}
          </div>

          {canActAsStaff && !payoutReleased && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {!staffSigned ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSign('staff')}
                  data-testid={`sign-staff-consent-${visit.id}`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap min-h-[42px]"
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  {busyAction === 'sign-staff' ? 'Signing E-Consent…' : 'Sign Staff E-Consent'}
                </button>
              ) : (
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Clinician Zero-Negligence E-Consent locked in safely.
                </p>
              )}

              <details className="text-[11px] text-slate-600 dark:text-slate-400">
                <summary className="cursor-pointer font-medium hover:text-slate-900 dark:hover:text-slate-200">
                  Optional paper backup (not required)
                </summary>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void openCameraForSide('staff')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60"
                  >
                    <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Camera
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{busyAction === 'photo-staff' ? 'Saving…' : 'Backup File'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      disabled={busyAction !== null}
                      onChange={(e) => void handleFileChange(e, 'staff')}
                      className="sr-only"
                    />
                  </label>
                </div>
              </details>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Escrow Payout Release Bar */}
      {!isCancelled && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
            payoutReleased
              ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
              : bothReady
                ? 'border-teal-300 dark:border-teal-700/70 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-100'
                : 'border-amber-200 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {payoutReleased ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="text-xs leading-relaxed">
              {payoutReleased ? (
                <>
                  <span className="font-bold block">
                    Payment Released to {visit.staffName}&apos;s Account (₹
                    <span className="font-mono tabular-nums">{netPayoutInr}</span>)
                  </span>
                  <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    Mutual Digital E-Consent &amp; Zero-Negligence verified (no photo required)
                    {consent?.confirmedForPayoutAt
                      ? ` · Settled ${new Date(consent.confirmedForPayoutAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}`
                      : ''}
                  </span>
                </>
              ) : bothReady ? (
                <>
                  <span className="font-bold block">
                    Both Digital E-Consents Confirmed (Zero-Negligence Attested)
                  </span>
                  <span className="text-[11px] text-teal-800 dark:text-teal-300">
                    Ready to release ₹
                    <span className="font-mono tabular-nums">{netPayoutInr}</span> directly to{' '}
                    {visit.staffName}&apos;s account — no photo needed.
                  </span>
                </>
              ) : (
                <>
                  <span className="font-bold block">
                    Escrow Payout Awaits Both Digital E-Consents (No Photo Upload Required)
                  </span>
                  <span className="text-[11px] text-amber-900 dark:text-amber-300">
                    Remaining: {missingChecklist.join(' · ')}
                  </span>
                </>
              )}
            </div>
          </div>

          {!payoutReleased && canConfirmPayout && (
            <button
              type="button"
              disabled={!bothReady || busyAction !== null}
              onClick={() => void handleReleasePayout()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-400 whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Wallet className="w-4 h-4" />
              {busyAction === 'confirm-payout'
                ? 'Releasing…'
                : `Confirm & Release ₹${netPayoutInr} to Account`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
