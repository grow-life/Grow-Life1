import React from 'react';
import { FileCheck2, Lock, Search, Unlock } from 'lucide-react';
import { MotionSection } from '../MotionCard.tsx';
import type {
  AdminSanitizedUser,
  ClinicianDutyStatus,
  StaffMember,
  UserRole,
  VerificationStatus,
} from '../../types/grow-life.ts';
import { formatInr } from './adminHelpers.ts';

interface AdminUsersTabProps {
  currentUserId: string;
  filteredUsers: AdminSanitizedUser[];
  busyKey: string | null;
  userSearch: string;
  onUserSearchChange: (val: string) => void;
  userRoleFilter: 'all' | UserRole;
  onUserRoleFilterChange: (val: 'all' | UserRole) => void;
  walletEditUserId: string | null;
  onToggleWalletEditUser: (userId: string) => void;
  onClearWalletEditUser: () => void;
  walletDeltaInput: string;
  onWalletDeltaInputChange: (val: string) => void;
  walletReasonInput: string;
  onWalletReasonInputChange: (val: string) => void;
  onSaveUserPatch: (
    user: AdminSanitizedUser,
    patch: Record<string, unknown>,
    label: string,
  ) => Promise<void>;
}

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  currentUserId,
  filteredUsers,
  busyKey,
  userSearch,
  onUserSearchChange,
  userRoleFilter,
  onUserRoleFilterChange,
  walletEditUserId,
  onToggleWalletEditUser,
  onClearWalletEditUser,
  walletDeltaInput,
  onWalletDeltaInputChange,
  walletReasonInput,
  onWalletReasonInputChange,
  onSaveUserPatch,
}) => (
  <MotionSection className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          All Registered Accounts &amp; Wallet Controls
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage user roles, ₹49 Care Pass activation, wallet lock state, conduct strikes, and balance adjustments.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => onUserSearchChange(e.target.value)}
            placeholder="Search name, phone, GRW ID…"
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[38px]"
          />
        </div>
        <select
          aria-label="Filter users by role"
          value={userRoleFilter}
          onChange={(e) => onUserRoleFilterChange(e.target.value as 'all' | UserRole)}
          className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 min-h-[38px]"
        >
          <option value="all">All Roles</option>
          <option value="patient">Patients</option>
          <option value="staff">Doctors &amp; Staff</option>
          <option value="admin">Admins</option>
        </select>
      </div>
    </div>

    <div className="overflow-x-auto rounded-xl border border-[#DCE5DF] dark:border-slate-800">
      <table className="w-full min-w-[820px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <th className="px-3.5 py-2.5">Account</th>
            <th className="px-3 py-2.5">Role</th>
            <th className="px-3 py-2.5">Care Pass</th>
            <th className="px-3 py-2.5 text-right">Wallet</th>
            <th className="px-3 py-2.5 text-center">Lock</th>
            <th className="px-3 py-2.5 text-center">Strikes</th>
            <th className="px-3.5 py-2.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredUsers.map((u) => {
            const isBusy = busyKey === `user-${u.id}`;
            const isSelf = u.id === currentUserId;
            return (
              <React.Fragment key={u.id}>
                <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-3.5 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {u.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {u.growLifeUserId || u.id} · {u.phone}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <select
                      aria-label={`Change role for ${u.name}`}
                      disabled={isBusy || isSelf}
                      value={u.role}
                      onChange={(e) =>
                        void onSaveUserPatch(
                          u,
                          { role: e.target.value },
                          `Updated ${u.name} role to ${e.target.value}`,
                        )
                      }
                      className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 disabled:opacity-60"
                    >
                      <option value="patient">patient</option>
                      <option value="staff">staff</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onSaveUserPatch(
                          u,
                          {
                            subscriptionStatus:
                              u.subscription.status === 'active'
                                ? 'inactive'
                                : 'active',
                          },
                          `Updated Care Pass for ${u.name}`,
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                        u.subscription.status === 'active'
                          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                          : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      {u.subscription.status === 'active' ? 'Active (₹49)' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {formatInr(u.walletBalanceInr)}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onSaveUserPatch(
                          u,
                          { walletLocked: !u.walletLocked },
                          `${u.walletLocked ? 'Unlocked' : 'Locked'} wallet for ${u.name}`,
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                        u.walletLocked
                          ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {u.walletLocked ? (
                        <>
                          <Lock className="w-3 h-3" />
                          Locked
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" />
                          Open
                        </>
                      )}
                    </button>
                  </td>
                  <td className="px-3 py-3 text-center font-mono tabular-nums">
                    <div className="inline-flex items-center gap-1">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {u.conductStrikes}
                      </span>
                      {u.conductStrikes > 0 && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void onSaveUserPatch(
                              u,
                              { conductStrikes: 0 },
                              `Reset strikes for ${u.name}`,
                            )
                          }
                          className="text-[11px] font-sans font-semibold text-emerald-700 dark:text-emerald-400 hover:underline ml-1"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleWalletEditUser(u.id)}
                      className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      {walletEditUserId === u.id ? 'Close' : 'Adjust ₹'}
                    </button>
                  </td>
                </tr>
                {walletEditUserId === u.id && (
                  <tr className="bg-[#F9FBFA] dark:bg-slate-800/60">
                    <td colSpan={7} className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Delta (₹, negative to debit):
                          <input
                            type="number"
                            value={walletDeltaInput}
                            onChange={(e) => onWalletDeltaInputChange(e.target.value)}
                            className="ml-2 w-24 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </label>
                        <input
                          type="text"
                          value={walletReasonInput}
                          onChange={(e) => onWalletReasonInputChange(e.target.value)}
                          placeholder="Audit reason…"
                          className="flex-1 min-w-[180px] rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            const delta = Number(walletDeltaInput);
                            if (!Number.isFinite(delta) || delta === 0) return;
                            void onSaveUserPatch(
                              u,
                              {
                                walletAdjustmentInr: delta,
                                walletReason: walletReasonInput,
                              },
                              `Adjusted ${u.name} wallet by ${delta >= 0 ? '+' : ''}₹${delta}`,
                            ).then(() => onClearWalletEditUser());
                          }}
                          className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                        >
                          Apply Adjustment
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  </MotionSection>
);

interface AdminStaffTabProps {
  filteredStaff: StaffMember[];
  busyKey: string | null;
  staffSearch: string;
  onStaffSearchChange: (val: string) => void;
  staffCategoryFilter: 'all' | 'ambulance' | 'clinicians' | 'pending';
  onStaffCategoryFilterChange: (val: 'all' | 'ambulance' | 'clinicians' | 'pending') => void;
  staffFeeDrafts: Record<string, { homeFee: string; videoRate: string }>;
  onUpdateStaffFeeDraft: (staffId: string, next: { homeFee: string; videoRate: string }) => void;
  onSaveStaffPatch: (
    staff: StaffMember,
    patch: Record<string, unknown>,
    label: string,
  ) => Promise<void>;
  onReviewStaffDocument: (
    staff: StaffMember,
    docId: string,
    decision: 'verified' | 'rejected',
  ) => Promise<void>;
}

export const AdminStaffTab: React.FC<AdminStaffTabProps> = ({
  filteredStaff,
  busyKey,
  staffSearch,
  onStaffSearchChange,
  staffCategoryFilter,
  onStaffCategoryFilterChange,
  staffFeeDrafts,
  onUpdateStaffFeeDraft,
  onSaveStaffPatch,
  onReviewStaffDocument,
}) => (
  <MotionSection className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Clinician &amp; Ambulance KYC, Duty &amp; Pricing Control
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Verify clinician &amp; ambulance documents, toggle active duty, adjust rates, or clear conduct strikes.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter partners by category"
          value={staffCategoryFilter}
          onChange={(e) =>
            onStaffCategoryFilterChange(
              e.target.value as 'all' | 'ambulance' | 'clinicians' | 'pending',
            )
          }
          className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 min-h-[38px]"
        >
          <option value="all">All Partners</option>
          <option value="ambulance">Ambulance Owners</option>
          <option value="clinicians">Doctors &amp; Clinicians</option>
          <option value="pending">Pending Verification</option>
        </select>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={staffSearch}
            onChange={(e) => onStaffSearchChange(e.target.value)}
            placeholder="Search doctor, ambulance, reg no…"
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[38px]"
          />
        </div>
      </div>
    </div>

    <div className="space-y-3">
      {filteredStaff.map((s) => {
        const isBusy = busyKey === `staff-${s.id}`;
        const draft = staffFeeDrafts[s.id] || {
          homeFee: String(s.homeVisitFeeInr ?? 499),
          videoRate: String(s.videoRatePerMinInr ?? 25),
        };
        return (
          <div
            key={s.id}
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {s.name}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {s.growLifeUserId || s.id} · {s.registrationNumber}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {s.roleTitle} · {s.qualificationDegree} · ★{' '}
                  <span className="font-mono tabular-nums">{s.rating.toFixed(1)}</span> ·{' '}
                  <span className="font-mono tabular-nums">{s.completedVisits}</span> visits · Strikes:{' '}
                  <span className="font-mono tabular-nums font-bold">{s.conductStrikes ?? 0}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(['verified', 'pending', 'rejected'] as VerificationStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void onSaveStaffPatch(
                        s,
                        { verificationStatus: st },
                        `${s.name} marked ${st}`,
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold capitalize whitespace-nowrap ${
                      s.verificationStatus === st
                        ? st === 'verified'
                          ? 'border-emerald-600 bg-emerald-700 text-white'
                          : st === 'pending'
                            ? 'border-amber-500 bg-amber-600 text-white'
                            : 'border-rose-600 bg-rose-700 text-white'
                        : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Duty:
                  <select
                    aria-label={`Duty status for ${s.name}`}
                    disabled={isBusy}
                    value={s.dutyStatus || 'offline'}
                    onChange={(e) =>
                      void onSaveStaffPatch(
                        s,
                        { dutyStatus: e.target.value as ClinicianDutyStatus },
                        `Updated ${s.name} duty status`,
                      )
                    }
                    className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    <option value="on_duty">On Duty</option>
                    <option value="on_break">On Break</option>
                    <option value="offline">Offline</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Home ₹:
                  <input
                    type="number"
                    value={draft.homeFee}
                    onChange={(e) =>
                      onUpdateStaffFeeDraft(s.id, { ...draft, homeFee: e.target.value })
                    }
                    className="w-20 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Video ₹/m:
                  <input
                    type="number"
                    value={draft.videoRate}
                    onChange={(e) =>
                      onUpdateStaffFeeDraft(s.id, { ...draft, videoRate: e.target.value })
                    }
                    className="w-16 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void onSaveStaffPatch(
                      s,
                      {
                        homeVisitFeeInr: Number(draft.homeFee),
                        videoRatePerMinInr: Number(draft.videoRate),
                      },
                      `Saved fee rates for ${s.name}`,
                    )
                  }
                  className="rounded-lg border border-emerald-600 bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  Save Rates
                </button>
              </div>

              {(s.conductStrikes ?? 0) > 0 && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void onSaveStaffPatch(
                      s,
                      { conductStrikes: 0 },
                      `Cleared strikes for ${s.name}`,
                    )
                  }
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Clear Conduct Strikes
                </button>
              )}
            </div>

            {s.documents && s.documents.length > 0 && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {s.discipline === 'ambulance'
                    ? 'Ambulance Vehicle & EMT Documents'
                    : 'Submitted Verification Documents'}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {s.documents.map((doc) => {
                    const docBusy = busyKey === `staff-doc-${s.id}-${doc.id}`;
                    return (
                      <div
                        key={doc.id}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 flex items-start justify-between gap-2 text-[11px]"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {doc.fileDataUrl && (
                            <img
                              src={doc.fileDataUrl}
                              alt={doc.type}
                              className="h-9 w-11 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                              <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="truncate">{doc.type}</span>
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate">
                              {doc.fileName}
                              {doc.documentNumber ? ` · ${doc.documentNumber}` : ''}
                              {doc.vehicleNumber ? ` · ${doc.vehicleNumber}` : ''}
                              {doc.expiryDate ? ` · Exp ${doc.expiryDate}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={docBusy}
                            onClick={() =>
                              void onReviewStaffDocument(s, doc.id, 'verified')
                            }
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              doc.status === 'verified'
                                ? 'border-emerald-600 bg-emerald-700 text-white'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                            }`}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={docBusy}
                            onClick={() =>
                              void onReviewStaffDocument(s, doc.id, 'rejected')
                            }
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              doc.status === 'rejected'
                                ? 'border-rose-600 bg-rose-700 text-white'
                                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-700/60 dark:bg-rose-950/40 dark:text-rose-300'
                            }`}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  </MotionSection>
);
