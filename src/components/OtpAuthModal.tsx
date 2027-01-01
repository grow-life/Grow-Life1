import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { SharedCardExpandMotion } from './navigation/SharedCardExpandMotion.tsx';
import {
  Ambulance,
  ArrowRight,
  Camera,
  CheckCircle2,
  Fingerprint,
  ImageUp,
  KeyRound,
  MapPin,
  Phone,
  QrCode,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type {
  ClinicianDiscipline,
  QualificationLevel,
  ServiceCategoryId,
  UserProfile,
  UserRole,
} from '../types/grow-life.ts';
import {
  checkBiometricAvailability,
  enrollBiometricSignIn,
  loadEnrolledBiometricProfiles,
  revokeBiometricProfile,
  signInWithBiometricProfile,
  type BiometricAvailabilitySnapshot,
  type BiometricProfileSummary,
} from '../utils/biometricAuth.ts';

interface OtpAuthModalProps {
  open: boolean;
  initialPortal?: 'patient' | 'staff' | 'ambulance';
  initialMethod?: 'otp' | 'biometric' | 'qr';
  lockedPortal?: 'patient' | 'staff';
  currentUser?: UserProfile | null;
  authToken?: string | null;
  onBiometricChanged?: () => void;
  onClose: () => void;
  onOpenPolicies?: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
}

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

export const OtpAuthModal: React.FC<OtpAuthModalProps> = ({
  open,
  initialPortal = 'patient',
  initialMethod = 'otp',
  lockedPortal,
  currentUser = null,
  authToken = null,
  onBiometricChanged,
  onClose,
  onOpenPolicies,
  onAuthenticated,
}) => {
  const effectiveInitialPortal = lockedPortal || initialPortal;
  const [authMethod, setAuthMethod] = useState<'otp' | 'biometric' | 'qr'>(initialMethod);
  const [portal, setPortal] = useState<'patient' | 'staff' | 'ambulance'>(effectiveInitialPortal);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState(
    effectiveInitialPortal === 'ambulance'
      ? '+919845111108'
      : effectiveInitialPortal === 'staff'
        ? '+919820111223'
        : '+919876543210',
  );
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [discipline, setDiscipline] = useState<ClinicianDiscipline>(
    effectiveInitialPortal === 'ambulance' ? 'ambulance' : 'allopathic',
  );
  const [ambulanceTier, setAmbulanceTier] = useState(
    'ALS ICU + Ventilator & Oxygen Ambulance',
  );
  const [qualificationLevel, setQualificationLevel] = useState<'graduate' | 'postgraduate'>('graduate');
  const [qualificationDegree, setQualificationDegree] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [policyAck, setPolicyAck] = useState(true);
  const [roleOverride, setRoleOverride] = useState<UserRole | null>(null);
  const [otp, setOtp] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [otpDeliveryMode, setOtpDeliveryMode] = useState<'twilio' | 'msg91' | 'sandbox'>('sandbox');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [biometricBusyId, setBiometricBusyId] = useState<string | null>(null);
  const [biometricStatus, setBiometricStatus] = useState<BiometricAvailabilitySnapshot | null>(null);
  const [enrolledProfiles, setEnrolledProfiles] = useState<BiometricProfileSummary[]>(() =>
    loadEnrolledBiometricProfiles(),
  );

  // PhonePe-style ID QR scanning state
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
    let active = true;
    if (open) {
      const targetPortal = lockedPortal || initialPortal;
      setPortal(targetPortal);
      setAuthMethod(initialMethod);
      setStep('phone');
      setRoleOverride(null);
      setDiscipline(targetPortal === 'ambulance' ? 'ambulance' : 'allopathic');
      setPhone(
        targetPortal === 'ambulance'
          ? '+919845111108'
          : targetPortal === 'staff'
            ? '+919820111223'
            : '+919876543210',
      );
      setError(null);
      setOtp('');
      setSandboxOtp(null);
      setResendCooldown(0);
      setQrInput('');
      setQrStatusHint(null);
      setBiometricBusyId(null);
      setEnrolledProfiles(loadEnrolledBiometricProfiles());
      void checkBiometricAvailability().then((snapshot) => {
        if (active) setBiometricStatus(snapshot);
      });
    } else {
      stopQrCamera();
    }
    return () => {
      active = false;
      stopQrCamera();
    };
  }, [initialMethod, initialPortal, lockedPortal, open, stopQrCamera]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const verifyIdQrToken = useCallback(
    async (rawQrToken: string) => {
      const cleaned = rawQrToken.trim();
      if (!cleaned || submittingQrRef.current) return;
      submittingQrRef.current = true;
      setLoading(true);
      setError(null);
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
        onAuthenticated(data.token, data.user);
        setQrInput('');
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'QR verification failed.');
      } finally {
        submittingQrRef.current = false;
        setLoading(false);
      }
    },
    [onAuthenticated, onClose, stopQrCamera],
  );

  const startQrCamera = async () => {
    setError(null);
    setQrStatusHint(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser. Upload a saved QR PNG or paste your ID QR code below.');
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
                setQrStatusHint('Grow-Life ID QR detected — confirming identity…');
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
      setError('Camera permission denied. Upload your saved Grow-Life ID QR PNG or paste the code below.');
      stopQrCamera();
    }
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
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
          setError('Unable to inspect image.');
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        URL.revokeObjectURL(bitmapUrl);
        if (!decoded?.data) {
          setQrStatusHint(null);
          setError('No readable QR code found in this image. Try a clearer Grow-Life ID QR PNG.');
          return;
        }
        setQrInput(decoded.data);
        setQrStatusHint('Grow-Life ID QR decoded — signing you in…');
        void verifyIdQrToken(decoded.data);
      };
      img.onerror = () => {
        URL.revokeObjectURL(bitmapUrl);
        setQrStatusHint(null);
        setError('Could not load selected image file.');
      };
      img.src = bitmapUrl;
    } catch {
      setQrStatusHint(null);
      setError('Unable to decode QR image.');
    }
  };

  const handleBiometricSignIn = async (profile: BiometricProfileSummary) => {
    if (loading || biometricBusyId) return;
    setBiometricBusyId(profile.credentialId);
    setLoading(true);
    setError(null);
    try {
      const result = await signInWithBiometricProfile({
        profile,
        expectedPortal: lockedPortal || profile.portal,
      });
      stopQrCamera();
      onAuthenticated(result.token, result.user);
      onClose();
    } catch (err) {
      setEnrolledProfiles(loadEnrolledBiometricProfiles());
      setError(
        err instanceof Error ? err.message : 'Fingerprint authentication failed. Use Mobile OTP.',
      );
    } finally {
      setBiometricBusyId(null);
      setLoading(false);
    }
  };

  const handleEnrollCurrentUserBiometric = async () => {
    if (!currentUser || !authToken || loading || biometricBusyId) return;
    setBiometricBusyId('enroll');
    setLoading(true);
    setError(null);
    try {
      await enrollBiometricSignIn({ authToken, user: currentUser });
      setEnrolledProfiles(loadEnrolledBiometricProfiles());
      onBiometricChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enable fingerprint sign-in.');
    } finally {
      setBiometricBusyId(null);
      setLoading(false);
    }
  };

  const handleRemoveBiometricProfile = async (profile: BiometricProfileSummary) => {
    if (loading || biometricBusyId) return;
    setBiometricBusyId(profile.credentialId);
    setError(null);
    try {
      const activeAuthToken =
        currentUser && currentUser.id === profile.userId ? authToken : null;
      await revokeBiometricProfile({
        credentialId: profile.credentialId,
        authToken: activeAuthToken,
      });
      setEnrolledProfiles(loadEnrolledBiometricProfiles());
      onBiometricChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove fingerprint profile.');
    } finally {
      setBiometricBusyId(null);
    }
  };

  if (!open) return null;

  const visibleEnrolledProfiles = lockedPortal
    ? enrolledProfiles.filter((p) => p.portal === lockedPortal)
    : enrolledProfiles;
  const portalBiometricTarget: 'patient' | 'staff' =
    portal === 'patient' ? 'patient' : 'staff';
  const portalEnrolledProfiles = enrolledProfiles.filter(
    (p) => p.portal === portalBiometricTarget,
  );
  const currentUserEnrolledProfile = currentUser
    ? enrolledProfiles.find((p) => p.userId === currentUser.id) || null
    : null;

  const switchPortal = (next: 'patient' | 'staff' | 'ambulance') => {
    if (lockedPortal && next !== lockedPortal) return;
    setPortal(next);
    setRoleOverride(null);
    setStep('phone');
    setError(null);
    if (next === 'ambulance') {
      setDiscipline('ambulance');
      setPhone('+919845111108');
    } else if (next === 'staff') {
      if (discipline === 'ambulance') setDiscipline('allopathic');
      setPhone('+919820111223');
    } else {
      setPhone('+919876543210');
    }
  };

  const resolvePortalBackendRole = (p: 'patient' | 'staff' | 'ambulance'): UserRole =>
    p === 'patient' ? 'patient' : 'staff';

  const requestOtp = async (
    targetPhone = phone,
    targetRole: UserRole = roleOverride || resolvePortalBackendRole(portal),
  ) => {
    setLoading(true);
    setError(null);
    try {
      const effectiveDiscipline: ClinicianDiscipline =
        portal === 'ambulance' ? 'ambulance' : discipline;
      const chosenOpt =
        DISCIPLINE_OPTIONS.find((opt) => opt.discipline === effectiveDiscipline) ||
        DISCIPLINE_OPTIONS[0];
      const resolvedLevel: QualificationLevel = chosenOpt.isDoctor
        ? qualificationLevel
        : 'allied';
      const effectiveDegree =
        portal === 'ambulance'
          ? qualificationDegree.trim() || ambulanceTier
          : qualificationDegree.trim() || undefined;
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: targetPhone,
          name: name.trim() || undefined,
          role: targetRole,
          specialty: targetRole === 'staff' ? chosenOpt.specialty : undefined,
          discipline: targetRole === 'staff' ? chosenOpt.discipline : undefined,
          qualificationLevel: targetRole === 'staff' ? resolvedLevel : undefined,
          qualificationDegree: targetRole === 'staff' ? effectiveDegree : undefined,
          registrationNumber:
            targetRole === 'staff' ? registrationNumber.trim() || undefined : undefined,
          address: targetRole === 'patient' ? address.trim() || undefined : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not send OTP.');
      }
      setPhone(data.phone);
      setMaskedPhone(data.maskedPhone);
      const mode: 'twilio' | 'msg91' | 'sandbox' =
        data.deliveryMode === 'twilio' || data.deliveryMode === 'msg91'
          ? data.deliveryMode
          : 'sandbox';
      setOtpDeliveryMode(mode);
      setSandboxOtp(data.sandboxOtpPreview || null);
      setOtp(data.sandboxOtpPreview || '');
      setResendCooldown(30);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          otp: otp.trim(),
          address: portal === 'patient' ? address.trim() || undefined : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'OTP verification failed.');
      }
      onAuthenticated(data.token, data.user);
      setStep('phone');
      setOtp('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
      <SharedCardExpandMotion
        targetWidth={448}
        targetHeight={560}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {authMethod === 'qr'
                ? 'PhonePe-Style Instant QR Confirmation'
                : authMethod === 'biometric'
                  ? 'Android Biometric Fingerprint Lock'
                  : portal === 'ambulance'
                    ? 'Ambulance Owner & Fleet Portal'
                    : portal === 'staff'
                      ? 'Doctor & Clinician Portal'
                      : 'Patient Doorstep Portal'}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              {authMethod === 'qr'
                ? 'Scan Grow-Life ID QR Pass'
                : authMethod === 'biometric'
                  ? 'Fingerprint Sign In'
                  : step === 'phone'
                    ? portal === 'ambulance'
                      ? 'Ambulance Owner Sign In'
                      : portal === 'staff'
                        ? 'Doctor & Staff Sign In'
                        : 'Patient Sign In'
                    : 'Confirm 6-Digit Code'}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {authMethod === 'qr'
                ? 'Scan your saved Grow-Life ID QR card to verify identity and sign in like OTP.'
                : authMethod === 'biometric'
                  ? 'Use your enrolled Android fingerprint for quick, hardware-verified patient or staff sign-in.'
                  : step === 'phone'
                    ? portal === 'ambulance'
                      ? 'Verify ambulance RC, insurance & driver docs to accept 24×7 emergency bookings with 0% commission.'
                      : portal === 'staff'
                        ? 'Manage home visits, live GPS dispatch, and your ₹5 staff wallet.'
                        : 'Book home care, track arrival live, and manage your ₹49/mo Care Pass.'
                    : `Code sent to ${maskedPhone}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopQrCamera();
              onClose();
            }}
            aria-label="Close sign in dialog"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auth Verification Method Switcher: Mobile OTP vs Fingerprint vs Scan ID QR */}
        {step === 'phone' && (
          <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-1">
            <button
              type="button"
              onClick={() => {
                stopQrCamera();
                setAuthMethod('otp');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1.5 text-xs font-semibold transition-colors min-h-[42px] whitespace-nowrap ${
                authMethod === 'otp'
                  ? 'bg-gradient-to-r from-teal-700 to-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>Mobile OTP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopQrCamera();
                setAuthMethod('biometric');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1.5 text-xs font-semibold transition-colors min-h-[42px] whitespace-nowrap ${
                authMethod === 'biometric'
                  ? 'bg-gradient-to-r from-emerald-700 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Fingerprint className="w-3.5 h-3.5 shrink-0" />
              <span>Fingerprint</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMethod('qr');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1.5 text-xs font-semibold transition-colors min-h-[42px] whitespace-nowrap ${
                authMethod === 'qr'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>Scan ID QR</span>
            </button>
          </div>
        )}

        {/* Distinct Patient, Doctor/Staff & Ambulance Owner Portal Switcher (hidden when role-locked) */}
        {!lockedPortal && authMethod === 'otp' && step === 'phone' && (
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 dark:bg-slate-800/70 p-1">
            <button
              type="button"
              onClick={() => switchPortal('patient')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-1.5 text-[11px] font-semibold transition-colors min-h-[42px] whitespace-nowrap ${
                portal === 'patient'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserRound className="w-3.5 h-3.5 shrink-0" />
              <span>Patient Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => switchPortal('staff')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-1.5 text-[11px] font-semibold transition-colors min-h-[42px] whitespace-nowrap ${
                portal === 'staff'
                  ? 'bg-gradient-to-r from-emerald-600 to-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5 shrink-0" />
              <span>Doctor / Staff</span>
            </button>
            <button
              type="button"
              onClick={() => switchPortal('ambulance')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-1.5 text-[11px] font-semibold transition-colors min-h-[42px] whitespace-nowrap ${
                portal === 'ambulance'
                  ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Ambulance className="w-3.5 h-3.5 shrink-0" />
              <span>Ambulance Owner</span>
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {authMethod === 'biometric' ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 shrink-0">
                  <Fingerprint className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {biometricStatus?.biometryLabel || 'Fingerprint & Biometrics'}
                    </h3>
                    <span
                      className={`text-[11px] font-semibold ${
                        biometricStatus?.isAvailable
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {biometricStatus?.isAvailable
                        ? 'Sensor Ready'
                        : biometricStatus?.isNative
                          ? 'Needs Device Lock'
                          : 'Android APK Feature'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {biometricStatus?.reason ||
                      'Checking Android biometric hardware readiness…'}
                  </p>
                </div>
              </div>
            </div>

            {currentUser && authToken && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/35 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100 truncate">
                      Active Session: {currentUser.name}
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      {currentUser.role === 'patient' ? 'Patient Portal' : 'Doctor / Staff Portal'} ·{' '}
                      {currentUser.growLifeUserId || currentUser.role}
                    </p>
                  </div>
                  {currentUserEnrolledProfile && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Enrolled
                    </span>
                  )}
                </div>

                {currentUserEnrolledProfile ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={loading || Boolean(biometricBusyId)}
                      onClick={() => void handleBiometricSignIn(currentUserEnrolledProfile)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2.5 text-xs font-semibold text-white min-h-[44px]"
                    >
                      <Fingerprint className="w-4 h-4" />
                      {biometricBusyId === currentUserEnrolledProfile.credentialId
                        ? 'Scanning Fingerprint…'
                        : 'Verify Fingerprint'}
                    </button>
                    <button
                      type="button"
                      disabled={loading || Boolean(biometricBusyId)}
                      onClick={() => void handleRemoveBiometricProfile(currentUserEnrolledProfile)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 min-h-[44px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Disable
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="biometric-enroll-current-user-btn"
                    disabled={loading || Boolean(biometricBusyId)}
                    onClick={() => void handleEnrollCurrentUserBiometric()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-600 px-4 py-3 text-xs font-semibold text-white hover:from-emerald-600 hover:to-teal-500 disabled:opacity-60 min-h-[46px]"
                  >
                    <Fingerprint className="w-4 h-4" />
                    {biometricBusyId === 'enroll'
                      ? 'Confirming Fingerprint…'
                      : `Enable Fingerprint for ${currentUser.name}`}
                  </button>
                )}
              </div>
            )}

            {visibleEnrolledProfiles.length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Saved Biometric Passes on This Device
                </p>
                {visibleEnrolledProfiles.map((item) => (
                  <div
                    key={item.credentialId}
                    className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/80 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.portal === 'staff' ? 'Doctor / Staff' : 'Patient'} ·{' '}
                        {item.growLifeUserId} · {item.maskedPhone}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-testid={`biometric-unlock-btn-${item.credentialId}`}
                        disabled={loading || Boolean(biometricBusyId)}
                        onClick={() => void handleBiometricSignIn(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-semibold text-white min-h-[42px] whitespace-nowrap"
                      >
                        <Fingerprint className="w-4 h-4" />
                        {biometricBusyId === item.credentialId ? 'Scanning…' : 'Sign In'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove fingerprint pass for ${item.name}`}
                        disabled={loading || Boolean(biometricBusyId)}
                        onClick={() => void handleRemoveBiometricProfile(item)}
                        className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300 dark:text-slate-400 dark:hover:text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              !currentUser && (
                <div className="rounded-2xl border border-dashed border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/40 p-4 text-center space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    No fingerprint pass enrolled on this device yet. Sign in once with Mobile OTP
                    or ID QR, then tap <strong className="text-slate-900 dark:text-white">Fingerprint</strong> to link 1-tap login.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('otp');
                      setError(null);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white min-h-[42px]"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Sign In with Mobile OTP
                  </button>
                </div>
              )
            )}

            <div className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Hardware biometric prompts verify device ownership locally before signing a single-use server login challenge.
              </span>
            </div>
          </div>
        ) : authMethod === 'qr' ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <ScanLine className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>PhonePe-Style QR ID Scanner</span>
                </div>
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {lockedPortal === 'staff'
                    ? 'Doctor · Staff'
                    : lockedPortal === 'patient'
                      ? 'Patient Pass'
                      : 'Patient · Doctor · Staff'}
                </span>
              </div>

              {cameraActive ? (
                <div className="space-y-2.5">
                  <div className="relative overflow-hidden rounded-2xl border-2 border-emerald-500 bg-slate-950 aspect-[4/3]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-dashed border-emerald-300/90"
                    />
                  </div>
                  <canvas ref={scanCanvasRef} className="hidden" />
                  <button
                    type="button"
                    onClick={stopQrCamera}
                    className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[40px]"
                  >
                    Stop Camera Scanner
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void startQrCamera()}
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-3 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
                  >
                    <Camera className="w-4 h-4" />
                    Scan with Camera
                  </button>

                  <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-3 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[44px]">
                    <ImageUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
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
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{qrStatusHint}</p>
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
                  className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={loading || !qrInput.trim()}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 py-3 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-50 transition-colors min-h-[46px]"
              >
                {loading ? 'Verifying QR Pass…' : 'Confirm ID QR & Sign In'}
              </button>
            </form>

            <div className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Need your QR card? Sign in once via Mobile OTP and tap <strong className="text-slate-900 dark:text-white">My ID QR</strong> in your top bar to save or display your personal Grow-Life QR pass.
              </span>
            </div>
          </div>
        ) : step === 'phone' ? (
          <div className="mt-5 space-y-4">
            {portalEnrolledProfiles.length > 0 && (
              <div className="rounded-2xl border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50/75 dark:bg-emerald-950/35 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950 dark:text-emerald-100">
                    <Fingerprint className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    Quick Fingerprint Sign In ({portal === 'staff' ? 'Doctor / Staff' : 'Patient'})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('biometric');
                      setError(null);
                    }}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                  >
                    Manage
                  </button>
                </div>
                {portalEnrolledProfiles.map((prof) => (
                  <button
                    key={prof.credentialId}
                    type="button"
                    data-testid={`biometric-quick-signin-${prof.credentialId}`}
                    disabled={loading || Boolean(biometricBusyId)}
                    onClick={() => void handleBiometricSignIn(prof)}
                    className="flex w-full items-center justify-between rounded-xl border border-emerald-200 dark:border-emerald-700/60 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-left hover:border-emerald-500 transition-colors min-h-[46px]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {biometricBusyId === prof.credentialId
                          ? 'Scanning Fingerprint…'
                          : `Touch Fingerprint · ${prof.name}`}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {prof.growLifeUserId} · {prof.maskedPhone}
                      </div>
                    </div>
                    <Fingerprint className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
            {portal === 'patient' ? (
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setRoleOverride('patient');
                  setPhone('+919876543210');
                  void requestOtp('+919876543210', 'patient');
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3.5 text-left hover:border-emerald-500 hover:bg-emerald-50/60 dark:hover:bg-slate-800 transition-colors"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Demo Patient · Aarav Sharma
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Active ₹49/mo Care Pass · ₹150 Wallet · +919876543210
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              </button>
            ) : portal === 'ambulance' ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setRoleOverride('staff');
                    setDiscipline('ambulance');
                    setPhone('+919845111108');
                    void requestOtp('+919845111108', 'staff');
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-3.5 text-left hover:border-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Demo Ambulance Owner · Vikram Rathore
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      GRW-AM-2017 · KA03-AMB-4410 · Verified ALS ICU · +919845111108
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setRoleOverride('staff');
                    setDiscipline('ambulance');
                    setPhone('+919845111109');
                    void requestOtp('+919845111109', 'staff');
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-left hover:border-amber-500 transition-colors"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Applicant Ambulance · Rajesh Shetty (Docs Pending)
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      GRW-AM-2019 · KA05-AMB-9920 · Upload &amp; Verify Docs · +919845111109
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setRoleOverride('staff');
                    setPhone('+919820111223');
                    void requestOtp('+919820111223', 'staff');
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3.5 text-left hover:border-emerald-500 hover:bg-emerald-50/60 dark:hover:bg-slate-800 transition-colors"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Demo Doctor · Dr. Meera Nair, MD
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      KMC-84920 · ₹200 Staff Wallet · GPS & Dispatch
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setRoleOverride('admin');
                    setPhone('+919900000001');
                    void requestOtp('+919900000001', 'admin');
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-sky-50/60 dark:bg-sky-950/35 px-4 py-3 text-left hover:border-sky-500/60 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Demo Admin · Verification Officer
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      GRW-AD-9001 · Governance & Daily Settlements · +919900000001
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                </button>
              </div>
            )}

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const backendRole = resolvePortalBackendRole(portal);
                  setRoleOverride(backendRole);
                  void requestOtp(phone, backendRole);
                }}
                className="space-y-3"
              >
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {portal === 'ambulance'
                      ? 'Ambulance Owner / Partner Mobile Number'
                      : portal === 'staff'
                        ? 'Doctor / Clinician Mobile Number'
                        : 'Patient Mobile Number'}
                  </span>
                  <div className="mt-1 flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 focus-within:border-emerald-600">
                    <Phone className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={
                        portal === 'ambulance'
                          ? '+919845111108'
                          : portal === 'staff'
                            ? '+919820111223'
                            : '+919876543210'
                      }
                      className="w-full bg-transparent py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none"
                      required
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {portal === 'ambulance'
                      ? 'Owner or Ambulance Fleet Name'
                      : portal === 'staff'
                        ? 'Clinician Full Name'
                        : 'Patient Full Name'}
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      portal === 'ambulance'
                        ? 'e.g., Vikram Rathore · Rapid ALS Ambulance'
                        : portal === 'staff'
                          ? 'e.g., Dr. Priya Nair, MD'
                          : 'e.g., Riya Verma'
                    }
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                  />
                </label>

                {portal === 'patient' ? (
                  <label className="block">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Home Visit Address (for new sign-ups)
                    </span>
                    <div className="mt-1 flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 focus-within:border-emerald-600">
                      <MapPin className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Indiranagar, Bengaluru"
                        className="w-full bg-transparent py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>
                  </label>
                ) : portal === 'ambulance' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Ambulance Tier &amp; Equipment
                        </span>
                        <select
                          value={ambulanceTier}
                          onChange={(e) => {
                            setAmbulanceTier(e.target.value);
                            setQualificationDegree(e.target.value);
                          }}
                          className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="ALS ICU + Ventilator & Oxygen Ambulance">
                            ALS ICU + Ventilator &amp; Oxygen
                          </option>
                          <option value="BLS Oxygen & Stretcher Ambulance">
                            BLS Oxygen &amp; Stretcher
                          </option>
                          <option value="Patient Stretcher & Wheelchair Transport Van">
                            Patient Transport &amp; Wheelchair Van
                          </option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Vehicle Reg. / RTO Permit No.
                        </span>
                        <input
                          type="text"
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                          placeholder="e.g., KA-03-AMB-4410"
                          className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="rounded-xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/25 px-3 py-2 text-[11px] text-rose-900 dark:text-rose-200">
                      After sign-in, open <strong>Credentials &amp; Docs</strong> to upload Ambulance RC Permit, Motor Insurance &amp; Fitness, Commercial Driver/EMT License, and Oxygen Checklist.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Discipline Category</span>
                        <select
                          value={discipline}
                          onChange={(e) => setDiscipline(e.target.value as ClinicianDiscipline)}
                          className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                        >
                          {DISCIPLINE_OPTIONS.map((opt) => (
                            <option key={opt.discipline} value={opt.discipline}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Council Reg. No.</span>
                        <input
                          type="text"
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          placeholder="e.g., KMC-84920"
                          className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                        />
                      </label>
                    </div>
                    {(DISCIPLINE_OPTIONS.find((o) => o.discipline === discipline)?.isDoctor ?? false) && (
                      <div className="block">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Doctor Degree Level (Eligible for Video Consult)
                        </span>
                        <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 p-1">
                          <button
                            type="button"
                            onClick={() => setQualificationLevel('graduate')}
                            className={`rounded-lg py-2 text-[11px] font-semibold transition-colors ${
                              qualificationLevel === 'graduate'
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                            }`}
                          >
                            Graduation (MBBS/BAMS/BDS)
                          </button>
                          <button
                            type="button"
                            onClick={() => setQualificationLevel('postgraduate')}
                            className={`rounded-lg py-2 text-[11px] font-semibold transition-colors ${
                              qualificationLevel === 'postgraduate'
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                            }`}
                          >
                            Post-Grad (MD/MS/DNB)
                          </button>
                        </div>
                      </div>
                    )}
                    <label className="block">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Exact Degree &amp; Specialization
                      </span>
                      <input
                        type="text"
                        value={qualificationDegree}
                        onChange={(e) => setQualificationDegree(e.target.value)}
                        placeholder="e.g., MBBS or MD Internal Medicine or BAMS Kayachikitsa"
                        className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                      />
                    </label>
                  </div>
                )}

                <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policyAck}
                    onChange={(e) => setPolicyAck(e.target.checked)}
                    required
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    I accept the{' '}
                    {onOpenPolicies ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPolicies();
                        }}
                        className="font-semibold text-emerald-700 dark:text-emerald-400 underline"
                      >
                        Patient / Doctor / Staff Anti-Negligence Policy
                      </button>
                    ) : (
                      'Patient / Doctor / Staff Anti-Negligence Policy'
                    )}{' '}
                    &amp; live real-time DP identity rules.
                  </span>
                </label>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {portal === 'ambulance'
                    ? 'New ambulance owners start with ₹100 wallet credit & 0% booking commission. ₹5 platform fee applies from ambulance wallet and ₹5 from patient wallet (₹10 total) per completed trip.'
                    : portal === 'staff'
                      ? 'New providers start with ₹100 wallet credit. ₹49/mo recharge keeps dispatch & GPS active; ₹5 platform fee applies from provider wallet and ₹5 from patient wallet (₹10 total) per completed service.'
                      : 'New patients start with ₹50 wallet credit. ₹49/mo recharge unlocks app booking & tracking; ₹5 platform fee applies from patient wallet and ₹5 from provider/ambulance wallet (₹10 total) per completed service.'}
                </div>

                <button
                  type="submit"
                  disabled={loading || !policyAck}
                  className={`w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60 transition-colors min-h-[46px] ${
                    portal === 'ambulance'
                      ? 'bg-gradient-to-r from-rose-600 via-red-600 to-orange-500 hover:from-rose-500 hover:to-orange-400'
                      : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-500 hover:to-sky-500'
                  }`}
                >
                  {loading
                    ? 'Sending Code…'
                    : portal === 'ambulance'
                      ? 'Send Ambulance Owner OTP'
                      : portal === 'staff'
                        ? 'Send Doctor / Staff OTP'
                        : 'Send Patient OTP'}
                </button>
              </form>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setRoleOverride('admin');
                  setPhone('+919900000001');
                  void requestOtp('+919900000001', 'admin');
                }}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Verification Officer (Admin) Sign In · Dr. Vikram Kulkarni
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={verifyOtp} className="mt-5 space-y-4">
            {sandboxOtp ? (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/50 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
                Sandbox Test Mode: Your verification code is <span className="font-mono font-bold">{sandboxOtp}</span> (auto-filled for quick sign-in).
              </div>
            ) : (
              <div className="rounded-2xl border border-sky-200 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 p-3.5 text-xs text-sky-900 dark:text-sky-200">
                Live SMS dispatched via{' '}
                <strong className="uppercase">{otpDeliveryMode === 'msg91' ? 'MSG91' : 'Twilio'}</strong>{' '}
                to <span className="font-mono font-semibold">{maskedPhone}</span>. Enter the 6-digit code from your phone messages.
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="otp-auth-code-input" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  6-Digit OTP
                </label>
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={() =>
                    void requestOtp(phone, roleOverride || resolvePortalBackendRole(portal))
                  }
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend SMS OTP'}
                </button>
              </div>
              <div className="flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 focus-within:border-emerald-600">
                <KeyRound className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                <input
                  id="otp-auth-code-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full bg-transparent py-2.5 text-base font-mono tracking-[0.25em] text-slate-900 dark:text-white focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setError(null);
                }}
                className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-2.5 text-sm font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 transition-colors min-h-[44px]"
              >
                {loading ? 'Signing in…' : 'Verify & Enter'}
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Private OTP session · Separate Patient & Doctor Roles</span>
            </div>
          </form>
        )}
      </SharedCardExpandMotion>
    </div>
  );
};
