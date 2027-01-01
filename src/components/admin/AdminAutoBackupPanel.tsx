import React, { useEffect, useMemo, useState } from 'react';
import {
  Ambulance,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Users,
  Zap,
} from 'lucide-react';
import { formatInr } from './adminHelpers.ts';
import type {
  AutoBackupCandidateMatch,
  AutoBackupIntelligenceSection,
  AutoBackupPolicyConfig,
  AutoBackupProviderCategory,
  OperationalIntelligenceSnapshot,
  OperationalWindow,
} from '../../types/operationalIntelligence.ts';

interface AdminAutoBackupPanelProps {
  autoBackup: AutoBackupIntelligenceSection;
  authToken: string | null;
  windowKey: OperationalWindow;
  onSnapshotUpdated: (next: OperationalIntelligenceSnapshot) => void;
  onShowToast?: (msg: string) => void;
}

const CATEGORY_OPTIONS: Array<{ id: AutoBackupProviderCategory; label: string }> = [
  { id: 'doctor', label: 'Doctors' },
  { id: 'staff', label: 'Nursing & Staff' },
  { id: 'ambulance', label: 'Ambulances' },
];

function categoryIcon(category: AutoBackupProviderCategory) {
  if (category === 'ambulance') return <Ambulance className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  if (category === 'doctor') return <Stethoscope className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  return <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
}

function statusTone(status: 'covered' | 'tight' | 'gap'): string {
  if (status === 'covered') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'tight') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function scoreTone(score: number): string {
  if (score >= 80) return 'text-emerald-700 dark:text-emerald-400';
  if (score >= 55) return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

export const AdminAutoBackupPanel: React.FC<AdminAutoBackupPanelProps> = ({
  autoBackup,
  authToken,
  windowKey,
  onSnapshotUpdated,
  onShowToast,
}) => {
  const [policyDraft, setPolicyDraft] = useState<AutoBackupPolicyConfig>(autoBackup.policy);
  const [showPolicy, setShowPolicy] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [assigningKey, setAssigningKey] = useState<string | null>(null);
  const [confirmBatch, setConfirmBatch] = useState(false);
  const [queueFilter, setQueueFilter] = useState<'at_risk' | 'all'>('at_risk');
  const [matrixFilter, setMatrixFilter] = useState<'all' | AutoBackupProviderCategory>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Simulator state
  const [simDiscipline, setSimDiscipline] = useState<string>(
    autoBackup.availableDisciplines[0]?.discipline || 'allopathic',
  );
  const [simSlotId, setSimSlotId] = useState<string>(autoBackup.availableSlots[0]?.id || 'slot-morning');
  const [simPresetId, setSimPresetId] = useState<string>(autoBackup.locationPresets[0]?.id || 'indiranagar');
  const [simLat, setSimLat] = useState<string>(String(autoBackup.locationPresets[0]?.lat ?? 12.9784));
  const [simLng, setSimLng] = useState<string>(String(autoBackup.locationPresets[0]?.lng ?? 77.6408));
  const [simRadius, setSimRadius] = useState<string>(String(autoBackup.policy.maxRadiusKm));
  const [simLoading, setSimLoading] = useState(false);
  const [simResults, setSimResults] = useState<AutoBackupCandidateMatch[] | null>(null);

  useEffect(() => {
    setPolicyDraft(autoBackup.policy);
  }, [autoBackup.policy]);

  useEffect(() => {
    if (simDiscipline === 'ambulance') {
      setSimRadius(String(autoBackup.policy.maxAmbulanceRadiusKm));
    } else {
      setSimRadius(String(autoBackup.policy.maxRadiusKm));
    }
  }, [autoBackup.policy.maxAmbulanceRadiusKm, autoBackup.policy.maxRadiusKm, simDiscipline]);

  const filteredQueue = useMemo(() => {
    if (queueFilter === 'all') return autoBackup.backupQueue;
    const flagged = autoBackup.backupQueue.filter((item) => item.riskReasons.length > 0 || item.needsBackup);
    return flagged.length > 0 ? flagged : autoBackup.backupQueue.slice(0, 4);
  }, [autoBackup.backupQueue, queueFilter]);

  const filteredDisciplines = useMemo(() => {
    if (matrixFilter === 'all') return autoBackup.availableDisciplines;
    return autoBackup.availableDisciplines.filter((d) => d.category === matrixFilter);
  }, [autoBackup.availableDisciplines, matrixFilter]);

  const handlePresetChange = (presetId: string) => {
    setSimPresetId(presetId);
    const preset = autoBackup.locationPresets.find((p) => p.id === presetId);
    if (preset) {
      setSimLat(String(preset.lat));
      setSimLng(String(preset.lng));
    }
  };

  const handleSavePolicy = async () => {
    if (!authToken) return;
    setSavingPolicy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/operational-intelligence/auto-backup-policy?window=${encodeURIComponent(windowKey)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(policyDraft),
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        snapshot?: OperationalIntelligenceSnapshot;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Could not save auto-backup policy.');
      if (body.snapshot) onSnapshotUpdated(body.snapshot);
      const msg = 'Auto-backup thresholds saved.';
      setActionSuccess(msg);
      onShowToast?.(msg);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleAssignBackup = async (visitId: string, backupStaffId?: string) => {
    if (!authToken) return;
    const key = backupStaffId ? `${visitId}:${backupStaffId}` : visitId;
    setAssigningKey(key);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/operational-intelligence/auto-backup-assign?window=${encodeURIComponent(windowKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            mode: 'single',
            visitId,
            backupStaffId,
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        backupStaff?: { name: string };
        match?: { distanceKm: number; etaMinutes: number };
        snapshot?: OperationalIntelligenceSnapshot;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Auto-backup assignment failed.');
      if (body.snapshot) onSnapshotUpdated(body.snapshot);
      const msg = body.backupStaff
        ? `Assigned ${body.backupStaff.name} (${body.match?.distanceKm ?? 0} km · ~${body.match?.etaMinutes ?? 0} min ETA).`
        : 'Backup provider assigned.';
      setActionSuccess(msg);
      onShowToast?.(msg);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to assign backup.');
    } finally {
      setAssigningKey(null);
    }
  };

  const handleBatchAutoBackup = async () => {
    if (!authToken) return;
    setAssigningKey('batch');
    setConfirmBatch(false);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/operational-intelligence/auto-backup-assign?window=${encodeURIComponent(windowKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ mode: 'batch' }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        assigned?: Array<{ visitId: string; toStaffName: string }>;
        skipped?: Array<{ visitId: string; reason: string }>;
        snapshot?: OperationalIntelligenceSnapshot;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Batch auto-backup failed.');
      if (body.snapshot) onSnapshotUpdated(body.snapshot);
      const assignedCount = body.assigned?.length ?? 0;
      const skippedCount = body.skipped?.length ?? 0;
      const msg =
        assignedCount > 0
          ? `Batch auto-backup assigned ${assignedCount} visit${assignedCount === 1 ? '' : 's'}${skippedCount > 0 ? ` (${skippedCount} skipped)` : ''}.`
          : `No eligible unbacked visits could be auto-assigned${skippedCount > 0 ? ` (${skippedCount} skipped)` : ''}.`;
      setActionSuccess(msg);
      onShowToast?.(msg);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Batch auto-backup failed.');
    } finally {
      setAssigningKey(null);
    }
  };

  const handleRunSimulator = async () => {
    if (!authToken) return;
    setSimLoading(true);
    setActionError(null);
    try {
      const discMeta = autoBackup.availableDisciplines.find(
        (d) => d.discipline === simDiscipline,
      );
      const res = await fetch('/api/admin/operational-intelligence/auto-backup-simulate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          requiredDiscipline: simDiscipline,
          serviceId: discMeta?.defaultServiceId,
          providerCategory: discMeta?.category,
          slotId: simSlotId,
          lat: Number(simLat),
          lng: Number(simLng),
          maxRadiusKm: Number(simRadius),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        candidates?: AutoBackupCandidateMatch[];
        error?: string;
      };
      if (!res.ok) throw new Error(body.error || 'Simulation failed.');
      setSimResults(body.candidates || []);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to find nearby providers.');
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <section
      data-testid="oi-auto-backup-panel"
      className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Auto-Backup Dispatch Engine</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className={autoBackup.policy.enabled ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
              {autoBackup.policy.enabled ? 'Active' : 'Paused'}
            </span>
          </div>
          <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Strict Qualification &amp; Proximity Backup Matching
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Matches backups strictly within the exact same stream &amp; service (e.g., Lab Technician → Lab Technician only, Nurse → Nurse only, Ambulance → Ambulance only). No cross-stream fallback ever.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPolicy((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showPolicy ? 'Hide Rules' : 'Policy Rules'}</span>
          </button>

          {!confirmBatch ? (
            <button
              type="button"
              disabled={assigningKey === 'batch' || autoBackup.summary.unbackedAtRiskCount === 0}
              onClick={() => setConfirmBatch(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white min-h-[40px] disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Auto-Backup All At-Risk ({autoBackup.summary.unbackedAtRiskCount})
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5">
              <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                Assign {autoBackup.summary.unbackedAtRiskCount} now?
              </span>
              <button
                type="button"
                disabled={assigningKey === 'batch'}
                onClick={() => void handleBatchAutoBackup()}
                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 min-h-[30px]"
              >
                {assigningKey === 'batch' ? 'Assigning…' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmBatch(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 min-h-[30px]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Feedback */}
      {actionError && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-900 dark:text-rose-200">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Compact Capacity Strip */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
          <dt className="text-slate-500 dark:text-slate-400">Ready Doctors</dt>
          <dd className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {autoBackup.summary.readyDoctorsCount}
          </dd>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Verified &amp; ₹{autoBackup.policy.minWalletInr}+ wallet</p>
        </div>
        <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
          <dt className="text-slate-500 dark:text-slate-400">Ready Staff</dt>
          <dd className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {autoBackup.summary.readyStaffCount}
          </dd>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Nursing, physio &amp; lab</p>
        </div>
        <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
          <dt className="text-slate-500 dark:text-slate-400">Ready Ambulances</dt>
          <dd className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
            {autoBackup.summary.readyAmbulancesCount}
          </dd>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Within {autoBackup.policy.maxAmbulanceRadiusKm} km radius
          </p>
        </div>
        <div className="rounded-xl bg-[#F5F8F6] dark:bg-slate-800/70 p-3">
          <dt className="text-slate-500 dark:text-slate-400">Slot Gaps / Avg Match</dt>
          <dd className={`mt-1 text-xl font-bold font-mono tabular-nums ${autoBackup.summary.slotGapsCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
            {autoBackup.summary.slotGapsCount} gap{autoBackup.summary.slotGapsCount === 1 ? '' : 's'}
          </dd>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Avg {autoBackup.summary.avgRecommendedDistanceKm || '—'} km · {autoBackup.summary.coveredByBackupCount} backed
          </p>
        </div>
      </dl>

      {/* Collapsible Auto-Backup Policy Rules */}
      {showPolicy && (
        <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              Auto-Backup Rules &amp; Proximity Thresholds
            </h4>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Updated by {autoBackup.policy.updatedBy}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 block">
                Doctor/Staff Radius (km)
              </span>
              <input
                type="number"
                min={2}
                max={50}
                step={0.5}
                value={policyDraft.maxRadiusKm}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, maxRadiusKm: Number(e.target.value) }))}
                className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 block">
                Ambulance Radius (km)
              </span>
              <input
                type="number"
                min={2}
                max={60}
                step={0.5}
                value={policyDraft.maxAmbulanceRadiusKm}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, maxAmbulanceRadiusKm: Number(e.target.value) }))}
                className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 block">
                Delay Trigger (minutes)
              </span>
              <input
                type="number"
                min={5}
                max={60}
                value={policyDraft.autoTriggerDelayMinutes}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, autoTriggerDelayMinutes: Number(e.target.value) }))}
                className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 block">
                Min Provider Wallet (₹)
              </span>
              <input
                type="number"
                min={5}
                max={500}
                value={policyDraft.minWalletInr}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, minWalletInr: Number(e.target.value) }))}
                className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs text-slate-700 dark:text-slate-200">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyDraft.enabled}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, enabled: e.target.checked }))}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Engine Enabled</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyDraft.requireSlotMatch}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, requireSlotMatch: e.target.checked }))}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Match Enabled Time Slot</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyDraft.fallbackOutsideSlot}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, fallbackOutsideSlot: e.target.checked }))}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Allow Nearest Fallback Outside Slot</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyDraft.autoIncludeAmbulances}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, autoIncludeAmbulances: e.target.checked }))}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Include Ambulances in Batch</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyDraft.strictQualificationLevel}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, strictQualificationLevel: e.target.checked }))}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Require Same-or-Higher Degree Tier (MD→MD)</span>
            </label>

            <button
              type="button"
              disabled={savingPolicy}
              onClick={() => void handleSavePolicy()}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white min-h-[38px] disabled:opacity-60"
            >
              {savingPolicy ? 'Saving…' : 'Save Policy'}
            </button>
          </div>
        </div>
      )}

      {/* Exact Stream × Time-Slot Availability Matrix */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
            <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Exact Stream × Time-Slot Backup Headroom</span>
          </div>
          <div
            role="group"
            aria-label="Filter stream coverage matrix"
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
          >
            {([
              { id: 'all', label: 'All Streams' },
              { id: 'doctor', label: 'Doctors' },
              { id: 'staff', label: 'Nursing & Lab' },
              { id: 'ambulance', label: 'Ambulances' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={matrixFilter === opt.id}
                onClick={() => setMatrixFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold min-h-[30px] whitespace-nowrap ${
                  matrixFilter === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3">Qualified Stream</th>
                {autoBackup.availableSlots.map((slot) => (
                  <th key={slot.id} className="py-2 px-3">
                    <div>{slot.label}</div>
                    <div className="font-mono font-normal text-[10px] text-slate-400">{slot.startHm}–{slot.endHm}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredDisciplines.map((disc) => (
                <tr key={disc.discipline}>
                  <td className="py-2.5 pr-3 align-top">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                      {categoryIcon(disc.category)}
                      <span>{disc.label}</span>
                    </div>
                  </td>
                  {autoBackup.availableSlots.map((slot) => {
                    const row = autoBackup.slotCoverage.find(
                      (r) => r.discipline === disc.discipline && r.slotId === slot.id,
                    );
                    if (!row) return <td key={slot.id} className="py-2.5 px-3 text-slate-400">—</td>;
                    return (
                      <td key={slot.id} className="py-2.5 px-3 align-top">
                        <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {row.readyProviders} ready
                          <span className="font-normal text-slate-400"> / {row.activeVisits} active</span>
                        </div>
                        <div className={`text-[11px] font-semibold capitalize ${statusTone(row.status)}`}>
                          {row.backupHeadroom > 0
                            ? row.readyProviders <= 1
                              ? 'Single provider (no backup)'
                              : `+${row.backupHeadroom} backup`
                            : `${row.backupHeadroom} gap`}
                          {' · '}
                          {row.status}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Auto-Backup Queue */}
      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Live Visit Auto-Backup Queue
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Top nearby slot-matched replacements ranked by Haversine distance, workload &amp; rating.
            </p>
          </div>
          <div
            role="group"
            aria-label="Filter backup queue"
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
          >
            <button
              type="button"
              aria-pressed={queueFilter === 'at_risk'}
              onClick={() => setQueueFilter('at_risk')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold min-h-[32px] ${
                queueFilter === 'at_risk'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              At-Risk ({autoBackup.summary.atRiskVisitsCount})
            </button>
            <button
              type="button"
              aria-pressed={queueFilter === 'all'}
              onClick={() => setQueueFilter('all')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold min-h-[32px] ${
                queueFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              All Active ({autoBackup.summary.activeVisitsCount})
            </button>
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5E0D9] dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No active visits require backup intervention right now.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredQueue.slice(0, 8).map((item) => {
              const borderAccent =
                item.needsBackup && item.riskLevel === 'critical'
                  ? 'border-l-rose-500'
                  : item.needsBackup
                    ? 'border-l-amber-500'
                    : 'border-l-emerald-500';
              return (
                <div
                  key={item.visitId}
                  className={`rounded-xl border border-[#E3ECE6] dark:border-slate-800 border-l-4 ${borderAccent} p-4 space-y-3`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                          {categoryIcon(item.category)}
                          <span>{item.serviceName}</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-slate-600 dark:text-slate-300">{item.patientName}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {item.slotLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Required: <strong className="text-emerald-700 dark:text-emerald-400">{item.requiredDisciplineLabel}</strong>
                        {' · '}
                        {item.requiredQualificationDegree}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Primary: <strong className="text-slate-700 dark:text-slate-200">{item.currentStaffName}</strong>
                        {' · '}
                        {item.address}
                        {item.backupStaffName && (
                          <>
                            {' · '}
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Backup active: {item.backupStaffName}
                            </span>
                          </>
                        )}
                      </p>
                      {item.riskReasons.length > 0 && (
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          {item.riskReasons.join(' · ')}
                        </p>
                      )}
                    </div>

                    {item.recommendedBackup && (
                      <button
                        type="button"
                        disabled={assigningKey === item.visitId || assigningKey === 'batch'}
                        onClick={() => void handleAssignBackup(item.visitId, item.recommendedBackup?.staffId)}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white min-h-[38px] disabled:opacity-50"
                      >
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {assigningKey === item.visitId
                            ? 'Assigning…'
                            : `Assign Best (${item.recommendedBackup.distanceKm} km)`}
                        </span>
                      </button>
                    )}
                  </div>

                  {item.topCandidates.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                      {item.topCandidates.map((cand) => (
                        <div
                          key={cand.staffId}
                          className="rounded-lg bg-[#F5F8F6] dark:bg-slate-800/60 p-2.5 flex flex-col justify-between gap-2 text-[11px]"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                {cand.name}
                              </span>
                              <span className={`font-mono font-bold tabular-nums shrink-0 ${scoreTone(cand.matchScore)}`}>
                                {cand.matchScore}%
                              </span>
                            </div>
                            <p className="text-emerald-700 dark:text-emerald-400 font-medium truncate">
                              {cand.qualificationDegree}
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                              {cand.distanceKm} km · ~{cand.etaMinutes}m · {cand.slotMatched ? 'Slot match' : 'Fallback'}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 tabular-nums">
                              Wallet {formatInr(cand.walletBalanceInr)} · ★ {cand.rating.toFixed(1)}
                              {cand.activeInSlotCount > 0 ? ` · ${cand.activeInSlotCount} active` : ' · Free'}
                            </p>
                            {cand.warnings.length > 0 && (
                              <p className="text-amber-700 dark:text-amber-400 truncate">
                                {cand.warnings[0]}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={!cand.walletReady || cand.dutyStatus === 'offline' || assigningKey !== null}
                            onClick={() => void handleAssignBackup(item.visitId, cand.staffId)}
                            className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[32px]"
                          >
                            {assigningKey === `${item.visitId}:${cand.staffId}` ? 'Switching…' : 'Use as Backup'}
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-rose-700 dark:text-rose-400 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                      No other verified {item.requiredDisciplineLabel} available for {item.serviceName} — cross-stream assignment is strictly blocked.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Nearby Backup Simulator (Slot & Location Finder) */}
      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Nearby Backup Finder (By Time Slot &amp; Location)
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Test coverage for any doctor, staff, or ambulance time slot and GPS hub before demand spikes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs items-end">
          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 block">Qualified Stream</span>
            <select
              value={simDiscipline}
              onChange={(e) => setSimDiscipline(e.target.value)}
              className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
            >
              {autoBackup.availableDisciplines.map((disc) => (
                <option key={disc.discipline} value={disc.discipline}>{disc.label}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 block">Time Slot</span>
            <select
              value={simSlotId}
              onChange={(e) => setSimSlotId(e.target.value)}
              className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
            >
              {autoBackup.availableSlots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slot.label} ({slot.startHm}–{slot.endHm})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 block">Area / Hub</span>
            <select
              value={simPresetId}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
            >
              {autoBackup.locationPresets.map((preset) => (
                <option key={preset.id} value={preset.id}>{preset.label}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 block">Max Radius (km)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={simRadius}
              onChange={(e) => setSimRadius(e.target.value)}
              className="w-full rounded-lg border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[38px]"
            />
          </label>

          <button
            type="button"
            disabled={simLoading}
            onClick={() => void handleRunSimulator()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white min-h-[38px] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${simLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{simLoading ? 'Searching…' : 'Find Nearby'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <label className="space-y-0.5">
            <span className="text-slate-500 dark:text-slate-400">Latitude</span>
            <input
              type="number"
              step="0.0001"
              value={simLat}
              onChange={(e) => setSimLat(e.target.value)}
              className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-2.5 py-1.5 font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-slate-500 dark:text-slate-400">Longitude</span>
            <input
              type="number"
              step="0.0001"
              value={simLng}
              onChange={(e) => setSimLng(e.target.value)}
              className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-2.5 py-1.5 font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
        </div>

        {simResults && (
          <div className="overflow-x-auto pt-1" data-testid="oi-auto-backup-sim-results">
            {simResults.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                No verified providers match this type near those coordinates.
              </p>
            ) : (
              <table className="w-full text-xs text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Provider</th>
                    <th className="py-2 px-2 text-right">Distance</th>
                    <th className="py-2 px-2 text-right">ETA</th>
                    <th className="py-2 px-2">Slot</th>
                    <th className="py-2 px-2 text-right">Load</th>
                    <th className="py-2 px-2 text-right">Wallet</th>
                    <th className="py-2 px-2 text-right">Score</th>
                    <th className="py-2 pl-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {simResults.map((cand) => (
                    <tr key={cand.staffId}>
                      <td className="py-2 pr-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{cand.name}</div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          {cand.qualificationDegree}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {cand.disciplineLabel} · {cand.currentAreaLabel}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {cand.distanceKm} km
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        ~{cand.etaMinutes}m
                      </td>
                      <td className={`py-2 px-2 font-medium ${cand.slotMatched ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {cand.slotMatched ? 'Matched' : 'Fallback'}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {cand.activeInSlotCount} active
                      </td>
                      <td className={`py-2 px-2 text-right font-mono tabular-nums ${cand.walletReady ? 'text-slate-800 dark:text-slate-200' : 'text-rose-700 dark:text-rose-400 font-bold'}`}>
                        {formatInr(cand.walletBalanceInr)}
                      </td>
                      <td className={`py-2 px-2 text-right font-mono font-bold tabular-nums ${scoreTone(cand.matchScore)}`}>
                        {cand.matchScore}
                      </td>
                      <td className={`py-2 pl-2 text-right font-semibold ${cand.eligible ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                        {cand.eligible ? 'Eligible' : (cand.warnings[0] || 'Blocked')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
