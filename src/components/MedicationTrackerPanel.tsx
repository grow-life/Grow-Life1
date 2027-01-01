import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, CheckCircle2, Plus, ShieldCheck, Square, Volume2, X } from 'lucide-react';
import { MedicationPhotoModal } from './MedicationPhotoModal.tsx';
import { OfflineSavedNote } from './OfflineSavedNote.tsx';
import {
  MedicationFormModal,
  MedicationPhotoZoomModal,
} from './medications/MedicationFormModal.tsx';
import { MedicationHistoryTab } from './medications/MedicationHistoryTab.tsx';
import { MedicationPrescriptionsTab } from './medications/MedicationPrescriptionsTab.tsx';
import { MedicationScheduleTab } from './medications/MedicationScheduleTab.tsx';
import {
  DEFAULT_TIMES_BY_FREQ,
  MEAL_META,
  buildLastSevenDays,
  formatCsvCell,
  getDayPeriod,
  toLocalDateKey,
  type DayChecklistItem,
} from './medications/medicationConstants.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  buildMedicationScheduleSpeechText,
  speakTextInLanguage,
  stopSpeech,
} from '../utils/speechReader.ts';
import type {
  MedicationFrequency,
  MedicationIntakeLog,
  MedicationIntakeStatus,
  MedicationMealTiming,
  MedicationPlan,
  UserProfile,
} from '../types/grow-life.ts';

interface MedicationTrackerPanelProps {
  currentUser: UserProfile;
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  pushPermission: NotificationPermission | 'unsupported';
  bgPushSupported?: boolean;
  bgPushDeviceCount?: number;
  activeFamilyProfileId?: string;
  offlineUpdatedAt?: string | null;
  patientChoices?: Array<{ id: string; name: string }>;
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
  onTogglePush: (medicationId: string, pushEnabled: boolean) => Promise<void>;
  onToggleActive: (medicationId: string, active: boolean) => Promise<void>;
  onLogIntake: (
    medicationId: string,
    status: MedicationIntakeStatus,
    scheduledTime?: string,
    note?: string,
  ) => Promise<void>;
  onTriggerTestPush: (medicationId: string) => Promise<void>;
}

export const MedicationTrackerPanel: React.FC<MedicationTrackerPanelProps> = ({
  currentUser,
  medications,
  medicationLogs,
  pushPermission,
  bgPushSupported = false,
  bgPushDeviceCount = 0,
  activeFamilyProfileId,
  offlineUpdatedAt,
  patientChoices,
  onRequestPushPermission,
  onAddMedication,
  onUpdateMedication,
  onDeleteMedication,
  onUpdateMedicationPhoto,
  onTogglePush,
  onToggleActive,
  onLogIntake,
  onTriggerTestPush,
}) => {
  const { language, seniorMode, t } = useLanguage();
  const isHindi = language === 'Hindi';
  const listenLabel = isHindi ? 'सुनें' : 'Listen';
  const stopLabel = isHindi ? 'रोकें' : 'Stop';

  const lastSevenDays = useMemo(() => buildLastSevenDays(), []);
  const todayStr = lastSevenDays[lastSevenDays.length - 1]?.key || toLocalDateKey(new Date());

  // Navigation & filter state
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayStr);
  const [portalView, setPortalView] = useState<'checklist' | 'medicines' | 'history'>('checklist');
  const [doseStatusFilter, setDoseStatusFilter] = useState<'all' | 'pending' | 'taken' | 'skipped'>('all');
  const [medSearch, setMedSearch] = useState('');
  const [medFilter, setMedFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'taken' | 'skipped'>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedPatientFilter, setSelectedPatientFilter] = useState<string>('all');

  // Add / Edit modal form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<MedicationPlan | null>(null);
  const [medicineName, setMedicineName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState<MedicationFrequency>('twice_daily');
  const [mealTiming, setMealTiming] = useState<MedicationMealTiming>('after_food');
  const [reminderTimes, setReminderTimes] = useState<string[]>(['08:00', '20:00']);
  const [newTimeSlot, setNewTimeSlot] = useState('14:00');
  const [pushEnabled, setPushEnabled] = useState(true);
  const [prescribedBy, setPrescribedBy] = useState('');
  const [instructions, setInstructions] = useState('');
  const [draftPackagingPhotoUrl, setDraftPackagingPhotoUrl] = useState<string | null>(null);
  const [targetFamilyMemberId, setTargetFamilyMemberId] = useState<string>(
    activeFamilyProfileId && activeFamilyProfileId !== 'all' ? activeFamilyProfileId : 'self',
  );
  const [targetPatientId, setTargetPatientId] = useState<string>(currentUser.id);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Action & modal states
  const [photoModalTarget, setPhotoModalTarget] = useState<
    | { mode: 'draft' }
    | { mode: 'existing'; medication: MedicationPlan }
    | null
  >(null);
  const [zoomedPhotoMed, setZoomedPhotoMed] = useState<MedicationPlan | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [speakingTargetId, setSpeakingTargetId] = useState<string | null>(null);
  const [intakeNoteByMed, setIntakeNoteByMed] = useState<Record<string, string>>({});
  const [noteOpenByKey, setNoteOpenByKey] = useState<Record<string, boolean>>({});

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    setTargetFamilyMemberId(
      activeFamilyProfileId && activeFamilyProfileId !== 'all' ? activeFamilyProfileId : 'self',
    );
  }, [activeFamilyProfileId]);

  const isDoctorOrAdmin = currentUser.role === 'staff' || currentUser.role === 'admin';
  const isViewingToday = selectedDateKey === todayStr;
  const selectedDayMeta = lastSevenDays.find((d) => d.key === selectedDateKey) || lastSevenDays[6];

  const patientOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of patientChoices || []) {
      if (c.id && c.name) map.set(c.id, c.name);
    }
    for (const m of medications) {
      map.set(m.patientId, m.patientName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [medications, patientChoices]);

  const filteredMedications = useMemo(() => {
    if (!isDoctorOrAdmin || selectedPatientFilter === 'all') return medications;
    return medications.filter((m) => m.patientId === selectedPatientFilter);
  }, [isDoctorOrAdmin, medications, selectedPatientFilter]);

  const filteredLogs = useMemo(() => {
    if (!isDoctorOrAdmin || selectedPatientFilter === 'all') return medicationLogs;
    return medicationLogs.filter((l) => l.patientId === selectedPatientFilter);
  }, [isDoctorOrAdmin, medicationLogs, selectedPatientFilter]);

  const activeMeds = useMemo(
    () => filteredMedications.filter((m) => m.active),
    [filteredMedications],
  );

  const getSlotLogForDate = (
    medId: string,
    dateKey: string,
    slot?: string,
  ): MedicationIntakeLog | undefined => {
    let latest: MedicationIntakeLog | undefined;
    let latestMs = -1;
    for (const l of filteredLogs) {
      if (l.medicationId !== medId) continue;
      if (toLocalDateKey(l.takenAt) !== dateKey) continue;
      if (slot && l.scheduledTime !== slot) continue;
      const ms = new Date(l.takenAt).getTime();
      if (ms >= latestMs) {
        latestMs = ms;
        latest = l;
      }
    }
    return latest;
  };

  const dayChecklistItems = useMemo(() => {
    const items: DayChecklistItem[] = [];
    for (const med of activeMeds) {
      const slots = med.reminderTimes.length > 0 ? med.reminderTimes : ['PRN'];
      for (const slot of slots) {
        const slotTime = slot === 'PRN' ? undefined : slot;
        items.push({
          key: `${med.id}:${slot}`,
          med,
          slot,
          slotTime,
          period: getDayPeriod(slot),
          log: getSlotLogForDate(med.id, selectedDateKey, slotTime),
          isFirstForMed: false,
        });
      }
    }
    items.sort((a, b) => {
      if (a.slot === 'PRN' && b.slot !== 'PRN') return 1;
      if (a.slot !== 'PRN' && b.slot === 'PRN') return -1;
      return a.slot.localeCompare(b.slot);
    });
    const seen = new Set<string>();
    for (const item of items) {
      if (!seen.has(item.med.id)) {
        seen.add(item.med.id);
        item.isFirstForMed = true;
      }
    }
    return items;
  }, [activeMeds, filteredLogs, selectedDateKey]);

  const dayScheduledItems = dayChecklistItems.filter((i) => i.slot !== 'PRN');
  const totalScheduledForDay = dayScheduledItems.length;
  const dayTakenCount = dayScheduledItems.filter((i) => i.log?.status === 'taken').length;
  const daySkippedCount = dayScheduledItems.filter((i) => i.log?.status === 'skipped').length;
  const dayPendingCount = Math.max(0, totalScheduledForDay - dayTakenCount - daySkippedCount);

  const adherencePct =
    totalScheduledForDay > 0
      ? Math.min(100, Math.round((dayTakenCount / totalScheduledForDay) * 100))
      : filteredLogs.some((l) => l.status === 'taken' && toLocalDateKey(l.takenAt) === selectedDateKey)
        ? 100
        : 0;

  const nextPendingDose = useMemo(
    () =>
      isViewingToday
        ? dayChecklistItems.find((i) => !i.log && i.slot !== 'PRN') || null
        : null,
    [dayChecklistItems, isViewingToday],
  );

  const filteredChecklistItems = useMemo(() => {
    if (doseStatusFilter === 'pending') return dayChecklistItems.filter((i) => !i.log);
    if (doseStatusFilter === 'taken') return dayChecklistItems.filter((i) => i.log?.status === 'taken');
    if (doseStatusFilter === 'skipped') return dayChecklistItems.filter((i) => i.log?.status === 'skipped');
    return dayChecklistItems;
  }, [dayChecklistItems, doseStatusFilter]);

  const prescriptionsList = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    return filteredMedications.filter((m) => {
      if (medFilter === 'active' && !m.active) return false;
      if (medFilter === 'paused' && m.active) return false;
      if (!q) return true;
      return (
        m.medicineName.toLowerCase().includes(q) ||
        m.dosage.toLowerCase().includes(q) ||
        (m.prescribedBy || '').toLowerCase().includes(q) ||
        (m.instructions || '').toLowerCase().includes(q)
      );
    });
  }, [filteredMedications, medFilter, medSearch]);

  const historyList = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return filteredLogs.filter((l) => {
      if (historyFilter !== 'all' && l.status !== historyFilter) return false;
      if (!q) return true;
      return (
        l.medicineName.toLowerCase().includes(q) ||
        l.dosage.toLowerCase().includes(q) ||
        (l.note || '').toLowerCase().includes(q)
      );
    });
  }, [filteredLogs, historyFilter, historySearch]);

  const sevenDaySummary = useMemo(() => {
    const map: Record<string, { taken: number; skipped: number }> = {};
    for (const d of lastSevenDays) {
      map[d.key] = { taken: 0, skipped: 0 };
    }
    for (const l of filteredLogs) {
      const k = toLocalDateKey(l.takenAt);
      if (!map[k]) continue;
      if (l.status === 'taken') map[k].taken += 1;
      else map[k].skipped += 1;
    }
    return map;
  }, [filteredLogs, lastSevenDays]);

  const runMedAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update medication tracker.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSpeak = (targetId: string, text: string) => {
    if (speakingTargetId === targetId) {
      stopSpeech();
      setSpeakingTargetId(null);
      return;
    }
    setSpeakingTargetId(targetId);
    const started = speakTextInLanguage(text, language, {
      onEnd: () => setSpeakingTargetId((prev) => (prev === targetId ? null : prev)),
      onError: () => setSpeakingTargetId((prev) => (prev === targetId ? null : prev)),
    });
    if (!started) setSpeakingTargetId(null);
  };

  const openAddModal = () => {
    setEditingMed(null);
    setMedicineName('');
    setDosage('');
    setFrequency('twice_daily');
    setMealTiming('after_food');
    setReminderTimes(['08:00', '20:00']);
    setNewTimeSlot('14:00');
    setPushEnabled(true);
    setPrescribedBy('');
    setInstructions('');
    setDraftPackagingPhotoUrl(null);
    setTargetPatientId(
      isDoctorOrAdmin && selectedPatientFilter !== 'all' ? selectedPatientFilter : currentUser.id,
    );
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (med: MedicationPlan) => {
    setEditingMed(med);
    setMedicineName(med.medicineName);
    setDosage(med.dosage);
    setFrequency(med.frequency);
    setMealTiming(med.mealTiming);
    setReminderTimes(med.reminderTimes.length > 0 ? [...med.reminderTimes] : []);
    setNewTimeSlot('14:00');
    setPushEnabled(med.pushEnabled);
    setPrescribedBy(med.prescribedBy || '');
    setInstructions(med.instructions || '');
    setDraftPackagingPhotoUrl(med.packagingPhotoUrl || null);
    setFormError(null);
    setFormOpen(true);
  };

  const handleFrequencyChange = (nextFreq: MedicationFrequency) => {
    setFrequency(nextFreq);
    setReminderTimes(DEFAULT_TIMES_BY_FREQ[nextFreq]);
  };

  const handleAddTimeSlot = () => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(newTimeSlot)) return;
    if (reminderTimes.includes(newTimeSlot) || reminderTimes.length >= 4) return;
    setReminderTimes((prev) => [...prev, newTimeSlot].sort());
  };

  const handleRemoveTimeSlot = (slot: string) => {
    setReminderTimes((prev) => prev.filter((item) => item !== slot));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medicineName.trim() || !dosage.trim()) {
      setFormError('Please enter both medicine name and dosage.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingMed && onUpdateMedication) {
        await onUpdateMedication(editingMed.id, {
          medicineName: medicineName.trim(),
          dosage: dosage.trim(),
          frequency,
          mealTiming,
          reminderTimes,
          pushEnabled,
          prescribedBy: prescribedBy.trim() || undefined,
          instructions: instructions.trim() || undefined,
        });
      } else {
        await onAddMedication({
          medicineName: medicineName.trim(),
          dosage: dosage.trim(),
          frequency,
          mealTiming,
          reminderTimes,
          pushEnabled,
          prescribedBy: prescribedBy.trim() || undefined,
          instructions: instructions.trim() || undefined,
          packagingPhotoUrl: draftPackagingPhotoUrl || undefined,
          patientId:
            isDoctorOrAdmin && targetPatientId && targetPatientId !== currentUser.id
              ? targetPatientId
              : undefined,
          familyMemberId:
            (!isDoctorOrAdmin || targetPatientId === currentUser.id) &&
            targetFamilyMemberId &&
            targetFamilyMemberId !== 'self' &&
            targetFamilyMemberId !== 'all'
              ? targetFamilyMemberId
              : undefined,
        });
      }
      setFormOpen(false);
      setEditingMed(null);
      setDraftPackagingPhotoUrl(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save medication schedule.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportHistoryCsv = () => {
    const header = ['Date & Time', 'Medicine', 'Dosage', 'Slot', 'Status', 'Note'];
    const rows = historyList.map((log) => [
      new Date(log.takenAt).toLocaleString('en-IN', {
        dateStyle: 'short',
        timeStyle: 'short',
      }),
      log.medicineName,
      log.dosage,
      log.scheduledTime || 'PRN',
      log.status === 'taken' ? 'Taken' : 'Skipped',
      log.note || '',
    ]);
    const csv = [header, ...rows].map((row) => row.map(formatCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `medication-history-${todayStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activePushCount = activeMeds.filter((m) => m.pushEnabled).length;
  const pushPermissionLabel =
    pushPermission === 'granted'
      ? bgPushSupported && bgPushDeviceCount > 0
        ? `Push enabled (${bgPushDeviceCount} device${bgPushDeviceCount === 1 ? '' : 's'})`
        : 'Push notifications on'
      : pushPermission === 'denied'
        ? 'Blocked in browser'
        : pushPermission === 'unsupported'
          ? 'In-app reminders only'
          : 'Tap to enable alerts';

  return (
    <div className="space-y-5">
      {/* Patient Portal Header Surface */}
      <section className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                My Medications
              </h2>
              <OfflineSavedNote
                updatedAt={offlineUpdatedAt}
                testId="medications-offline-saved-note"
              />
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              <span>{activeMeds.length} active</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="tabular-nums">
                {dayTakenCount} of {totalScheduledForDay} taken {isViewingToday ? 'today' : `on ${selectedDayMeta.label}`}
              </span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>Synced with your doctor</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="listen-all-medications"
              aria-pressed={speakingTargetId === 'all'}
              onClick={() =>
                handleToggleSpeak(
                  'all',
                  buildMedicationScheduleSpeechText(activeMeds, language),
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                seniorMode ? 'min-h-[48px]' : 'min-h-[42px]'
              } ${
                speakingTargetId === 'all'
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {speakingTargetId === 'all' ? (
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
              )}
              <span>{speakingTargetId === 'all' ? stopLabel : listenLabel}</span>
            </button>

            <button
              type="button"
              data-testid="med-add-btn"
              onClick={openAddModal}
              className={`inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-4 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                seniorMode ? 'min-h-[48px]' : 'min-h-[42px]'
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isDoctorOrAdmin ? t.medications.prescribeMedicine : t.medications.addMedicine}</span>
            </button>
          </div>
        </div>

        {/* Clean 3-Column Portal Summary Strip */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4 md:grid-cols-3">
          <div className="space-y-2 md:pr-4 md:border-r md:border-slate-100 dark:md:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">
                {isViewingToday ? "Today's Adherence" : `${selectedDayMeta.label} Adherence`}
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {adherencePct}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Today's medication adherence"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={adherencePct}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
            >
              <div
                data-testid="med-adherence-progress-fill"
                className="h-full rounded-full bg-[#0F766E] dark:bg-teal-400 transition-all duration-300"
                style={{ width: `${adherencePct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {dayTakenCount} taken · {dayPendingCount} remaining · {daySkippedCount} skipped
            </p>
          </div>

          <div className="space-y-1.5 md:px-2 md:border-r md:border-slate-100 dark:md:border-slate-800">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {isViewingToday ? 'Next Dose Due' : 'Selected Day Summary'}
            </p>
            {nextPendingDose ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {nextPendingDose.med.medicineName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {nextPendingDose.slot} · {MEAL_META[nextPendingDose.med.mealTiming].label}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="med-next-dose-take-btn"
                  disabled={busyKey === `${nextPendingDose.med.id}:${nextPendingDose.slot}`}
                  onClick={() =>
                    void runMedAction(
                      `${nextPendingDose.med.id}:${nextPendingDose.slot}`,
                      () =>
                        onLogIntake(
                          nextPendingDose.med.id,
                          'taken',
                          nextPendingDose.slotTime,
                        ),
                    )
                  }
                  className="min-h-[40px] rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-3.5 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Take Now
                </button>
              </div>
            ) : isViewingToday && totalScheduledForDay > 0 ? (
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>All scheduled doses logged today</span>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isViewingToday
                  ? 'Add a daily medicine to see upcoming doses.'
                  : `${dayTakenCount} taken and ${daySkippedCount} skipped on ${selectedDayMeta.label}.`}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 md:pl-2">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Reminders &amp; Vault Sync
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {activePushCount} alert{activePushCount === 1 ? '' : 's'} active
              </p>
              <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">{pushPermissionLabel}</span>
              </p>
            </div>
            {pushPermission === 'default' && (
              <button
                type="button"
                onClick={() => void runMedAction('push-permission', onRequestPushPermission)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <BellRing className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                Enable
              </button>
            )}
          </div>
        </div>

        {/* 7-Day Interactive Patient Portal Date Scroller */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Select day to inspect doses"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full"
          >
            {lastSevenDays.map((day) => {
              const selected = day.key === selectedDateKey;
              const stats = sevenDaySummary[day.key] || { taken: 0, skipped: 0 };
              const hasActivity = stats.taken > 0 || stats.skipped > 0;
              return (
                <button
                  key={day.key}
                  type="button"
                  data-testid={`med-day-btn-${day.isToday ? 'today' : day.key}`}
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedDateKey(day.key);
                    setPortalView('checklist');
                  }}
                  className={`flex min-h-[58px] min-w-[54px] flex-col items-center justify-center rounded-2xl border px-2.5 py-1.5 text-center transition-colors shrink-0 ${
                    selected
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:border-teal-500/60'
                  }`}
                >
                  <span
                    className={`text-[10px] font-semibold ${
                      selected ? 'text-teal-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day.isToday ? 'Today' : day.weekday}
                  </span>
                  <span className="text-sm font-bold tabular-nums leading-tight mt-0.5">
                    {day.dayNum}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-1 text-[10px] font-semibold tabular-nums ${
                      selected
                        ? 'text-teal-100'
                        : stats.taken > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {hasActivity ? `${stats.taken}✓` : '—'}
                  </span>
                </button>
              );
            })}
          </div>

          {isDoctorOrAdmin && patientOptions.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedPatientFilter('all')}
                className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap ${
                  selectedPatientFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                All Patients
              </button>
              {patientOptions.map((pat) => (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => setSelectedPatientFilter(pat.id)}
                  className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap ${
                    selectedPatientFilter === pat.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {pat.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {actionError && (
        <div
          role="alert"
          data-testid="med-action-error"
          className="flex items-center justify-between gap-3 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss medication error"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Clean Segmented Portal Tabs */}
      <div
        role="tablist"
        aria-label="Medication portal sections"
        className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F4F8F6] dark:bg-slate-900 p-1.5"
      >
        {[
          {
            id: 'checklist' as const,
            label: isViewingToday
              ? `Today's Schedule (${dayPendingCount} due)`
              : `${selectedDayMeta.label} Schedule`,
          },
          {
            id: 'medicines' as const,
            label: `My Prescriptions (${filteredMedications.length})`,
          },
          {
            id: 'history' as const,
            label: `Dose History (${filteredLogs.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={portalView === tab.id}
            data-testid={`med-view-tab-${tab.id}`}
            onClick={() => setPortalView(tab.id)}
            className={`min-h-[42px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              portalView === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {portalView === 'checklist' && (
        <MedicationScheduleTab
          isViewingToday={isViewingToday}
          selectedDayLabel={selectedDayMeta.label}
          doseStatusFilter={doseStatusFilter}
          onDoseStatusFilterChange={setDoseStatusFilter}
          dayChecklistItems={dayChecklistItems}
          filteredChecklistItems={filteredChecklistItems}
          isDoctorOrAdmin={isDoctorOrAdmin}
          seniorMode={seniorMode}
          language={language}
          listenLabel={listenLabel}
          stopLabel={stopLabel}
          speakingTargetId={speakingTargetId}
          busyKey={busyKey}
          noteOpenByKey={noteOpenByKey}
          intakeNoteByMed={intakeNoteByMed}
          onOpenAddModal={openAddModal}
          onZoomPhoto={setZoomedPhotoMed}
          onToggleSpeak={handleToggleSpeak}
          onToggleNoteOpen={(key) =>
            setNoteOpenByKey((prev) => ({ ...prev, [key]: !prev[key] }))
          }
          onChangeIntakeNote={(medId, value) =>
            setIntakeNoteByMed((prev) => ({ ...prev, [medId]: value }))
          }
          onClearIntakeNote={(medId, key) => {
            setIntakeNoteByMed((prev) => ({ ...prev, [medId]: '' }));
            setNoteOpenByKey((prev) => ({ ...prev, [key]: false }));
          }}
          onRunMedAction={runMedAction}
          onLogIntake={onLogIntake}
        />
      )}

      {portalView === 'medicines' && (
        <MedicationPrescriptionsTab
          medSearch={medSearch}
          onMedSearchChange={setMedSearch}
          medFilter={medFilter}
          onMedFilterChange={setMedFilter}
          prescriptionsList={prescriptionsList}
          busyKey={busyKey}
          confirmDeleteId={confirmDeleteId}
          onSetConfirmDeleteId={setConfirmDeleteId}
          onZoomPhoto={setZoomedPhotoMed}
          onOpenExistingPhotoModal={(med) =>
            setPhotoModalTarget({ mode: 'existing', medication: med })
          }
          onOpenEditModal={openEditModal}
          hasUpdateHandler={Boolean(onUpdateMedication)}
          onDeleteMedication={onDeleteMedication}
          onTogglePush={onTogglePush}
          onToggleActive={onToggleActive}
          onTriggerTestPush={onTriggerTestPush}
          onRunMedAction={runMedAction}
        />
      )}

      {portalView === 'history' && (
        <MedicationHistoryTab
          historyList={historyList}
          historySearch={historySearch}
          onHistorySearchChange={setHistorySearch}
          historyFilter={historyFilter}
          onHistoryFilterChange={setHistoryFilter}
          onExportCsv={handleExportHistoryCsv}
        />
      )}

      <MedicationFormModal
        open={formOpen}
        editingMed={editingMed}
        currentUser={currentUser}
        isDoctorOrAdmin={isDoctorOrAdmin}
        patientOptions={patientOptions}
        medicineName={medicineName}
        onMedicineNameChange={setMedicineName}
        dosage={dosage}
        onDosageChange={setDosage}
        frequency={frequency}
        onFrequencyChange={handleFrequencyChange}
        mealTiming={mealTiming}
        onMealTimingChange={setMealTiming}
        reminderTimes={reminderTimes}
        newTimeSlot={newTimeSlot}
        onNewTimeSlotChange={setNewTimeSlot}
        onAddTimeSlot={handleAddTimeSlot}
        onRemoveTimeSlot={handleRemoveTimeSlot}
        pushEnabled={pushEnabled}
        onPushEnabledChange={setPushEnabled}
        prescribedBy={prescribedBy}
        onPrescribedByChange={setPrescribedBy}
        instructions={instructions}
        onInstructionsChange={setInstructions}
        targetPatientId={targetPatientId}
        onTargetPatientIdChange={setTargetPatientId}
        targetFamilyMemberId={targetFamilyMemberId}
        onTargetFamilyMemberIdChange={setTargetFamilyMemberId}
        draftPackagingPhotoUrl={draftPackagingPhotoUrl}
        onOpenDraftPhotoModal={() => setPhotoModalTarget({ mode: 'draft' })}
        onClearDraftPhoto={() => setDraftPackagingPhotoUrl(null)}
        saving={saving}
        formError={formError}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmitForm}
      />

      <MedicationPhotoModal
        open={Boolean(photoModalTarget)}
        medicineLabel={
          photoModalTarget?.mode === 'existing'
            ? `${photoModalTarget.medication.medicineName} (${photoModalTarget.medication.dosage})`
            : medicineName.trim() || 'New Daily Medicine'
        }
        initialPhotoUrl={
          photoModalTarget?.mode === 'existing'
            ? photoModalTarget.medication.packagingPhotoUrl || null
            : draftPackagingPhotoUrl
        }
        onClose={() => setPhotoModalTarget(null)}
        onSavePhoto={async (photoDataUrl) => {
          if (photoModalTarget?.mode === 'draft') {
            setDraftPackagingPhotoUrl(photoDataUrl);
            return;
          }
          if (photoModalTarget?.mode === 'existing') {
            await onUpdateMedicationPhoto(photoModalTarget.medication.id, photoDataUrl);
          }
        }}
      />

      <MedicationPhotoZoomModal
        medication={zoomedPhotoMed}
        onClose={() => setZoomedPhotoMed(null)}
        onReplace={(med) => {
          setZoomedPhotoMed(null);
          setPhotoModalTarget({ mode: 'existing', medication: med });
        }}
      />
    </div>
  );
};
