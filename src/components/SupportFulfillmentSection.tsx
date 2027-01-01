import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Headphones,
  Languages,
  Lock,
  PhoneCall,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { MotionArticle, MotionCard, MotionSection } from './MotionCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  CANCELLATION_FEE_PERCENT,
  countPriorPatientCasualCancellations,
  FREE_CANCELLATION_ALLOWANCE,
  getCancellationOutcomePreview,
  PATIENT_CANCELLATION_REASON_OPTIONS,
} from '../utils/cancellationReasons.ts';
import type {
  CancellationDetails,
  ConsentKey,
  ConsentPreferences,
  StaffMember,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  UserProfile,
  VisitRecord,
} from '../types/grow-life.ts';

export interface HumanSupportAgent {
  name: string;
  role: string;
  languages: string[];
  phone: string;
  shift: string;
}

interface SupportFulfillmentSectionProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  visits: VisitRecord[];
  staffList: StaffMember[];
  supportTickets: SupportTicket[];
  humanAgents: HumanSupportAgent[];
  supportedLanguages: string[];
  onRefreshAll: () => Promise<void>;
  onReportDelay: (visitId: string, delayMinutes: number, delayReason: string) => Promise<void>;
  onAssignBackup: (visitId: string, backupStaffId?: string) => Promise<void>;
  onCancelVisit: (
    visitId: string,
    reasonCode: CancellationDetails['reasonCode'],
    reasonLabel?: string,
  ) => Promise<void>;
  onCreateSupportTicket: (payload: {
    category: SupportTicketCategory;
    visitId?: string;
    subject: string;
    message: string;
    callbackRequested: boolean;
  }) => Promise<void>;
  onReplySupportTicket: (ticketId: string, text: string) => Promise<void>;
  onUpdateTicketStatus: (ticketId: string, status: SupportTicketStatus) => Promise<void>;
  onUpdateConsents: (prefs: Partial<Record<ConsentKey, boolean>>) => Promise<void>;
  onVerifyConductLanguage: (payload: {
    preferredLanguage?: string;
    conductPledgeAck?: boolean;
    sampleText?: string;
  }) => Promise<{ passed: boolean; error?: string; flaggedTerm?: string }>;
  onTrackVisit?: (staffId: string) => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
}

type SupportSubTab = 'human-desk' | 'fulfillment-refunds' | 'consents' | 'conduct-language';

const CANCELLATION_REASONS = PATIENT_CANCELLATION_REASON_OPTIONS;

const CONSENT_ITEMS: Array<{
  key: ConsentKey;
  title: string;
  regulation: string;
  description: string;
}> = [
  {
    key: 'clinicalTreatmentConsent',
    title: 'Doorstep Clinical Examination & Procedure Consent',
    regulation: 'NMC / NCISM Clinical Charter',
    description:
      'Authorizes verified doctors, nurses, physiotherapists, phlebotomists, and Panchakarma therapists to examine and administer care at your home.',
  },
  {
    key: 'telehealthConsent',
    title: 'Doctor-Only Video Consultation Consent',
    regulation: 'Telemedicine Practice Guidelines',
    description:
      'Allows registered medical doctors (Graduation & Post-Graduation) to conduct per-minute video consults and issue digital prescriptions.',
  },
  {
    key: 'healthVaultEncryptionConsent',
    title: 'AES-256-GCM Encrypted Medical Vault Storage',
    regulation: 'DPDP Act & HIPAA Vault Gate',
    description:
      'Encrypts diagnostic notes, vitals, and lab reports at rest and restricts decryption strictly to you and your assigned clinician.',
  },
  {
    key: 'gpsTrackingConsent',
    title: 'Live Doorstep GPS Arrival & Backup Dispatch Sharing',
    regulation: 'Real-Time Safety Telemetry',
    description:
      'Shares your booking pin with your assigned specialist and instant backup professional if a delay alert occurs.',
  },
  {
    key: 'smsDelayAlertsConsent',
    title: 'Delay Alerts, Auto-Refund & Human Support Notifications',
    regulation: 'Fulfillment SLA Protection',
    description:
      'Sends real-time alerts if a clinician is delayed, when a backup professional is dispatched, and instant UTR refund confirmations.',
  },
];

const FULFILLMENT_BADGE_META: Record<
  string,
  { label: string; className: string }
> = {
  on_time: {
    label: 'On Schedule',
    className: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300',
  },
  delayed: {
    label: 'Delay Alert Active',
    className: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300',
  },
  backup_assigned: {
    label: 'Backup Dispatched',
    className: 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-300',
  },
  delivered: {
    label: 'Service Delivered',
    className: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300',
  },
  failed_provider_no_show: {
    label: 'Provider Failed · Auto-Refunded',
    className: 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300',
  },
  cancelled_justified: {
    label: 'Cancelled (Justified)',
    className: 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
  },
  cancelled_unjustified: {
    label: 'Cancelled (Unjustified Penalty)',
    className: 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/60 text-red-900 dark:text-red-300',
  },
};

export const SupportFulfillmentSection: React.FC<SupportFulfillmentSectionProps> = ({
  currentUser,
  authToken,
  visits,
  staffList,
  supportTickets,
  humanAgents,
  supportedLanguages,
  onRefreshAll,
  onReportDelay,
  onAssignBackup,
  onCancelVisit,
  onCreateSupportTicket,
  onReplySupportTicket,
  onUpdateTicketStatus,
  onUpdateConsents,
  onVerifyConductLanguage,
  onTrackVisit,
  onOpenAuth,
}) => {
  const { t } = useLanguage();
  const [subTab, setSubTab] = useState<SupportSubTab>('human-desk');

  // Human Support Desk State
  const [ticketCategory, setTicketCategory] = useState<SupportTicketCategory>('delay_alert');
  const [ticketVisitId, setTicketVisitId] = useState<string>('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [callbackRequested, setCallbackRequested] = useState(true);
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string>('');
  const [replyDraft, setReplyDraft] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [sendingReply, setSendingReply] = useState(false);

  // Fulfillment / Delay / Backup / Cancel state
  const [delayPanelVisitId, setDelayPanelVisitId] = useState<string | null>(null);
  const [delayMinutes, setDelayMinutes] = useState<number>(25);
  const [delayReason, setDelayReason] = useState(
    'Traffic bottleneck near clinic hub — requesting backup dispatch option.',
  );
  const [backupPanelVisitId, setBackupPanelVisitId] = useState<string | null>(null);
  const [selectedBackupStaffId, setSelectedBackupStaffId] = useState<string>('');
  const [cancelPanelVisitId, setCancelPanelVisitId] = useState<string | null>(null);
  const [cancelReasonCode, setCancelReasonCode] =
    useState<CancellationDetails['reasonCode']>('rescheduled_early');
  const [cancelCustomNote, setCancelCustomNote] = useState('');
  const [actionBusyVisitId, setActionBusyVisitId] = useState<string | null>(null);
  const [fulfillmentError, setFulfillmentError] = useState<string | null>(null);

  // Consent State
  const [savingConsentKey, setSavingConsentKey] = useState<ConsentKey | null>(null);

  // Conduct & Language Verification State
  const [selectedLanguage, setSelectedLanguage] = useState<string>(
    currentUser?.preferredLanguage || 'English',
  );
  const [conductSampleText, setConductSampleText] = useState('');
  const [conductResult, setConductResult] = useState<{
    passed: boolean;
    message: string;
  } | null>(null);
  const [verifyingConduct, setVerifyingConduct] = useState(false);

  useEffect(() => {
    if (currentUser?.preferredLanguage) {
      setSelectedLanguage(currentUser.preferredLanguage);
    }
  }, [currentUser?.preferredLanguage]);

  const selectedTicket = useMemo(() => {
    if (supportTickets.length === 0) return null;
    return supportTickets.find((t) => t.id === activeTicketId) || supportTickets[0];
  }, [supportTickets, activeTicketId]);

  const activeVisits = visits.filter(
    (v) => v.status === 'scheduled' || v.status === 'en_route' || v.status === 'in_progress',
  );
  const delayedOrBackupCount = visits.filter(
    (v) => v.fulfillmentStatus === 'delayed' || v.fulfillmentStatus === 'backup_assigned',
  ).length;
  const refundedVisits = visits.filter((v) => Boolean(v.refundTracking));

  const consents: ConsentPreferences = currentUser?.consentPreferences || {
    clinicalTreatmentConsent: true,
    telehealthConsent: true,
    healthVaultEncryptionConsent: true,
    gpsTrackingConsent: true,
    smsDelayAlertsConsent: true,
    updatedAt: new Date().toISOString(),
  };

  if (!currentUser || !authToken) {
    return (
      <MotionSection
        delayIndex={0}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-br from-white via-emerald-50/40 to-sky-50/45 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-8 text-center"
      >
        <Headphones className="mx-auto w-9 h-9 text-emerald-600 dark:text-emerald-400" />
        <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
          {t.support.title}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
          {t.support.subtitle}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth('patient')}
            className="rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-3 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[44px]"
          >
            {t.actions.signIn}
          </button>
          <button
            type="button"
            onClick={() => onOpenAuth('staff')}
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[44px]"
          >
            {t.actions.doctorPortal}
          </button>
        </div>
      </MotionSection>
    );
  }

  const handleTicketCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      setTicketError('Please enter both a clear subject and description for our human coordinator.');
      return;
    }
    setCreatingTicket(true);
    setTicketError(null);
    try {
      await onCreateSupportTicket({
        category: ticketCategory,
        visitId: ticketVisitId || undefined,
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
        callbackRequested,
      });
      setTicketSubject('');
      setTicketMessage('');
    } catch (err) {
      setTicketError(err instanceof Error ? err.message : 'Unable to reach human support desk.');
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyDraft.trim()) return;
    setSendingReply(true);
    setReplyError(null);
    try {
      await onReplySupportTicket(selectedTicket.id, replyDraft.trim());
      setReplyDraft('');
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Message could not be sent.');
    } finally {
      setSendingReply(false);
    }
  };

  const submitDelay = async (visitId: string) => {
    setActionBusyVisitId(visitId);
    setFulfillmentError(null);
    try {
      await onReportDelay(visitId, delayMinutes, delayReason.trim());
      setDelayPanelVisitId(null);
    } catch (err) {
      setFulfillmentError(err instanceof Error ? err.message : 'Could not send delay alert.');
    } finally {
      setActionBusyVisitId(null);
    }
  };

  const submitBackup = async (visitId: string) => {
    setActionBusyVisitId(visitId);
    setFulfillmentError(null);
    try {
      await onAssignBackup(visitId, selectedBackupStaffId || undefined);
      setBackupPanelVisitId(null);
      setSelectedBackupStaffId('');
    } catch (err) {
      setFulfillmentError(err instanceof Error ? err.message : 'Could not assign backup professional.');
    } finally {
      setActionBusyVisitId(null);
    }
  };

  const submitCancel = async (visitId: string) => {
    setActionBusyVisitId(visitId);
    setFulfillmentError(null);
    try {
      await onCancelVisit(visitId, cancelReasonCode, cancelCustomNote.trim() || undefined);
      setCancelPanelVisitId(null);
      setCancelCustomNote('');
    } catch (err) {
      setFulfillmentError(err instanceof Error ? err.message : 'Could not complete cancellation.');
    } finally {
      setActionBusyVisitId(null);
    }
  };

  const handleToggleConsent = async (key: ConsentKey) => {
    setSavingConsentKey(key);
    try {
      await onUpdateConsents({ [key]: !consents[key] });
    } finally {
      setSavingConsentKey(null);
    }
  };

  const handleConductSaveOrTest = async (pledgeAck: boolean, withSample: boolean) => {
    setVerifyingConduct(true);
    setConductResult(null);
    try {
      const result = await onVerifyConductLanguage({
        preferredLanguage: selectedLanguage,
        conductPledgeAck: pledgeAck,
        sampleText: withSample ? conductSampleText.trim() : undefined,
      });
      if (result.passed) {
        setConductResult({
          passed: true,
          message: pledgeAck
            ? `Conduct Pledge verified & preferred clinical language locked to ${selectedLanguage}.`
            : 'Message passed Grow-Life Conduct & Respectful Language verification cleanly.',
        });
      } else {
        setConductResult({
          passed: false,
          message: result.error || 'Blocked by Conduct & Respectful Language Policy.',
        });
      }
    } catch (err) {
      setConductResult({
        passed: false,
        message: err instanceof Error ? err.message : 'Conduct verification failed.',
      });
    } finally {
      setVerifyingConduct(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & SLA Guarantee Strip */}
      <MotionSection
        delayIndex={0}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-br from-white via-emerald-50/40 to-sky-50/45 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {t.support.kicker}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.support.title}
            </h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              {t.support.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 self-start lg:self-center whitespace-nowrap min-h-[44px]"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {t.actions.syncLiveStatus}
          </button>
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t.support.humanSupportDesk}</span>
            <div className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {humanAgents.length} {t.support.liveOfficers}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t.support.directPhoneEscalation}</p>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t.support.activeDelayAlerts}</span>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {delayedOrBackupCount}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {activeVisits.length} active visit{activeVisits.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t.support.walletShield}</span>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {t.support.zeroDebited}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {refundedVisits.length} refund{refundedVisits.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t.support.conductLanguage}</span>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {currentUser.preferredLanguage || 'English'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {currentUser.conductVerifiedAt ? t.support.pledgeVerified : t.support.actionRequired} ·{' '}
              {currentUser.conductStrikes ?? 0}
            </p>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
          {(
            [
              {
                id: 'human-desk',
                label: t.support.subTabs.humanDesk,
                icon: <Headphones className="w-4 h-4" />,
              },
              {
                id: 'fulfillment-refunds',
                label: t.support.subTabs.fulfillmentRefunds,
                icon: <Wallet className="w-4 h-4" />,
              },
              {
                id: 'consents',
                label: t.support.subTabs.consents,
                icon: <ShieldCheck className="w-4 h-4" />,
              },
              {
                id: 'conduct-language',
                label: t.support.subTabs.conductLanguage,
                icon: <Languages className="w-4 h-4" />,
              },
            ] as Array<{ id: SupportSubTab; label: string; icon: React.ReactNode }>
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap min-h-[44px] ${
                  active
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white'
                    : 'border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
      </MotionSection>

      {/* TAB 1: REAL HUMAN CUSTOMER SUPPORT (NO CHATBOTS) */}
      {subTab === 'human-desk' && (
        <div className="space-y-6">
          {/* Live Human Coordinators Roster */}
          <MotionSection
            delayIndex={1}
            className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t.support.coordinatorsTitle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {t.support.coordinatorsSubtitle}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <UserCheck className="w-3.5 h-3.5" />
                {t.support.humanDeskVerified}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {humanAgents.map((agent) => (
                <div
                  key={agent.phone}
                  className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{agent.name}</div>
                      <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">{agent.role}</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{agent.shift}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Languages: <strong className="text-slate-900 dark:text-white">{agent.languages.join(', ')}</strong>
                  </div>
                  <div className="pt-1 flex items-center justify-between border-t border-slate-200/80 dark:border-slate-700 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-900 dark:text-emerald-300 tabular-nums">
                      <PhoneCall className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      {agent.phone}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </MotionSection>

          {/* Create Ticket + Active Conversation */}
          <MotionSection delayIndex={2} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleTicketCreate}
              className="lg:col-span-5 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.support.escalateTitle}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  No automated script replies. A named officer handles delays, backup swaps, or refund audits.
                </p>
              </div>

              {ticketError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200">
                  {ticketError}
                </div>
              )}

              <label className="block">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Issue Category</span>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value as SupportTicketCategory)}
                  className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[44px]"
                >
                  <option value="delay_alert">Clinician Delay Alert / ETA Issue</option>
                  <option value="backup_request">Request Immediate Backup Professional</option>
                  <option value="refund_dispute">Automatic Refund / Wallet Protection Check</option>
                  <option value="cancellation_appeal">Unjustified Cancellation Appeal</option>
                  <option value="conduct_language">Conduct or Language Misbehavior Report</option>
                  <option value="general_care">General Care Support</option>
                </select>
              </label>

              {visits.length > 0 && (
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Related Visit (Optional)</span>
                  <select
                    value={ticketVisitId}
                    onChange={(e) => setTicketVisitId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[44px]"
                  >
                    <option value="">General Account / No Specific Visit</option>
                    {visits.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} · {v.serviceName} ({v.staffName})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Subject</span>
                <input
                  type="text"
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  maxLength={140}
                  placeholder="E.g. Clinician late by 25 min, need backup nurse"
                  className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[44px]"
                  required
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Message to Human Officer</span>
                <textarea
                  rows={3}
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  maxLength={800}
                  placeholder="Describe what happened so our human coordinator can act immediately…"
                  className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                  required
                />
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={callbackRequested}
                  onChange={(e) => setCallbackRequested(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-700"
                />
                <span>Request human phone callback within 5 minutes</span>
              </label>

              <button
                type="submit"
                disabled={creatingTicket}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 py-3 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 min-h-[44px]"
              >
                {creatingTicket ? 'Assigning Human Officer…' : 'Open Human Support Ticket'}
              </button>
            </form>

            {/* Active Ticket List & Thread */}
            <div className="lg:col-span-7 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Your Human Support Threads ({supportTickets.length})
                  </h2>
                  {selectedTicket && (
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateTicketStatus(
                          selectedTicket.id,
                          selectedTicket.status === 'resolved' ? 'in_progress' : 'resolved',
                        )
                      }
                      className="rounded-lg border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[36px]"
                    >
                      {selectedTicket.status === 'resolved' ? 'Reopen Ticket' : 'Mark Resolved'}
                    </button>
                  )}
                </div>

                {supportTickets.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No support tickets opened yet. Create one on the left to speak with a human care coordinator.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {supportTickets.map((t) => {
                        const isSel = selectedTicket?.id === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setActiveTicketId(t.id);
                              setReplyError(null);
                            }}
                            className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors min-h-[44px] ${
                              isSel
                                ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200 font-semibold'
                                : 'border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            <div className="font-mono text-[11px]">{t.id}</div>
                            <div className="truncate max-w-[180px]">{t.subject}</div>
                          </button>
                        );
                      })}
                    </div>

                    {selectedTicket && (
                      <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-700 pb-3">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {selectedTicket.subject}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                              Human Agent: <strong>{selectedTicket.assignedHumanAgentName}</strong> (
                              {selectedTicket.assignedHumanAgentRole}) ·{' '}
                              <span className="font-mono tabular-nums">
                                {selectedTicket.directHelplinePhone}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize ${
                              selectedTicket.status === 'resolved'
                                ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300'
                            }`}
                          >
                            {selectedTicket.status.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                          {selectedTicket.messages.map((m) => {
                            const isHumanOfficer = m.senderRole === 'support_coordinator';
                            return (
                              <div
                                key={m.id}
                                className={`rounded-xl p-3 text-xs leading-relaxed ${
                                  isHumanOfficer
                                    ? 'border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                                    : 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white ml-6'
                                }`}
                              >
                                <div
                                  className={`text-[11px] font-semibold mb-1 ${
                                    isHumanOfficer ? 'text-emerald-800 dark:text-emerald-300' : 'text-emerald-100'
                                  }`}
                                >
                                  {m.senderName} ·{' '}
                                  <span className="font-mono tabular-nums">
                                    {new Date(m.createdAt).toLocaleTimeString('en-IN', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                                <p>{m.text}</p>
                              </div>
                            );
                          })}
                        </div>

                        {replyError && (
                          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-3 py-2 text-xs font-medium text-red-800 dark:text-red-200">
                            {replyError}
                          </div>
                        )}

                        <form onSubmit={handleReplySubmit} className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={replyDraft}
                            onChange={(e) => {
                              setReplyDraft(e.target.value);
                              if (replyError) setReplyError(null);
                            }}
                            placeholder={`Reply directly to ${selectedTicket.assignedHumanAgentName}…`}
                            className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[44px]"
                          />
                          <button
                            type="submit"
                            disabled={sendingReply || !replyDraft.trim()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 min-h-[44px]"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Send
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </MotionSection>
        </div>
      )}

      {/* TAB 2: SERVICE FULFILLMENT, DELAY ALERTS, BACKUP & AUTOMATIC REFUND TRACKING */}
      {subTab === 'fulfillment-refunds' && (
        <section className="space-y-5">
          {/* Policy Guarantee Banner */}
          <MotionCard
            delayIndex={1}
            className="rounded-3xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 p-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                  Zero-Debit Wallet Protection &amp; Unjustified Cancellation Enforcement
                </h2>
                <p className="text-xs text-emerald-900 dark:text-emerald-300 mt-0.5 leading-relaxed">
                  The ₹5 platform wallet fee is held safely and debited ONLY upon confirmed delivery. Verified clinician delays (&gt; 30 mins), no-shows, and medical emergencies always receive a 100% full refund with ₹0 fee. Repeated cancellations (after {FREE_CANCELLATION_ALLOWANCE} free cancels) or cancelling with a random/unjustified reason without a strong cause incurs a {CANCELLATION_FEE_PERCENT}% cancellation charge on the refund amount.
                </p>
              </div>
            </div>
          </MotionCard>

          {fulfillmentError && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs font-semibold text-red-800 dark:text-red-200">
              {fulfillmentError}
            </div>
          )}

          {visits.length === 0 ? (
            <MotionCard
              delayIndex={2}
              className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-600 dark:text-slate-300"
            >
              No appointments found on this account yet. Book a doorstep visit from Home to manage live fulfillment, backup swaps, or refunds.
            </MotionCard>
          ) : (
            <div className="space-y-4">
              {visits.map((visit, idx) => {
                const isActive =
                  visit.status === 'scheduled' ||
                  visit.status === 'en_route' ||
                  visit.status === 'in_progress';
                const fStatus =
                  visit.fulfillmentStatus ||
                  (visit.status === 'completed'
                    ? 'delivered'
                    : visit.status === 'cancelled'
                      ? 'cancelled_justified'
                      : 'on_time');
                const badge = FULFILLMENT_BADGE_META[fStatus] || FULFILLMENT_BADGE_META.on_time;

                const walletLabel =
                  visit.walletFeeState === 'waived_provider_failure'
                    ? '₹0 Wallet Fee Debited (Provider Failed — Protected)'
                    : visit.walletFeeState === 'debited_on_delivery' || (visit.patientDebitInr ?? 0) > 0
                      ? `₹${visit.patientDebitInr ?? 5} Wallet Fee Debited on Delivery`
                      : visit.walletFeeState === 'refunded'
                        ? '₹0 Net Wallet Fee (Returned / Protected)'
                        : '₹5 Wallet Fee Held (Debited ONLY on Delivery)';

                const backupCandidates = staffList.filter(
                  (s) =>
                    s.verificationStatus === 'verified' &&
                    s.id !== visit.staffId &&
                    s.serviceIds.includes(visit.serviceId),
                );
                const fallbackCandidates =
                  backupCandidates.length > 0
                    ? backupCandidates
                    : staffList.filter(
                        (s) => s.verificationStatus === 'verified' && s.id !== visit.staffId,
                      );

                return (
                  <MotionArticle
                    key={visit.id}
                    delayIndex={Math.min(idx + 2, 6)}
                    className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                            {visit.id}
                          </span>
                          <span
                            className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="rounded-lg border border-[#DCE5DF] dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 capitalize">
                            Status: {visit.status.replace('_', ' ')}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{visit.serviceName}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Clinician: <strong>{visit.staffName}</strong> ({visit.staffRole}) ·{' '}
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            ₹{visit.amountPaidInr}
                          </span>
                        </p>
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">{walletLabel}</p>

                        {visit.delayMinutes && visit.delayMinutes > 0 && visit.status !== 'cancelled' && (
                          <div className="mt-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-950 dark:text-amber-200">
                            <strong>Delay Alert (+{visit.delayMinutes} min):</strong>{' '}
                            {visit.delayReason || 'Clinician delayed.'}
                          </div>
                        )}

                        {visit.backupStaffName && (
                          <div className="mt-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-3 py-2 text-xs text-sky-950 dark:text-sky-200">
                            <strong>Backup Professional Assigned:</strong> {visit.backupStaffName}{' '}
                            replaced {visit.originalStaffName || 'original clinician'} at ₹0 extra charge.
                          </div>
                        )}
                      </div>

                      {isActive && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {onTrackVisit && (
                            <button
                              type="button"
                              onClick={() => onTrackVisit(visit.staffId)}
                              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
                            >
                              Live GPS
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setDelayPanelVisitId(
                                delayPanelVisitId === visit.id ? null : visit.id,
                              );
                              setBackupPanelVisitId(null);
                              setCancelPanelVisitId(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2 text-xs font-semibold text-amber-950 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/80 min-h-[44px]"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Delay Alert
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setBackupPanelVisitId(
                                backupPanelVisitId === visit.id ? null : visit.id,
                              );
                              setSelectedBackupStaffId(fallbackCandidates[0]?.id || '');
                              setDelayPanelVisitId(null);
                              setCancelPanelVisitId(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-sky-950 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-950/80 min-h-[44px]"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            Assign Backup
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setCancelPanelVisitId(
                                cancelPanelVisitId === visit.id ? null : visit.id,
                              );
                              setDelayPanelVisitId(null);
                              setBackupPanelVisitId(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2 text-xs font-semibold text-red-800 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/80 min-h-[44px]"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel / Refund
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Delay Alert Form */}
                    {delayPanelVisitId === visit.id && (
                      <div className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-3">
                        <div className="text-xs font-bold text-amber-950 dark:text-amber-200">
                          Trigger Service Delay Alert &amp; Unlock Instant Backup Option
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <label className="block">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Delay (Minutes)</span>
                            <select
                              value={delayMinutes}
                              onChange={(e) => setDelayMinutes(Number(e.target.value))}
                              className="mt-1 w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
                            >
                              <option value={15}>+15 minutes</option>
                              <option value={25}>+25 minutes</option>
                              <option value={35}>+35 minutes (Triggers free backup / penalty-free cancel)</option>
                              <option value={45}>+45 minutes</option>
                            </select>
                          </label>
                          <label className="block sm:col-span-2">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Reason Shared With Patient</span>
                            <input
                              type="text"
                              value={delayReason}
                              onChange={(e) => setDelayReason(e.target.value)}
                              className="mt-1 w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
                            />
                          </label>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDelayPanelVisitId(null)}
                            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
                          >
                            Close
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyVisitId === visit.id}
                            onClick={() => void submitDelay(visit.id)}
                            className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 min-h-[40px]"
                          >
                            {actionBusyVisitId === visit.id ? 'Sending…' : 'Send Delay Alert'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Backup Professional Selector */}
                    {backupPanelVisitId === visit.id && (
                      <div className="rounded-2xl border border-sky-200 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/30 p-4 space-y-3">
                        <div className="text-xs font-bold text-sky-950 dark:text-sky-200">
                          Swap to Verified Backup Professional (₹0 Extra Fee · Escrow Transferred Cleanly)
                        </div>
                        <label className="block">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Select Verified Replacement Clinician
                          </span>
                          <select
                            value={selectedBackupStaffId}
                            onChange={(e) => setSelectedBackupStaffId(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
                          >
                            {fallbackCandidates.map((cand) => (
                              <option key={cand.id} value={cand.id}>
                                {cand.name} ({cand.roleTitle}) · ★ {cand.rating.toFixed(1)} ·{' '}
                                {(cand.languagesSpoken || ['English', 'Hindi']).join(', ')}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setBackupPanelVisitId(null)}
                            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
                          >
                            Close
                          </button>
                          <button
                            type="button"
                            disabled={actionBusyVisitId === visit.id}
                            onClick={() => void submitBackup(visit.id)}
                            className="rounded-xl bg-gradient-to-r from-emerald-600 to-sky-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 min-h-[40px]"
                          >
                            {actionBusyVisitId === visit.id ? 'Dispatching…' : 'Dispatch Backup Now'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Clear Single Unified Cancellation Panel */}
                    {cancelPanelVisitId === visit.id && (() => {
                      const priorCancels = countPriorPatientCasualCancellations(
                        visits,
                        visit.patientId,
                        visit.id,
                      );
                      const cancelPreview = getCancellationOutcomePreview(
                        cancelReasonCode,
                        visit.status,
                        visit.amountPaidInr,
                        priorCancels,
                      );
                      return (
                        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/30 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-red-950 dark:text-red-200">
                                Clear Single Cancellation &amp; Automatic Refund Flow
                              </div>
                              <p className="text-[11px] text-red-900 dark:text-red-300 mt-0.5">
                                Verified emergencies and clinician delays stay 100% free. Frequent or random cancellations without a strong reason incur a {CANCELLATION_FEE_PERCENT}% cancellation charge.
                              </p>
                            </div>
                            <span
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold font-mono tabular-nums ${
                                cancelPreview.penaltyInr > 0
                                  ? 'bg-red-100 text-red-900 dark:bg-red-900/70 dark:text-red-200'
                                  : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/70 dark:text-emerald-200'
                              }`}
                            >
                              {cancelPreview.summaryText}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {CANCELLATION_REASONS.map((opt) => {
                              const selected = cancelReasonCode === opt.code;
                              return (
                                <button
                                  key={opt.code}
                                  type="button"
                                  onClick={() => setCancelReasonCode(opt.code)}
                                  className={`rounded-xl border p-3 text-left transition-colors ${
                                    selected
                                      ? 'border-emerald-700 bg-white dark:bg-slate-800 ring-1 ring-emerald-700/30'
                                      : 'border-[#DCE5DF] dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 hover:bg-white dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <div className="text-xs font-bold text-slate-900 dark:text-white">{opt.label}</div>
                                  <div
                                    className={`mt-0.5 text-[11px] font-semibold ${
                                      opt.tone === 'unjustified'
                                        ? 'text-red-700 dark:text-red-400'
                                        : 'text-emerald-800 dark:text-emerald-400'
                                    }`}
                                  >
                                    {opt.tag}
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                                    {opt.impactSummary}
                                  </p>
                                </button>
                              );
                            })}
                          </div>

                          <label className="block">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Additional Details (Optional)
                            </span>
                            <input
                              type="text"
                              value={cancelCustomNote}
                              onChange={(e) => setCancelCustomNote(e.target.value)}
                              maxLength={140}
                              placeholder="E.g. Clinician unreachable after 30 mins"
                              className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 min-h-[40px]"
                            />
                          </label>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setCancelPanelVisitId(null)}
                              className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
                            >
                              Keep Visit
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyVisitId === visit.id}
                              onClick={() => void submitCancel(visit.id)}
                              className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 min-h-[40px]"
                            >
                              {actionBusyVisitId === visit.id
                                ? 'Processing Refund…'
                                : 'Confirm Cancellation & Auto Refund'}
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Transparent Cancellation & Automatic Refund Tracker */}
                    {(visit.cancellationInfo || visit.refundTracking) && (
                      <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              Transparent Automatic Refund Tracker
                              {visit.refundTracking ? ` · ${visit.refundTracking.refundId}` : ''}
                            </span>
                          </div>
                          {visit.refundTracking && (
                            <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              UTR: {visit.refundTracking.utrReference}
                            </span>
                          )}
                        </div>

                        {visit.refundTracking && (
                          <>
                            {/* 3-Step Visual Refund Progress */}
                            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-2 font-semibold text-emerald-900 dark:text-emerald-300">
                                1. Refund Initiated
                              </div>
                              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-2 font-semibold text-emerald-900 dark:text-emerald-300">
                                2. Escrow Released
                              </div>
                              <div className="rounded-xl border border-emerald-700 bg-gradient-to-r from-emerald-600 to-teal-600 px-2.5 py-2 font-semibold text-white">
                                3. Credited (+₹{visit.refundTracking.netRefundedInr})
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                              <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#DCE5DF] dark:border-slate-700/80 p-2.5">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Visit Escrow Refunded</span>
                                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                                  ₹{visit.refundTracking.visitAmountRefundedInr}
                                </span>
                              </div>
                              <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#DCE5DF] dark:border-slate-700/80 p-2.5">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">₹5 Wallet Fee Status</span>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  ₹0 Debited / Protected
                                </span>
                              </div>
                              <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#DCE5DF] dark:border-slate-700/80 p-2.5">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Penalty Deducted</span>
                                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                                  ₹{visit.refundTracking.penaltyDeductedInr}
                                </span>
                              </div>
                              <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#DCE5DF] dark:border-slate-700/80 p-2.5">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Net Credited to Wallet</span>
                                <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                  ₹{visit.refundTracking.netRefundedInr}
                                </span>
                              </div>
                            </div>

                            {visit.refundTracking.walletNeverDebitedReason && (
                              <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                {visit.refundTracking.walletNeverDebitedReason}
                              </p>
                            )}
                          </>
                        )}

                        {visit.cancellationInfo && (
                          <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs space-y-1">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              Cancellation Reason: {visit.cancellationInfo.reasonLabel}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              <strong>Enforcement Action:</strong>{' '}
                              {visit.cancellationInfo.strictActionTaken}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </MotionArticle>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: CLEAR CONSENT MANAGEMENT */}
      {subTab === 'consents' && (
        <MotionSection
          delayIndex={1}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Clear Clinical &amp; Digital Data Consent Management
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 max-w-2xl">
                Grant or revoke individual permissions at any time under DPDP Act &amp; NMC/NCISM telehealth rules. Every change is cryptographically timestamped in your audit log.
              </p>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Last updated:{' '}
              {new Date(consents.updatedAt).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
          </div>

          <div className="space-y-3">
            {CONSENT_ITEMS.map((item) => {
              const enabled = Boolean(consents[item.key]);
              const busy = savingConsentKey === item.key;
              return (
                <div
                  key={item.key}
                  className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</span>
                      <span className="rounded-md border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {item.regulation}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.description}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={busy}
                    onClick={() => void handleToggleConsent(item.key)}
                    className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                      enabled
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500'
                        : 'border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {busy ? 'Saving…' : enabled ? 'Consent Granted' : 'Consent Revoked'}
                  </button>
                </div>
              );
            })}
          </div>
        </MotionSection>
      )}

      {/* TAB 4: CONDUCT & LANGUAGE VERIFICATION */}
      {subTab === 'conduct-language' && (
        <div className="space-y-6">
          <MotionSection delayIndex={1} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Language & Conduct Pledge */}
            <div className="lg:col-span-6 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Preferred Language &amp; Respectful Conduct Pledge
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Verify your preferred care language and sign Grow-Life’s anti-harassment, zero off-platform solicitation, and respectful communication pledge.
                </p>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Preferred Care &amp; Support Language
                </span>
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[44px]"
                >
                  {supportedLanguages.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </label>

              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Account Conduct Standing
                </div>
                <p>
                  Pledge Status:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {currentUser.conductVerifiedAt
                      ? `Verified (${new Date(currentUser.conductVerifiedAt).toLocaleDateString('en-IN')})`
                      : 'Pending Pledge Confirmation'}
                  </strong>
                </p>
                <p className="tabular-nums">
                  Conduct Strikes: <strong>{currentUser.conductStrikes ?? 0}</strong> (3 strikes trigger suspension)
                </p>
              </div>

              <button
                type="button"
                disabled={verifyingConduct}
                onClick={() => void handleConductSaveOrTest(true, false)}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 py-3 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 min-h-[44px]"
              >
                {verifyingConduct
                  ? 'Verifying…'
                  : `Verify ${selectedLanguage} & Confirm Conduct Pledge`}
              </button>
            </div>

            {/* Real-Time Conduct Language Screener */}
            <div className="lg:col-span-6 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Real-Time Conduct &amp; Language Safety Screener
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  All clinical chats, review comments, and support messages are screened automatically against abusive language, threats, and off-platform cash bypass coercion.
                </p>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Test Any Message Against Policy Screener
                </span>
                <textarea
                  rows={3}
                  value={conductSampleText}
                  onChange={(e) => setConductSampleText(e.target.value)}
                  maxLength={400}
                  placeholder="Try a respectful note (e.g. 'Doctor explained clearly in Kannada') or test a policy violation (e.g. 'pay cash outside app')…"
                  className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                />
              </label>

              {conductResult && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-xs font-medium flex items-start gap-2.5 ${
                    conductResult.passed
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                      : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 text-red-900 dark:text-red-200'
                  }`}
                >
                  {conductResult.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                  )}
                  <span>{conductResult.message}</span>
                </div>
              )}

              <button
                type="button"
                disabled={verifyingConduct || !conductSampleText.trim()}
                onClick={() => void handleConductSaveOrTest(false, true)}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800 py-3 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 min-h-[44px]"
              >
                Run Live Conduct Language Check
              </button>
            </div>
          </MotionSection>

          {/* Verified Clinicians Language & Clean Conduct Roster */}
          <MotionSection
            delayIndex={2}
            className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Verified Clinician Languages &amp; Conduct Records
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Every verified clinician’s spoken languages and zero-strike accountability status are visible before booking.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {staffList
                .filter((s) => s.verificationStatus === 'verified')
                .map((staff) => (
                  <div
                    key={staff.id}
                    className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{staff.name}</span>
                      <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        ★ {staff.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{staff.roleTitle}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Languages:{' '}
                      <strong>{(staff.languagesSpoken || ['English', 'Hindi']).join(', ')}</strong>
                    </p>
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <Lock className="w-3 h-3" />
                        {staff.conductVerified !== false ? 'Conduct Verified' : 'Review'}
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          (staff.conductStrikes ?? 0) > 0 ? 'text-red-700 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {(staff.conductStrikes ?? 0) === 0
                          ? '0 Strikes (Clean)'
                          : `${staff.conductStrikes} Strike${staff.conductStrikes === 1 ? '' : 's'}`}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </MotionSection>
        </div>
      )}
    </div>
  );
};
