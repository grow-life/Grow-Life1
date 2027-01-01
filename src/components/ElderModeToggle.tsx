import React from 'react';
import { Eye } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';

interface ElderModeToggleProps {
  variant?: 'inline' | 'drawer';
}

export const ElderModeToggle: React.FC<ElderModeToggleProps> = ({
  variant = 'inline',
}) => {
  const { seniorMode, toggleSeniorMode, language } = useLanguage();

  const label =
    language === 'Hindi'
      ? 'सरल बड़ा मोड'
      : language === 'Haryanvi'
        ? 'बड़ा अर आसान'
        : 'Easy View';

  const statusText = seniorMode
    ? language === 'English'
      ? 'ON'
      : 'चालू'
    : language === 'English'
      ? '48px+'
      : '48px+';

  if (variant === 'drawer') {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={seniorMode}
        data-testid="drawer-elder-mode-toggle"
        onClick={toggleSeniorMode}
        className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors min-h-[56px] grow-life-press ${
          seniorMode
            ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-xs'
            : 'border-[#DCE5DF] bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
        }`}
      >
        <span className="inline-flex items-center gap-2.5 min-w-0">
          <Eye className="w-4 h-4 shrink-0" />
          <span className="min-w-0">
            <span className="block text-xs font-bold leading-snug">{label}</span>
            <span
              className={`block text-[11px] leading-snug ${
                seniorMode
                  ? 'text-slate-200 dark:text-slate-800'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {language === 'English' ? 'Large text & simple high-contrast view' : 'बड़े अक्षर व सरल व्यू'}
            </span>
          </span>
        </span>
        <span
          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0 ${
            seniorMode
              ? 'bg-emerald-500 text-white dark:bg-slate-950 dark:text-amber-300'
              : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
          }`}
        >
          {statusText}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={seniorMode}
      aria-label="Toggle Easy Elder Mode with larger fonts, 48px high-contrast buttons, and hidden advanced admin details"
      data-testid="elder-mode-toggle"
      onClick={toggleSeniorMode}
      title="Easy Elder Mode: larger text, 48px+ high-contrast buttons, hides advanced admin & settlement clutter"
      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap shrink-0 grow-life-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
        seniorMode
          ? 'min-h-[48px] border-slate-950 bg-slate-950 text-white shadow-sm dark:border-amber-300 dark:bg-amber-400 dark:text-slate-950'
          : 'min-h-[36px] border-[#DCE5DF] bg-[#F8FAF9] text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
      }`}
    >
      <Eye
        className={`w-4 h-4 shrink-0 ${
          seniorMode ? 'text-amber-300 dark:text-slate-950' : 'text-emerald-700 dark:text-emerald-400'
        }`}
      />
      <span>{label}</span>
      <span
        className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
          seniorMode
            ? 'bg-emerald-500 text-white dark:bg-slate-950 dark:text-amber-300'
            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
        }`}
      >
        {statusText}
      </span>
    </button>
  );
};
