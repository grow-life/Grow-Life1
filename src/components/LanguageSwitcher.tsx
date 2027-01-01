import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { LANGUAGE_OPTIONS, type AppLanguage } from '../utils/i18n.ts';

interface LanguageSwitcherProps {
  variant?: 'segmented' | 'drawer';
  onAfterSelect?: () => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'segmented',
  onAfterSelect,
}) => {
  const { language, setLanguage, t } = useLanguage();

  const handleSelect = (next: AppLanguage) => {
    setLanguage(next);
    onAfterSelect?.();
  };

  if (variant === 'drawer') {
    return (
      <div
        role="group"
        aria-label={t.drawer.languageSectionTitle}
        data-testid="drawer-language-switcher"
        className="space-y-2"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <Languages className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{t.drawer.languageSectionTitle}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                aria-label={`Switch language to ${opt.englishLabel} (${opt.nativeLabel})`}
                onClick={() => handleSelect(opt.id)}
                className={`w-full min-w-0 flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-colors min-h-[50px] grow-life-press ${
                  active
                    ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs dark:border-emerald-600 dark:bg-emerald-600'
                    : 'border-[#DCE5DF] bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span className="text-xs font-bold leading-tight">
                  {opt.nativeLabel}
                </span>
                <span
                  className={`text-[10px] font-medium mt-0.5 leading-none ${
                    active ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {opt.shortCode}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Language switcher: English, Hindi, Haryanvi"
      data-testid="language-switcher"
      className="inline-flex items-center gap-0.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF9] p-0.5 dark:border-slate-700 dark:bg-slate-800 shrink-0"
    >
      <span
        aria-hidden="true"
        className="hidden sm:inline-flex items-center gap-1 pl-2 pr-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0"
      >
        <Languages className="w-3.5 h-3.5" />
        <span>{t.meta.languageLabel}</span>
      </span>
      {LANGUAGE_OPTIONS.map((opt) => {
        const active = language === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            aria-label={`Switch language to ${opt.englishLabel}`}
            onClick={() => handleSelect(opt.id)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap shrink-0 min-h-[30px] grow-life-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              active
                ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                : 'text-slate-700 hover:bg-white hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white'
            }`}
          >
            {opt.nativeLabel}
          </button>
        );
      })}
    </div>
  );
};
