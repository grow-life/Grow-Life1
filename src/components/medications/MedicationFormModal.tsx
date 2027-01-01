import React from 'react';
import { Camera, Clock, Image as ImageIcon, X } from 'lucide-react';
import type {
  MedicationFrequency,
  MedicationMealTiming,
  MedicationPlan,
  UserProfile,
} from '../../types/grow-life.ts';

interface MedicationFormModalProps {
  open: boolean;
  editingMed: MedicationPlan | null;
  currentUser: UserProfile;
  isDoctorOrAdmin: boolean;
  patientOptions: Array<{ id: string; name: string }>;
  medicineName: string;
  onMedicineNameChange: (val: string) => void;
  dosage: string;
  onDosageChange: (val: string) => void;
  frequency: MedicationFrequency;
  onFrequencyChange: (val: MedicationFrequency) => void;
  mealTiming: MedicationMealTiming;
  onMealTimingChange: (val: MedicationMealTiming) => void;
  reminderTimes: string[];
  newTimeSlot: string;
  onNewTimeSlotChange: (val: string) => void;
  onAddTimeSlot: () => void;
  onRemoveTimeSlot: (slot: string) => void;
  pushEnabled: boolean;
  onPushEnabledChange: (val: boolean) => void;
  prescribedBy: string;
  onPrescribedByChange: (val: string) => void;
  instructions: string;
  onInstructionsChange: (val: string) => void;
  targetPatientId: string;
  onTargetPatientIdChange: (val: string) => void;
  targetFamilyMemberId: string;
  onTargetFamilyMemberIdChange: (val: string) => void;
  draftPackagingPhotoUrl: string | null;
  onOpenDraftPhotoModal: () => void;
  onClearDraftPhoto: () => void;
  saving: boolean;
  formError: string | null;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const MedicationFormModal: React.FC<MedicationFormModalProps> = ({
  open,
  editingMed,
  currentUser,
  isDoctorOrAdmin,
  patientOptions,
  medicineName,
  onMedicineNameChange,
  dosage,
  onDosageChange,
  frequency,
  onFrequencyChange,
  mealTiming,
  onMealTimingChange,
  reminderTimes,
  newTimeSlot,
  onNewTimeSlotChange,
  onAddTimeSlot,
  onRemoveTimeSlot,
  pushEnabled,
  onPushEnabledChange,
  prescribedBy,
  onPrescribedByChange,
  instructions,
  onInstructionsChange,
  targetPatientId,
  onTargetPatientIdChange,
  targetFamilyMemberId,
  onTargetFamilyMemberIdChange,
  draftPackagingPhotoUrl,
  onOpenDraftPhotoModal,
  onClearDraftPhoto,
  saving,
  formError,
  onClose,
  onSubmit,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={editingMed ? 'Edit medicine schedule' : 'Add daily medicine'}
        onSubmit={onSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingMed ? `Edit ${editingMed.medicineName}` : 'Add Daily Medicine'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set dosage, meal timing, and daily reminder alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close medicine form"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Medicine Name
            </span>
            <input
              type="text"
              value={medicineName}
              onChange={(e) => onMedicineNameChange(e.target.value)}
              placeholder="e.g. Metformin 500mg"
              required
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Dosage
            </span>
            <input
              type="text"
              value={dosage}
              onChange={(e) => onDosageChange(e.target.value)}
              placeholder="e.g. 1 tablet"
              required
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Meal Timing
            </span>
            <select
              value={mealTiming}
              onChange={(e) => onMealTimingChange(e.target.value as MedicationMealTiming)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F766E] focus:outline-none min-h-[44px]"
            >
              <option value="after_food">After Food</option>
              <option value="before_food">Before Food</option>
              <option value="with_food">With Food</option>
              <option value="anytime">Anytime</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Frequency
            </span>
            <select
              value={frequency}
              onChange={(e) => onFrequencyChange(e.target.value as MedicationFrequency)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F766E] focus:outline-none min-h-[44px]"
            >
              <option value="once_daily">Once Daily</option>
              <option value="twice_daily">Twice Daily</option>
              <option value="thrice_daily">Thrice Daily</option>
              <option value="as_needed">As Needed (PRN)</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Prescribed By
            </span>
            <input
              type="text"
              value={prescribedBy}
              onChange={(e) => onPrescribedByChange(e.target.value)}
              placeholder="Dr. Meera Nair, MD"
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none min-h-[44px]"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Instructions
            </span>
            <input
              type="text"
              value={instructions}
              onChange={(e) => onInstructionsChange(e.target.value)}
              placeholder="e.g. Take with warm water after breakfast"
              className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none min-h-[44px]"
            />
          </label>

          {!editingMed && isDoctorOrAdmin && patientOptions.length > 0 && (
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Prescribe For Patient
              </span>
              <select
                data-testid="med-target-patient-select"
                value={targetPatientId}
                onChange={(e) => onTargetPatientIdChange(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F766E] focus:outline-none min-h-[44px]"
              >
                <option value={currentUser.id}>Self ({currentUser.name})</option>
                {patientOptions
                  .filter((p) => p.id !== currentUser.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}

          {!editingMed &&
            (!isDoctorOrAdmin || targetPatientId === currentUser.id) &&
            (currentUser.familyMembers || []).length > 0 && (
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Family Profile
              </span>
              <select
                value={targetFamilyMemberId}
                onChange={(e) => onTargetFamilyMemberIdChange(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0F766E] focus:outline-none min-h-[44px]"
              >
                <option value="self">Self ({currentUser.name})</option>
                {(currentUser.familyMembers || []).map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.name} ({fam.relationship} · {fam.ageYears}y)
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Reminder times */}
        <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Daily Reminder Times ({reminderTimes.length}/4)
            </span>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pushEnabled}
                onChange={(e) => onPushEnabledChange(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
              />
              Enable reminder notifications
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {reminderTimes.map((slot) => (
              <span
                key={slot}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
              >
                <Clock className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                {slot}
                <button
                  type="button"
                  onClick={() => onRemoveTimeSlot(slot)}
                  aria-label={`Remove ${slot}`}
                  className="text-slate-400 hover:text-rose-600 font-sans font-bold"
                >
                  ×
                </button>
              </span>
            ))}
            {reminderTimes.length < 4 && (
              <div className="inline-flex items-center gap-1.5">
                <input
                  type="time"
                  value={newTimeSlot}
                  onChange={(e) => onNewTimeSlotChange(e.target.value)}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-white min-h-[38px]"
                />
                <button
                  type="button"
                  onClick={onAddTimeSlot}
                  className="min-h-[38px] rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  + Add Time
                </button>
              </div>
            )}
          </div>
        </div>

        {!editingMed && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex items-center gap-3 min-w-0">
              {draftPackagingPhotoUrl ? (
                <img
                  src={draftPackagingPhotoUrl}
                  alt="Draft medication packaging"
                  className="h-12 w-12 rounded-xl border border-[#DCE5DF] dark:border-slate-700 object-cover shrink-0"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-slate-400 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Packaging Photo (Optional)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Helps you recognize the strip or bottle quickly
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenDraftPhotoModal}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <Camera className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                {draftPackagingPhotoUrl ? 'Retake' : 'Add Photo'}
              </button>
              {draftPackagingPhotoUrl && (
                <button
                  type="button"
                  onClick={onClearDraftPhoto}
                  className="min-h-[40px] rounded-xl px-2.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-5 text-xs font-semibold text-white disabled:opacity-60"
          >
            {saving ? 'Saving…' : editingMed ? 'Save Changes' : 'Save Medicine'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface MedicationPhotoZoomModalProps {
  medication: MedicationPlan | null;
  onClose: () => void;
  onReplace: (med: MedicationPlan) => void;
}

export const MedicationPhotoZoomModal: React.FC<MedicationPhotoZoomModalProps> = ({
  medication,
  onClose,
  onReplace,
}) => {
  if (!medication?.packagingPhotoUrl) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#0F766E] dark:text-teal-400">
              Packaging Reference Photo
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {medication.medicineName} · {medication.dosage}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close packaging photo preview"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800">
          <img
            src={medication.packagingPhotoUrl}
            alt={`${medication.medicineName} packaging full view`}
            referrerPolicy="no-referrer"
            className="w-full max-h-[60vh] object-contain"
          />
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => onReplace(medication)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Camera className="w-4 h-4" />
            Retake / Replace
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-4 text-xs font-semibold text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
