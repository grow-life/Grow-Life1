import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Ambulance,
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Camera,
  Heart,
  ImageUp,
  KeyRound,
  Navigation,
  QrCode,
  ScanLine,
  Stethoscope,
} from 'lucide-react';
import { DoctorStaffFloatingBanner } from '../DoctorStaffFloatingBanner.tsx';
import { MotionSection } from '../MotionCard.tsx';
import { useLanguage } from '../../context/LanguageContext.tsx';
import type {
  ClinicianDiscipline,
  QualificationLevel,
  ServiceCategoryId,
  StaffMember,
  UserProfile,
  UserRole,
} from '../../types/grow-life.ts';

const DISCIPLINE_OPTIONS: {
  discipline: ClinicianDiscipline;
  specialty: ServiceCategoryId;
  isDoctor: boolean;
  label: string;
}[] = [
  { discipline: 'allopathic', specialty: 'doctor-visit', isDoctor: true, label: 'Allopathic Doctor (MBBS / MD / MS)' },
  { discipline: 'pediatrician', specialty: 'doctor-visit', isDoctor: true, label: 'Pediatrician · Child Specialist (MBBS / MD / DCH)' },
  { discipline: 'gynecology', specialty: 'doctor-visit', isDoctor: true, label: 'Gynecologist · OB-GYN (MBBS / MD / MS / DGO)' },
  { discipline: 'ayurveda', specialty: 'panchakarma', isDoctor: true, label: 'Ayurveda Doctor (BAMS / MD Ayur.)' },
  { discipline: 'homeopathy', specialty: 'doctor-visit', isDoctor: true, label: 'Homeopathy Doctor (BHMS / MD Hom.)' },
  { discipline: 'dental', specialty: 'dental-health', isDoctor: true, label: 'Dental Health Doctor (BDS / MDS)' },
  { discipline: 'nursing', specialty: 'nursing-care', isDoctor: false, label: 'Trusted Nurse (B.Sc Nursing)' },
  { discipline: 'physiotherapy', specialty: 'physiotherapy', isDoctor: false, label: 'Physiotherapist (Speech / Neuro / Ortho)' },
  { discipline: 'panchakarma', specialty: 'panchakarma', isDoctor: false, label: 'Panchakarma Therapist' },
  { discipline: 'lab-diagnostics', specialty: 'lab-test', isDoctor: false, label: 'Doorstep Lab Phlebotomist' },
  { discipline: 'psychology', specialty: 'psychology-therapy', isDoctor: true, label: 'Mental Health & Psychology Doctor (M.Phil RCI / M.Sc)' },
  { discipline: 'ambulance', specialty: 'ambulance-service', isDoctor: false, label: 'Ambulance Owner & EMT Partner (BLS / ICU / Oxygen)' },
];

export interface DoctorPortalAuthViewProps {
  currentUser: UserProfile | null;
  staffList: StaffMember[];
  onAuthenticated: (token: string, user: UserProfile) => Promise<void> | void;
  onBackToPatientHome?: () => void;
}

export const DoctorPortalAuthView: React.FC<DoctorPortalAuthViewProps> = ({
  currentUser,
  staffList,
  onAuthenticated,
  onBackToPatientHome,
}) => {
  const { t } = useLanguage();
  const [authMethod, setAuthMethod] = useState<'otp' | 'qr'>('otp');
  const [portalRoleMode, setPortalRoleMode] = useState<'staff' | 'ambulance'>('staff');
  const [ambulanceTier, setAmbulanceTier] = useState('ALS ICU + Ventilator & Oxygen Ambulance');
  const [loginStep, setLoginStep] = useState<'phone' | 'otp'>('phone');
  const [loginPhone, setLoginPhone] = useState('+919820111223');
  const [loginName, setLoginName] = useState('');
  const [discipline, setDiscipline] = useState<ClinicianDiscipline>('allopathic');
  const [qualificationLevel, setQualificationLevel] = useState<'graduate' | 'postgraduate'>('graduate');
  const [qualificationDegree, setQualificationDegree] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [loginOtp, setLoginOtp] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [otpDeliveryMode, setOtpDeliveryMode] = useState<'twilio' | 'msg91' | 'sandbox'>('sandbox');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [roleOverride, setRoleOverride] = useState<UserRole>('staff');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const [qrInput, setQrInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [qrStatusHint, setQrStatusHint] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const submittingQrRef = useRef(false);

  const stopQrCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopQrCamera();
  }, [stopQrCamera]);

  const verifyIdQrToken = useCallback(
    async (rawQrToken: string) => {
      const cleaned = rawQrToken.trim();
      if (!cleaned || submittingQrRef.current) return;
      submittingQrRef.current = true;
      setAuthLoading(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/verify-qr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrToken: cleaned }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not verify Grow-Life ID QR.');
        }
        stopQrCamera();
        setQrInput('');
        await onAuthenticated(data.token, data.user);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'QR verification failed.');
      } finally {
        submittingQrRef.current = false;
        setAuthLoading(false);
      }
    },
    [onAuthenticated, stopQrCamera],
  );

  const startQrCamera = async () => {
    setAuthError(null);
    setQrStatusHint(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setAuthError('Camera unavailable here. Upload your saved Grow-Life ID QR PNG or paste the code below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play();
        const scanFrame = () => {
          const v = videoRef.current;
          const canvas = scanCanvasRef.current;
          if (!v || !canvas || !streamRef.current) return;
          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded?.data && decoded.data.startsWith('GRWLID1.')) {
                setQrInput(decoded.data);
                setQrStatusHint('Grow-Life ID QR detected — signing into clinician portal…');
                void verifyIdQrToken(decoded.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      }, 80);
    } catch {
      setAuthError('Camera permission denied. Upload your saved Grow-Life ID QR PNG or paste the code.');
      stopQrCamera();
    }
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAuthError(null);
    setQrStatusHint('Reading QR pass from image…');
    try {
      const bitmapUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(bitmapUrl);
          setAuthError('Unable to inspect image.');
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        URL.revokeObjectURL(bitmapUrl);
        if (!decoded?.data) {
          setQrStatusHint(null);
          setAuthError('No readable QR code found in this image.');
          return;
        }
        setQrInput(decoded.data);
        setQrStatusHint('Grow-Life ID QR decoded — signing you in…');
        void verifyIdQrToken(decoded.data);
      };
      img.onerror = () => {
        URL.revokeObjectURL(bitmapUrl);
        setQrStatusHint(null);
        setAuthError('Could not load selected image file.');
      };
      img.src = bitmapUrl;
    } catch {
      setQrStatusHint(null);
      setAuthError('Unable to decode QR image.');
    }
  };

  const requestClinicianOtp = async (
    targetPhone = loginPhone,
    targetRole: UserRole = roleOverride,
    explicitDiscipline?: ClinicianDiscipline,
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const resolvedDiscipline: ClinicianDiscipline =
        explicitDiscipline || (portalRoleMode === 'ambulance' ? 'ambulance' : discipline);
      const chosenOpt =
        DISCIPLINE_OPTIONS.find((opt) => opt.discipline === resolvedDiscipline) ||
        DISCIPLINE_OPTIONS[0];
      const resolvedLevel: QualificationLevel = chosenOpt.isDoctor ? qualificationLevel : 'allied';
      const resolvedDegree =
        resolvedDiscipline === 'ambulance'
          ? qualificationDegree.trim() || ambulanceTier
          : qualificationDegree.trim() || undefined;
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: targetPhone,
          name: loginName.trim() || undefined,
          role: targetRole,
          specialty: targetRole === 'staff' ? chosenOpt.specialty : undefined,
          discipline: targetRole === 'staff' ? chosenOpt.discipline : undefined,
          qualificationLevel: targetRole === 'staff' ? resolvedLevel : undefined,
          qualificationDegree: targetRole === 'staff' ? resolvedDegree : undefined,
          registrationNumber:
            targetRole === 'staff' ? registrationNumber.trim() || undefined : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send OTP.');
      setLoginPhone(data.phone);
      setMaskedPhone(data.maskedPhone);
      setOtpDeliveryMode(
        data.deliveryMode === 'twilio' || data.deliveryMode === 'msg91'
          ? data.deliveryMode
          : 'sandbox',
      );
      setSandboxOtp(data.sandboxOtpPreview || null);
      setLoginOtp(data.sandboxOtpPreview || '');
      setResendCooldown(30);
      setLoginStep('otp');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setAuthLoading(false);
    }
  };

  const verifyClinicianOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: loginPhone,
          otp: loginOtp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'OTP verification failed.');
      setLoginStep('phone');
      setLoginOtp('');
      await onAuthenticated(data.token, data.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {onBackToPatientHome ? (
          <button
            type="button"
            onClick={onBackToPatientHome}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Back to Patient Home
          </button>
        ) : (
          <div />
        )}
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Dedicated Clinician Portal · Zero Commission · Dual-Side Care
        </span>
      </div>

      <DoctorStaffFloatingBanner
        mode="signed-out"
        verifiedStaffCount={staffList.filter((s) => s.verificationStatus === 'verified').length}
        onNavigate={() => {
          const anchor = document.getElementById('staff-portal-signin-card');
          if (anchor) {
            anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const firstInput = anchor.parentElement?.querySelector('input');
            if (firstInput instanceof HTMLInputElement) {
              firstInput.focus({ preventScroll: true });
            }
          }
        }}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <MotionSection
          delayIndex={0}
          className="lg:col-span-7 relative overflow-hidden rounded-3xl border border-[#DCE5DF] bg-gradient-to-br from-white via-emerald-50/45 to-sky-50/60 p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-sm dark:border-slate-700/80 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/35"
        >
          <div
            aria-hidden="true"
            className="h-1 w-full rounded-full bg-gradient-to-r from-emerald-500 via-sky-500 to-amber-400 opacity-85"
          />
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 bg-clip-text text-transparent dark:from-emerald-400 dark:to-sky-400">
              <Stethoscope className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{t.portal.kicker}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-tight">
              {t.portal.title}
            </h1>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {t.portal.subtitle}
            </p>

            {currentUser && currentUser.role === 'patient' && (
              <div className="rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-orange-50/70 px-4 py-3 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100">
                <strong>{currentUser.name}:</strong> {t.portal.signInPortalTitle}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="grow-life-card-lift rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 to-white p-4 dark:border-emerald-700/50 dark:from-emerald-950/40 dark:to-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shrink-0 shadow-xs shadow-emerald-500/20">
                  <Navigation className="w-4 h-4" />
                </span>
                <span>{t.portal.ownMonitorTitle}</span>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.portal.ownMonitorDesc}
              </p>
            </div>

            <div className="grow-life-card-lift rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50/80 to-white p-4 dark:border-sky-700/50 dark:from-sky-950/40 dark:to-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white shrink-0 shadow-xs shadow-sky-500/20">
                  <CalendarPlus className="w-4 h-4" />
                </span>
                <span>{t.portal.bookSelfTitle}</span>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.portal.bookSelfDesc}
              </p>
            </div>

            <div className="grow-life-card-lift rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/80 to-white p-4 dark:border-amber-700/50 dark:from-amber-950/35 dark:to-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shrink-0 shadow-xs shadow-amber-500/20">
                  <QrCode className="w-4 h-4" />
                </span>
                <span>{t.portal.consentQrTitle}</span>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.portal.consentQrDesc}
              </p>
            </div>

            <div className="grow-life-card-lift rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50/80 to-white p-4 dark:border-rose-700/50 dark:from-rose-950/35 dark:to-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shrink-0 shadow-xs shadow-rose-500/20">
                  <Heart className="w-4 h-4" />
                </span>
                <span>{t.portal.userIdRevisitTitle}</span>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.portal.userIdRevisitDesc}
              </p>
            </div>
          </div>
        </MotionSection>

        <MotionSection
          delayIndex={1}
          className="lg:col-span-5 rounded-3xl border border-sky-200/80 bg-gradient-to-b from-white to-sky-50/35 p-6 sm:p-7 shadow-sm dark:border-slate-700/80 dark:from-slate-900 dark:to-slate-800 space-y-4"
        >
          <div id="staff-portal-signin-card" className="border-b border-slate-100 dark:border-slate-800 pb-3.5">
            <p className="text-xs font-bold text-sky-600 dark:text-sky-400">
              {t.portal.authKicker}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              {authMethod === 'qr'
                ? t.portal.scanQrTitle
                : loginStep === 'phone'
                  ? t.portal.signInPortalTitle
                  : t.portal.verifyOtpTitle}
            </h2>
          </div>

          {loginStep === 'phone' && (
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#DCE5DF] bg-[#F9FBFA] p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  stopQrCamera();
                  setAuthMethod('otp');
                  setAuthError(null);
                }}
                className={`grow-life-press inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all min-h-[40px] ${
                  authMethod === 'otp'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Mobile OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('qr');
                  setAuthError(null);
                }}
                className={`grow-life-press inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all min-h-[40px] ${
                  authMethod === 'qr'
                    ? 'bg-gradient-to-r from-sky-600 to-cyan-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                Scan ID QR
              </button>
            </div>
          )}

          {authError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200">
              {authError}
            </div>
          )}

          {authMethod === 'qr' ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCE5DF] bg-[#F9FBFA] p-4 space-y-3 dark:border-slate-700 dark:bg-slate-800/80">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <ScanLine className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    Instant QR Confirmation
                  </span>
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Doctor · Staff
                  </span>
                </div>

                {cameraActive ? (
                  <div className="space-y-2.5">
                    <div className="relative overflow-hidden rounded-2xl border-2 border-emerald-500 bg-slate-950 aspect-[4/3]">
                      <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-dashed border-emerald-300/90"
                      />
                    </div>
                    <canvas ref={scanCanvasRef} className="hidden" />
                    <button
                      type="button"
                      onClick={stopQrCamera}
                      className="w-full rounded-xl border border-[#DCE5DF] bg-white py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 min-h-[40px]"
                    >
                      Stop Camera Scanner
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void startQrCamera()}
                      disabled={authLoading}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3.5 py-2.5 text-xs font-semibold text-white hover:brightness-105 min-h-[42px]"
                    >
                      <Camera className="w-4 h-4" />
                      Scan with Camera
                    </button>
                    <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 min-h-[42px]">
                      <ImageUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>Upload QR PNG</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleQrImageUpload(e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}

                {qrStatusHint && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {qrStatusHint}
                  </p>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void verifyIdQrToken(qrInput);
                }}
                className="space-y-3"
              >
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Or Paste Grow-Life ID QR Code
                  </span>
                  <input
                    type="text"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="GRWLID1.eyJ..."
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>
                <button
                  type="submit"
                  disabled={authLoading || !qrInput.trim()}
                  className="w-full rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 py-3 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-50 min-h-[44px]"
                >
                  {authLoading ? 'Verifying QR Pass…' : 'Confirm ID QR & Open Workspace'}
                </button>
              </form>
            </div>
          ) : loginStep === 'phone' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setPortalRoleMode('staff');
                    if (discipline === 'ambulance') setDiscipline('allopathic');
                    setLoginPhone('+919820111223');
                    setAuthError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all min-h-[38px] ${
                    portalRoleMode === 'staff'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  Doctor / Staff
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortalRoleMode('ambulance');
                    setDiscipline('ambulance');
                    setLoginPhone('+919845111108');
                    setAuthError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all min-h-[38px] ${
                    portalRoleMode === 'ambulance'
                      ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Ambulance className="w-3.5 h-3.5" />
                  Ambulance Owner
                </button>
              </div>

              <div className="space-y-2">
                {portalRoleMode === 'ambulance' ? (
                  <>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => {
                        setRoleOverride('staff');
                        setDiscipline('ambulance');
                        setLoginPhone('+919845111108');
                        void requestClinicianOtp('+919845111108', 'staff', 'ambulance');
                      }}
                      className="flex w-full items-center justify-between rounded-2xl border border-rose-200/90 bg-rose-50/75 px-4 py-3 text-left hover:bg-rose-50 dark:border-rose-500/35 dark:bg-rose-950/35 transition-colors"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Demo Ambulance Owner · Vikram Rathore (GRW-AM-2017)
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          +919845111108 · KA03-AMB-4410 · Verified ALS ICU &amp; Docs
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    </button>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => {
                        setRoleOverride('staff');
                        setDiscipline('ambulance');
                        setLoginPhone('+919845111109');
                        void requestClinicianOtp('+919845111109', 'staff', 'ambulance');
                      }}
                      className="flex w-full items-center justify-between rounded-2xl border border-amber-200/90 bg-amber-50/75 px-4 py-2.5 text-left hover:bg-amber-50 dark:border-amber-500/35 dark:bg-amber-950/30 transition-colors"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          Applicant Ambulance · Rajesh Shetty (Docs Pending)
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          +919845111109 · Upload RC, Insurance &amp; Oxygen Docs
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => {
                      setRoleOverride('staff');
                      setLoginPhone('+919820111223');
                      void requestClinicianOtp('+919820111223', 'staff');
                    }}
                    className="flex w-full items-center justify-between rounded-2xl border border-emerald-200/90 bg-emerald-50/70 px-4 py-3 text-left hover:bg-emerald-50 dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/50 transition-colors"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Demo Doctor · Dr. Meera Nair, MD (GRW-DR-2001)
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        +919820111223 · Assigned Visits, Live GPS &amp; Self-Care Booking
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => {
                    setRoleOverride('admin');
                    setLoginPhone('+919900000001');
                    void requestClinicianOtp('+919900000001', 'admin');
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-left hover:border-sky-400/70 dark:border-sky-700/60 dark:bg-sky-950/35 transition-colors"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Verification Officer / Admin (GRW-AD-9001)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      +919900000001 · Monitor visits, verify ambulance docs &amp; daily settlements
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setRoleOverride('staff');
                  void requestClinicianOtp(
                    loginPhone,
                    'staff',
                    portalRoleMode === 'ambulance' ? 'ambulance' : discipline,
                  );
                }}
                className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3.5"
              >
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {portalRoleMode === 'ambulance'
                      ? 'Ambulance Owner / Partner Mobile Number'
                      : 'Clinician Mobile Number'}
                  </span>
                  <input
                    type="tel"
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder={portalRoleMode === 'ambulance' ? '+91 98451 11108' : '+91 98201 11223'}
                    required
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {portalRoleMode === 'ambulance'
                      ? 'Owner or Ambulance Fleet Name'
                      : 'Full Name (for new staff onboarding)'}
                  </span>
                  <input
                    type="text"
                    value={loginName}
                    onChange={(e) => setLoginName(e.target.value)}
                    placeholder={
                      portalRoleMode === 'ambulance'
                        ? 'Vikram Rathore · Rapid ALS Ambulance'
                        : 'Dr. / Nurse Name'
                    }
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                {portalRoleMode === 'ambulance' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Ambulance Tier
                      </span>
                      <select
                        value={ambulanceTier}
                        onChange={(e) => {
                          setAmbulanceTier(e.target.value);
                          setQualificationDegree(e.target.value);
                        }}
                        className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="ALS ICU + Ventilator & Oxygen Ambulance">
                          ALS ICU + Ventilator &amp; Oxygen
                        </option>
                        <option value="BLS Oxygen & Stretcher Ambulance">
                          BLS Oxygen &amp; Stretcher
                        </option>
                        <option value="Patient Stretcher & Wheelchair Transport Van">
                          Patient Transport Van
                        </option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Vehicle Reg. / RTO Permit No.
                      </span>
                      <input
                        type="text"
                        value={registrationNumber}
                        onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                        placeholder="KA03-AMB-4410"
                        className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </label>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          Medical Discipline
                        </span>
                        <select
                          value={discipline}
                          onChange={(e) => setDiscipline(e.target.value as ClinicianDiscipline)}
                          className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          {DISCIPLINE_OPTIONS.map((opt) => (
                            <option key={opt.discipline} value={opt.discipline}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          License / Reg No.
                        </span>
                        <input
                          type="text"
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          placeholder="NMC / INC / BAMS"
                          className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </label>
                    </div>

                    {DISCIPLINE_OPTIONS.find((o) => o.discipline === discipline)?.isDoctor && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Degree Level
                          </span>
                          <select
                            value={qualificationLevel}
                            onChange={(e) =>
                              setQualificationLevel(e.target.value as 'graduate' | 'postgraduate')
                            }
                            className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          >
                            <option value="graduate">Graduate (₹12–₹16/min)</option>
                            <option value="postgraduate">Post-Grad (₹18–₹25/min)</option>
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Degree Title
                          </span>
                          <input
                            type="text"
                            value={qualificationDegree}
                            onChange={(e) => setQualificationDegree(e.target.value)}
                            placeholder="MBBS / MD / BAMS"
                            className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </label>
                      </div>
                    )}
                  </>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className={`w-full rounded-xl py-3 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-50 min-h-[44px] ${
                    portalRoleMode === 'ambulance'
                      ? 'bg-gradient-to-r from-rose-600 via-red-600 to-orange-500'
                      : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600'
                  }`}
                >
                  {authLoading
                    ? 'Sending OTP…'
                    : portalRoleMode === 'ambulance'
                      ? 'Send Ambulance Owner OTP'
                      : 'Send Doctor / Staff OTP'}
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={verifyClinicianOtp} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Enter the 6-digit OTP sent to <strong className="text-slate-900 dark:text-white">{maskedPhone}</strong>.
                </p>
                <button
                  type="button"
                  disabled={authLoading || resendCooldown > 0}
                  onClick={() =>
                    void requestClinicianOtp(
                      loginPhone,
                      roleOverride,
                      portalRoleMode === 'ambulance' ? 'ambulance' : discipline,
                    )
                  }
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50 shrink-0"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                </button>
              </div>
              {sandboxOtp ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/40 dark:text-emerald-200">
                  Sandbox Test OTP: <span className="font-mono font-bold text-sm">{sandboxOtp}</span>
                </div>
              ) : (
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/40 dark:text-sky-200">
                  Live SMS sent via <strong className="uppercase">{otpDeliveryMode === 'msg91' ? 'MSG91' : 'Twilio'}</strong>. Enter the 6-digit code from your phone.
                </div>
              )}
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={loginOtp}
                onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit OTP"
                required
                className="w-full rounded-xl border border-[#DCE5DF] bg-white px-4 py-3 text-center font-mono text-lg font-bold tracking-widest text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoginStep('phone');
                    setAuthError(null);
                  }}
                  className="rounded-xl border border-[#DCE5DF] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 min-h-[44px]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={authLoading || loginOtp.length < 6}
                  className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 py-2.5 text-xs font-semibold text-white hover:brightness-105 disabled:opacity-50 min-h-[44px]"
                >
                  {authLoading ? 'Verifying…' : 'Confirm & Enter Doctor Portal'}
                </button>
              </div>
            </form>
          )}
        </MotionSection>
      </div>
    </div>
  );
};
