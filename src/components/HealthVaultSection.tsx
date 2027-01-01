import React, { Suspense, useEffect, useState } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry.ts';
import {
  BarChart3,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FileDown,
  FileLock2,
  Lock,
  Pill,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Target,
  X,
} from 'lucide-react';
import { exportHealthVaultPdf } from '../utils/healthVaultPdfExport.ts';
import { EmergencyContactsCard } from './EmergencyContactsCard.tsx';
import { FamilyProfilesBar } from './FamilyProfilesBar.tsx';
import { MedicationTrackerPanel } from './MedicationTrackerPanel.tsx';
import { MotionArticle, MotionCard, MotionSection } from './MotionCard.tsx';
import { OfflineSavedNote } from './OfflineSavedNote.tsx';
import { ChartPanelSkeleton, MedicalRecordListSkeleton } from './SkeletonLoaders.tsx';
import { WellnessGoalsPanel } from './WellnessGoalsPanel.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useOnlineStatus } from '../hooks/usePWAInstall.ts';

const MonthlyAdherenceRechartsCard = lazyWithRetry(() =>
  import('./MonthlyAdherenceRechartsCard.tsx').then((m) => ({
    default: m.MonthlyAdherenceRechartsCard,
  })),
);
const MedicationAdherenceAnalytics = lazyWithRetry(() =>
  import('./MedicationAdherenceAnalytics.tsx').then((m) => ({
    default: m.MedicationAdherenceAnalytics,
  })),
);
import type {
  DecryptedMedicalRecord,
  EmergencyContact,
  EmergencyContactCategory,
  EncryptedMedicalRecordMeta,
  FamilyRelationship,
  HipaaAuditEntry,
  MedicationFrequency,
  MedicationIntakeLog,
  MedicationIntakeStatus,
  MedicationMealTiming,
  MedicationPlan,
  UserProfile,
  VisitRecord,
  WellnessGoal,
  WellnessGoalCategory,
  WellnessGoalStatus,
} from '../types/grow-life.ts';

interface HealthVaultSectionProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  visits?: VisitRecord[];
  records: EncryptedMedicalRecordMeta[];
  auditLogs: HipaaAuditEntry[];
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  wellnessGoals?: WellnessGoal[];
  pushPermission: NotificationPermission | 'unsupported';
  bgPushSupported?: boolean;
  bgPushDeviceCount?: number;
  initialSection?: 'records' | 'medications' | 'goals' | 'analytics';
  focusNonce?: number;
  activeFamilyProfileId: string;
  isLoading?: boolean;
  offlineUpdatedAt?: string | null;
  emergencyContacts?: EmergencyContact[];
  onAddEmergencyContact?: (contact: {
    name: string;
    relationshipOrRole: string;
    phone: string;
    category?: EmergencyContactCategory;
  }) => void;
  onRemoveEmergencyContact?: (contactId: string) => void;
  onSelectFamilyProfile: (profileId: string) => void;
  onAddFamilyProfile?: (payload: {
    name: string;
    relationship: FamilyRelationship;
    ageYears: number;
    bloodGroup?: string;
    chronicNotes?: string;
  }) => Promise<void>;
  onRemoveFamilyProfile?: (memberId: string) => Promise<void>;
  onRequestPushPermission: () => Promise<void>;
  onAddMedication: (payload: {
    medicineName: string;
    dosage: string;
    frequency: MedicationFrequency;
    mealTiming: MedicationMealTiming;
    reminderTimes: string[];
    pushEnabled: boolean;
    prescribedBy?: string;
    instructions?: string;
    packagingPhotoUrl?: string;
    patientId?: string;
    familyMemberId?: string;
  }) => Promise<void>;
  onUpdateMedication?: (
    medicationId: string,
    payload: {
      medicineName?: string;
      dosage?: string;
      frequency?: MedicationFrequency;
      mealTiming?: MedicationMealTiming;
      reminderTimes?: string[];
      pushEnabled?: boolean;
      prescribedBy?: string;
      instructions?: string;
    },
  ) => Promise<void>;
  onDeleteMedication?: (medicationId: string) => Promise<void>;
  onUpdateMedicationPhoto: (medicationId: string, packagingPhotoUrl: string | null) => Promise<void>;
  onToggleMedicationPush: (medicationId: string, pushEnabled: boolean) => Promise<void>;
  onToggleMedicationActive: (medicationId: string, active: boolean) => Promise<void>;
  onLogMedicationIntake: (
    medicationId: string,
    status: MedicationIntakeStatus,
    scheduledTime?: string,
    note?: string,
  ) => Promise<void>;
  onTriggerMedicationPush: (medicationId: string) => Promise<void>;
  onAddWellnessGoal?: (payload: {
    title: string;
    category: WellnessGoalCategory;
    unitLabel: string;
    targetValue: number;
    currentValue?: number;
    weekLabel?: string;
    familyMemberId?: string;
  }) => Promise<void>;
  onUpdateWellnessGoalProgress?: (
    goalId: string,
    payload: {
      incrementBy?: number;
      currentValue?: number;
      status?: WellnessGoalStatus;
      note?: string;
      resetWeek?: boolean;
    },
  ) => Promise<void>;
  onDeleteWellnessGoal?: (goalId: string) => Promise<void>;
  onRefreshVault: () => Promise<void>;
  onRequireAuth: () => void;
}

export const HealthVaultSection: React.FC<HealthVaultSectionProps> = ({
  currentUser,
  authToken,
  visits = [],
  records,
  auditLogs,
  medications,
  medicationLogs,
  wellnessGoals = [],
  pushPermission,
  bgPushSupported = false,
  bgPushDeviceCount = 0,
  initialSection = 'records',
  focusNonce,
  activeFamilyProfileId,
  isLoading = false,
  offlineUpdatedAt,
  emergencyContacts = [],
  onAddEmergencyContact,
  onRemoveEmergencyContact,
  onSelectFamilyProfile,
  onAddFamilyProfile,
  onRemoveFamilyProfile,
  onRequestPushPermission,
  onAddMedication,
  onUpdateMedication,
  onDeleteMedication,
  onUpdateMedicationPhoto,
  onToggleMedicationPush,
  onToggleMedicationActive,
  onLogMedicationIntake,
  onTriggerMedicationPush,
  onAddWellnessGoal,
  onUpdateWellnessGoalProgress,
  onDeleteWellnessGoal,
  onRefreshVault,
  onRequireAuth,
}) => {
  const { t, seniorMode } = useLanguage();
  const isOnline = useOnlineStatus();
  const [vaultTab, setVaultTab] = useState<'records' | 'medications' | 'goals' | 'analytics'>(initialSection);
  const [decryptedById, setDecryptedById] = useState<Record<string, DecryptedMedicalRecord>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showComplianceLog, setShowComplianceLog] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [includeVisitsInPdf, setIncludeVisitsInPdf] = useState(true);
  const [includeCareLogsInPdf, setIncludeCareLogsInPdf] = useState(true);
  const [includeVaultRecordsInPdf, setIncludeVaultRecordsInPdf] = useState(true);
  const [includeAccessLogInPdf, setIncludeAccessLogInPdf] = useState(false);
  const [decryptLockedBeforePdf, setDecryptLockedBeforePdf] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfStatusMsg, setPdfStatusMsg] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [recordType, setRecordType] = useState<EncryptedMedicalRecordMeta['recordType']>('Vitals Log');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [vitals, setVitals] = useState('');
  const [medsText, setMedsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setVaultTab(initialSection);
  }, [initialSection, focusNonce]);

  useEffect(() => {
    if (!pdfModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exportingPdf) {
        setPdfModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pdfModalOpen, exportingPdf]);

  const hasOfflineCachedSession =
    !authToken &&
    Boolean(currentUser) &&
    (!isOnline || medications.length > 0 || visits.length > 0 || records.length > 0);

  if (!currentUser || (!authToken && !hasOfflineCachedSession)) {
    return (
      <MotionCard
        delayIndex={0}
        className="relative overflow-hidden rounded-3xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-white via-emerald-50/40 to-indigo-50/40 dark:from-slate-900 dark:to-indigo-950/40 p-8 text-center shadow-sm"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-indigo-600 text-white shadow-md shadow-emerald-500/20">
          <FileLock2 className="w-7 h-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">{t.vault.lockedTitle}</h2>
        <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 max-w-md mx-auto">
          {t.vault.lockedDesc}
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="grow-life-press mt-5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-6 py-3 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[44px] shadow-sm shadow-emerald-600/20"
        >
          {t.vault.signInToView}
        </button>
      </MotionCard>
    );
  }

  const activeFamilyMember =
    (currentUser.familyMembers || []).find((m) => m.id === activeFamilyProfileId) || null;

  const matchesProfile = <T extends { familyMemberId?: string }>(item: T) => {
    if (activeFamilyProfileId === 'all') return true;
    if (activeFamilyProfileId === 'self') return !item.familyMemberId;
    return item.familyMemberId === activeFamilyProfileId;
  };

  const profileVisits = visits.filter(matchesProfile);
  const profileRecords = records.filter(matchesProfile);
  const profileMedications = medications.filter(matchesProfile);
  const profileMedicationLogs = medicationLogs.filter(matchesProfile);
  const profileWellnessGoals = wellnessGoals.filter(matchesProfile);
  const lockedProfileRecordsCount = profileRecords.filter((rec) => !decryptedById[rec.id]).length;

  const handleExportPdf = async () => {
    if (
      !includeVisitsInPdf &&
      !includeCareLogsInPdf &&
      !includeVaultRecordsInPdf &&
      !includeAccessLogInPdf
    ) {
      setPdfError('Select at least one section to include in the PDF report.');
      return;
    }

    setExportingPdf(true);
    setPdfError(null);
    setPdfStatusMsg(null);

    try {
      const mergedDecrypted: Record<string, DecryptedMedicalRecord> = { ...decryptedById };

      if (
        includeVaultRecordsInPdf &&
        decryptLockedBeforePdf &&
        isOnline &&
        authToken &&
        lockedProfileRecordsCount > 0
      ) {
        const lockedIds = profileRecords
          .filter((rec) => !mergedDecrypted[rec.id])
          .map((rec) => rec.id);

        for (const recId of lockedIds) {
          try {
            const res = await fetch(`/api/records/${encodeURIComponent(recId)}/decrypt`, {
              headers: { Authorization: `Bearer ${authToken}` },
            });
            if (res.ok) {
              const data = (await res.json()) as { record?: DecryptedMedicalRecord };
              if (data.record) {
                mergedDecrypted[recId] = data.record;
              }
            }
          } catch {
            // Keep locked metadata fallback if decryption call fails
          }
        }
        setDecryptedById(mergedDecrypted);
      }

      const result = await exportHealthVaultPdf(
        {
          currentUser,
          activeFamilyProfileId,
          visits,
          medications,
          medicationLogs,
          wellnessGoals,
          records,
          decryptedById: mergedDecrypted,
          auditLogs,
        },
        {
          includeVisits: includeVisitsInPdf,
          includeCareLogs: includeCareLogsInPdf,
          includeVaultRecords: includeVaultRecordsInPdf,
          includeAccessLog: includeAccessLogInPdf,
        },
      );

      setPdfStatusMsg(
        `Saved ${result.fileName} (${result.pageCount} page${
          result.pageCount === 1 ? '' : 's'
        } · ${result.counts.visits} visits · ${
          result.counts.medications + result.counts.medicationLogs
        } care log entries)`,
      );
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to generate Health Vault PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDecrypt = async (id: string) => {
    if (decryptedById[id]) {
      const next = { ...decryptedById };
      delete next[id];
      setDecryptedById(next);
      return;
    }
    setLoadingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/records/${encodeURIComponent(id)}/decrypt`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not open record.');
      setDecryptedById((prev) => ({ ...prev, [id]: data.record }));
      await onRefreshVault();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock record.');
    } finally {
      setLoadingId(null);
    }
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          recordType,
          title,
          summary,
          vitals,
          familyMemberId: activeFamilyMember?.id,
          medicationsOrProtocol: medsText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save record.');
      setTitle('');
      setSummary('');
      setVitals('');
      setMedsText('');
      setShowCreate(false);
      await onRefreshVault();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <MotionSection
        delayIndex={0}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-br from-white via-[#F9FBFA] to-indigo-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/35 p-5 sm:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-indigo-600 text-white shadow-sm shadow-emerald-500/20 shrink-0">
            <FileLock2 className="w-5 h-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.vault.title}</h2>
              <OfflineSavedNote updatedAt={offlineUpdatedAt} testId="vault-offline-saved-note" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.vault.subtitle}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={vaultTab === 'records'}
            onClick={() => setVaultTab('records')}
            className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap transition-all ${
              vaultTab === 'records'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white'
                : 'border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <FileLock2 className="w-4 h-4" />
            {t.vault.encryptedRecords} ({profileRecords.length})
          </button>
          <button
            type="button"
            aria-pressed={vaultTab === 'medications'}
            onClick={() => setVaultTab('medications')}
            className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap transition-all ${
              vaultTab === 'medications'
                ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white'
                : 'border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Pill className="w-4 h-4" />
            {t.vault.medicationTracker} ({profileMedications.length})
          </button>
          <button
            type="button"
            aria-pressed={vaultTab === 'goals'}
            onClick={() => setVaultTab('goals')}
            className={`grow-life-press grow-life-backlit-sky inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap transition-all ${
              vaultTab === 'goals'
                ? 'bg-gradient-to-r from-emerald-600 to-sky-600 text-white'
                : 'border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Target className="w-4 h-4" />
            {t.vault.wellnessGoals} ({profileWellnessGoals.length})
          </button>
          <button
            type="button"
            aria-pressed={vaultTab === 'analytics'}
            onClick={() => setVaultTab('analytics')}
            className={`grow-life-press grow-life-backlit-indigo inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold min-h-[44px] whitespace-nowrap transition-all ${
              vaultTab === 'analytics'
                ? 'bg-gradient-to-r from-indigo-600 to-sky-600 text-white'
                : 'border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            {t.vault.adherenceAnalytics}
          </button>
          <button
            type="button"
            aria-pressed={showComplianceLog}
            onClick={() => setShowComplianceLog((v) => !v)}
            className="grow-life-press rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[44px] whitespace-nowrap"
          >
            {showComplianceLog ? t.vault.hideAccessHistory : t.vault.accessHistory}
          </button>
          <button
            type="button"
            data-testid="vault-export-pdf-btn"
            onClick={() => {
              setPdfError(null);
              setPdfModalOpen(true);
            }}
            className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 font-semibold whitespace-nowrap transition-all ${
              seniorMode
                ? 'min-h-[48px] text-sm border-emerald-700 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100'
                : 'min-h-[44px] text-xs border-emerald-300 dark:border-emerald-700 bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
            }`}
          >
            <FileDown className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Export PDF
          </button>
          {vaultTab === 'records' && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[44px] whitespace-nowrap shadow-sm shadow-emerald-600/20"
            >
              <Plus className="w-4 h-4" />
              {showCreate ? t.actions.cancel : t.actions.addRecord}
            </button>
          )}
        </div>
      </MotionSection>

      {pdfStatusMsg && !pdfModalOpen && (
        <div
          role="status"
          data-testid="vault-pdf-export-status"
          className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            {pdfStatusMsg}
          </span>
          <button
            type="button"
            onClick={() => setPdfStatusMsg(null)}
            aria-label="Dismiss PDF export confirmation"
            className="text-emerald-700 dark:text-emerald-300 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <FamilyProfilesBar
        currentUser={currentUser}
        activeProfileId={activeFamilyProfileId}
        onSelectProfile={onSelectFamilyProfile}
        onAddProfile={onAddFamilyProfile}
        onRemoveProfile={onRemoveFamilyProfile}
        onRequireAuth={onRequireAuth}
      />

      {vaultTab !== 'medications' && (
        <MotionCard delayIndex={1}>
          <Suspense fallback={<ChartPanelSkeleton heightClass="min-h-[230px]" />}>
            <MonthlyAdherenceRechartsCard
              medicationLogs={profileMedicationLogs}
              profileLabel={
                activeFamilyMember
                  ? activeFamilyMember.name
                  : activeFamilyProfileId === 'self'
                    ? `${currentUser.name} (Self)`
                    : 'All Household Profiles'
              }
              onJumpToTracker={() => setVaultTab('medications')}
              onJumpToAnalytics={
                vaultTab !== 'analytics' ? () => setVaultTab('analytics') : undefined
              }
            />
          </Suspense>
        </MotionCard>
      )}

      {vaultTab === 'analytics' ? (
        <Suspense fallback={<ChartPanelSkeleton heightClass="min-h-[260px]" />}>
          <MedicationAdherenceAnalytics
            currentUser={currentUser}
            medications={profileMedications}
            medicationLogs={profileMedicationLogs}
            onJumpToTracker={() => setVaultTab('medications')}
          />
        </Suspense>
      ) : vaultTab === 'medications' ? (
        <div className="space-y-6">
          <MedicationTrackerPanel
            currentUser={currentUser}
            medications={profileMedications}
            medicationLogs={profileMedicationLogs}
            pushPermission={pushPermission}
            bgPushSupported={bgPushSupported}
            bgPushDeviceCount={bgPushDeviceCount}
            activeFamilyProfileId={activeFamilyProfileId}
            offlineUpdatedAt={offlineUpdatedAt}
            onRequestPushPermission={onRequestPushPermission}
            onAddMedication={onAddMedication}
            onUpdateMedication={onUpdateMedication}
            onDeleteMedication={onDeleteMedication}
            onUpdateMedicationPhoto={onUpdateMedicationPhoto}
            onTogglePush={onToggleMedicationPush}
            onToggleActive={onToggleMedicationActive}
            onLogIntake={onLogMedicationIntake}
            onTriggerTestPush={onTriggerMedicationPush}
          />
          <MotionCard delayIndex={2}>
            <Suspense fallback={<ChartPanelSkeleton heightClass="min-h-[230px]" />}>
              <MonthlyAdherenceRechartsCard
                medicationLogs={profileMedicationLogs}
                profileLabel={
                  activeFamilyMember
                    ? activeFamilyMember.name
                    : activeFamilyProfileId === 'self'
                      ? `${currentUser.name} (Self)`
                      : 'All Household Profiles'
                }
                onJumpToAnalytics={() => setVaultTab('analytics')}
              />
            </Suspense>
          </MotionCard>
          {emergencyContacts.length > 0 && (
            <EmergencyContactsCard
              contacts={emergencyContacts}
              offlineUpdatedAt={offlineUpdatedAt}
              onAddContact={onAddEmergencyContact}
              onRemoveContact={onRemoveEmergencyContact}
            />
          )}
        </div>
      ) : vaultTab === 'goals' ? (
        <WellnessGoalsPanel
          currentUser={currentUser}
          goals={profileWellnessGoals}
          activeFamilyProfileId={activeFamilyProfileId}
          onAddGoal={onAddWellnessGoal || (async () => {})}
          onUpdateGoalProgress={onUpdateWellnessGoalProgress || (async () => {})}
          onDeleteGoal={onDeleteWellnessGoal || (async () => {})}
        />
      ) : (
        <>
          <MotionCard
            delayIndex={2}
            className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-r from-teal-50/70 via-white to-sky-50/70 dark:from-slate-800/80 dark:via-slate-900 dark:to-sky-950/35 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white shadow-sm shadow-teal-500/20 shrink-0">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Visual Medication Packaging &amp; Adherence Analytics
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Snap medicine packaging photos in Medication Tracker or explore daily D3.js dosage adherence curves.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setVaultTab('analytics')}
                className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 px-4 py-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 min-h-[40px] whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                View Adherence Trends
              </button>
              <button
                type="button"
                onClick={() => setVaultTab('medications')}
                className="grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:from-teal-500 hover:to-cyan-500 min-h-[40px] whitespace-nowrap shadow-xs"
              >
                <Camera className="w-3.5 h-3.5" />
                Snap / Upload Medicine Photos
              </button>
            </div>
          </MotionCard>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateRecord} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Type</span>
              <select
                value={recordType}
                onChange={(e) => setRecordType(e.target.value as EncryptedMedicalRecordMeta['recordType'])}
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value="Vitals Log">Vitals Log</option>
                <option value="Prescription">Prescription</option>
                <option value="Lab Report">Lab Report</option>
                <option value="Physio Assessment">Physio Assessment</option>
                <option value="Panchakarma Plan">Panchakarma Plan</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning Blood Pressure Check"
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                required
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Notes or Findings</span>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Write your symptoms, doctor notes, or lab results…"
              className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Vitals (Optional)</span>
              <input
                type="text"
                value={vitals}
                onChange={(e) => setVitals(e.target.value)}
                placeholder="BP 120/78 · SpO2 99%"
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Medicines (Optional, one per line)</span>
              <textarea
                rows={2}
                value={medsText}
                onChange={(e) => setMedsText(e.target.value)}
                placeholder="Paracetamol 500mg"
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 min-h-[44px]"
          >
            {saving
              ? 'Saving Privately…'
              : activeFamilyMember
                ? `Save Record for ${activeFamilyMember.name}`
                : 'Save Encrypted Record'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {isLoading && profileRecords.length === 0 ? (
          <div className="lg:col-span-2">
            <MedicalRecordListSkeleton count={2} />
          </div>
        ) : profileRecords.length === 0 ? (
          <div className="lg:col-span-2 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-600 dark:text-slate-300">
            No encrypted medical records under{' '}
            <strong className="text-slate-900 dark:text-white">
              {activeFamilyMember ? activeFamilyMember.name : activeFamilyProfileId === 'self' ? 'Self' : 'Household'}
            </strong>{' '}
            yet. Click &ldquo;Add Record&rdquo; above to encrypt one with AES-256-GCM.
          </div>
        ) : profileRecords.map((rec, idx) => {
          const decrypted = decryptedById[rec.id];
          return (
            <MotionArticle
              key={rec.id}
              delayIndex={Math.min(idx + 2, 6)}
              className="grow-life-card-lift rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-gradient-to-br from-white via-[#F9FBFA] to-sky-50/30 dark:from-slate-900 dark:to-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">{rec.recordType}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{new Date(rec.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                      {rec.familyMemberName && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300">
                            For {rec.familyMemberName}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">{rec.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{rec.clinicianName}</p>
                  </div>
                  <button
                    type="button"
                    disabled={loadingId === rec.id}
                    onClick={() => void handleDecrypt(rec.id)}
                    className={`grow-life-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0 min-h-[40px] transition-all ${
                      decrypted
                        ? 'border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500 shadow-xs'
                    }`}
                  >
                    {decrypted ? <Lock className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {loadingId === rec.id ? 'Opening…' : decrypted ? 'Lock' : 'View Record'}
                  </button>
                </div>

                {decrypted ? (
                  <div className="mt-4 space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3.5 text-sm text-slate-700 dark:text-slate-200">
                    <p>{decrypted.summary}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">Details:</strong> {decrypted.diagnosisOrFindings}
                    </p>
                    {decrypted.vitals && (
                      <p className="text-xs font-mono text-emerald-800 dark:text-emerald-300">{decrypted.vitals}</p>
                    )}
                    {decrypted.medicationsOrProtocol.length > 0 && (
                      <ul className="list-disc pl-4 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                        {decrypted.medicationsOrProtocol.map((m, idx) => (
                          <li key={idx}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50/70 to-sky-50/40 dark:from-emerald-950/35 dark:to-slate-800/80 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 font-medium text-emerald-900 dark:text-emerald-200">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Locked & Encrypted (HIPAA Protected)
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">AES-256</span>
                  </div>
                )}
              </div>
            </MotionArticle>
          );
        })}
      </div>
        </>
      )}

      {showComplianceLog && (
        <MotionSection
          delayIndex={2}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t.vault.recordAccessHistory}</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5 font-medium">Who</th>
                  <th className="px-4 py-2.5 font-medium">Activity</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.slice(0, 12).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td className="px-4 py-2.5 text-slate-900 dark:text-white font-medium">{log.actorName}</td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{log.detail}</td>
                    <td className="px-4 py-2.5">
                      <span className={log.outcome === 'allowed' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-red-700 dark:text-red-400 font-medium'}>
                        {log.outcome === 'allowed' ? 'Allowed' : 'Blocked'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MotionSection>
      )}

      {pdfModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vault-export-pdf-title"
          data-testid="vault-export-pdf-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-xs shrink-0">
                  <FileDown className="w-5 h-5" />
                </span>
                <div>
                  <h3
                    id="vault-export-pdf-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    Export Visit Summaries &amp; Care Logs (PDF)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Profile:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {activeFamilyMember
                        ? `${activeFamilyMember.name} (${activeFamilyMember.relationship})`
                        : activeFamilyProfileId === 'self'
                          ? `${currentUser.name} (Self)`
                          : 'All Household Profiles'}
                    </strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => setPdfModalOpen(false)}
                aria-label="Close PDF export dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-start gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/60 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeVisitsInPdf}
                  onChange={(e) => setIncludeVisitsInPdf(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Medical Visit Summaries &amp; Consultations ({profileVisits.length})
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    Includes doctor diagnosis, prescribed medicines, vitals, and follow-up plan.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/60 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCareLogsInPdf}
                  onChange={(e) => setIncludeCareLogsInPdf(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Daily Medicines &amp; Care Logs ({profileMedications.length} plans ·{' '}
                    {profileMedicationLogs.length} intake logs · {profileWellnessGoals.length} goals)
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    Dosage schedules, taken/skipped adherence entries, and weekly wellness progress.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/60 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeVaultRecordsInPdf}
                  onChange={(e) => setIncludeVaultRecordsInPdf(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Health Vault Records ({profileRecords.length})
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    Includes full clinical findings and vitals for unlocked records.
                  </p>
                </div>
              </label>

              {includeVaultRecordsInPdf &&
                isOnline &&
                Boolean(authToken) &&
                lockedProfileRecordsCount > 0 && (
                  <label className="ml-4 flex items-center gap-2.5 text-xs text-emerald-900 dark:text-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={decryptLockedBeforePdf}
                      onChange={(e) => setDecryptLockedBeforePdf(e.target.checked)}
                      className="h-4 w-4 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-600"
                    />
                    Unlock {lockedProfileRecordsCount} encrypted record
                    {lockedProfileRecordsCount === 1 ? '' : 's'} automatically before PDF export
                  </label>
                )}

              <label className="flex items-start gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/60 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAccessLogInPdf}
                  onChange={(e) => setIncludeAccessLogInPdf(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    HIPAA / DPDP Access Audit History ({Math.min(auditLogs.length, 25)})
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    Append who accessed clinical records and when.
                  </p>
                </div>
              </label>
            </div>

            {pdfError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200">
                {pdfError}
              </div>
            )}

            {pdfStatusMsg && (
              <div
                role="status"
                data-testid="vault-pdf-export-modal-status"
                className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{pdfStatusMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => setPdfModalOpen(false)}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[44px]"
              >
                Close
              </button>
              <button
                type="button"
                data-testid="confirm-export-pdf-btn"
                disabled={exportingPdf}
                onClick={() => void handleExportPdf()}
                className="grow-life-press inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 min-h-[48px] shadow-sm shadow-emerald-600/20"
              >
                <Download className="w-4 h-4" />
                {exportingPdf ? 'Generating PDF…' : 'Download PDF Report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
