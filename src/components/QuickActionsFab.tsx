import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Mic,
  PhoneCall,
  ShieldAlert,
  Video,
  X,
  Zap,
} from 'lucide-react';
import type { EmergencyContact, UserProfile } from '../types/grow-life.ts';

interface QuickActionsFabProps {
  currentUser: UserProfile | null;
  helplinePhone?: string;
  emergencyContacts?: EmergencyContact[];
  onQuickCallSupport: () => void;
  onBookLabTest: () => void;
  onOpenVideoConsult: () => void;
  onOpenVoiceAssistant?: () => void;
  onSubmitUrgencyReport: (payload: { summary: string; callbackRequested: boolean }) => Promise<void>;
  onRequireAuth: () => void;
}

const URGENCY_PRESETS = [
  'High fever / chills',
  'Breathing discomfort',
  'Severe pain or dizziness',
  'Unexpected medication reaction',
];

export const QuickActionsFab: React.FC<QuickActionsFabProps> = ({
  currentUser,
  helplinePhone = '+91-80-4568-9101',
  emergencyContacts = [],
  onQuickCallSupport,
  onBookLabTest,
  onOpenVideoConsult,
  onOpenVoiceAssistant,
  onSubmitUrgencyReport,
  onRequireAuth,
}) => {
  const [open, setOpen] = useState(false);
  const [urgencyModalOpen, setUrgencyModalOpen] = useState(false);
  const [urgencyNote, setUrgencyNote] = useState('');
  const [callbackRequested, setCallbackRequested] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const handleUrgencySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setUrgencyModalOpen(false);
      onRequireAuth();
      return;
    }
    const trimmed = urgencyNote.trim();
    if (!trimmed) {
      setErrorMsg('Please select or describe your urgent concern.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmitUrgencyReport({ summary: trimmed, callbackRequested });
      setSubmittedOk(true);
      setUrgencyNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send urgency report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        ref={containerRef}
        className="fixed bottom-[84px] right-4 z-30 md:bottom-[84px] md:right-6 flex flex-col items-end gap-2.5"
      >
        {open && (
          <div
            id="quick-actions-menu"
            role="menu"
            aria-label="Quick care actions"
            className="flex flex-col items-end gap-2"
          >
            {onOpenVoiceAssistant && (
              <button
                type="button"
                role="menuitem"
                data-testid="fab-voice-assist-btn"
                onClick={() => {
                  setOpen(false);
                  onOpenVoiceAssistant();
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/90 px-3.5 py-2 text-xs font-bold text-emerald-950 dark:text-emerald-100 shadow-md hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors whitespace-nowrap min-h-[44px]"
              >
                <Mic className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Voice Help (Speak / Listen)</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setSubmittedOk(false);
                setErrorMsg(null);
                setUrgencyModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-amber-950 dark:text-amber-200 shadow-md hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors whitespace-nowrap min-h-[40px]"
            >
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>Request Priority Care</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onBookLabTest();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-emerald-950 dark:text-emerald-200 shadow-md hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors whitespace-nowrap min-h-[40px]"
            >
              <FlaskConical className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Book Lab Test</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onQuickCallSupport();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 shadow-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap min-h-[40px]"
            >
              <PhoneCall className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Quick Call Support</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-controls="quick-actions-menu"
          aria-label={open ? 'Close Quick Actions' : 'Open Quick Actions'}
          title={open ? 'Close Quick Actions' : 'Quick Actions'}
          className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg ring-1 ring-white/25 transition-all active:scale-95 ${
            open
              ? 'bg-slate-900 dark:bg-slate-700 hover:bg-slate-800'
              : 'bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 hover:brightness-105 shadow-emerald-900/30'
          }`}
        >
          {open ? (
            <X className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Zap className="w-5 h-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Priority Care Check-In Modal */}
      {urgencyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="urgency-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4 transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 shrink-0">
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="urgency-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                    Request Priority Care Check-In
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Connect calmly with a human coordinator or schedule a doctor video call
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUrgencyModalOpen(false)}
                aria-label="Close priority care modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-emerald-50 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-950 dark:text-amber-200 leading-relaxed space-y-2">
              <p>
                <strong>Hospital Emergency Guidance:</strong> For chest pain, severe breathlessness, or loss of consciousness, please call{' '}
                <a href="tel:108" className="font-mono font-bold underline">108</a> /{' '}
                <a href="tel:112" className="font-mono font-bold underline">112</a> or go to the nearest emergency hospital. Care Desk:{' '}
                <a href={`tel:${helplinePhone}`} className="font-mono font-bold underline">
                  {helplinePhone}
                </a>
                .
              </p>
              {emergencyContacts.filter((c) => c.isCustom || c.category === 'doctor').length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-amber-200/70 dark:border-amber-800/60">
                  {emergencyContacts
                    .filter((c) => c.isCustom || c.category === 'doctor')
                    .slice(0, 3)
                    .map((contact) => (
                      <a
                        key={contact.id}
                        href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/85 dark:bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-amber-950 dark:text-amber-200 border border-amber-200 dark:border-amber-800"
                      >
                        <PhoneCall className="w-3 h-3" />
                        {contact.name}: <span className="font-mono">{contact.phone}</span>
                      </a>
                    ))}
                </div>
              )}
            </div>

            {submittedOk ? (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/50 p-4 text-center space-y-2">
                <CheckCircle2 className="mx-auto w-7 h-7 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                  Priority Care Request Received
                </p>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  A named human coordinator has received your note and will follow up promptly.
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUrgencyModalOpen(false);
                      onOpenVideoConsult();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[40px]"
                  >
                    <Video className="w-3.5 h-3.5" aria-hidden="true" />
                    Start Doctor Video Call
                  </button>
                  <button
                    type="button"
                    onClick={() => setUrgencyModalOpen(false)}
                    className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleUrgencySubmit} className="space-y-3">
                <div>
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Quick symptom presets
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {URGENCY_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setUrgencyNote((prev) =>
                            prev.trim() ? `${prev.trim()} · ${preset}` : preset,
                          )
                        }
                        className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/50 min-h-[34px]"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Describe what the patient is experiencing
                  </span>
                  <textarea
                    rows={3}
                    value={urgencyNote}
                    onChange={(e) => setUrgencyNote(e.target.value)}
                    placeholder="e.g., Fever spiked after evening dose, requesting doctor advice..."
                    className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                    required
                  />
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={callbackRequested}
                    onChange={(e) => setCallbackRequested(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 focus:ring-emerald-600"
                  />
                  Request a human coordinator phone callback
                </label>

                {errorMsg && (
                  <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{errorMsg}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUrgencyModalOpen(false);
                      onOpenVideoConsult();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 px-3.5 py-2.5 text-xs font-semibold text-teal-900 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/50 min-h-[44px]"
                  >
                    <Video className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    Video Call Doctor
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 min-h-[44px] shadow-xs"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    {submitting
                      ? 'Sending…'
                      : currentUser
                        ? 'Send Care Request'
                        : 'Sign In to Continue'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
