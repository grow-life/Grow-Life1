import React from 'react';
import { Ambulance, Camera, Compass, Fingerprint, KeyRound, LogOut, Mic, Moon, QrCode, Sun, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import type { UserProfile } from '../../types/grow-life.ts';
import { getVoiceAssistantCopy } from '../../utils/voiceAssistantEngine.ts';
import { ElderModeToggle } from '../ElderModeToggle.tsx';
import { FontPersonalizeControl } from '../FontPersonalizeControl.tsx';
import { LanguageSwitcher } from '../LanguageSwitcher.tsx';
import type { AppNavItem, AppTab } from './appNavigationConfig.tsx';
import { prefetchTabChunk } from './appTabLoaders.ts';

interface AppDrawerProps {
  open: boolean;
  theme: 'light' | 'dark';
  activeTab: AppTab;
  currentUser: UserProfile | null;
  navItems: AppNavItem[];
  biometricEnrolled?: boolean;
  voiceGuideEnabled?: boolean;
  onClose: () => void;
  onToggleTheme: () => void;
  onOpenIdQr: () => void;
  onOpenDpCapture: () => void;
  onOpenBiometricSettings?: () => void;
  onOpenVoiceAssistant?: () => void;
  onOpenWelcomeTour?: () => void;
  onOpenAuth: (portal?: 'patient' | 'staff' | 'ambulance') => void;
  onSelectTab: (tab: AppTab) => void;
  onLogout: () => void;
}

export const AppDrawer: React.FC<AppDrawerProps> = ({
  open,
  theme,
  activeTab,
  currentUser,
  navItems,
  biometricEnrolled = false,
  voiceGuideEnabled = false,
  onClose,
  onToggleTheme,
  onOpenIdQr,
  onOpenDpCapture,
  onOpenBiometricSettings,
  onOpenVoiceAssistant,
  onOpenWelcomeTour,
  onOpenAuth,
  onSelectTab,
  onLogout,
}) => {
  const { t, language } = useLanguage();
  const voiceCopy = getVoiceAssistantCopy(language);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/55 grow-life-backdrop-enter"
      />
      <aside
        aria-label="Play Store style navigation drawer"
        className="relative z-10 flex h-full w-80 max-w-[86vw] flex-col justify-between bg-white border-r border-[#DCE5DF] shadow-2xl overflow-y-auto dark:bg-slate-900 dark:border-slate-800 grow-life-drawer-enter"
      >
        <div>
          <div className="pt-safe bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-800 text-white shadow-xs">
            <div className="flex items-center justify-between px-5 py-4">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icon.svg"
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="h-9 w-9 rounded-xl shrink-0 ring-2 ring-white/25 shadow-xs"
                />
                <div>
                  <span className="block text-lg font-bold tracking-tight leading-none font-display">
                    Grow-Life
                  </span>
                  <span className="block text-[10px] font-medium text-emerald-100/90 mt-0.5">
                    {t.meta.brandTagline}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to Off-White light mode' : 'Switch to Dark mode'}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 transition-colors grow-life-press"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Moon className="w-4 h-4 text-emerald-100" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close menu"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 transition-colors grow-life-press"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div className="p-4 border-b border-[#DCE5DF] bg-[#F8FAF9] dark:border-slate-800 dark:bg-slate-900/80">
            {currentUser ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-11 w-11 rounded-full overflow-hidden ring-2 ring-emerald-600/35 bg-emerald-700 flex items-center justify-center shrink-0">
                      {currentUser.avatarUrl ? (
                        <img
                          src={currentUser.avatarUrl}
                          alt={currentUser.name}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold text-white">
                          {currentUser.name
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-slate-900 dark:text-white truncate">
                        {currentUser.name}
                      </span>
                      <span className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 capitalize">
                        {currentUser.role}
                        {currentUser.growLifeUserId ? ` · ${currentUser.growLifeUserId}` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenIdQr();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 shrink-0 grow-life-press"
                    >
                      <QrCode className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      ID QR
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDpCapture();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 shrink-0 grow-life-press"
                    >
                      <Camera className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      DP
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
                    <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {t.drawer.walletBalance}
                    </span>
                    <span className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      ₹{currentUser.walletBalanceInr}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <KeyRound className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                      {t.drawer.safetyPin}
                    </span>
                    <span className="block font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {currentUser.walletSafetyPin || '4829'}
                    </span>
                  </div>
                </div>
                {onOpenBiometricSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBiometricSettings();
                    }}
                    className={`w-full inline-flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                      biometricEnrolled
                        ? 'border-emerald-600/35 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'border-[#DCE5DF] bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Fingerprint className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>Fingerprint Sign-In</span>
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      {biometricEnrolled ? 'Active' : 'Enable'}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t.drawer.guestPrompt}
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth('patient');
                    }}
                    className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-2.5 text-xs font-semibold text-white shadow-xs min-h-[42px] grow-life-press"
                  >
                    {t.actions.signIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth('ambulance');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/80 dark:bg-rose-950/35 py-2 text-xs font-semibold text-rose-900 dark:text-rose-200 hover:bg-rose-100/70 min-h-[38px] grow-life-press"
                  >
                    <Ambulance className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    Ambulance Owner Sign In
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F8FAF9] dark:bg-slate-900/50">
            <LanguageSwitcher variant="drawer" />
            <ElderModeToggle variant="drawer" />
            {onOpenVoiceAssistant && (
              <button
                type="button"
                data-testid="drawer-voice-assist-btn"
                onClick={() => {
                  onClose();
                  onOpenVoiceAssistant();
                }}
                className={`mt-2 w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-[transform,background-color,border-color,color] duration-150 min-h-[48px] grow-life-press ${
                  voiceGuideEnabled
                    ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                    : 'border-emerald-300 bg-emerald-50/90 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-100'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold truncate">{voiceCopy.buttonLabel}</span>
                </span>
                <span className="rounded-lg px-2 py-0.5 text-[11px] font-bold bg-white/80 text-emerald-900 dark:bg-slate-900 dark:text-emerald-300 shrink-0">
                  {voiceGuideEnabled ? 'ON' : voiceCopy.hearButtonHint}
                </span>
              </button>
            )}
            <FontPersonalizeControl variant="drawer" currentUser={currentUser} />
          </div>

          <nav aria-label="Drawer navigation" className="p-3 space-y-1">
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Care Workspace
            </p>
            {navItems.map((item) => {
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  onPointerEnter={() => prefetchTabChunk(item.id)}
                  onTouchStart={() => prefetchTabChunk(item.id)}
                  className={`w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-[transform,background-color,border-color,color] duration-150 min-h-[48px] grow-life-press ${
                    isCurrent
                      ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 transition-colors ${
                      isCurrent ? 'bg-white/20 text-white' : item.iconBg
                    }`}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-tight">{item.label}</div>
                    <div
                      className={`text-[11px] truncate mt-0.5 ${
                        isCurrent ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
            {onOpenWelcomeTour && (
              <button
                type="button"
                data-testid="drawer-replay-welcome-tour-btn"
                onClick={() => {
                  onClose();
                  onOpenWelcomeTour();
                }}
                className="mt-2 w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors min-h-[46px] grow-life-press"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold leading-tight">Welcome tour</div>
                  <div className="text-[11px] truncate mt-0.5 text-slate-500 dark:text-slate-400">
                    Replay the 3-step guide
                  </div>
                </div>
              </button>
            )}
          </nav>
        </div>

        {currentUser && (
          <div className="border-t border-[#DCE5DF] p-4 pb-safe dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200/80 bg-rose-50/70 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200 min-h-[42px] grow-life-press"
            >
              <LogOut className="w-4 h-4" />
              {t.actions.signOut}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
