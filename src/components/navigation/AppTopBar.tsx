import React, { useState } from 'react';
import {
  Bell,
  Camera,
  Menu,
  Mic,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import type { UserProfile } from '../../types/grow-life.ts';
import type { AlertSoundMode } from '../../utils/alertSoundEngine.ts';
import { triggerHapticTap } from '../../utils/haptics.ts';
import { getVoiceAssistantCopy } from '../../utils/voiceAssistantEngine.ts';
import type { AppNavItem, AppTab } from './appNavigationConfig.tsx';
import { AppPreferencesSheet } from './AppPreferencesSheet.tsx';

interface AppTopBarProps {
  theme: 'light' | 'dark';
  activeTab: AppTab;
  activeNavMeta: AppNavItem;
  currentUser: UserProfile | null;
  isAdminSignedIn: boolean;
  canShowDoctorStaffUi: boolean;
  seniorMode: boolean;
  unreadCount: number;
  alertSoundMode: AlertSoundMode;
  onOpenDrawer: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
  onBookCare: () => void;
  onOpenDpCapture: () => void;
  onOpenIdQr: () => void;
  onToggleTheme: () => void;
  onCycleSoundMode: () => void;
  onOpenNotifications: () => void;
  onLogout: () => void;
  onActivateCarePass: () => void;
  onManualSync?: () => void;
  isSyncing?: boolean;
}

export const AppTopBar: React.FC<AppTopBarProps> = React.memo(({
  theme,
  activeTab,
  activeNavMeta,
  currentUser,
  isAdminSignedIn,
  canShowDoctorStaffUi,
  seniorMode,
  unreadCount,
  alertSoundMode,
  onOpenDrawer,
  onSelectTab,
  onOpenAuth,
  onBookCare,
  onOpenDpCapture,
  onOpenIdQr,
  onToggleTheme,
  onCycleSoundMode,
  onOpenNotifications,
  onLogout,
  onActivateCarePass,
  onManualSync,
  isSyncing = false,
}) => {
  const { t } = useLanguage();
  const [isScrolled, setIsScrolled] = useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;
    const updateScrollState = () => {
      rafId = null;
      const y = window.scrollY || 0;
      setIsScrolled((prev) => {
        if (!prev && y > 44) return true;
        if (prev && y < 16) return false;
        return prev;
      });
    };
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateScrollState);
    };
    updateScrollState();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <>
      <header
        data-testid="app-top-bar"
        data-scrolled={isScrolled ? 'true' : 'false'}
        className={`sticky top-0 z-30 pt-safe border-b grow-life-glass-chrome transition-[box-shadow,border-color,background-color] duration-200 ease-out ${
          isScrolled
            ? 'border-[#D5E2DA] shadow-[0_8px_24px_-14px_rgba(6,78,59,0.24)] dark:border-slate-800 dark:shadow-[0_8px_26px_-14px_rgba(0,0,0,0.62)]'
            : 'border-[#D5E2DA]/80 shadow-[0_4px_20px_-12px_rgba(6,78,59,0.14)] dark:border-slate-800/80'
        }`}
      >
        <div
          className={`mx-auto flex max-w-7xl items-center justify-between gap-2.5 sm:gap-6 px-3.5 sm:px-6 transition-[min-height,height,padding] duration-200 ease-out ${
            isScrolled
              ? 'py-1.5 sm:py-0 min-h-[50px] sm:h-[52px]'
              : 'py-2 sm:py-0 min-h-[60px] sm:h-[64px]'
          }`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={onOpenDrawer}
              aria-label="Open side navigation menu"
              className={`flex items-center justify-center rounded-xl border border-[#D5E2DA] bg-white/80 text-slate-700 hover:border-emerald-600/50 hover:bg-emerald-50/70 transition-[width,height,transform,background-color,border-color,color,filter] duration-200 shrink-0 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-emerald-500 grow-life-press ${
                isScrolled && !seniorMode ? 'h-9 w-9' : 'h-10 w-10'
              }`}
            >
              <Menu className={isScrolled && !seniorMode ? 'w-4 h-4' : 'w-5 h-5'} />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab(canShowDoctorStaffUi ? 'verify' : 'overview')}
              className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 font-display group grow-life-press"
            >
              <span
                className={`relative flex items-center justify-center rounded-xl bg-gradient-to-br from-emerald-50 to-teal-100/80 p-0.5 ring-1 ring-emerald-700/15 shadow-xs dark:from-emerald-950 dark:to-teal-900/60 dark:ring-emerald-400/25 shrink-0 transition-[width,height] duration-200 ease-out ${
                  isScrolled ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-9 w-9'
                }`}
              >
                <img
                  src="/icon.svg"
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="h-full w-full rounded-[10px] object-cover"
                />
              </span>
              <span
                className={`font-bold tracking-tight leading-none text-slate-900 dark:text-white transition-[font-size] duration-200 ease-out ${
                  isScrolled ? 'text-lg sm:text-[20px]' : 'text-xl sm:text-[23px]'
                }`}
              >
                Grow-<span className="grow-life-text-beauty">Life</span>
              </span>
            </button>
          </div>

          <div
            className={`hidden md:flex items-center gap-2 rounded-xl bg-[#EEF4F0]/90 font-medium text-slate-600 dark:bg-slate-900/90 dark:text-slate-300 truncate max-w-md border border-[#D5E2DA]/60 dark:border-slate-800 transition-[padding,font-size] duration-200 ease-out ${
              isScrolled ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            }`}
          >
            <span
              className={`flex items-center justify-center rounded-lg shrink-0 transition-[width,height] duration-200 ${activeNavMeta.iconBg} ${
                isScrolled ? 'h-5 w-5' : 'h-6 w-6'
              }`}
            >
              {activeNavMeta.icon}
            </span>
            <span className="font-semibold text-slate-900 dark:text-white">{activeNavMeta.label}</span>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
              ·
            </span>
            <span className="truncate">{activeNavMeta.subtitle}</span>
          </div>

          <div className="shrink-0 flex items-center gap-1.5">
            {onManualSync && (
              <button
                type="button"
                onClick={() => {
                  triggerHapticTap('light');
                  onManualSync();
                }}
                disabled={isSyncing}
                aria-label="Sync latest care data"
                title="Refresh care data"
                data-testid="topbar-sync-btn"
                className={`flex items-center justify-center rounded-xl border border-[#DCE5DF] bg-[#F8FAF9] text-slate-700 hover:border-emerald-600/50 hover:bg-emerald-50/50 transition-[width,height,transform,background-color,border-color,color,filter] duration-200 shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-500 disabled:opacity-60 grow-life-press ${
                  isScrolled && !seniorMode ? 'h-9 w-9' : 'h-10 w-10'
                }`}
              >
                <RefreshCw
                  className={`w-4 h-4 ${isSyncing ? 'animate-spin text-emerald-600 dark:text-emerald-400' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
            {currentUser ? (
              <div className="flex items-center gap-1.5">
                {isAdminSignedIn && !seniorMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHapticTap('light');
                        onSelectTab('admin');
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-[transform,background-color,border-color,color,filter] duration-150 whitespace-nowrap shrink-0 min-h-[40px] grow-life-press ${
                        activeTab === 'admin'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Admin Control
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHapticTap('medium');
                        onBookCare();
                      }}
                      className="hidden sm:inline-flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-[transform,background-color,border-color,color,filter] duration-150 whitespace-nowrap shrink-0 min-h-[40px] grow-life-press"
                    >
                      {t.actions.bookCare}
                    </button>
                  </>
                )}
                {canShowDoctorStaffUi ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticTap('light');
                      onSelectTab('verify');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-[transform,background-color,border-color,color,filter] duration-150 whitespace-nowrap shrink-0 min-h-[40px] grow-life-press ${
                      activeTab === 'verify'
                        ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                        : 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                    }`}
                  >
                    <Stethoscope className="w-3.5 h-3.5" />
                    {t.nav.verify.label}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHapticTap('medium');
                      onBookCare();
                    }}
                    className="rounded-xl bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 hover:brightness-105 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-700/20 transition-[transform,background-color,border-color,color,filter] duration-150 whitespace-nowrap shrink-0 min-h-[40px] grow-life-press"
                  >
                    {t.actions.bookCare}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerHapticTap('light');
                  onOpenAuth('patient');
                }}
                className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 hover:brightness-105 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-700/20 transition-[transform,background-color,border-color,color,filter] duration-150 whitespace-nowrap shrink-0 min-h-[40px] grow-life-press"
              >
                {t.actions.signIn}
              </button>
            )}
          </div>
        </div>
      </header>
    </>
  );
});

interface AppControlStripProps {
  theme: 'light' | 'dark';
  activeTab: AppTab;
  currentUser: UserProfile | null;
  canShowDoctorStaffUi: boolean;
  unreadCount: number;
  alertSoundMode: AlertSoundMode;
  biometricEnrolled?: boolean;
  voiceGuideEnabled?: boolean;
  onSelectTab: (tab: AppTab) => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
  onOpenDpCapture: () => void;
  onOpenIdQr: () => void;
  onOpenBiometricSettings?: () => void;
  onOpenVoiceAssistant?: () => void;
  onOpenWelcomeTour?: () => void;
  onToggleTheme: () => void;
  onCycleSoundMode: () => void;
  onOpenNotifications: () => void;
  onLogout: () => void;
  onActivateCarePass: () => void;
}

export const AppControlStrip: React.FC<AppControlStripProps> = React.memo(({
  theme,
  activeTab,
  currentUser,
  canShowDoctorStaffUi,
  unreadCount,
  alertSoundMode,
  biometricEnrolled = false,
  voiceGuideEnabled = false,
  onSelectTab,
  onOpenAuth,
  onOpenDpCapture,
  onOpenIdQr,
  onOpenBiometricSettings,
  onOpenVoiceAssistant,
  onOpenWelcomeTour,
  onToggleTheme,
  onCycleSoundMode,
  onOpenNotifications,
  onLogout,
  onActivateCarePass,
}) => {
  const { t, language, seniorMode } = useLanguage();
  const voiceCopy = getVoiceAssistantCopy(language);
  const [prefsOpen, setPrefsOpen] = useState(false);

  return (
    <div className="space-y-2.5">
      <div className="grow-life-bento-card rounded-2xl border px-3 sm:px-4 py-2">
        {/* Clean Single-Row Identity & Essential Actions */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-x-2 text-xs text-slate-600 dark:text-slate-300 min-w-0">
            {currentUser ? (
              <>
                <button
                  type="button"
                  onClick={onOpenDpCapture}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-[#F8FAF9] pr-2.5 pl-1 py-0.5 hover:border-emerald-500/60 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:hover:border-emerald-500 min-h-[34px] min-w-0"
                  title="Capture or upload live profile DP"
                >
                  <span className="h-6 w-6 rounded-full overflow-hidden bg-emerald-100 flex items-center justify-center shrink-0 dark:bg-emerald-950">
                    {currentUser.avatarUrl ? (
                      <img
                        src={currentUser.avatarUrl}
                        alt={currentUser.name}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-900 dark:text-emerald-200">
                        {currentUser.name
                          .split(' ')
                          .slice(0, 2)
                          .map((w) => w[0])
                          .join('')}
                      </span>
                    )}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[110px] sm:max-w-[180px]">
                    {currentUser.name}
                  </span>
                  <Camera className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
                </button>
                <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-600">·</span>
                <span className="hidden sm:inline font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  {currentUser.role === 'staff'
                    ? t.headerStatus.roleStaff
                    : currentUser.role === 'admin'
                      ? t.headerStatus.roleAdmin
                      : t.headerStatus.rolePatient}
                </span>
                {currentUser.growLifeUserId && (
                  <>
                    <span aria-hidden="true" className="hidden md:inline text-slate-300 dark:text-slate-600">·</span>
                    <span className="hidden md:inline font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      ID: {currentUser.growLifeUserId}
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-600">·</span>
                <span className="hidden sm:inline font-mono font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                  {t.headerStatus.walletPrefix} ₹{currentUser.walletBalanceInr}
                </span>
                <span aria-hidden="true" className="hidden lg:inline text-slate-300 dark:text-slate-600">·</span>
                <span
                  className={`hidden lg:inline whitespace-nowrap ${
                    currentUser.subscription.status === 'active'
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-amber-700 dark:text-amber-400 font-semibold'
                  }`}
                >
                  {currentUser.subscription.status === 'active'
                    ? t.headerStatus.passActive
                    : t.headerStatus.passRequired}
                </span>
              </>
            ) : (
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                {t.meta.guestSummaryLine}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Open appointment reminders"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF9] px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap min-h-[36px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 grow-life-press"
            >
              <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">{t.actions.alerts}</span>
              {unreadCount > 0 && (
                <span className="tabular-nums font-bold text-rose-600 dark:text-rose-400">
                  {unreadCount}
                </span>
              )}
            </button>

            {onOpenVoiceAssistant && (
              <button
                type="button"
                data-testid="voice-assist-toggle"
                onClick={() => {
                  triggerHapticTap('medium');
                  onOpenVoiceAssistant();
                }}
                title={voiceCopy.buttonTitle}
                aria-label={voiceCopy.buttonTitle}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-[transform,background-color,border-color,color] duration-150 grow-life-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  seniorMode ? 'min-h-[48px]' : 'min-h-[36px]'
                } ${
                  voiceGuideEnabled
                    ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-600'
                    : 'border-emerald-600/45 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500/45 dark:bg-emerald-950/55 dark:text-emerald-100 dark:hover:bg-emerald-900/60'
                }`}
              >
                <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{voiceCopy.buttonLabel}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="open-preferences-sheet-btn"
              onClick={() => {
                triggerHapticTap('light');
                setPrefsOpen(true);
              }}
              aria-haspopup="dialog"
              aria-expanded={prefsOpen}
              aria-label="Open display and app preferences"
              title="Theme, sound, language, fonts & account"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF9] px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:border-emerald-500/50 whitespace-nowrap min-h-[36px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 grow-life-press"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="hidden sm:inline">Preferences</span>
            </button>
          </div>
        </div>
      </div>

      <AppPreferencesSheet
        open={prefsOpen}
        theme={theme}
        activeTab={activeTab}
        currentUser={currentUser}
        canShowDoctorStaffUi={canShowDoctorStaffUi}
        alertSoundMode={alertSoundMode}
        biometricEnrolled={biometricEnrolled}
        onClose={() => setPrefsOpen(false)}
        onSelectTab={onSelectTab}
        onOpenAuth={onOpenAuth}
        onOpenIdQr={onOpenIdQr}
        onOpenBiometricSettings={onOpenBiometricSettings}
        onOpenWelcomeTour={onOpenWelcomeTour}
        onToggleTheme={onToggleTheme}
        onCycleSoundMode={onCycleSoundMode}
        onLogout={onLogout}
      />

      {/* Monthly APK Recharge Gate Banner */}
      {currentUser && currentUser.subscription.status !== 'active' && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="min-w-0">
            <p className="text-sm font-bold text-amber-950 dark:text-amber-100">
              {t.headerStatus.rechargeBannerTitle}
            </p>
            <p className="text-xs text-amber-900/90 dark:text-amber-200/90 mt-0.5">
              {t.headerStatus.rechargeBannerBody}
            </p>
          </div>
          <button
            type="button"
            onClick={onActivateCarePass}
            className="rounded-xl bg-amber-700 hover:bg-amber-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[40px] shadow-xs grow-life-press"
          >
            {t.actions.rechargeNow}
          </button>
        </div>
      )}
    </div>
  );
});
