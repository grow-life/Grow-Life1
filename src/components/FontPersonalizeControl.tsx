import React, { useEffect, useRef, useState } from 'react';
import { Check, Sparkles, SunMedium, Type } from 'lucide-react';
import type { UserProfile } from '../types/grow-life.ts';

export type FontVoiceId = 'signature' | 'editorial' | 'crisp';
export type FontScaleId = 'standard' | 'comfortable';
export type BacklightModeId = 'refined' | 'ambient' | 'off';

export const FONT_VOICE_STORAGE_KEY = 'grow_life_font_voice_v1';
export const FONT_SCALE_STORAGE_KEY = 'grow_life_font_scale_v1';
export const BACKLIGHT_MODE_STORAGE_KEY = 'grow_life_backlight_mode_v1';

export const BACKLIGHT_MODE_OPTIONS: Array<{
  id: BacklightModeId;
  label: string;
  hint: string;
}> = [
  { id: 'refined', label: 'Refined', hint: 'Crisp rim light' },
  { id: 'ambient', label: 'Ambient', hint: 'Softer glow' },
  { id: 'off', label: 'Off', hint: 'Flat clean' },
];

export const FONT_VOICE_OPTIONS: Array<{
  id: FontVoiceId;
  label: string;
  tagline: string;
  sampleClass: string;
  fontPairLabel: string;
}> = [
  {
    id: 'signature',
    label: 'Signature Care',
    tagline: 'Modern clinic clarity & warm curve',
    sampleClass: "font-['Plus_Jakarta_Sans_Variable',sans-serif]",
    fontPairLabel: 'Plus Jakarta · DM Sans',
  },
  {
    id: 'editorial',
    label: 'Editorial Serif',
    tagline: 'Bespoke magazine warmth for stories',
    sampleClass: "font-['Fraunces_Variable',serif]",
    fontPairLabel: 'Fraunces · DM Sans',
  },
  {
    id: 'crisp',
    label: 'Crisp Compact',
    tagline: 'Tight geometric scan for quick checks',
    sampleClass: "font-['Plus_Jakarta_Sans_Variable',sans-serif] tracking-tight",
    fontPairLabel: 'Jakarta · JetBrains Mono',
  },
];

export function loadSavedFontVoice(): FontVoiceId {
  if (typeof window === 'undefined') return 'signature';
  const saved = window.localStorage.getItem(FONT_VOICE_STORAGE_KEY);
  if (saved === 'editorial' || saved === 'crisp' || saved === 'signature') {
    return saved;
  }
  return 'signature';
}

export function loadSavedFontScale(): FontScaleId {
  if (typeof window === 'undefined') return 'standard';
  const saved = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
  return saved === 'comfortable' ? 'comfortable' : 'standard';
}

export function loadSavedBacklightMode(): BacklightModeId {
  if (typeof window === 'undefined') return 'refined';
  const saved = window.localStorage.getItem(BACKLIGHT_MODE_STORAGE_KEY);
  if (saved === 'ambient' || saved === 'off' || saved === 'refined') {
    return saved;
  }
  return 'refined';
}

export function applyTypographyPreferences(voice: FontVoiceId, scale: FontScaleId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-font-voice', voice);
  root.setAttribute('data-font-scale', scale);
}

export function applyBacklightPreference(mode: BacklightModeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-backlight', mode);
}

interface FontPersonalizeControlProps {
  variant?: 'inline' | 'drawer';
  currentUser?: UserProfile | null;
}

export const FontPersonalizeControl: React.FC<FontPersonalizeControlProps> = ({
  variant = 'inline',
  currentUser = null,
}) => {
  const [voice, setVoice] = useState<FontVoiceId>(() => loadSavedFontVoice());
  const [scale, setScale] = useState<FontScaleId>(() => loadSavedFontScale());
  const [backlight, setBacklight] = useState<BacklightModeId>(() => loadSavedBacklightMode());
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    applyTypographyPreferences(voice, scale);
    applyBacklightPreference(backlight);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(FONT_VOICE_STORAGE_KEY, voice);
        window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, scale);
        window.localStorage.setItem(BACKLIGHT_MODE_STORAGE_KEY, backlight);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [voice, scale, backlight]);

  useEffect(() => {
    if (!open || variant !== 'inline') return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, variant]);

  const activeMeta = FONT_VOICE_OPTIONS.find((item) => item.id === voice) || FONT_VOICE_OPTIONS[0];
  const personalFirstName = currentUser?.name?.split(' ')[0] || 'Care Member';

  if (variant === 'drawer') {
    const activeBacklightHint = BACKLIGHT_MODE_OPTIONS.find((m) => m.id === backlight)?.hint;
    return (
      <div
        data-testid="drawer-font-personalizer"
        className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-800/80 p-3.5 space-y-3.5"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
              <Type className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              Typography &amp; Feel
            </span>
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              {activeMeta.label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {FONT_VOICE_OPTIONS.map((opt) => {
              const selected = opt.id === voice;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setVoice(opt.id)}
                  className={`w-full min-w-0 flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-colors min-h-[52px] grow-life-press ${
                    selected
                      ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-600'
                      : 'border-[#DCE5DF] bg-[#F8FAF9] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span className={`block text-sm font-bold leading-tight ${opt.sampleClass}`}>
                    Aa
                  </span>
                  <span className="block text-[11px] font-semibold leading-tight mt-0.5">
                    {opt.label.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-700/70">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Reading Comfort
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {scale === 'comfortable' ? 'Larger text' : 'Default size'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-900 p-1">
            {(['standard', 'comfortable'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                aria-pressed={scale === sz}
                onClick={() => setScale(sz)}
                className={`w-full rounded-lg px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                  scale === sz
                    ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                    : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {sz === 'standard' ? 'Standard' : 'Cozy +'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-700/70">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <SunMedium className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              Backlight
            </span>
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              {activeBacklightHint}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-900 p-1">
            {BACKLIGHT_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={backlight === opt.id}
                onClick={() => setBacklight(opt.id)}
                className={`w-full rounded-lg px-2 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                  backlight === opt.id
                    ? 'bg-emerald-700 text-white shadow-xs dark:bg-emerald-600'
                    : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="font-personalize-toggle"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        title="Personalize typography style, reading size, and backlight"
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] grow-life-press ${
          open || voice !== 'signature' || scale !== 'standard' || backlight !== 'refined'
            ? 'border-emerald-600/45 bg-emerald-50 text-emerald-900 dark:border-emerald-500/45 dark:bg-emerald-950/50 dark:text-emerald-200'
            : 'border-[#DCE5DF] bg-[#F8FAF9] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        <Type className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
        <span>Fonts</span>
        <span className="hidden sm:inline text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
          · {activeMeta.label.split(' ')[0]}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Personalize app typography and beauty feel"
          data-testid="font-personalize-popover"
          className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[122px] sm:top-full sm:mt-2 z-50 sm:w-80 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xl space-y-3.5"
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Personalize Typography
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Offline-ready font pairing crafted for {personalFirstName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Done
            </button>
          </div>

          {/* Personalized Live Specimen Preview */}
          <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-gradient-to-br from-[#F9FBFA] to-emerald-50/45 dark:from-slate-800/80 dark:to-emerald-950/25 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              Live Preview · {activeMeta.fontPairLabel}
            </p>
            <p className="mt-0.5 text-base font-bold font-display grow-life-text-beauty leading-snug">
              Calm healing for {personalFirstName}
            </p>
          </div>

          <div className="space-y-1.5">
            {FONT_VOICE_OPTIONS.map((opt) => {
              const selected = voice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setVoice(opt.id)}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all min-h-[46px] ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50/80 dark:border-emerald-500/60 dark:bg-emerald-950/40'
                      : 'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white shrink-0 ${opt.sampleClass}`}
                    >
                      Aa
                    </span>
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900 dark:text-white">
                        {opt.label}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {opt.tagline}
                      </span>
                    </div>
                  </div>
                  {selected && (
                    <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Reading Scale
            </span>
            <div className="inline-flex rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 p-0.5">
              {(['standard', 'comfortable'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-pressed={scale === sz}
                  onClick={() => setScale(sz)}
                  className={`rounded-md px-3 py-1 text-[11px] font-semibold transition-colors ${
                    scale === sz
                      ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sz === 'standard' ? 'Standard' : 'Comfortable +'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <SunMedium className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Backlight Feel
              </span>
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                {BACKLIGHT_MODE_OPTIONS.find((m) => m.id === backlight)?.hint}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-800 p-0.5">
              {BACKLIGHT_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`backlight-mode-${opt.id}`}
                  aria-pressed={backlight === opt.id}
                  onClick={() => setBacklight(opt.id)}
                  className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    backlight === opt.id
                      ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
