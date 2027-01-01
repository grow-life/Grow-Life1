import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloudOff, Download, Smartphone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { formatOfflineUpdatedNote } from '../utils/offlineCareCache.ts';
import { isCapacitorNativeOrigin } from '../utils/apiUrl.ts';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || isCapacitorNativeOrigin()) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
      >
        <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
      >
        <Smartphone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        Get App
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4">
            <div className="w-full max-w-sm rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Install Grow-Life on Your Phone
              </h3>
              {isIOS ? (
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  1. Tap the <strong>Share</strong> button in Safari.<br />
                  2. Choose <strong>Add to Home Screen</strong> to use Grow-Life just like an app.
                </p>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Open your browser menu and tap <strong>Install app</strong> or{' '}
                  <strong>Add to Home screen</strong> for quick one-tap access and visit reminders.
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 text-sm font-semibold text-white hover:from-emerald-500 hover:to-teal-500 transition-colors"
              >
                Got It
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};

interface OfflineIndicatorProps {
  lastSyncedAt?: string | null;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lastSyncedAt = null }) => {
  const isOnline = useOnlineStatus();
  const { language } = useLanguage();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (isOnline) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [isOnline, lastSyncedAt]);

  if (isOnline) return null;

  const quietNote = formatOfflineUpdatedNote(lastSyncedAt, nowMs, language);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="global-offline-indicator"
      className="fixed bottom-20 left-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-sm backdrop-blur-xs md:bottom-20"
    >
      <CloudOff className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
      <span className="truncate">{quietNote}</span>
    </div>
  );
};

