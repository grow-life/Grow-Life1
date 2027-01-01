import React, { useState } from 'react';
import {
  Ambulance,
  Check,
  HeartPulse,
  MapPin,
  PhoneCall,
  QrCode,
  Share2,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import type { EmergencyContact, UserProfile } from '../types/grow-life.ts';
import { triggerHapticTap } from '../utils/haptics.ts';

interface EmergencyMedicalIdModalProps {
  open: boolean;
  currentUser: UserProfile | null;
  emergencyContacts: EmergencyContact[];
  onClose: () => void;
  onOpenIdQr: () => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
}

export const EmergencyMedicalIdModal: React.FC<EmergencyMedicalIdModalProps> = ({
  open,
  currentUser,
  emergencyContacts,
  onClose,
  onOpenIdQr,
  onOpenAuth,
}) => {
  const [sharedFeedback, setSharedFeedback] = useState(false);

  if (!open) return null;

  const bloodGroupNotes = (currentUser?.familyMembers || []).filter(
    (m) => m.bloodGroup || m.chronicNotes,
  );

  const handleShareCard = async () => {
    triggerHapticTap('medium');
    const summaryLines = [
      `Grow-Life Emergency Medical ID`,
      currentUser
        ? `Patient: ${currentUser.name} (${currentUser.growLifeUserId || currentUser.id})`
        : 'Patient: Guest Care Profile',
      currentUser?.phone ? `Phone: ${currentUser.phone}` : '',
      currentUser?.address ? `Home Address: ${currentUser.address}` : '',
      ...bloodGroupNotes.map(
        (m) =>
          `Family: ${m.name} (${m.relationship}${m.bloodGroup ? `, Blood ${m.bloodGroup}` : ''}${m.chronicNotes ? ` · ${m.chronicNotes}` : ''})`,
      ),
      `Emergency Ambulance: 108 / 112`,
      ...emergencyContacts
        .slice(0, 3)
        .map((c) => `${c.name} (${c.relationshipOrRole}): ${c.phone}`),
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Grow-Life Emergency Medical ID',
          text: summaryLines,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryLines);
      }
      setSharedFeedback(true);
      window.setTimeout(() => setSharedFeedback(false), 2200);
    } catch {
      // Ignore user-cancelled share dialog
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-medical-id-title"
      data-testid="emergency-medical-id-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Top SOS Banner */}
        <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 px-5 py-4 text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 border border-white/25 shrink-0">
              <HeartPulse className="w-6 h-6 text-white" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-100">
                Emergency Medical ID · 1-Tap SOS
              </p>
              <h2
                id="emergency-medical-id-title"
                className="text-lg font-bold leading-snug truncate"
              >
                {currentUser ? currentUser.name : 'Grow-Life Care Card'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHapticTap('light');
              onClose();
            }}
            aria-label="Close emergency medical ID"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Instant 108 & Helpline Row */}
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href="tel:108"
              onClick={() => triggerHapticTap('medium')}
              className="flex items-center gap-2.5 rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/45 px-3.5 py-3 text-rose-950 dark:text-rose-100 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors min-h-[56px] grow-life-press"
            >
              <Ambulance className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0" />
              <div className="min-w-0">
                <span className="block text-xs font-bold">Call 108</span>
                <span className="block text-[11px] text-rose-800 dark:text-rose-300 truncate">
                  Emergency Ambulance
                </span>
              </div>
            </a>

            <a
              href="tel:112"
              onClick={() => triggerHapticTap('medium')}
              className="flex items-center gap-2.5 rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 text-amber-950 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/45 transition-colors min-h-[56px] grow-life-press"
            >
              <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <span className="block text-xs font-bold">Call 112</span>
                <span className="block text-[11px] text-amber-800 dark:text-amber-300 truncate">
                  National Response
                </span>
              </div>
            </a>
          </div>

          {/* Patient Verification & Address Details */}
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F8FAF9] dark:bg-slate-800/60 p-4 space-y-2.5">
            {currentUser ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                    <UserCheck className="w-4 h-4 shrink-0" />
                    Care ID:{' '}
                    <span className="font-mono font-bold">
                      {currentUser.growLifeUserId || currentUser.id}
                    </span>
                  </span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {currentUser.phone}
                  </span>
                </div>
                <p className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                  <MapPin className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                  <span>{currentUser.address || 'Address not set yet'}</span>
                </p>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Sign in to display your Care ID, doorstep address, and family medical notes offline.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth('patient');
                  }}
                  className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  Sign In
                </button>
              </div>
            )}

            {bloodGroupNotes.length > 0 && (
              <div className="pt-2 border-t border-[#DCE5DF] dark:border-slate-700 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Family Blood Group &amp; Notes
                </p>
                {bloodGroupNotes.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <span className="font-semibold">
                      {member.name} ({member.relationship})
                    </span>
                    <span className="font-mono text-[11px] text-rose-700 dark:text-rose-300 font-bold">
                      {[member.bloodGroup, member.chronicNotes].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Saved Emergency Contacts */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Saved Helplines &amp; Family Contacts ({emergencyContacts.length})
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
              {emergencyContacts.map((contact) => (
                <a
                  key={contact.id}
                  href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}
                  onClick={() => triggerHapticTap('light')}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-800/75 px-3.5 py-2.5 hover:border-emerald-500/60 transition-colors min-h-[48px]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {contact.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {contact.relationshipOrRole}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300 shrink-0 tabular-nums">
                    <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                    {contact.phone}
                  </span>
                </a>
              ))}
            </div>
          </div>

          {/* Footer Quick Actions */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#DCE5DF] dark:border-slate-800">
            {currentUser && (
              <button
                type="button"
                onClick={() => {
                  triggerHapticTap('light');
                  onClose();
                  onOpenIdQr();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[44px] grow-life-press"
              >
                <QrCode className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Show QR ID Pass
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleShareCard()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white min-h-[44px] grow-life-press"
            >
              {sharedFeedback ? (
                <>
                  <Check className="w-4 h-4" />
                  Care Card Copied
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  Share Medical ID
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
