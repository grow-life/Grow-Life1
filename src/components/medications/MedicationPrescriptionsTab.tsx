import React from 'react';
import {
  Bell,
  BellOff,
  Camera,
  Clock,
  Edit3,
  PauseCircle,
  PlayCircle,
  Search,
  Send,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import type { MedicationPlan } from '../../types/grow-life.ts';
import { CareEmptyState } from '../CareEmptyState.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import { FREQ_LABELS, MEAL_META } from './medicationConstants.tsx';

interface MedicationPrescriptionsTabProps {
  medSearch: string;
  onMedSearchChange: (val: string) => void;
  medFilter: 'all' | 'active' | 'paused';
  onMedFilterChange: (val: 'all' | 'active' | 'paused') => void;
  prescriptionsList: MedicationPlan[];
  busyKey: string | null;
  confirmDeleteId: string | null;
  onSetConfirmDeleteId: (id: string | null) => void;
  onZoomPhoto: (med: MedicationPlan) => void;
  onOpenExistingPhotoModal: (med: MedicationPlan) => void;
  onOpenEditModal: (med: MedicationPlan) => void;
  hasUpdateHandler: boolean;
  onDeleteMedication?: (medicationId: string) => Promise<void>;
  onTogglePush: (medicationId: string, pushEnabled: boolean) => Promise<void>;
  onToggleActive: (medicationId: string, active: boolean) => Promise<void>;
  onTriggerTestPush: (medicationId: string) => Promise<void>;
  onRunMedAction: (key: string, fn: () => Promise<void>) => Promise<void>;
}

export const MedicationPrescriptionsTab: React.FC<MedicationPrescriptionsTabProps> = ({
  medSearch,
  onMedSearchChange,
  medFilter,
  onMedFilterChange,
  prescriptionsList,
  busyKey,
  confirmDeleteId,
  onSetConfirmDeleteId,
  onZoomPhoto,
  onOpenExistingPhotoModal,
  onOpenEditModal,
  hasUpdateHandler,
  onDeleteMedication,
  onTogglePush,
  onToggleActive,
  onTriggerTestPush,
  onRunMedAction,
}) => (
  <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#ECF2EE]/80 dark:bg-slate-800/55 p-3">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={medSearch}
          onChange={(e) => onMedSearchChange(e.target.value)}
          placeholder="Search medicine, dosage, or doctor…"
          className="w-full rounded-xl bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 ring-1 ring-inset ring-[#DCE5DF] dark:ring-slate-700 focus:ring-[#0F766E] focus:outline-none min-h-[40px]"
        />
      </div>
      <div className="flex items-center gap-1.5">
        {(['all', 'active', 'paused'] as const).map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={medFilter === status}
            onClick={() => onMedFilterChange(status)}
            className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold capitalize whitespace-nowrap ${
              medFilter === status
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {status}
          </button>
        ))}
      </div>
    </div>

    {prescriptionsList.length === 0 ? (
      <CareEmptyState
        illustration="medications"
        compact
        testId="med-prescriptions-empty-state"
        title="No medicines match your current search or filter."
        description="Try clearing the search box or switching between All, Active, and Paused."
      />
    ) : (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {prescriptionsList.map((med) => {
          const meal = MEAL_META[med.mealTiming];
          const isConfirmingDelete = confirmDeleteId === med.id;
          return (
            <article
              key={med.id}
              data-testid={`med-prescription-card-${med.id}`}
              className={`rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 transition-opacity ${
                med.active ? '' : 'opacity-70'
              }`}
            >
              <div className="flex items-start gap-3.5">
                {med.packagingPhotoUrl ? (
                  <button
                    type="button"
                    onClick={() => onZoomPhoto(med)}
                    aria-label={`Inspect packaging photo for ${med.medicineName}`}
                    className="group relative h-14 w-14 overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-slate-700 shrink-0"
                  >
                    <img
                      src={med.packagingPhotoUrl}
                      alt={`${med.medicineName} packaging`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                      <ZoomIn className="w-4 h-4" />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenExistingPhotoModal(med)}
                    title="Add packaging photo"
                    className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-[#F9FBFA] dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:border-[#0F766E] shrink-0"
                  >
                    <Camera className="w-4 h-4" />
                    <span className="text-[10px] font-medium mt-0.5">Photo</span>
                  </button>
                )}

                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className={`font-semibold ${meal.textClass}`}>{meal.label}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{FREQ_LABELS[med.frequency]}</span>
                    {!med.active && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">Paused</span>
                      </>
                    )}
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white truncate">
                    {med.medicineName}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {med.dosage}
                    {med.prescribedBy ? ` · ${med.prescribedBy}` : ''}
                  </p>
                  {med.familyMemberName && (
                    <p className="mt-0.5 text-xs font-medium text-teal-700 dark:text-teal-400">
                      Profile: {med.familyMemberName}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  <Clock className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                  {med.reminderTimes.length > 0 ? med.reminderTimes.join(' · ') : 'As Needed (PRN)'}
                </span>
                {med.instructions && <span className="truncate">{med.instructions}</span>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-ripple={med.pushEnabled ? 'amber' : 'emerald'}
                    disabled={busyKey === `push-${med.id}`}
                    onClick={() => {
                      triggerHapticTap(med.pushEnabled ? 'warning' : 'selection');
                      void onRunMedAction(`push-${med.id}`, () =>
                        onTogglePush(med.id, !med.pushEnabled),
                      );
                    }}
                    className="grow-life-ripple grow-life-press min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {med.pushEnabled ? (
                      <Bell className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                    ) : (
                      <BellOff className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>{med.pushEnabled ? 'Alerts On' : 'Muted'}</span>
                  </button>

                  <button
                    type="button"
                    data-ripple="amber"
                    disabled={busyKey === `ring-${med.id}`}
                    onClick={() => {
                      triggerHapticTap('medium');
                      void onRunMedAction(`ring-${med.id}`, () => onTriggerTestPush(med.id));
                    }}
                    className="grow-life-ripple grow-life-press min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Test Alert</span>
                  </button>

                  <button
                    type="button"
                    data-ripple="neutral"
                    disabled={busyKey === `active-${med.id}`}
                    onClick={() => {
                      triggerHapticTap('selection');
                      void onRunMedAction(`active-${med.id}`, () =>
                        onToggleActive(med.id, !med.active),
                      );
                    }}
                    className="grow-life-ripple grow-life-press min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {med.active ? (
                      <PauseCircle className="w-3.5 h-3.5" />
                    ) : (
                      <PlayCircle className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                    )}
                    <span>{med.active ? 'Pause' : 'Resume'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {hasUpdateHandler && (
                    <button
                      type="button"
                      data-testid={`med-edit-btn-${med.id}`}
                      onClick={() => onOpenEditModal(med)}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                  {onDeleteMedication && !isConfirmingDelete && (
                    <button
                      type="button"
                      data-testid={`med-delete-btn-${med.id}`}
                      onClick={() => onSetConfirmDeleteId(med.id)}
                      aria-label={`Remove ${med.medicineName}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-rose-700 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  {onDeleteMedication && isConfirmingDelete && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid={`med-confirm-delete-${med.id}`}
                        disabled={busyKey === `del-${med.id}`}
                        onClick={() => {
                          triggerHapticTap('warning');
                          void onRunMedAction(`del-${med.id}`, async () => {
                            await onDeleteMedication(med.id);
                            onSetConfirmDeleteId(null);
                          });
                        }}
                        className="grow-life-ripple grow-life-press min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-700 px-3 text-xs font-semibold text-white"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetConfirmDeleteId(null)}
                        className="min-h-[38px] rounded-xl border border-[#DCE5DF] dark:border-slate-700 px-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Keep
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    )}
  </section>
);
