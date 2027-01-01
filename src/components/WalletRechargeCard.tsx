import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Wallet,
} from 'lucide-react';
import type { UserProfile, WalletTransaction } from '../types/grow-life.ts';

interface WalletRechargeCardProps {
  currentUser: UserProfile | null;
  transactions: WalletTransaction[];
  onActivateCarePass: () => void;
  onTopUpWallet: (amountInr: number) => void;
  onToggleSubscriptionDemo: () => Promise<void>;
  onRotateSafetyPin?: () => Promise<void>;
  onToggleWalletLock?: (safetyPin?: string) => Promise<void>;
  onOpenAuth: (portal: 'patient' | 'staff') => void;
}

export const WalletRechargeCard: React.FC<WalletRechargeCardProps> = ({
  currentUser,
  transactions,
  onActivateCarePass,
  onTopUpWallet,
  onToggleSubscriptionDemo,
  onRotateSafetyPin,
  onToggleWalletLock,
  onOpenAuth,
}) => {
  const [toggling, setToggling] = useState(false);
  const [pinVisible, setPinVisible] = useState(false);
  const [unlockPromptOpen, setUnlockPromptOpen] = useState(false);
  const [unlockPinInput, setUnlockPinInput] = useState('');
  const [lockBusy, setLockBusy] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);

  if (!currentUser) {
    return (
      <section className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-gradient-to-br from-white via-[#F9FBFA] to-sky-50/45 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Dual-Side Care Wallet &amp; Verification Safety Lock Code
            </p>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              ₹49/mo Recharge · ₹5 Patient + ₹5 Provider Fee · 4-Digit Wallet Safety Lock
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Sign in separately as a Patient or Doctor/Staff member. Your Patient Wallet includes a 4-digit Verification Safety Lock Code to authorize bookings and video consultations securely.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('patient')}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[44px]"
            >
              Patient Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('staff')}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[44px]"
            >
              Doctor / Staff Sign In
            </button>
          </div>
        </div>
      </section>
    );
  }

  const isActive = currentUser.subscription.status === 'active';
  const isStaff = currentUser.role === 'staff';
  const walletLow = currentUser.walletBalanceInr < 5;
  const isLocked = Boolean(currentUser.walletLocked);
  const safetyPin = currentUser.walletSafetyPin || '4829';

  const handleToggle = async () => {
    setToggling(true);
    try {
      await onToggleSubscriptionDemo();
    } finally {
      setToggling(false);
    }
  };

  const handleLockAction = async () => {
    if (!onToggleWalletLock) return;
    setLockError(null);
    if (isLocked && !unlockPromptOpen) {
      setUnlockPromptOpen(true);
      return;
    }
    setLockBusy(true);
    try {
      await onToggleWalletLock(isLocked ? unlockPinInput.trim() : undefined);
      setUnlockPromptOpen(false);
      setUnlockPinInput('');
    } catch (err) {
      setLockError(err instanceof Error ? err.message : 'Invalid safety lock code.');
    } finally {
      setLockBusy(false);
    }
  };

  return (
    <section
      aria-label="Care Wallet and Monthly Recharge"
      className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Monthly APK Recharge Status */}
        <div
          className={`lg:col-span-5 rounded-2xl border p-5 flex flex-col justify-between gap-4 grow-life-card-lift ${
            isActive
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60 dark:from-emerald-950/50 dark:via-slate-900 dark:to-teal-950/35'
              : 'border-amber-300 dark:border-amber-700/70 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/60 dark:from-amber-950/50 dark:via-slate-900 dark:to-orange-950/35'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p
                className={`text-xs font-semibold ${
                  isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-300'
                }`}
              >
                {isStaff ? 'Doctor / Staff Monthly Pass' : 'Patient Monthly APK Recharge'}
              </p>
              <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {isActive ? 'Active · ₹49 / month' : 'Recharge Required · ₹49 / month'}
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isActive
                  ? currentUser.subscription.renewsAt
                    ? `All Grow-Life functions unlocked until ${new Date(
                        currentUser.subscription.renewsAt,
                      ).toLocaleDateString('en-IN', { dateStyle: 'medium' })}.`
                    : 'All Grow-Life functions are active.'
                  : 'Your monthly recharge is inactive. Recharge ₹49 to unlock visits, video calls, live GPS, and chat.'}
              </p>
            </div>
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm shrink-0 ${
                isActive
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
                  : 'bg-gradient-to-br from-amber-500 to-orange-600'
              }`}
            >
              {isActive ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onActivateCarePass}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition-all min-h-[42px] shadow-xs grow-life-press ${
                isActive
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:brightness-105'
                  : 'bg-gradient-to-r from-amber-600 to-orange-600 text-white hover:brightness-105'
              }`}
            >
              {isActive ? 'Renew ₹49 / mo' : 'Recharge ₹49 Now'}
            </button>

            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggle()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/90 dark:bg-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[42px] grow-life-press"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              {toggling
                ? 'Updating…'
                : isActive
                  ? 'Test Expired State'
                  : 'Restore Demo Active'}
            </button>
          </div>
        </div>

        {/* Wallet Balance + Verification Safety Lock Code */}
        <div className="lg:col-span-7 rounded-2xl border border-sky-200/90 dark:border-sky-800/60 bg-gradient-to-br from-sky-50/85 via-white to-indigo-50/55 dark:from-sky-950/40 dark:via-slate-900 dark:to-indigo-950/35 p-5 flex flex-col justify-between gap-4 grow-life-card-lift">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-start">
            <div className="sm:col-span-7">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-xs">
                  <Wallet className="w-3.5 h-3.5" />
                </span>
                <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                  {isStaff ? 'Service Staff Wallet' : 'Patient Service Wallet'}
                </p>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  ₹{currentUser.walletBalanceInr}
                </span>
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">available</span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                ₹5 from Patient wallet + ₹5 from Provider/Ambulance wallet (₹10 total) per completed service (0% commission).
              </p>
              {walletLow && (
                <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
                  Balance below ₹5 minimum. Top up to confirm services.
                </p>
              )}
            </div>

            {/* Verification Safety Lock Code Box */}
            <div className="sm:col-span-5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-white/95 dark:bg-slate-800/70 p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  Verification Safety Lock Code
                </span>
                <span
                  className={`text-[11px] font-bold ${
                    isLocked ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {isLocked ? 'Locked' : 'Unlocked'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg bg-sky-50/85 dark:bg-slate-800 px-3 py-2">
                <span className="font-mono text-base font-bold tracking-[0.28em] text-slate-900 dark:text-white tabular-nums">
                  {pinVisible ? safetyPin : '••••'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPinVisible((v) => !v)}
                    aria-label={pinVisible ? 'Hide safety lock code' : 'Show safety lock code'}
                    className="rounded-md p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                  >
                    {pinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  {onRotateSafetyPin && (
                    <button
                      type="button"
                      onClick={() => void onRotateSafetyPin()}
                      aria-label="Rotate safety lock code"
                      title="Generate new 4-digit safety code"
                      className="rounded-md p-1.5 text-indigo-700 dark:text-indigo-400 hover:bg-white dark:hover:bg-slate-700"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {onToggleWalletLock && (
                <div className="space-y-2">
                  {unlockPromptOpen && isLocked && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="password"
                        maxLength={4}
                        value={unlockPinInput}
                        onChange={(e) =>
                          setUnlockPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="Enter 4-digit code"
                        className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  )}
                  {lockError && <p className="text-[11px] font-medium text-red-700 dark:text-red-400">{lockError}</p>}
                  <button
                    type="button"
                    disabled={lockBusy}
                    onClick={() => void handleLockAction()}
                    className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors min-h-[34px] grow-life-press ${
                      isLocked
                        ? 'bg-amber-600 text-white hover:bg-amber-500'
                        : 'border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                    }`}
                  >
                    {isLocked ? (
                      <>
                        <Unlock className="w-3 h-3" />
                        {unlockPromptOpen ? 'Confirm Safety Code' : 'Unlock with 4-Digit PIN'}
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        Lock Wallet with PIN
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {[50, 100, 200].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => onTopUpWallet(amt)}
                className="rounded-xl border border-sky-200 dark:border-sky-700/70 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-sky-800 dark:text-sky-300 hover:bg-sky-50 hover:border-sky-400 dark:hover:bg-slate-700 tabular-nums min-h-[40px] shadow-xs grow-life-press"
              >
                + Add ₹{amt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Wallet & ₹5 Dual-Side Debit History */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
        <div className="flex items-center justify-between mb-2.5">
          <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Recent Wallet Activity (₹5 Each Side Debits, Video Calls &amp; Recharges)
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {transactions.length} entries
          </span>
        </div>

        {transactions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
            No wallet transactions yet. Book a visit or top up to see live entries.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
            {transactions.slice(0, 6).map((tx) => {
              const isDebit = tx.type === 'debit';
              return (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg shrink-0 ${
                        isDebit
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {isDebit ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">{tx.description}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tx.actorName} ·{' '}
                        {new Date(tx.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      isDebit ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {isDebit ? `-₹${tx.amountInr}` : `+₹${tx.amountInr}`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
