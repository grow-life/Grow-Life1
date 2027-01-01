import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarPlus,
  Heart,
  HeartHandshake,
  MessageSquare,
  Plus,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FAMILY_RELATIONSHIP_LABELS } from './FamilyProfilesBar.tsx';
import type {
  ServiceCategoryId,
  StaffMember,
  UserProfile,
} from '../types/grow-life.ts';

interface GratitudeEntry {
  id: string;
  text: string;
  dateLabel: string;
}

interface CareHugSnapshot {
  hugsByTargetId: Record<string, number>;
  lastHugLabel: string | null;
  gratitudeEntries: GratitudeEntry[];
}

interface EmotionalCareCircleCardProps {
  currentUser: UserProfile | null;
  favoriteClinicians: StaffMember[];
  onBookService: (serviceId: ServiceCategoryId) => void;
  onMessageStaff: (staffId: string) => void;
  onShareReferral?: () => Promise<void>;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
}

const GRATITUDE_QUICK_PROMPTS = [
  'Enjoyed a calm 15-minute walk without rushing',
  'Checked in warmly with parents & family today',
  'Followed doses & drank water steadily',
];

function getCareCircleStorageKey(userId?: string): string {
  return `grow_life_care_circle_v1_${userId || 'guest'}`;
}

function loadCareCircleState(userId?: string): CareHugSnapshot {
  const fallback: CareHugSnapshot = {
    hugsByTargetId: {},
    lastHugLabel: null,
    gratitudeEntries: [],
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(getCareCircleStorageKey(userId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CareHugSnapshot>;
    return {
      hugsByTargetId:
        parsed.hugsByTargetId && typeof parsed.hugsByTargetId === 'object'
          ? parsed.hugsByTargetId
          : {},
      lastHugLabel: typeof parsed.lastHugLabel === 'string' ? parsed.lastHugLabel : null,
      gratitudeEntries: Array.isArray(parsed.gratitudeEntries) ? parsed.gratitudeEntries : [],
    };
  } catch {
    return fallback;
  }
}

export const EmotionalCareCircleCard: React.FC<EmotionalCareCircleCardProps> = ({
  currentUser,
  favoriteClinicians,
  onBookService,
  onMessageStaff,
  onShareReferral,
  onOpenAuth,
}) => {
  const [circleState, setCircleState] = useState<CareHugSnapshot>(() =>
    loadCareCircleState(currentUser?.id),
  );
  const [journalInput, setJournalInput] = useState('');
  const [pulsingTargetId, setPulsingTargetId] = useState<string | null>(null);

  useEffect(() => {
    setCircleState(loadCareCircleState(currentUser?.id));
  }, [currentUser?.id]);

  const persistCircle = (updater: (prev: CareHugSnapshot) => CareHugSnapshot) => {
    setCircleState((prev) => {
      const next = updater(prev);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            getCareCircleStorageKey(currentUser?.id),
            JSON.stringify(next),
          );
        } catch {
          // Ignore storage quota limits
        }
      }
      return next;
    });
  };

  const familyMembers = currentUser?.familyMembers || [];

  const sendWarmHug = (targetId: string, targetName: string) => {
    setPulsingTargetId(targetId);
    window.setTimeout(() => {
      setPulsingTargetId((cur) => (cur === targetId ? null : cur));
    }, 650);

    persistCircle((prev) => ({
      ...prev,
      hugsByTargetId: {
        ...prev.hugsByTargetId,
        [targetId]: (prev.hugsByTargetId[targetId] || 0) + 1,
      },
      lastHugLabel: `Sent warmth to ${targetName}`,
    }));
  };

  const addGratitudeEntry = (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned) return;
    const dateLabel = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });
    const entry: GratitudeEntry = {
      id: `grat-${Date.now().toString(36)}`,
      text: cleaned,
      dateLabel,
    };
    persistCircle((prev) => ({
      ...prev,
      gratitudeEntries: [entry, ...prev.gratitudeEntries].slice(0, 6),
    }));
    setJournalInput('');
  };

  const removeGratitudeEntry = (entryId: string) => {
    persistCircle((prev) => ({
      ...prev,
      gratitudeEntries: prev.gratitudeEntries.filter((e) => e.id !== entryId),
    }));
  };

  const totalHugsSent = Object.values(circleState.hugsByTargetId).reduce((a, b) => a + b, 0);

  return (
    <section
      aria-label="Care Circle and Healing Gratitude Journal"
      className="relative overflow-hidden rounded-3xl border border-[#D5E0D9] dark:border-slate-700 bg-gradient-to-br from-white via-[#F7FAF8] to-[#FFFDF7] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/90 p-5 sm:p-6 shadow-xs space-y-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none h-1 w-full rounded-full bg-gradient-to-r from-emerald-600 via-amber-500 to-indigo-600 opacity-85"
      />

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6EDE8] dark:border-slate-800 pb-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <HeartHandshake className="w-4 h-4 shrink-0" />
            <span>Emotional Care Circle · Healing Moments</span>
          </div>
          <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
            Stay Close to Loved Ones &amp; Save Small Healing Wins
          </h2>
          <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-200">
            {totalHugsSent > 0
              ? `${totalHugsSent} warm check-in${totalHugsSent === 1 ? '' : 's'} shared · ${circleState.lastHugLabel || 'Care feels lighter together'}`
              : 'Recovery is calmer when family and trusted clinicians stay connected.'}
          </p>
        </div>

        {onShareReferral && (
          <button
            type="button"
            onClick={() => void onShareReferral()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-[#F7FAF8] dark:hover:bg-slate-700 whitespace-nowrap shrink-0 min-h-[40px] grow-life-press"
          >
            <Share2 className="w-3.5 h-3.5" />
            Invite Family Circle
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Family & Clinician Warm Check-In List */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              Your Care Circle Check-Ins
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {familyMembers.length + favoriteClinicians.length} connected
            </span>
          </div>

          {!currentUser ? (
            <div className="py-5 space-y-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in to add family care profiles, send 1-tap caring check-ins to parents or elders, and keep favorite doctors close.
              </p>
              <button
                type="button"
                onClick={() => onOpenAuth('patient')}
                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white min-h-[40px] grow-life-press"
              >
                Sign In to Connect Family Circle
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {familyMembers.map((member) => {
                const hugCount = circleState.hugsByTargetId[member.id] || 0;
                const isPulsing = pulsingTargetId === member.id;
                return (
                  <div
                    key={`circle-fam-${member.id}`}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {member.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{FAMILY_RELATIONSHIP_LABELS[member.relationship]}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{member.ageYears} yrs</span>
                        {hugCount > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              {hugCount} care hug{hugCount === 1 ? '' : 's'} sent
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => sendWarmHug(member.id, member.name)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-700/70 bg-rose-50/70 dark:bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-100 min-h-[40px] whitespace-nowrap grow-life-press"
                      >
                        <motion.span
                          animate={isPulsing ? { scale: [1, 1.45, 1] } : { scale: 1 }}
                          transition={{ duration: 0.45 }}
                          className="inline-flex"
                        >
                          <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                        </motion.span>
                        Send Hug
                      </button>
                      <button
                        type="button"
                        onClick={() => onBookService('doctor-visit')}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[40px] whitespace-nowrap"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Visit
                      </button>
                    </div>
                  </div>
                );
              })}

              {favoriteClinicians.slice(0, 2).map((doc) => {
                const hugCount = circleState.hugsByTargetId[doc.id] || 0;
                const isPulsing = pulsingTargetId === doc.id;
                return (
                  <div
                    key={`circle-doc-${doc.id}`}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {doc.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{doc.roleTitle}</span>
                        {hugCount > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              {hugCount} thank-you{hugCount === 1 ? '' : 's'}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => sendWarmHug(doc.id, doc.name)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-700/70 bg-amber-50/75 dark:bg-amber-950/35 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 min-h-[40px] whitespace-nowrap grow-life-press"
                      >
                        <motion.span
                          animate={isPulsing ? { scale: [1, 1.45, 1] } : { scale: 1 }}
                          transition={{ duration: 0.45 }}
                          className="inline-flex"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        </motion.span>
                        Thank You
                      </button>
                      <button
                        type="button"
                        onClick={() => onMessageStaff(doc.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[40px] whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        Chat
                      </button>
                    </div>
                  </div>
                );
              })}

              {familyMembers.length === 0 && favoriteClinicians.length === 0 && (
                <div className="py-4 space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Add a parent or family member in My Visits, or save a doctor from Specialists to build your close care circle.
                  </p>
                  <button
                    type="button"
                    onClick={() => sendWarmHug('self-care', currentUser.name.split(' ')[0])}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-4 py-2 text-xs font-semibold text-white hover:brightness-105 min-h-[40px] grow-life-press"
                  >
                    <Heart className="w-3.5 h-3.5 fill-white" />
                    Send Myself a Daily Care Hug
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Daily Gratitude & Healing Moments Log */}
        <div className="lg:col-span-6 space-y-3 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-6">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              Daily Healing &amp; Gratitude Moments
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {circleState.gratitudeEntries.length} saved
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addGratitudeEntry(journalInput);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={journalInput}
              onChange={(e) => setJournalInput(e.target.value)}
              maxLength={140}
              placeholder="Note one good health moment from today…"
              aria-label="Gratitude or healing win"
              className="flex-1 min-w-0 rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none min-h-[42px]"
            />
            <button
              type="submit"
              disabled={!journalInput.trim()}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[42px] grow-life-press"
            >
              <Plus className="w-3.5 h-3.5" />
              Save Win
            </button>
          </form>

          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
            <span>Ideas:</span>
            {GRATITUDE_QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => addGratitudeEntry(prompt)}
                className="text-left font-medium text-indigo-800 dark:text-indigo-300 hover:underline"
              >
                + {prompt}
              </button>
            ))}
          </div>

          {circleState.gratitudeEntries.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {circleState.gratitudeEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 mr-2 tabular-nums">
                      {entry.dateLabel}
                    </span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      {entry.text}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove gratitude note: ${entry.text}`}
                    onClick={() => removeGratitudeEntry(entry.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
              Every tiny recovery step matters — tap an idea above or write your own healing note to keep morale high.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
