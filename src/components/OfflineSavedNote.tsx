import React, { useEffect, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useOnlineStatus } from '../hooks/usePWAInstall.ts';
import {
  formatOfflineUpdatedNote,
  loadOfflineCareSnapshot,
} from '../utils/offlineCareCache.ts';

interface OfflineSavedNoteProps {
  updatedAt?: string | null;
  testId?: string;
  className?: string;
}

export const OfflineSavedNote: React.FC<OfflineSavedNoteProps> = ({
  updatedAt,
  testId = 'offline-saved-note',
  className = '',
}) => {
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
  }, [isOnline, updatedAt]);

  if (isOnline) return null;

  const resolvedUpdatedAt =
    updatedAt !== undefined ? updatedAt : loadOfflineCareSnapshot().updatedAt;
  const noteText = formatOfflineUpdatedNote(resolvedUpdatedAt, nowMs, language);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/95 dark:bg-slate-800/80 px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 ${className}`}
    >
      <CloudOff
        className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0"
        aria-hidden="true"
      />
      <span>{noteText}</span>
    </div>
  );
};
