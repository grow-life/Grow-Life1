import React, { useState } from 'react';
import { CalendarDays, CheckCircle2, Circle, ClipboardCheck, RotateCcw } from 'lucide-react';
import type { TherapyPackageTracker, UserRole } from '../types/grow-life.ts';

interface TherapyPackageTrackerCardProps {
  visitId: string;
  therapyPackage: TherapyPackageTracker;
  viewerRole: UserRole;
  isAssignedStaff?: boolean;
  isVisitOwnerPatient?: boolean;
  onUpdateSession: (
    visitId: string,
    sessionNumber: number,
    payload: {
      status?: 'completed' | 'pending';
      clinicianNotes?: string;
      patientAcknowledge?: boolean;
    },
  ) => Promise<void>;
}

export const TherapyPackageTrackerCard: React.FC<TherapyPackageTrackerCardProps> = ({
  visitId,
  therapyPackage,
  viewerRole,
  isAssignedStaff = false,
  isVisitOwnerPatient = false,
  onUpdateSession,
}) => {
  const [busySession, setBusySession] = useState<number | null>(null);
  const [editingNoteSession, setEditingNoteSession] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canClinicianCheck = viewerRole === 'admin' || (viewerRole === 'staff' && isAssignedStaff);
  const canPatientAck = viewerRole === 'patient' && isVisitOwnerPatient;
  const pct = Math.min(
    100,
    Math.round((therapyPackage.completedSessions / Math.max(1, therapyPackage.totalSessions)) * 100),
  );

  const handleToggleSession = async (
    sessionNumber: number,
    nextStatus: 'completed' | 'pending',
    notes?: string,
  ) => {
    setBusySession(sessionNumber);
    setErrorMsg(null);
    try {
      await onUpdateSession(visitId, sessionNumber, {
        status: nextStatus,
        clinicianNotes: notes?.trim() || undefined,
      });
      setEditingNoteSession(null);
      setNoteDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update package session.');
    } finally {
      setBusySession(null);
    }
  };

  const handlePatientConfirm = async (sessionNumber: number) => {
    setBusySession(sessionNumber);
    setErrorMsg(null);
    try {
      await onUpdateSession(visitId, sessionNumber, { patientAcknowledge: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to confirm session.');
    } finally {
      setBusySession(null);
    }
  };

  return (
    <div className="rounded-2xl border border-[#DCE5DF] bg-white p-3.5 sm:p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              {therapyPackage.packageLabel}
            </h4>
            <span className="inline-flex items-center rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 tabular-nums">
              {therapyPackage.completedSessions} / {therapyPackage.totalSessions} Sessions
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            ₹{therapyPackage.perSessionPriceInr}/session baseline · Bundle saved ₹{therapyPackage.bundleSavingsInr}
          </p>
        </div>

        <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
          {pct}% Done
        </span>
      </div>

      {/* Linear Session Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/40 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Session-by-Session Check-Off List */}
      <div className="space-y-2">
        {therapyPackage.sessions.map((session) => {
          const isDone = session.status === 'completed';
          const isBusy = busySession === session.sessionNumber;
          const isNoting = editingNoteSession === session.sessionNumber;

          return (
            <div
              key={`${visitId}-pkg-s-${session.sessionNumber}`}
              className={`rounded-xl border px-3 py-2.5 transition-colors ${
                isDone
                  ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/60'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-400 dark:text-slate-500 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {session.dayLabel} (Session {session.sessionNumber})
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {session.scheduledDateLabel}
                      </span>
                    </div>

                    {session.clinicianNotes && (
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        Note: {session.clinicianNotes}
                      </p>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                      {isDone && session.completedAt ? (
                        <span className="font-medium text-emerald-800 dark:text-emerald-300">
                          Checked off {new Date(session.completedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {session.completedByName ? ` by ${session.completedByName}` : ''}
                        </span>
                      ) : (
                        <span>Pending home visit check-off</span>
                      )}

                      {session.patientAcknowledgedAt && (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                          <ClipboardCheck className="w-3 h-3" />
                          Patient Confirmed
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {canClinicianCheck && !isDone && !isNoting && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setEditingNoteSession(session.sessionNumber);
                        setNoteDraft(session.clinicianNotes || '');
                      }}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 min-h-[32px]"
                    >
                      Check Off Day {session.sessionNumber}
                    </button>
                  )}

                  {canClinicianCheck && isDone && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleSession(session.sessionNumber, 'pending')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 min-h-[30px]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Undo
                    </button>
                  )}

                  {canPatientAck && isDone && !session.patientAcknowledgedAt && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatientConfirm(session.sessionNumber)}
                      className="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-700 dark:bg-sky-950/50 dark:text-sky-200 min-h-[32px]"
                    >
                      {isBusy ? 'Saving…' : 'Confirm Session'}
                    </button>
                  )}
                </div>
              </div>

              {canClinicianCheck && isNoting && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                  <input
                    type="text"
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Optional session note (e.g., ROM improved, vitals stable)…"
                    maxLength={200}
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleSession(session.sessionNumber, 'completed', noteDraft)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 min-h-[32px]"
                  >
                    {isBusy ? 'Saving…' : 'Save & Check Off'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setEditingNoteSession(null);
                      setNoteDraft('');
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 min-h-[32px]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
