import React from 'react';
import { Check, MessageSquarePlus, Plus, Square, Volume2 } from 'lucide-react';
import { CareEmptyState } from '../CareEmptyState.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import { buildSingleMedicationSpeechText } from '../../utils/speechReader.ts';
import type { AppLanguage } from '../../utils/i18n.ts';
import type {
  MedicationIntakeStatus,
  MedicationPlan,
} from '../../types/grow-life.ts';
import {
  DAY_PERIOD_META,
  MEAL_META,
  type DayChecklistItem,
  type DayPeriod,
} from './medicationConstants.tsx';

interface MedicationScheduleTabProps {
  isViewingToday: boolean;
  selectedDayLabel: string;
  doseStatusFilter: 'all' | 'pending' | 'taken' | 'skipped';
  onDoseStatusFilterChange: (status: 'all' | 'pending' | 'taken' | 'skipped') => void;
  dayChecklistItems: DayChecklistItem[];
  filteredChecklistItems: DayChecklistItem[];
  isDoctorOrAdmin: boolean;
  seniorMode: boolean;
  language: AppLanguage;
  listenLabel: string;
  stopLabel: string;
  speakingTargetId: string | null;
  busyKey: string | null;
  noteOpenByKey: Record<string, boolean>;
  intakeNoteByMed: Record<string, string>;
  onOpenAddModal: () => void;
  onZoomPhoto: (med: MedicationPlan) => void;
  onToggleSpeak: (targetId: string, text: string) => void;
  onToggleNoteOpen: (key: string) => void;
  onChangeIntakeNote: (medId: string, value: string) => void;
  onClearIntakeNote: (medId: string, key: string) => void;
  onRunMedAction: (key: string, fn: () => Promise<void>) => Promise<void>;
  onLogIntake: (
    medicationId: string,
    status: MedicationIntakeStatus,
    scheduledTime?: string,
    note?: string,
  ) => Promise<void>;
}

export const MedicationScheduleTab: React.FC<MedicationScheduleTabProps> = ({
  isViewingToday,
  selectedDayLabel,
  doseStatusFilter,
  onDoseStatusFilterChange,
  dayChecklistItems,
  filteredChecklistItems,
  isDoctorOrAdmin,
  seniorMode,
  language,
  listenLabel,
  stopLabel,
  speakingTargetId,
  busyKey,
  noteOpenByKey,
  intakeNoteByMed,
  onOpenAddModal,
  onZoomPhoto,
  onToggleSpeak,
  onToggleNoteOpen,
  onChangeIntakeNote,
  onClearIntakeNote,
  onRunMedAction,
  onLogIntake,
}) => (
  <section
    data-testid="med-today-checklist"
    className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5"
  >
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          {isViewingToday ? "Today's Dose Schedule" : `Schedule for ${selectedDayLabel}`}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
          {isViewingToday
            ? 'Check off each medicine as you take it. Updates sync directly with your care team.'
            : 'Reviewing historical intake records for this day.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(['all', 'pending', 'taken', 'skipped'] as const).map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={doseStatusFilter === status}
            data-testid={`med-status-filter-${status}`}
            onClick={() => onDoseStatusFilterChange(status)}
            className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
              doseStatusFilter === status
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {status === 'pending' ? (isViewingToday ? 'Due Today' : 'Unlogged') : status}
          </button>
        ))}
      </div>
    </div>

    {dayChecklistItems.length === 0 ? (
      <CareEmptyState
        illustration="medications"
        testId="med-schedule-empty-state"
        title="No active medicines scheduled"
        description="Add your daily prescriptions to track doses, set bell alerts, and share adherence with your doctor."
        action={
          <button
            type="button"
            data-ripple="emerald"
            onClick={() => {
              triggerHapticTap('light');
              onOpenAddModal();
            }}
            className="grow-life-ripple grow-life-press min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-4 text-xs font-semibold text-white"
          >
            <Plus className="w-4 h-4" />
            Add First Medicine
          </button>
        }
      />
    ) : filteredChecklistItems.length === 0 ? (
      <CareEmptyState
        illustration="medications"
        compact
        testId="med-schedule-filtered-empty-state"
        title={`No doses match this filter for ${selectedDayLabel.toLowerCase()}.`}
        description="Switch the filter above to see the rest of your schedule for the day."
      />
    ) : (
      <div className="space-y-6">
        {(['morning', 'afternoon', 'evening', 'night', 'prn'] as DayPeriod[]).map((period) => {
          const group = filteredChecklistItems.filter((i) => i.period === period);
          if (group.length === 0) return null;
          const meta = DAY_PERIOD_META[period];
          return (
            <div key={period} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  {meta.icon}
                  <span className={`text-sm font-bold ${meta.textClass}`}>{meta.label}</span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {meta.timeRange}
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {group.map((entry) => {
                  const mealMeta = MEAL_META[entry.med.mealTiming];
                  const taken = entry.log?.status === 'taken';
                  const skipped = entry.log?.status === 'skipped';
                  const isBusy = busyKey === entry.key;
                  const isNoteOpen = Boolean(noteOpenByKey[entry.key]);

                  return (
                    <div
                      key={entry.key}
                      data-testid={`med-checklist-row-${entry.med.id}-${entry.slot}`}
                      className="py-3.5 first:pt-2 last:pb-1 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                          <span
                            className={`font-mono text-xs font-bold tabular-nums w-[54px] shrink-0 pt-0.5 sm:pt-0 ${
                              taken
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : skipped
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {entry.slot === 'PRN' ? 'PRN' : entry.slot}
                          </span>

                          {entry.med.packagingPhotoUrl ? (
                            <button
                              type="button"
                              onClick={() => onZoomPhoto(entry.med)}
                              aria-label={`View packaging photo for ${entry.med.medicineName}`}
                              className="h-11 w-11 overflow-hidden rounded-xl border border-[#DCE5DF] dark:border-slate-700 shrink-0"
                            >
                              <img
                                src={entry.med.packagingPhotoUrl}
                                alt={`${entry.med.medicineName} packaging`}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </button>
                          ) : null}

                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {entry.med.medicineName}{' '}
                              <span className="font-medium text-slate-500 dark:text-slate-400">
                                · {entry.med.dosage}
                              </span>
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                              <span className={`inline-flex items-center gap-1 font-medium ${mealMeta.textClass}`}>
                                {mealMeta.icon}
                                {mealMeta.label}
                              </span>
                              {entry.med.familyMemberName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>For {entry.med.familyMemberName}</span>
                                </>
                              )}
                              {isDoctorOrAdmin && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{entry.med.patientName}</span>
                                </>
                              )}
                              {taken && entry.log && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                    Taken at{' '}
                                    {new Date(entry.log.takenAt).toLocaleTimeString('en-IN', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </>
                              )}
                              {skipped && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                                    Skipped
                                  </span>
                                </>
                              )}
                            </div>
                            {entry.med.instructions && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                                {entry.med.instructions}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            data-testid={
                              entry.isFirstForMed
                                ? `listen-medication-${entry.med.id}`
                                : undefined
                            }
                            aria-pressed={speakingTargetId === entry.med.id}
                            aria-label={
                              speakingTargetId === entry.med.id
                                ? `Stop reading ${entry.med.medicineName}`
                                : `Listen to ${entry.med.medicineName} reminder in ${language}`
                            }
                            onClick={() =>
                              onToggleSpeak(
                                entry.med.id,
                                buildSingleMedicationSpeechText(entry.med, language),
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              seniorMode ? 'min-h-[48px]' : 'min-h-[40px]'
                            } ${
                              speakingTargetId === entry.med.id
                                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                                : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                            }`}
                          >
                            {speakingTargetId === entry.med.id ? (
                              <Square className="w-3 h-3 fill-current shrink-0" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                            )}
                            <span>{speakingTargetId === entry.med.id ? stopLabel : listenLabel}</span>
                          </button>

                          {isViewingToday ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onToggleNoteOpen(entry.key)}
                                aria-label={`Add intake note for ${entry.med.medicineName}`}
                                title="Add note for doctor"
                                className={`flex items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${
                                  seniorMode ? 'min-h-[48px] min-w-[48px]' : 'min-h-[40px] min-w-[40px]'
                                }`}
                              >
                                <MessageSquarePlus className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                data-ripple="emerald"
                                disabled={isBusy}
                                onClick={() => {
                                  triggerHapticTap('success');
                                  void onRunMedAction(entry.key, async () => {
                                    await onLogIntake(
                                      entry.med.id,
                                      'taken',
                                      entry.slotTime,
                                      intakeNoteByMed[entry.med.id]?.trim() || undefined,
                                    );
                                    onClearIntakeNote(entry.med.id, entry.key);
                                  });
                                }}
                                className={`grow-life-ripple grow-life-press inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                                  seniorMode ? 'min-h-[48px]' : 'min-h-[42px]'
                                } ${
                                  taken
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                    : 'bg-[#0F766E] hover:bg-[#0D625B] text-white'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>{isBusy ? 'Saving…' : taken ? 'Taken ✓' : 'Mark Taken'}</span>
                              </button>
                              <button
                                type="button"
                                data-ripple="neutral"
                                disabled={isBusy}
                                onClick={() => {
                                  triggerHapticTap('warning');
                                  void onRunMedAction(entry.key, async () => {
                                    await onLogIntake(
                                      entry.med.id,
                                      'skipped',
                                      entry.slotTime,
                                      intakeNoteByMed[entry.med.id]?.trim() || undefined,
                                    );
                                    onClearIntakeNote(entry.med.id, entry.key);
                                  });
                                }}
                                className={`grow-life-ripple grow-life-press rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap ${
                                  seniorMode ? 'min-h-[48px]' : 'min-h-[42px]'
                                }`}
                              >
                                Skip
                              </button>
                            </>
                          ) : (
                            <span
                              className={`text-xs font-semibold ${
                                taken
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : skipped
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {taken ? 'Taken' : skipped ? 'Skipped' : 'Not logged'}
                            </span>
                          )}
                        </div>
                      </div>

                      {isNoteOpen && isViewingToday && (
                        <input
                          type="text"
                          value={intakeNoteByMed[entry.med.id] || ''}
                          onChange={(e) => onChangeIntakeNote(entry.med.id, e.target.value)}
                          maxLength={200}
                          placeholder="Optional note for your doctor (e.g. taken with warm water)…"
                          className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none min-h-[40px]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    )}
  </section>
);
