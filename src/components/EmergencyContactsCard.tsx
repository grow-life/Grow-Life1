import React, { useState } from 'react';
import {
  Ambulance,
  Headphones,
  PhoneCall,
  Plus,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { OfflineSavedNote } from './OfflineSavedNote.tsx';
import type { EmergencyContact, EmergencyContactCategory } from '../types/grow-life.ts';

interface EmergencyContactsCardProps {
  contacts: EmergencyContact[];
  offlineUpdatedAt?: string | null;
  onAddContact?: (contact: {
    name: string;
    relationshipOrRole: string;
    phone: string;
    category?: EmergencyContactCategory;
  }) => void;
  onRemoveContact?: (contactId: string) => void;
  compact?: boolean;
}

const CATEGORY_ICON: Record<EmergencyContactCategory, React.ReactNode> = {
  ambulance: <Ambulance className="w-4 h-4 text-rose-700 dark:text-rose-400" />,
  care_desk: <Headphones className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />,
  doctor: <Stethoscope className="w-4 h-4 text-sky-700 dark:text-sky-400" />,
  family: <Users className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />,
};

export const EmergencyContactsCard: React.FC<EmergencyContactsCardProps> = ({
  contacts,
  offlineUpdatedAt,
  onAddContact,
  onRemoveContact,
  compact = false,
}) => {
  const { seniorMode } = useLanguage();
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Family Emergency');
  const [phone, setPhone] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddContact || !name.trim() || !phone.trim()) return;
    onAddContact({
      name: name.trim(),
      relationshipOrRole: relation.trim() || 'Family Emergency',
      phone: phone.trim(),
      category: 'family',
    });
    setName('');
    setPhone('');
    setShowAdd(false);
  };

  return (
    <section
      data-testid="emergency-contacts-card"
      aria-label="Emergency Contacts saved on device"
      className={`rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      } shadow-xs`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              Emergency Contacts &amp; 24x7 Care Helpline
            </h3>
            <OfflineSavedNote
              updatedAt={offlineUpdatedAt}
              testId="emergency-offline-saved-note"
            />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Saved locally on this device — one-tap phone dialler works even without internet.
          </p>
        </div>

        {onAddContact && (
          <button
            type="button"
            data-testid="add-emergency-contact-toggle"
            onClick={() => setShowAdd((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap ${
              seniorMode ? 'min-h-[48px]' : 'min-h-[38px]'
            }`}
          >
            <Plus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            {showAdd ? 'Cancel' : 'Save Family Contact'}
          </button>
        )}
      </div>

      {showAdd && onAddContact && (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/60 p-3"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contact name (e.g., Rohan Sharma)"
            required
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
          />
          <input
            type="text"
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
            placeholder="Relation (Son / Family Doctor)"
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
          />
          <div className="flex items-center gap-2">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98..."
              required
              className="flex-1 min-w-0 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white min-h-[40px]"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px]"
            >
              Save
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {contacts.map((contact) => {
          const cleanTel = contact.phone.replace(/[^\d+]/g, '');
          return (
            <div
              key={contact.id}
              data-testid={`emergency-contact-${contact.id}`}
              className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/50 p-3 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
                  {CATEGORY_ICON[contact.category]}
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {contact.name}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {contact.relationshipOrRole}
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {contact.phone}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={`tel:${cleanTel}`}
                  aria-label={`Call ${contact.name} at ${contact.phone}`}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                    seniorMode ? 'min-h-[48px]' : 'min-h-[40px]'
                  } ${
                    contact.category === 'ambulance'
                      ? 'bg-rose-700 hover:bg-rose-800 text-white'
                      : 'border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                  Call
                </a>
                {contact.isCustom && onRemoveContact && (
                  <button
                    type="button"
                    aria-label={`Remove ${contact.name}`}
                    onClick={() => onRemoveContact(contact.id)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
