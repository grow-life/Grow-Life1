import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Cloud,
  CloudOff,
  Compass,
  Fingerprint,
  LogOut,
  Moon,
  QrCode,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Stethoscope,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import { useFirebase } from '../../context/FirebaseContext.tsx';
import type { UserProfile } from '../../types/grow-life.ts';
import type { AlertSoundMode } from '../../utils/alertSoundEngine.ts';
import { SwipeDismissSheet } from './SwipeDismissSheet.tsx';
import { triggerHapticTap } from '../../utils/haptics.ts';
import { ElderModeToggle } from '../ElderModeToggle.tsx';
import {
  FontPersonalizeControl,
  loadSavedFontScale,
  loadSavedFontVoice,
} from '../FontPersonalizeControl.tsx';
import { hasSeenWelcomeTour } from '../WelcomeTourModal.tsx';
import { LanguageSwitcher } from '../LanguageSwitcher.tsx';
import { PWAInstallButton } from '../PWAControls.tsx';
import type { AppTab } from './appNavigationConfig.tsx';

interface AppPreferencesSheetProps {
  open: boolean;
  theme: 'light' | 'dark';
  activeTab: AppTab;
  currentUser: UserProfile | null;
  canShowDoctorStaffUi: boolean;
  alertSoundMode: AlertSoundMode;
  biometricEnrolled?: boolean;
  onClose: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
  onOpenIdQr: () => void;
  onOpenBiometricSettings?: () => void;
  onOpenWelcomeTour?: () => void;
  onToggleTheme: () => void;
  onCycleSoundMode: () => void;
  onLogout: () => void;
}

export const AppPreferencesSheet: React.FC<AppPreferencesSheetProps> = ({
  open,
  theme,
  activeTab,
  currentUser,
  canShowDoctorStaffUi,
  alertSoundMode,
  biometricEnrolled = false,
  onClose,
  onSelectTab,
  onOpenAuth,
  onOpenIdQr,
  onOpenBiometricSettings,
  onOpenWelcomeTour,
  onToggleTheme,
  onCycleSoundMode,
  onLogout,
}) => {
  const { t, language, seniorMode } = useLanguage();
  const {
    firebaseUser,
    syncStatus,
    lastSyncedAt,
    syncError,
    signInWithGoogle,
    signOutCloud,
    syncPreferencesNow,
  } = useFirebase();

  const currentPrefsPayload = {
    language,
    theme,
    fontVoice: loadSavedFontVoice(),
    fontScale: loadSavedFontScale(),
    elderMode: seniorMode,
    alertSoundMode,
    welcomeTourSeen: hasSeenWelcomeTour(),
  };

  const handleCloudConnectAndSync = async () => {
    triggerHapticTap('selection');
    const user = await signInWithGoogle();
    if (user) {
      await syncPreferencesNow(currentPrefsPayload);
    }
  };

  const handleCloudSync = async () => {
    triggerHapticTap('selection');
    await syncPreferencesNow(currentPrefsPayload);
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const soundLabel =
    alertSoundMode === 'all'
      ? t.actions.soundOn
      : alertSoundMode === 'urgent_only'
        ? t.actions.priorityOnly
        : t.actions.muted;

  const sheetMarkup = (
    <SwipeDismissSheet
      onClose={onClose}
      wrapperClassName="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4"
      backdropClassName="bg-slate-950/55"
      ariaLabel="Display and app preferences"
      testId="preferences-settings-sheet"
      handleTestId="preferences-sheet-drag-handle"
      handleBgClassName="bg-white dark:bg-slate-900"
      className="w-full sm:max-w-md max-h-[86vh] sm:max-h-[84vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F8FAF9] dark:bg-slate-900 shadow-2xl overflow-hidden"
    >

        {/* Sheet Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#E3ECE6] dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 shrink-0">
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                Display &amp; Preferences
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Theme, sound, language, fonts &amp; account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE5DF] bg-[#F8FAF9] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 shrink-0 grow-life-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-auto min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px),var(--grow-life-safe-bottom,0px))]">
          {/* Quick Toggles: Theme & Notification Sound */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-ripple="amber"
              onClick={() => {
                triggerHapticTap('selection');
                onToggleTheme();
              }}
              aria-pressed={theme === 'dark'}
              aria-label={
                theme === 'dark' ? 'Switch to Off-White light theme' : 'Switch to Dark theme'
              }
              className="grow-life-ripple grow-life-backlit-amber w-full min-w-0 flex flex-col items-start gap-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/90 p-3.5 text-left hover:border-emerald-500/50 transition-colors min-h-[82px] grow-life-press"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60">
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-700" />
                )}
              </span>
              <div className="w-full min-w-0">
                <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Appearance
                </span>
                <span className="block text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  {theme === 'dark' ? t.actions.light : t.actions.dark}
                </span>
              </div>
            </button>

            <button
              type="button"
              data-ripple={alertSoundMode === 'muted' ? 'emerald' : 'amber'}
              onClick={() => {
                triggerHapticTap('selection');
                onCycleSoundMode();
              }}
              aria-pressed={alertSoundMode !== 'muted'}
              aria-label="Toggle notification chime mode"
              className="grow-life-ripple w-full min-w-0 flex flex-col items-start gap-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/90 p-3.5 text-left hover:border-emerald-500/50 transition-colors min-h-[82px] grow-life-press"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                  alertSoundMode === 'muted'
                    ? 'bg-rose-50 border-rose-200/70 dark:bg-rose-950/45 dark:border-rose-800/60'
                    : 'bg-emerald-50 border-emerald-200/70 dark:bg-emerald-950/55 dark:border-emerald-800/60'
                }`}
              >
                {alertSoundMode === 'muted' ? (
                  <VolumeX className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                )}
              </span>
              <div className="w-full min-w-0">
                <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Alert Chime
                </span>
                <span className="block text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  {soundLabel}
                </span>
              </div>
            </button>
          </div>

          {/* Language Selector */}
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-3.5">
            <LanguageSwitcher variant="drawer" />
          </div>

          {/* Accessibility & Typography */}
          <div className="space-y-2.5">
            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Comfort &amp; Typography
            </p>
            <ElderModeToggle variant="drawer" />
            <FontPersonalizeControl variant="drawer" currentUser={currentUser} />
          </div>

          {/* Cloud Backup (Firebase Google Sign-In & Firestore) */}
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/55 border border-emerald-200/70 dark:border-emerald-800/60">
                  {firebaseUser ? (
                    <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <CloudOff className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                    Cloud Backup
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug truncate">
                    {firebaseUser
                      ? firebaseUser.email || 'Connected with Google'
                      : 'Back up settings across web & APK'}
                  </p>
                </div>
              </div>
              {firebaseUser && lastSyncedAt && (
                <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0 pt-0.5">
                  Saved {lastSyncedAt}
                </span>
              )}
            </div>

            {syncError && (
              <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 leading-snug">
                {syncError}
              </p>
            )}

            {firebaseUser ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="preferences-cloud-sync-btn"
                  data-ripple="emerald"
                  disabled={syncStatus === 'syncing'}
                  onClick={() => {
                    void handleCloudSync();
                  }}
                  className="grow-life-ripple inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-3 py-2 text-xs font-semibold text-white min-h-[40px] transition-colors grow-life-press"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  <span>{syncStatus === 'syncing' ? 'Syncing…' : 'Sync now'}</span>
                </button>
                <button
                  type="button"
                  data-testid="preferences-cloud-disconnect-btn"
                  onClick={() => {
                    triggerHapticTap('selection');
                    void signOutCloud();
                  }}
                  className="inline-flex items-center justify-center rounded-xl border border-[#DCE5DF] bg-[#F8FAF9] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px] transition-colors grow-life-press"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="preferences-cloud-connect-btn"
                data-ripple="emerald"
                disabled={syncStatus === 'syncing'}
                onClick={() => {
                  void handleCloudConnectAndSync();
                }}
                className="grow-life-ripple w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-600/35 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:hover:bg-emerald-950/80 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 min-h-[42px] transition-colors grow-life-press"
              >
                <Cloud className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span>
                  {syncStatus === 'syncing' ? 'Connecting…' : 'Connect with Google'}
                </span>
              </button>
            )}
          </div>

          {/* Account, Security & Legal */}
          <div className="space-y-2.5">
            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Account &amp; Policies
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectTab('policies');
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold min-h-[42px] transition-colors grow-life-press ${
                  activeTab === 'policies'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'border-[#DCE5DF] bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Scale className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span>{t.actions.policyAndTerms}</span>
              </button>

              {onOpenWelcomeTour && (
                <button
                  type="button"
                  data-testid="preferences-replay-welcome-tour-btn"
                  data-ripple="emerald"
                  onClick={() => {
                    triggerHapticTap('selection');
                    onClose();
                    onOpenWelcomeTour();
                  }}
                  className="grow-life-ripple inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-colors grow-life-press"
                >
                  <Compass className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <span>Welcome tour</span>
                </button>
              )}

              {canShowDoctorStaffUi && activeTab !== 'verify' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectTab('verify');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 min-h-[42px] dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200 grow-life-press"
                >
                  <Stethoscope className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <span>{t.actions.doctorPortal}</span>
                </button>
              )}
            </div>

            {currentUser && (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenIdQr();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE5DF] bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 grow-life-press"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <span className="leading-tight text-center">{t.actions.myIdQr}</span>
                </button>

                {onOpenBiometricSettings && (
                  <button
                    type="button"
                    data-testid="control-strip-biometric-btn"
                    onClick={() => {
                      onClose();
                      onOpenBiometricSettings();
                    }}
                    className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold min-h-[44px] transition-colors grow-life-press ${
                      biometricEnrolled
                        ? 'border-emerald-600/40 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'border-[#DCE5DF] bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Fingerprint className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <span className="leading-tight text-center">
                      {biometricEnrolled ? 'Fingerprint On' : 'Fingerprint'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth(canShowDoctorStaffUi ? 'staff' : 'patient');
                  }}
                  className="w-full inline-flex items-center justify-center rounded-xl border border-[#DCE5DF] bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[44px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 grow-life-press"
                >
                  <span className="leading-tight text-center">{t.actions.switchAccount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  aria-label={t.actions.signOut}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 min-h-[44px] dark:border-rose-800/50 dark:bg-rose-950/35 dark:text-rose-200 dark:hover:bg-rose-900/40 grow-life-press"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span className="leading-tight text-center">{t.actions.signOut}</span>
                </button>
              </div>
            )}
          </div>
      </div>
    </SwipeDismissSheet>
  );

  return createPortal(sheetMarkup, document.body);
};
