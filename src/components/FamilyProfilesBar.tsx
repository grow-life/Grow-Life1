import React, { useState } from 'react';
import { HeartHandshake, Plus, Trash2, UserCheck, Users, X } from 'lucide-react';
import type { FamilyRelationship, UserProfile } from '../types/grow-life.ts';

export const FAMILY_RELATIONSHIP_LABELS: Record<FamilyRelationship, string> = {
  parent: 'Senior Parent',
  child: 'Child',
  spouse: 'Spouse',
  elder_relative: 'Elder Relative',
};

interface FamilyProfilesBarProps {
  currentUser: UserProfile | null;
  activeProfileId: string; // 'all' | 'self' | familyMemberId
  onSelectProfile: (profileId: string) => void;
  includeAllOption?: boolean;
  onAddProfile?: (payload: {
    name: string;
    relationship: FamilyRelationship;
    ageYears: number;
    bloodGroup?: string;
    chronicNotes?: string;
  }) => Promise<void>;
  onRemoveProfile?: (memberId: string) => Promise<void>;
  onRequireAuth?: () => void;
  title?: string;
}

export const FamilyProfilesBar: React.FC<FamilyProfilesBarProps> = ({
  currentUser,
  activeProfileId,
  onSelectProfile,
  includeAllOption = true,
  onAddProfile,
  onRemoveProfile,
  onRequireAuth,
  title = 'Family & Senior Care Profiles',
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState<FamilyRelationship>('parent');
  const [ageYears, setAgeYears] = useState('65');
  const [bloodGroup, setBloodGroup] = useState('');
  const [chronicNotes, setChronicNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!currentUser) return null;

  const members = currentUser.familyMembers || [];
  const activeMember = members.find((m) => m.id === activeProfileId) || null;
  const isCarePassActive = currentUser.subscription?.status === 'active';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddProfile) return;
    const cleanName = name.trim();
    const parsedAge = Number(ageYears);
    if (cleanName.length < 2) {
      setError('Enter the family member’s full name.');
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 115) {
      setError('Enter a valid age between 0 and 115.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onAddProfile({
        name: cleanName,
        relationship,
        ageYears: Math.round(parsedAge),
        bloodGroup: bloodGroup.trim() || undefined,
        chronicNotes: chronicNotes.trim() || undefined,
      });
      setName('');
      setAgeYears('65');
      setBloodGroup('');
      setChronicNotes('');
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add family profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-gradient-to-br from-white via-[#F9FBFA] to-sky-50/45 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-4 sm:p-5 space-y-3 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
            <span className="text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 rounded-lg px-2 py-0.5 tabular-nums">
              1 Wallet (₹{currentUser.walletBalanceInr}) · Care Pass{' '}
              {isCarePassActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Separate medicines, bookings, and encrypted vault records for parents or kids under your single account.
          </p>
        </div>

        {onAddProfile && (
          <button
            type="button"
            onClick={() => {
              if (!currentUser && onRequireAuth) {
                onRequireAuth();
                return;
              }
              setShowAddForm((v) => !v);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap self-start sm:self-auto min-h-[38px]"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showAddForm ? 'Close' : 'Add Parent / Child'}
          </button>
        )}
      </div>

      {/* Profile Selector Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {includeAllOption && (
          <button
            type="button"
            onClick={() => onSelectProfile('all')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[38px] ${
              activeProfileId === 'all'
                ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            All Household ({members.length + 1})
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectProfile('self')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[38px] ${
            activeProfileId === 'self'
              ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
              : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          Self ({currentUser.name.split(' ')[0]})
        </button>

        {members.map((member) => {
          const isSelected = activeProfileId === member.id;
          const isConfirming = confirmRemoveId === member.id;
          return (
            <div
              key={member.id}
              className={`inline-flex items-center rounded-xl border transition-colors ${
                isSelected
                  ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                  : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectProfile(member.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold min-h-[38px]"
              >
                <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                <span>{member.name}</span>
                <span
                  className={`text-[10px] font-medium ${
                    isSelected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  · {FAMILY_RELATIONSHIP_LABELS[member.relationship]} ({member.ageYears}y)
                </span>
              </button>

              {onRemoveProfile && (
                isConfirming ? (
                  <div className="flex items-center gap-1 pr-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setSaving(true);
                        try {
                          await onRemoveProfile(member.id);
                          if (activeProfileId === member.id) {
                            onSelectProfile(includeAllOption ? 'all' : 'self');
                          }
                        } finally {
                          setSaving(false);
                          setConfirmRemoveId(null);
                        }
                      }}
                      disabled={saving}
                      className="rounded-md bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-500"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(null)}
                      className={`rounded-md px-1.5 py-1 text-[10px] font-semibold ${
                        isSelected ? 'text-emerald-100 hover:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(member.id)}
                    aria-label={`Remove ${member.name} profile`}
                    title={`Remove ${member.name}`}
                    className={`pr-2.5 pl-1 py-2 transition-colors ${
                      isSelected
                        ? 'text-emerald-200 hover:text-white'
                        : 'text-slate-400 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>
          );
        })}
      </div>

      {activeMember && (activeMember.bloodGroup || activeMember.chronicNotes) && (
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/55 dark:bg-emerald-950/30 px-3.5 py-2 text-[11px] text-emerald-950 dark:text-emerald-200 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-bold">
            Active Care Profile: {activeMember.name} ({FAMILY_RELATIONSHIP_LABELS[activeMember.relationship]}, {activeMember.ageYears} yrs)
          </span>
          {activeMember.bloodGroup && (
            <span className="font-mono font-semibold">Blood Group: {activeMember.bloodGroup}</span>
          )}
          {activeMember.chronicNotes && <span>Care Notes: {activeMember.chronicNotes}</span>}
        </div>
      )}

      {showAddForm && onAddProfile && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Add Parent, Child, or Dependent Profile (No Extra Care Pass Fee)
            </span>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="block lg:col-span-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Full Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Suresh Sharma"
                required
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Relationship</span>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as FamilyRelationship)}
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
              >
                <option value="parent">Senior Parent</option>
                <option value="child">Child</option>
                <option value="spouse">Spouse</option>
                <option value="elder_relative">Elder Relative</option>
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Age (Years)</span>
              <input
                type="number"
                min={0}
                max={115}
                value={ageYears}
                onChange={(e) => setAgeYears(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Blood Group (Opt.)</span>
              <input
                type="text"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                placeholder="e.g. O+"
                maxLength={12}
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="block flex-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Chronic Conditions / Care Notes (Optional)
              </span>
              <input
                type="text"
                value={chronicNotes}
                onChange={(e) => setChronicNotes(e.target.value)}
                placeholder="e.g. Type-2 Diabetes, knee pain, penicillin allergy"
                maxLength={180}
                className="mt-1 w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[38px]"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 whitespace-nowrap min-h-[38px]"
            >
              {saving ? 'Saving…' : 'Save Family Profile'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
