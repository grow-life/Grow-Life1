import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Mail,
  Phone,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { MotionSection } from './MotionCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { UserProfile } from '../types/grow-life.ts';

export type PolicySectionView = 'charter' | 'privacy' | 'deletion' | 'grievance';

interface LegalPoliciesSectionProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  initialSection?: PolicySectionView;
  onAccepted: (user: UserProfile) => void;
  onHealthDataWiped?: (user: UserProfile, referenceId: string) => void;
  onAccountDeleted?: (referenceId: string) => void;
  onRequireAuth: (portal?: 'patient' | 'staff') => void;
}

type PolicyRoleTab = 'patient' | 'doctor' | 'staff';

const POLICY_CONTENT: Record<
  PolicyRoleTab,
  {
    title: string;
    subtitle: string;
    clauses: { heading: string; body: string }[];
  }
> = {
  patient: {
    title: 'Patient Terms, Informed Consent & Zero-Negligence Charter',
    subtitle:
      'Mandatory rules protecting patients and home-visiting clinicians from medical omission or legal disputes.',
    clauses: [
      {
        heading: '01. Emergency Exclusion (Call 108 / 112 Immediately)',
        body: 'Grow-Life doorstep visits and HD video consultations are strictly for stable, non-ICU outpatient care. Sudden chest pain, stroke signs, severe trauma, active bleeding, or unconsciousness require immediate hospital ER admission.',
      },
      {
        heading: '02. Truthful Medical & Allergy Disclosure',
        body: 'Patients must accurately declare allergies, pregnancy, pacemakers, blood thinners, chronic illnesses, and ongoing prescriptions before any injection, IV line, phlebotomy, physiotherapy, or Panchakarma therapy.',
      },
      {
        heading: '03. Transparent Facility Billing & Wallet Safety Code',
        body: 'All base service fees, optional facility add-ons, and the flat ₹5 platform fee from each side (₹5 from the patient wallet + ₹5 from the provider or ambulance wallet = ₹10 total per completed service) are displayed upfront. High-value wallet authorizations are protected by your 4-digit Verification Safety Lock Code.',
      },
      {
        heading: '04. Safe Doorstep Conduct & Live Identity Check',
        body: 'Verify the visiting clinician’s real-time DP photo and Council Registration ID inside the app before entry. Verbal abuse or harassment toward staff triggers immediate cancellation and legal reporting.',
      },
    ],
  },
  doctor: {
    title: 'Doctor Terms & Strict Anti-Negligence Protocol (Allopathic & Ayurveda)',
    subtitle:
      'Clear statutory boundary separating NMC Allopathic doctors and NCISM Ayurveda doctors to prevent malpractice.',
    clauses: [
      {
        heading: '01. Zero Cross-Pathy Prescribing (Allopathic vs Ayurveda Separation)',
        body: 'Allopathic physicians (MBBS / MD / DNB under NMC) may prescribe solely within modern evidence-based medicine. Ayurveda doctors (BAMS / MD Ayurveda under NCISM) may prescribe solely within AYUSH/Ayurvedic scope. Cross-system prescribing is strictly forbidden.',
      },
      {
        heading: '02. Mandatory Live Real-Time DP & Council Verification',
        body: 'Every doctor must maintain an active State Medical Council / NMC or NCISM registration, professional indemnity declaration, and a live real-time DP matching government photo ID.',
      },
      {
        heading: '03. Red-Flag Triage & Mandatory Hospital Escalation',
        body: 'If examination shows SpO2 < 92%, systolic BP > 180/110, acute chest pain, or sepsis red flags, the doctor must halt home treatment immediately, document an AES-256 referral note, and arrange emergency transfer.',
      },
      {
        heading: '04. Schedule X Ban & 2-Hour AES-256 Record Sealing',
        body: 'Schedule X narcotics and restricted psychotropics cannot be prescribed via video call. Clinical notes, vitals, and Rx must be AES-256 sealed in the Health Vault within 2 hours of completing any visit.',
      },
    ],
  },
  staff: {
    title: 'Care Staff Terms (Nurses, Physiotherapists, Panchakarma & Lab Phlebotomy)',
    subtitle:
      'Operational SOPs for allied health staff ensuring sterile safety, cold-chain integrity, and zero scope overreach.',
    clauses: [
      {
        heading: '01. Strict Physician-Order Adherence (No Independent Rx)',
        body: 'Nurses, Physiotherapists, Panchakarma Therapists, and Lab Phlebotomists may execute procedures strictly within their verified degree scope and supervising physician’s order—never issue independent Schedule-H drug prescriptions.',
      },
      {
        heading: '02. Single-Use Sterile Kits & Biomedical Waste Rules',
        body: 'All lancets, syringes, and IV cannulas must be unsealed in the patient’s presence and disposed of inside compliant puncture-proof yellow/red biomedical waste containers.',
      },
      {
        heading: '03. Cold-Chain (2–8 °C) & Equipment Safety Calibration',
        body: 'Phlebotomists must log barcoded tubes in 2–8 °C insulated carriers. Physiotherapists and Panchakarma therapists must test TENS/ultrasound intensity and warm taila/steam temperatures before skin contact.',
      },
      {
        heading: '04. Police Clearance (PCC) & Real-Time GPS Accountability',
        body: 'Every field care member holds a verified Police Clearance Certificate, authentic real-time DP portrait, and live GPS location sharing throughout active visits.',
      },
    ],
  },
};

const PRIVACY_SECTIONS = [
  {
    heading: '01. Data Categories Collected & Clinical Purpose',
    body: 'Grow-Life collects only data needed to operate doorstep clinical visits and telehealth: mobile number (OTP login), user profile & real-time verification DP, family care profiles, AES-256-GCM encrypted prescriptions/vitals/medication schedules, doorstep visit GPS during active dispatch, and payment order/wallet ledger records.',
  },
  {
    heading: '02. Health Data Non-Commercialization Guarantee',
    body: 'We NEVER sell personal or health data and NEVER share Health Vault records, lab findings, prescriptions, or medication adherence logs with ad networks, data brokers, or unrelated third parties.',
  },
  {
    heading: '03. Encryption, Biometric / Safety Lock & Audit Trails',
    body: 'Clinical records are encrypted at rest with AES-256-GCM. Dual-copy visit consent QRs and payment orders are HMAC-SHA256 signed. Wallet debits require your 4-digit Verification Safety Lock Code, and every Vault decryption is logged in your Access History.',
  },
  {
    heading: '04. Device Permissions (Location, Camera, Push Alerts)',
    body: 'Foreground Location is used solely for address matching and live clinician arrival ETA. Camera access is optional for clinician identity DPs, treatment consent photos, and medicine packaging snaps. Notifications alert you for dose reminders, chats, and clinician arrival.',
  },
  {
    heading: '05. Retention, Portability & DPDP Act 2023 Erasure Rights',
    body: 'You can export a portable JSON archive of your account and clinical logs at any time, wipe Health Vault & Medication records while keeping your wallet, or permanently delete your entire account. Financial/GST escrow IDs required by law are retained with personal identifiers stripped.',
  },
];

const GRIEVANCE_OFFICER = {
  legalEntity: 'Grow-Life Health Services Pvt Ltd',
  name: 'Meenakshi Sundaram',
  designation: 'Grievance & Data Protection Officer (DPO)',
  email: 'grievance@growlifecare.in',
  privacyEmail: 'privacy@growlifecare.in',
  phone: '+91-80-4568-9900',
  officeHours: 'Monday – Saturday, 09:00 – 19:00 IST',
  address:
    'Grow-Life Health Services Pvt Ltd, 3rd Floor, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038, India',
  ackSla: 'Within 24 hours',
  resolutionSla: 'Within 15 days (per DPDP Act 2023 & IT Rules)',
};

export const LegalPoliciesSection: React.FC<LegalPoliciesSectionProps> = ({
  currentUser,
  authToken,
  initialSection = 'privacy',
  onAccepted,
  onHealthDataWiped,
  onAccountDeleted,
  onRequireAuth,
}) => {
  const { t } = useLanguage();
  const [section, setSection] = useState<PolicySectionView>(initialSection);
  const defaultTab: PolicyRoleTab =
    currentUser?.role === 'staff' ? 'doctor' : 'patient';
  const [roleTab, setRoleTab] = useState<PolicyRoleTab>(defaultTab);
  const [acknowledged, setAcknowledged] = useState(
    Boolean(currentUser?.policyConsent?.zeroNegligenceAck),
  );
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Data deletion & export state
  const [deleteScope, setDeleteScope] = useState<'health_data_only' | 'full_account'>('health_data_only');
  const [confirmText, setConfirmText] = useState('');
  const [safetyPin, setSafetyPin] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletionResult, setDeletionResult] = useState<{
    referenceId: string;
    scope: string;
    note: string;
  } | null>(null);
  const [deletionError, setDeletionError] = useState<string | null>(null);

  // Public web deletion request state (for uninstalled APK / signed-out users)
  const [webContact, setWebContact] = useState('');
  const [webScope, setWebScope] = useState<'full_account' | 'health_data_only'>('full_account');
  const [webReason, setWebReason] = useState('');
  const [webBusy, setWebBusy] = useState(false);
  const [webRefId, setWebRefId] = useState<string | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const activePolicy = POLICY_CONTENT[roleTab];
  const isAlreadyAccepted = Boolean(currentUser?.policyConsent?.zeroNegligenceAck);

  const handleAcceptPolicy = async () => {
    if (!currentUser || !authToken) {
      onRequireAuth(roleTab === 'patient' ? 'patient' : 'staff');
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/policies/accept', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ zeroNegligenceAck: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not record policy acceptance.');
      }
      onAccepted(data.user);
      setStatusMsg(
        `Signed & archived in compliance log (v${data.policyConsent.version}) on ${new Date(
          data.policyConsent.acceptedAt,
        ).toLocaleString('en-IN')}.`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to save consent.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    if (!authToken) {
      onRequireAuth('patient');
      return;
    }
    setExporting(true);
    setDeletionError(null);
    try {
      const res = await fetch('/api/account/export', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not export account data.');
      }
      if (typeof window !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `growlife-data-export-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
      setStatusMsg('Portable personal & health archive exported.');
    } catch (err) {
      setDeletionError(err instanceof Error ? err.message : 'Failed to export data.');
    } finally {
      setExporting(false);
    }
  };

  const handleExecuteDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken) {
      onRequireAuth('patient');
      return;
    }
    setDeleting(true);
    setDeletionError(null);
    setDeletionResult(null);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          scope: deleteScope,
          confirmText: confirmText.trim(),
          safetyPin: safetyPin.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete deletion request.');
      }
      setConfirmText('');
      setSafetyPin('');
      setDeletionResult({
        referenceId: data.deletionReferenceId,
        scope: data.scope,
        note: data.retainedFinancialNote,
      });
      if (data.scope === 'health_data_only' && data.user) {
        onHealthDataWiped?.(data.user, data.deletionReferenceId);
      } else if (data.scope === 'full_account') {
        onAccountDeleted?.(data.deletionReferenceId);
      }
    } catch (err) {
      setDeletionError(err instanceof Error ? err.message : 'Data deletion failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handlePublicDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebBusy(true);
    setDeletionError(null);
    setWebRefId(null);
    try {
      const res = await fetch('/api/privacy/deletion-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactIdentifier: webContact.trim(),
          scope: webScope,
          reason: webReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to submit deletion request.');
      }
      setWebRefId(data.referenceId);
      setWebContact('');
      setWebReason('');
    } catch (err) {
      setDeletionError(err instanceof Error ? err.message : 'Failed to submit deletion request.');
    } finally {
      setWebBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Navigation Switcher */}
      <MotionSection
        delayIndex={0}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-br from-white via-emerald-50/40 to-sky-50/45 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {t.policies.kicker}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.policies.title}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.policies.subtitle}
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 px-4 py-3 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-300">
              <Scale className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Policy Version 2026.1 · Effective Dec 2026
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              AES-256-GCM Health Vault · Zero Ad Sharing · 24h Grievance Ack
            </p>
          </div>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Legal and privacy sections"
          className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#F9FBFA] dark:bg-slate-800 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'privacy'}
            onClick={() => setSection('privacy')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] ${
              section === 'privacy'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <Lock className="w-4 h-4" />
            {t.policies.privacyTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'deletion'}
            onClick={() => setSection('deletion')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] ${
              section === 'deletion'
                ? 'bg-gradient-to-r from-rose-600 to-amber-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            {t.policies.deletionTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'grievance'}
            onClick={() => setSection('grievance')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] ${
              section === 'grievance'
                ? 'bg-gradient-to-r from-emerald-600 to-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <Building2 className="w-4 h-4" />
            {t.policies.grievanceTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'charter'}
            onClick={() => setSection('charter')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] ${
              section === 'charter'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            {t.policies.charterTab}
          </button>
        </div>
      </MotionSection>

      {/* SECTION 1: PRIVACY POLICY */}
      {section === 'privacy' && (
        <MotionSection
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.policies.privacyHeading}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Data Fiduciary: {GRIEVANCE_OFFICER.legalEntity} · Privacy Contact:{' '}
                <a
                  href={`mailto:${GRIEVANCE_OFFICER.privacyEmail}`}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {GRIEVANCE_OFFICER.privacyEmail}
                </a>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSection('deletion')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/60 min-h-[40px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.policies.deleteMyAccount}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PRIVACY_SECTIONS.map((item) => (
              <article
                key={item.heading}
                className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-4 space-y-1.5"
              >
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{item.heading}</h4>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.body}</p>
              </article>
            ))}
          </div>
        </MotionSection>
      )}

      {/* SECTION 2: DATA DELETION & PORTABLE EXPORT */}
      {section === 'deletion' && (
        <MotionSection
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.policies.deletionHeading}
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
                Exercise your DPDP Act 2023 &amp; Google Play Health right to export or erase your medical records, medication logs, family profiles, and account PII.
              </p>
            </div>
            {currentUser && authToken && (
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExportData()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[42px]"
              >
                <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                {exporting ? 'Preparing Archive…' : 'Export My Data (JSON)'}
              </button>
            )}
          </div>

          {deletionError && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {deletionError}
            </div>
          )}

          {deletionResult && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3.5 text-xs text-emerald-950 dark:text-emerald-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Deletion Confirmed · Reference {deletionResult.referenceId}
              </p>
              <p>{deletionResult.note}</p>
            </div>
          )}

          {currentUser && authToken ? (
            <form onSubmit={(e) => void handleExecuteDeletion(e)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label
                  className={`cursor-pointer rounded-2xl border p-4 space-y-1 transition-colors ${
                    deleteScope === 'health_data_only'
                      ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/35'
                      : 'border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="deleteScope"
                      checked={deleteScope === 'health_data_only'}
                      onChange={() => setDeleteScope('health_data_only')}
                    />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      Wipe Health &amp; Medication Data Only
                    </span>
                  </div>
                  <p className="pl-6 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Erases AES-256 Health Vault records, medication schedules/logs, family profiles, and push tokens while keeping your sign-in and wallet active.
                  </p>
                </label>

                <label
                  className={`cursor-pointer rounded-2xl border p-4 space-y-1 transition-colors ${
                    deleteScope === 'full_account'
                      ? 'border-rose-600 bg-rose-50/75 dark:bg-rose-950/35'
                      : 'border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="deleteScope"
                      checked={deleteScope === 'full_account'}
                      onChange={() => setDeleteScope('full_account')}
                    />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      Delete Full Account &amp; All Personal Data
                    </span>
                  </div>
                  <p className="pl-6 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Permanently deletes your profile, Health Vault records, medication logs, and notifications, and anonymizes statutory tax/ledger references.
                  </p>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Type DELETE to confirm permanent erasure
                  </span>
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="DELETE"
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                    required
                  />
                </label>

                {currentUser.walletLocked && (
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      4-Digit Verification Safety Lock Code (Wallet Locked)
                    </span>
                    <input
                      type="password"
                      maxLength={8}
                      value={safetyPin}
                      onChange={(e) => setSafetyPin(e.target.value)}
                      placeholder="Enter 4-digit PIN"
                      className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
                      required
                    />
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={deleting || confirmText.trim().toUpperCase() !== 'DELETE'}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50 min-h-[44px]"
              >
                <Trash2 className="w-4 h-4" />
                {deleting
                  ? 'Erasing Selected Data…'
                  : deleteScope === 'full_account'
                    ? 'Permanently Delete Account & Data'
                    : 'Erase Health Vault & Medication Data'}
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <p className="font-bold text-slate-900 dark:text-white">
                  Uninstalled the APK or Signed Out? Request Deletion Here
                </p>
                <p>
                  Sign in for immediate one-tap deletion, or submit your registered mobile/email below to log a tracked deletion request processed within 72 hours.
                </p>
                <button
                  type="button"
                  onClick={() => onRequireAuth('patient')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 min-h-[40px]"
                >
                  Sign In for Instant Deletion
                </button>
              </div>

              <form onSubmit={(e) => void handlePublicDeletionRequest(e)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Registered Mobile Number or Email
                    </span>
                    <input
                      type="text"
                      value={webContact}
                      onChange={(e) => setWebContact(e.target.value)}
                      placeholder="+919876543210 or name@example.com"
                      className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                      required
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Deletion Scope
                    </span>
                    <select
                      value={webScope}
                      onChange={(e) =>
                        setWebScope(e.target.value as 'full_account' | 'health_data_only')
                      }
                      className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="full_account">Full Account &amp; Personal Data Deletion</option>
                      <option value="health_data_only">Health Vault &amp; Medication Data Only</option>
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Reason / Verification Notes (Optional)
                  </span>
                  <input
                    type="text"
                    value={webReason}
                    onChange={(e) => setWebReason(e.target.value)}
                    placeholder="e.g., No longer using doorstep healthcare service"
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </label>

                <button
                  type="submit"
                  disabled={webBusy}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50 min-h-[44px]"
                >
                  <Trash2 className="w-4 h-4" />
                  {webBusy ? 'Submitting Request…' : 'Submit Data Deletion Request'}
                </button>

                {webRefId && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Deletion request logged ({webRefId}). Processed within 72 hours; inquiries may reference {GRIEVANCE_OFFICER.email}.
                  </p>
                )}
              </form>
            </div>
          )}
        </MotionSection>
      )}

      {/* SECTION 3: GRIEVANCE OFFICER CONTACT DETAILS */}
      {section === 'grievance' && (
        <MotionSection
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5"
        >
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Designated Grievance &amp; Data Protection Officer
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Published pursuant to the Digital Personal Data Protection Act, 2023, Information Technology Rules, and Google Play Health App requirements.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-5 space-y-3">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {GRIEVANCE_OFFICER.designation}
                </p>
                <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                  {GRIEVANCE_OFFICER.name}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {GRIEVANCE_OFFICER.legalEntity}
                </p>
              </div>

              <div className="space-y-2 text-xs text-slate-700 dark:text-slate-200 pt-2 border-t border-[#DCE5DF] dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <a
                    href={`mailto:${GRIEVANCE_OFFICER.email}`}
                    className="font-semibold hover:underline"
                  >
                    {GRIEVANCE_OFFICER.email}
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <a
                    href={`tel:${GRIEVANCE_OFFICER.phone.replace(/[^+\d]/g, '')}`}
                    className="font-mono font-semibold hover:underline"
                  >
                    {GRIEVANCE_OFFICER.phone}
                  </a>
                  <span className="text-slate-500 dark:text-slate-400">
                    ({GRIEVANCE_OFFICER.officeHours})
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-5 space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">Registered Grievance Office</p>
                  <p className="mt-1 leading-relaxed">{GRIEVANCE_OFFICER.address}</p>
                </div>
              </div>
              <div className="border-t border-[#DCE5DF] dark:border-slate-800 pt-3 space-y-1">
                <p>
                  <strong className="text-slate-900 dark:text-white">Acknowledgement SLA:</strong>{' '}
                  {GRIEVANCE_OFFICER.ackSla}
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-white">Resolution Timeline:</strong>{' '}
                  {GRIEVANCE_OFFICER.resolutionSla}
                </p>
              </div>
            </div>
          </div>
        </MotionSection>
      )}

      {/* SECTION 4: ZERO-NEGLIGENCE CHARTER */}
      {section === 'charter' && (
        <MotionSection
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5"
        >
          {/* Emergency Disclaimer Banner */}
          <div className="rounded-2xl border border-amber-300 dark:border-amber-800/80 bg-amber-50/75 dark:bg-amber-950/40 px-4 py-3 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Mandatory Emergency Boundary:</strong> Grow-Life never replaces emergency hospital ICUs. For chest pain, sudden paralysis, severe breathing distress, or major trauma, call <strong>108 / 112</strong> immediately instead of booking a home visit.
            </p>
          </div>

          {/* Segmented Role Policy Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#F9FBFA] dark:bg-slate-800 p-1.5">
            <button
              type="button"
              onClick={() => setRoleTab('patient')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] ${
                roleTab === 'patient'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              Patient Terms &amp; Consent
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('doctor')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] ${
                roleTab === 'doctor'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Stethoscope className="w-4 h-4" />
              Doctor Policy (Allopathic &amp; Ayurveda)
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('staff')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[42px] ${
                roleTab === 'staff'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
              Staff SOP (Nurse, Physio, Panchakarma, Lab)
            </button>
          </div>

          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activePolicy.title}</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{activePolicy.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {activePolicy.clauses.map((clause) => (
              <article
                key={clause.heading}
                className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 p-4 space-y-1.5"
              >
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{clause.heading}</h4>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{clause.body}</p>
              </article>
            ))}
          </div>

          {/* Consent Signature Bar */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer max-w-xl">
              <input
                type="checkbox"
                checked={acknowledged || isAlreadyAccepted}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-700"
              />
              <span>
                I confirm that I have read the Patient, Doctor, and Care Staff zero-negligence policy and agree to strict role boundaries, live photo identity verification, and emergency 108 escalation rules.
              </span>
            </label>

            <div className="shrink-0">
              {isAlreadyAccepted ? (
                <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Signed ({currentUser?.policyConsent?.version})
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving || (!acknowledged && Boolean(currentUser))}
                  onClick={() => void handleAcceptPolicy()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-50 min-h-[44px]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {currentUser
                    ? saving
                      ? 'Recording Consent…'
                      : 'Sign & Accept Charter'
                    : 'Sign In to Accept Charter'}
                </button>
              )}
            </div>
          </div>

          {statusMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{statusMsg}</p>
          )}
        </MotionSection>
      )}
    </div>
  );
};
