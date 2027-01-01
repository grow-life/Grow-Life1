import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Check,
  ClipboardCopy,
  Edit3,
  FileText,
  Pill,
  Plus,
  RotateCcw,
  Square,
  Stethoscope,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { OfflineSavedNote } from './OfflineSavedNote.tsx';
import {
  buildConsultationSpeechText,
  speakTextInLanguage,
  stopSpeech,
} from '../utils/speechReader.ts';
import type {
  ClinicalConsultationSummary,
  ServiceCategoryId,
  VisitPrescriptionItem,
  VisitRecord,
} from '../types/grow-life.ts';

export function resolveVisitConsultationSummary(
  visit: VisitRecord,
): ClinicalConsultationSummary | null {
  if (visit.consultationSummary) {
    return visit.consultationSummary;
  }

  const hasLegacySummary = Boolean(visit.clinicalSummary?.trim());
  const hasLegacyMeds = Boolean(
    visit.medicationsDispensed && visit.medicationsDispensed.length > 0,
  );
  if (!hasLegacySummary && !hasLegacyMeds && visit.status !== 'completed') {
    return null;
  }

  return {
    diagnosis:
      visit.clinicalSummary?.trim() ||
      `${visit.serviceName} clinical evaluation completed`,
    clinicalFindings: visit.symptomsNote || undefined,
    prescriptions: (visit.medicationsDispensed || []).map((item) => ({
      medication: item,
      dosage: 'As prescribed',
      frequency: 'Per clinician schedule',
      duration: 'As advised',
    })),
    followUpInstructions:
      'Continue prescribed care plan and contact your assigned clinician via Grow-Life chat or book a follow-up visit if symptoms persist.',
    recordedByName: visit.staffName,
    recordedByRole: visit.staffRole,
    recordedAt: visit.scheduledAt || visit.createdAt,
  };
}

export interface SaveConsultationSummaryInput {
  diagnosis: string;
  clinicalFindings?: string;
  vitalsSnapshot?: string;
  prescriptions: VisitPrescriptionItem[];
  followUpInstructions: string;
  followUpDueAt?: string;
  warningSigns?: string;
}

interface ClinicalConsultationSummaryCardProps {
  visit: VisitRecord;
  canEdit?: boolean;
  offlineUpdatedAt?: string | null;
  onSaveSummary?: (
    visitId: string,
    payload: SaveConsultationSummaryInput,
  ) => Promise<void>;
  onBookFollowUp?: (serviceId: ServiceCategoryId) => void;
  onBookAgain?: (visit: VisitRecord) => void;
}

export const ClinicalConsultationSummaryCard: React.FC<
  ClinicalConsultationSummaryCardProps
> = ({ visit, canEdit = false, offlineUpdatedAt, onSaveSummary, onBookFollowUp, onBookAgain }) => {
  const { language, seniorMode } = useLanguage();
  const summary = resolveVisitConsultationSummary(visit);

  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const [diagnosisDraft, setDiagnosisDraft] = useState(
    summary?.diagnosis || '',
  );
  const [findingsDraft, setFindingsDraft] = useState(
    summary?.clinicalFindings || '',
  );
  const [vitalsDraft, setVitalsDraft] = useState(summary?.vitalsSnapshot || '');
  const [followUpDraft, setFollowUpDraft] = useState(
    summary?.followUpInstructions || '',
  );
  const [followUpDateDraft, setFollowUpDateDraft] = useState(
    summary?.followUpDueAt ? summary.followUpDueAt.slice(0, 10) : '',
  );
  const [warningDraft, setWarningDraft] = useState(
    summary?.warningSigns || '',
  );
  const [rxDrafts, setRxDrafts] = useState<VisitPrescriptionItem[]>(
    summary?.prescriptions?.length
      ? summary.prescriptions
      : [
          {
            medication: '',
            dosage: '',
            frequency: 'Twice daily after meals',
            duration: '5 days',
            notes: '',
          },
        ],
  );

  const openEditor = () => {
    setDiagnosisDraft(summary?.diagnosis || '');
    setFindingsDraft(summary?.clinicalFindings || visit.symptomsNote || '');
    setVitalsDraft(summary?.vitalsSnapshot || '');
    setFollowUpDraft(
      summary?.followUpInstructions ||
        'Rest well, stay hydrated, and follow up if symptoms persist beyond 48 hours.',
    );
    setFollowUpDateDraft(
      summary?.followUpDueAt ? summary.followUpDueAt.slice(0, 10) : '',
    );
    setWarningDraft(summary?.warningSigns || '');
    setRxDrafts(
      summary?.prescriptions?.length
        ? summary.prescriptions.map((r) => ({ ...r }))
        : [
            {
              medication: '',
              dosage: '',
              frequency: 'Twice daily after meals',
              duration: '5 days',
              notes: '',
            },
          ],
    );
    setSaveError(null);
    setIsEditing(true);
  };

  if (!summary && !canEdit) {
    return null;
  }

  const handleCopySummary = async () => {
    if (!summary) return;
    const rxLines =
      summary.prescriptions.length > 0
        ? summary.prescriptions
            .map(
              (rx, idx) =>
                `${idx + 1}. ${rx.medication} — ${rx.dosage} · ${rx.frequency} (${rx.duration})${rx.notes ? ` [${rx.notes}]` : ''}`,
            )
            .join('\n')
        : 'No medications prescribed.';
    const text = [
      `Grow-Life Clinical Consultation Summary (${visit.id})`,
      `Clinician: ${summary.recordedByName}`,
      `Diagnosis: ${summary.diagnosis}`,
      summary.clinicalFindings ? `Findings: ${summary.clinicalFindings}` : '',
      summary.vitalsSnapshot ? `Vitals: ${summary.vitalsSnapshot}` : '',
      `Prescriptions:\n${rxLines}`,
      `Follow-Up Instructions: ${summary.followUpInstructions}`,
      summary.followUpDueAt
        ? `Recommended Follow-Up: ${new Date(summary.followUpDueAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`
        : '',
      summary.warningSigns ? `When to seek urgent care: ${summary.warningSigns}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted headless contexts
    }
  };

  const handleToggleListen = () => {
    if (!summary) return;
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }
    const speechText = buildConsultationSpeechText(visit, summary, language);
    const started = speakTextInLanguage(speechText, language, {
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
    setIsSpeaking(started);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveSummary) return;
    const cleanDiagnosis = diagnosisDraft.trim();
    const cleanFollowUp = followUpDraft.trim();
    if (!cleanDiagnosis || !cleanFollowUp) {
      setSaveError('Please enter both doctor diagnosis and follow-up instructions.');
      return;
    }

    const cleanedPrescriptions = rxDrafts
      .filter((item) => item.medication.trim().length > 0)
      .map((item) => ({
        medication: item.medication.trim(),
        dosage: item.dosage.trim() || 'As directed',
        frequency: item.frequency.trim() || 'Once daily',
        duration: item.duration.trim() || '5 days',
        notes: item.notes?.trim() || undefined,
      }));

    setSaving(true);
    setSaveError(null);
    try {
      await onSaveSummary(visit.id, {
        diagnosis: cleanDiagnosis,
        clinicalFindings: findingsDraft.trim() || undefined,
        vitalsSnapshot: vitalsDraft.trim() || undefined,
        prescriptions: cleanedPrescriptions,
        followUpInstructions: cleanFollowUp,
        followUpDueAt: followUpDateDraft
          ? new Date(`${followUpDateDraft}T10:00:00.000Z`).toISOString()
          : undefined,
        warningSigns: warningDraft.trim() || undefined,
      });
      setIsEditing(false);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Could not save consultation summary.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (canEdit && !summary && !isEditing) {
    return (
      <div
        data-testid={`consultation-summary-empty-${visit.id}`}
        className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Stethoscope className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            Clinical Consultation Summary
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
            Document verified doctor diagnosis, e-prescription doses, and follow-up care plan for the patient.
          </p>
        </div>
        <button
          type="button"
          onClick={openEditor}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Plus className="w-3.5 h-3.5" />
          Write Consultation Summary
        </button>
      </div>
    );
  }

  return (
    <section
      data-testid={`consultation-summary-card-${visit.id}`}
      aria-label="Clinical Consultation Summary"
      className="rounded-2xl border border-[#D4E2DA] dark:border-slate-700 bg-white dark:bg-slate-900/90 p-4 sm:p-5 space-y-4 shadow-xs"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
            <span className="inline-flex items-center gap-1.5 uppercase tracking-wide">
              <Stethoscope className="w-3.5 h-3.5 shrink-0" />
              Clinical Consultation Summary
            </span>
            {summary && (
              <>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 font-normal">
                  Recorded{' '}
                  {new Date(summary.recordedAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </>
            )}
          </div>
          {summary && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Clinician: <strong className="text-slate-900 dark:text-white">{summary.recordedByName}</strong>
              {summary.recordedByRole ? ` · ${summary.recordedByRole}` : ''}
            </p>
          )}
          <OfflineSavedNote
            updatedAt={offlineUpdatedAt}
            testId={`consultation-offline-note-${visit.id}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {summary && !isEditing && (
            <button
              type="button"
              data-testid={`listen-consultation-${visit.id}`}
              aria-pressed={isSpeaking}
              aria-label={
                isSpeaking
                  ? 'Stop reading consultation summary'
                  : `Listen to consultation summary in ${language}`
              }
              onClick={handleToggleListen}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                seniorMode ? 'min-h-[48px]' : 'min-h-[44px]'
              } ${
                isSpeaking
                  ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
              }`}
            >
              {isSpeaking ? (
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isSpeaking
                  ? language === 'English'
                    ? 'Stop'
                    : 'रोकें'
                  : language === 'Hindi'
                    ? 'सुनें'
                    : language === 'Haryanvi'
                      ? 'सुणो'
                      : 'Listen'}
              </span>
            </button>
          )}

          {summary && !isEditing && (
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap min-h-[44px]"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <ClipboardCopy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              )}
              {copied ? 'Summary Copied' : 'Copy Summary'}
            </button>
          )}

          {canEdit && onSaveSummary && !isEditing && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap min-h-[44px]"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Summary
            </button>
          )}
        </div>
      </div>

      {isEditing ? (
        <form onSubmit={handleSaveForm} className="space-y-4">
          {saveError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:text-rose-200">
              {saveError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                Doctor Diagnosis *
              </span>
              <input
                type="text"
                required
                value={diagnosisDraft}
                onChange={(e) => setDiagnosisDraft(e.target.value)}
                placeholder="e.g., Acute Viral Pharyngitis · Stable"
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                Vitals Snapshot (Optional)
              </span>
              <input
                type="text"
                value={vitalsDraft}
                onChange={(e) => setVitalsDraft(e.target.value)}
                placeholder="e.g., BP 118/76 · SpO2 99% · Temp 98.4°F"
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[42px]"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              Clinical Examination Findings (Optional)
            </span>
            <textarea
              rows={2}
              value={findingsDraft}
              onChange={(e) => setFindingsDraft(e.target.value)}
              placeholder="Document examination observations, auscultation, or therapy response..."
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </label>

          {/* Structured Prescriptions Editor */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Prescriptions &amp; Dosages
              </span>
              <button
                type="button"
                onClick={() =>
                  setRxDrafts((prev) => [
                    ...prev,
                    {
                      medication: '',
                      dosage: '',
                      frequency: 'Twice daily',
                      duration: '5 days',
                      notes: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 min-h-[36px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Medicine
              </button>
            </div>

            <div className="space-y-2">
              {rxDrafts.map((rx, idx) => (
                <div
                  key={`rx-edit-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800/50 p-2.5"
                >
                  <input
                    type="text"
                    value={rx.medication}
                    onChange={(e) =>
                      setRxDrafts((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, medication: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Medication name"
                    className="sm:col-span-4 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
                  />
                  <input
                    type="text"
                    value={rx.dosage}
                    onChange={(e) =>
                      setRxDrafts((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, dosage: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Dosage (e.g. 500 mg)"
                    className="sm:col-span-2 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
                  />
                  <input
                    type="text"
                    value={rx.frequency}
                    onChange={(e) =>
                      setRxDrafts((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, frequency: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Frequency"
                    className="sm:col-span-3 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
                  />
                  <div className="sm:col-span-3 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={rx.duration}
                      onChange={(e) =>
                        setRxDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, duration: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Duration"
                      className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
                    />
                    <button
                      type="button"
                      aria-label={`Remove medicine row ${idx + 1}`}
                      onClick={() =>
                        setRxDrafts((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block sm:col-span-2 space-y-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                Follow-Up Instructions *
              </span>
              <textarea
                rows={2}
                required
                value={followUpDraft}
                onChange={(e) => setFollowUpDraft(e.target.value)}
                placeholder="Home care routine, activity limits, hydration, and next review guidance..."
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                Next Follow-Up Date
              </span>
              <input
                type="date"
                value={followUpDateDraft}
                onChange={(e) => setFollowUpDateDraft(e.target.value)}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[42px]"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              Red-Flag / Urgent Care Warning Signs (Optional)
            </span>
            <input
              type="text"
              value={warningDraft}
              onChange={(e) => setWarningDraft(e.target.value)}
              placeholder="e.g., Seek urgent care if fever > 101°F persists or shortness of breath develops."
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[42px]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60 min-h-[44px]"
            >
              {saving ? 'Saving Summary…' : 'Save Clinical Summary'}
            </button>
          </div>
        </form>
      ) : (
        summary && (
          <div className="space-y-4">
            {/* Section 1: Doctor Diagnosis & Vitals */}
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F8FAF9] dark:bg-slate-800/60 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  Doctor Diagnosis
                </h4>
                {summary.vitalsSnapshot && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">
                    <Activity className="w-3 h-3 shrink-0" />
                    {summary.vitalsSnapshot}
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {summary.diagnosis}
              </p>
              {summary.clinicalFindings && (
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {summary.clinicalFindings}
                </p>
              )}
            </div>

            {/* Section 2: Prescriptions */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Pill className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                  Prescriptions ({summary.prescriptions.length})
                </h4>
              </div>

              {summary.prescriptions.length === 0 ? (
                <p className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  Conservative care advised — no oral or topical prescriptions issued for this visit.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900">
                  {summary.prescriptions.map((rx, idx) => (
                    <div
                      key={`${visit.id}-rx-${idx}`}
                      className="p-3 sm:px-3.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {rx.medication}
                        </p>
                        {rx.notes && (
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                            {rx.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                        <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                          {rx.dosage}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span>{rx.frequency}</span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {rx.duration}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 3: Follow-Up Instructions */}
            <div className="rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-sky-50/55 dark:bg-sky-950/25 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-sky-950 dark:text-sky-200 flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                  Follow-Up Instructions
                </h4>
                {summary.followUpDueAt && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-sky-900 dark:text-sky-300">
                    Follow-up by{' '}
                    {new Date(summary.followUpDueAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                {summary.followUpInstructions}
              </p>

              {summary.warningSigns && (
                <div className="mt-1 flex items-start gap-2 rounded-xl border border-rose-200/90 dark:border-rose-800/60 bg-rose-50/75 dark:bg-rose-950/35 px-3 py-2 text-[11px] text-rose-900 dark:text-rose-200">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Urgent Care Signs:</strong> {summary.warningSigns}
                  </span>
                </div>
              )}

              {(onBookAgain || onBookFollowUp) && (
                <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
                  {onBookFollowUp && (
                    <button
                      type="button"
                      onClick={() => onBookFollowUp(visit.serviceId)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-sky-900 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-950/50 whitespace-nowrap min-h-[44px]"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      Schedule Follow-Up Visit
                    </button>
                  )}
                  {onBookAgain && (
                    <button
                      type="button"
                      data-testid={`consultation-book-again-${visit.id}`}
                      onClick={() => onBookAgain(visit)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[44px]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Book Again
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </section>
  );
};
