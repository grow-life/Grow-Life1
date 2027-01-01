import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Pause, Play, Sparkles, Wind, Zap } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { SpiritualRegionId } from '../data/spiritualEmotionalStories.ts';

interface StaggeredWordsTextProps {
  text: string;
  className?: string;
  wordClassName?: string;
  highlightTailCount?: number;
  highlightClassName?: string;
  staggerMs?: number;
  delayMs?: number;
}

export const StaggeredWordsText: React.FC<StaggeredWordsTextProps> = ({
  text,
  className = '',
  wordClassName = '',
  highlightTailCount = 0,
  highlightClassName = 'bg-gradient-to-r from-emerald-700 via-teal-600 to-amber-700 bg-clip-text text-transparent dark:from-emerald-300 dark:via-teal-200 dark:to-amber-300',
  staggerMs = 34,
  delayMs = 0,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const words = React.useMemo(
    () => text.trim().split(/\s+/).filter(Boolean),
    [text],
  );

  if (prefersReducedMotion || words.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const highlightStartIdx =
    highlightTailCount > 0 ? Math.max(0, words.length - highlightTailCount) : words.length;

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, idx) => {
          const isHighlighted = idx >= highlightStartIdx;
          return (
            <React.Fragment key={`${word}-${idx}`}>
              <motion.span
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.3,
                  delay: (delayMs + idx * staggerMs) / 1000,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`inline-block ${wordClassName} ${isHighlighted ? highlightClassName : ''}`}
              >
                {word}
              </motion.span>
              {idx < words.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
      </span>
    </span>
  );
};

interface RotatingHighlightWordProps {
  words: readonly string[];
  intervalMs?: number;
  className?: string;
}

export const RotatingHighlightWord: React.FC<RotatingHighlightWordProps> = ({
  words,
  intervalMs = 1550,
  className = 'bg-gradient-to-r from-emerald-700 via-teal-600 to-sky-700 bg-clip-text text-transparent dark:from-emerald-300 dark:via-teal-200 dark:to-sky-300',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion || words.length <= 1) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, prefersReducedMotion, words.length]);

  if (words.length === 0) return null;

  const activeWord = words[index % words.length];

  if (prefersReducedMotion || words.length === 1) {
    return <span className={className}>{activeWord}</span>;
  }

  return (
    <span className="inline-grid align-baseline overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={activeWord}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={`inline-block antialiased ${className}`}
        >
          {activeWord}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

interface FloatingMotionWindowProps {
  children: React.ReactNode;
  className?: string;
  amplitudePx?: number;
  durationSec?: number;
  delaySec?: number;
  tiltDeg?: number;
  ariaLabel?: string;
}

export const FloatingMotionWindow: React.FC<FloatingMotionWindowProps> = ({
  children,
  className = '',
  amplitudePx = 4,
  durationSec = 5.4,
  delaySec = 0,
  ariaLabel,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const px = Math.max(2, Math.round(amplitudePx));

  return (
    <motion.div
      aria-label={ariaLabel}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={
        prefersReducedMotion
          ? { opacity: 1, y: 0 }
          : {
              opacity: 1,
              y: [0, -px, 0, Math.round(px * 0.5), 0],
            }
      }
      transition={
        prefersReducedMotion
          ? { duration: 0.2 }
          : {
              opacity: { duration: 0.3 },
              y: {
                duration: durationSec,
                delay: delaySec,
                repeat: Infinity,
                ease: 'easeInOut',
              },
            }
      }
      whileHover={prefersReducedMotion ? undefined : { y: -px - 2 }}
      className={`antialiased ${className}`}
    >
      {children}
    </motion.div>
  );
};

interface FreshFloatingWordItem {
  word: string;
  hindiWord: string;
  meaning: string;
  accentClass: string;
  surfaceClass: string;
}

const REGION_FRESH_WORDS: Record<SpiritualRegionId, FreshFloatingWordItem[]> = {
  north: [
    {
      word: 'Sukoon',
      hindiWord: 'सुकून',
      meaning: 'Deep quiet peace inside your home',
      accentClass: 'text-emerald-900 dark:text-emerald-200',
      surfaceClass:
        'border-emerald-300/90 dark:border-emerald-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Prana',
      hindiWord: 'प्राण',
      meaning: 'Fresh morning breath and gentle strength',
      accentClass: 'text-amber-900 dark:text-amber-200',
      surfaceClass:
        'border-amber-300/90 dark:border-amber-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Ashirwad',
      hindiWord: 'आशीर्वाद',
      meaning: 'Warm elder blessing around the family',
      accentClass: 'text-indigo-900 dark:text-indigo-200',
      surfaceClass:
        'border-indigo-300/90 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Karuna',
      hindiWord: 'करुणा',
      meaning: 'Tender compassion for body and mind',
      accentClass: 'text-rose-900 dark:text-rose-200',
      surfaceClass:
        'border-rose-300/90 dark:border-rose-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Sankalp',
      hindiWord: 'संकल्प',
      meaning: 'Steady daily resolve toward healing',
      accentClass: 'text-teal-900 dark:text-teal-200',
      surfaceClass:
        'border-teal-300/90 dark:border-teal-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Sneha',
      hindiWord: 'स्नेह',
      meaning: 'Care given with warmth and patience',
      accentClass: 'text-violet-900 dark:text-violet-200',
      surfaceClass:
        'border-violet-300/90 dark:border-violet-700 bg-white dark:bg-slate-900 shadow-xs',
    },
  ],
  south: [
    {
      word: 'Shanti',
      hindiWord: 'शांति',
      meaning: 'Still dawn calm like jasmine & lamp light',
      accentClass: 'text-amber-900 dark:text-amber-200',
      surfaceClass:
        'border-amber-300/90 dark:border-amber-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Arogya',
      hindiWord: 'आरोग्य',
      meaning: 'Balanced nourishment, breath, and vitality',
      accentClass: 'text-emerald-900 dark:text-emerald-200',
      surfaceClass:
        'border-emerald-300/90 dark:border-emerald-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Anbu',
      hindiWord: 'करुणामय स्नेह',
      meaning: 'Gentle loving-kindness in every home visit',
      accentClass: 'text-rose-900 dark:text-rose-200',
      surfaceClass:
        'border-rose-300/90 dark:border-rose-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Tejas',
      hindiWord: 'तेजस्',
      meaning: 'Clear energy awakening fresh recovery',
      accentClass: 'text-indigo-900 dark:text-indigo-200',
      surfaceClass:
        'border-indigo-300/90 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Sattva',
      hindiWord: 'सत्त्व',
      meaning: 'Pure clarity and peaceful rhythm',
      accentClass: 'text-teal-900 dark:text-teal-200',
      surfaceClass:
        'border-teal-300/90 dark:border-teal-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Nirmal',
      hindiWord: 'निर्मल',
      meaning: 'Fresh lightness of heart and breath',
      accentClass: 'text-sky-900 dark:text-sky-200',
      surfaceClass:
        'border-sky-300/90 dark:border-sky-700 bg-white dark:bg-slate-900 shadow-xs',
    },
  ],
  west: [
    {
      word: 'Chardi Kala',
      hindiWord: 'चढ़दी कला',
      meaning: 'Ever-rising optimistic spirit and courage',
      accentClass: 'text-amber-900 dark:text-amber-200',
      surfaceClass:
        'border-amber-300/90 dark:border-amber-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Seva',
      hindiWord: 'सेवा',
      meaning: 'Humble hands uplifting neighbors & elders',
      accentClass: 'text-emerald-900 dark:text-emerald-200',
      surfaceClass:
        'border-emerald-300/90 dark:border-emerald-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Meher',
      hindiWord: 'मेहर',
      meaning: 'Quiet grace over today’s steps',
      accentClass: 'text-indigo-900 dark:text-indigo-200',
      surfaceClass:
        'border-indigo-300/90 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Ahimsa',
      hindiWord: 'अहिंसा',
      meaning: 'Gentle care toward every living soul',
      accentClass: 'text-teal-900 dark:text-teal-200',
      surfaceClass:
        'border-teal-300/90 dark:border-teal-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Utsaah',
      hindiWord: 'उत्साह',
      meaning: 'Fresh coastal morning energy',
      accentClass: 'text-sky-900 dark:text-sky-200',
      surfaceClass:
        'border-sky-300/90 dark:border-sky-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Barkat',
      hindiWord: 'बरकत',
      meaning: 'Abundant warmth and shared wellness',
      accentClass: 'text-rose-900 dark:text-rose-200',
      surfaceClass:
        'border-rose-300/90 dark:border-rose-700 bg-white dark:bg-slate-900 shadow-xs',
    },
  ],
  east: [
    {
      word: 'Maitri',
      hindiWord: 'मैत्री',
      meaning: 'Loving-kindness across hills and rivers',
      accentClass: 'text-emerald-900 dark:text-emerald-200',
      surfaceClass:
        'border-emerald-300/90 dark:border-emerald-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Prabhat',
      hindiWord: 'प्रभात',
      meaning: 'First mist clearing into sunlit hope',
      accentClass: 'text-amber-900 dark:text-amber-200',
      surfaceClass:
        'border-amber-300/90 dark:border-amber-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Anand',
      hindiWord: 'आनंद',
      meaning: 'Quiet joy rooted in gratitude',
      accentClass: 'text-indigo-900 dark:text-indigo-200',
      surfaceClass:
        'border-indigo-300/90 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Shakti',
      hindiWord: 'शक्ति',
      meaning: 'Resilient calm inside every step',
      accentClass: 'text-rose-900 dark:text-rose-200',
      surfaceClass:
        'border-rose-300/90 dark:border-rose-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Santulan',
      hindiWord: 'संतुलन',
      meaning: 'Harmonized breath and restful posture',
      accentClass: 'text-teal-900 dark:text-teal-200',
      surfaceClass:
        'border-teal-300/90 dark:border-teal-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Dhairya',
      hindiWord: 'धैर्य',
      meaning: 'Mountain-steady patience during recovery',
      accentClass: 'text-sky-900 dark:text-sky-200',
      surfaceClass:
        'border-sky-300/90 dark:border-sky-700 bg-white dark:bg-slate-900 shadow-xs',
    },
  ],
  universal: [
    {
      word: 'Renewal',
      hindiWord: 'नवचेतना',
      meaning: 'Every breath welcomes a fresh beginning',
      accentClass: 'text-emerald-900 dark:text-emerald-200',
      surfaceClass:
        'border-emerald-300/90 dark:border-emerald-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Grace',
      hindiWord: 'कृपा',
      meaning: 'Kindness flowing across neighbors & elders',
      accentClass: 'text-indigo-900 dark:text-indigo-200',
      surfaceClass:
        'border-indigo-300/90 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Serenity',
      hindiWord: 'प्रशांति',
      meaning: 'Soft stillness easing fatigue and worry',
      accentClass: 'text-teal-900 dark:text-teal-200',
      surfaceClass:
        'border-teal-300/90 dark:border-teal-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Vitality',
      hindiWord: 'ओजस्',
      meaning: 'Bright energy nourished at doorstep speed',
      accentClass: 'text-amber-900 dark:text-amber-200',
      surfaceClass:
        'border-amber-300/90 dark:border-amber-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Warmth',
      hindiWord: 'आत्मीयता',
      meaning: 'Family connection beside every recovery step',
      accentClass: 'text-rose-900 dark:text-rose-200',
      surfaceClass:
        'border-rose-300/90 dark:border-rose-700 bg-white dark:bg-slate-900 shadow-xs',
    },
    {
      word: 'Balance',
      hindiWord: 'समत्व',
      meaning: 'Quiet harmony across body, breath, and heart',
      accentClass: 'text-violet-900 dark:text-violet-200',
      surfaceClass:
        'border-violet-300/90 dark:border-violet-700 bg-white dark:bg-slate-900 shadow-xs',
    },
  ],
};

interface DailyFreshFloatingWordsPanelProps {
  region: SpiritualRegionId;
  onSelectWordIntention?: (wordLine: string) => void;
}

export const DailyFreshFloatingWordsPanel: React.FC<DailyFreshFloatingWordsPanelProps> = ({
  region,
  onSelectWordIntention,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { language } = useLanguage();
  const wordDeck = REGION_FRESH_WORDS[region] || REGION_FRESH_WORDS.universal;
  const [tick, setTick] = useState(0);
  const [speedMode, setSpeedMode] = useState<'rapid' | 'calm'>('rapid');
  const [paused, setPaused] = useState(false);
  const [adoptedWord, setAdoptedWord] = useState<string | null>(null);

  const cycleIntervalMs = speedMode === 'rapid' ? 1250 : 2100;

  useEffect(() => {
    if (prefersReducedMotion || paused) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setTick((prev) => prev + 1);
    }, cycleIntervalMs);
    return () => window.clearInterval(timer);
  }, [cycleIntervalMs, paused, prefersReducedMotion]);

  const activeWord = wordDeck[tick % wordDeck.length];
  const floatingWindows = [
    wordDeck[(tick + 1) % wordDeck.length],
    wordDeck[(tick + 2) % wordDeck.length],
    wordDeck[(tick + 3) % wordDeck.length],
    wordDeck[(tick + 4) % wordDeck.length],
  ];

  const handleTapWord = (item: FreshFloatingWordItem) => {
    const line = `${item.word} (${item.hindiWord}) — ${item.meaning}`;
    setAdoptedWord(item.word);
    onSelectWordIntention?.(line);
    window.setTimeout(() => setAdoptedWord((cur) => (cur === item.word ? null : cur)), 1800);
  };

  return (
    <FloatingMotionWindow
      amplitudePx={3}
      durationSec={6.4}
      ariaLabel="Daily fresh floating words panel"
      className="relative overflow-hidden rounded-2xl border border-[#C6D6CD] dark:border-slate-600 bg-white dark:bg-slate-900 shadow-sm p-4 space-y-3"
    >
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-700 text-white shrink-0">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              Daily Fresh Floating Words
            </p>
            <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate">
              High-frequency renewal · Tap any floating card to set intention
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSpeedMode((m) => (m === 'rapid' ? 'calm' : 'rapid'))}
            className="inline-flex items-center gap-1 rounded-xl border border-[#C6D6CD] dark:border-slate-600 bg-[#F8FAF9] dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[34px] whitespace-nowrap grow-life-press"
            title="Switch word refresh speed"
          >
            <Zap className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span className="font-mono tabular-nums">
              {speedMode === 'rapid' ? '1.25s Fast' : '2.1s Calm'}
            </span>
          </button>

          <button
            type="button"
            aria-label={paused ? 'Resume floating words' : 'Pause floating words'}
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center justify-center rounded-xl border border-[#C6D6CD] dark:border-slate-600 bg-[#F8FAF9] dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[34px] min-w-[34px] grow-life-press"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Center Rapid Spotlight Word Ribbon */}
      <div className="relative rounded-2xl border border-[#C6D6CD] dark:border-slate-600 bg-[#F9FBFA] dark:bg-slate-800/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <span className="sr-only">
          Active fresh wellness word: {activeWord.word} ({activeWord.hindiWord}) — {activeWord.meaning}
        </span>

        <div aria-hidden="true" className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-baseline gap-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`spotlight-${activeWord.word}-${language}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={`text-xl sm:text-2xl font-extrabold tracking-tight antialiased ${activeWord.accentClass}`}
              >
                {language === 'Hindi' ? activeWord.hindiWord : activeWord.word}
              </motion.span>
            </AnimatePresence>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              · {language === 'Hindi' ? activeWord.word : activeWord.hindiWord}
            </span>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={`meaning-${activeWord.word}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate"
            >
              {activeWord.meaning}
            </motion.p>
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => handleTapWord(activeWord)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white min-h-[38px] whitespace-nowrap shrink-0 grow-life-press"
        >
          <Wind className="w-3.5 h-3.5" aria-hidden="true" />
          {adoptedWord === activeWord.word ? 'Set for Today' : 'Use Word'}
        </button>
      </div>

      {/* 4 Crisp Floating Micro-Windows */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-0.5">
        {floatingWindows.map((item, idx) => (
          <FloatingMotionWindow
            key={`float-slot-${idx}`}
            amplitudePx={3 + (idx % 2)}
            durationSec={4.2 + idx * 0.55}
            delaySec={idx * 0.35}
          >
            <button
              type="button"
              onClick={() => handleTapWord(item)}
              className={`w-full rounded-2xl border p-3 text-left transition-shadow hover:shadow-md min-h-[76px] flex flex-col justify-between grow-life-press ${item.surfaceClass}`}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={`card-word-${idx}-${item.word}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className={`block text-sm font-extrabold tracking-tight antialiased truncate ${item.accentClass}`}
                >
                  {language === 'Hindi' ? item.hindiWord : item.word}
                </motion.span>
              </AnimatePresence>
              <span className="block text-[11px] font-medium text-slate-700 dark:text-slate-200 leading-snug line-clamp-2 mt-1">
                {adoptedWord === item.word ? 'Applied today' : item.meaning}
              </span>
            </button>
          </FloatingMotionWindow>
        ))}
      </div>
    </FloatingMotionWindow>
  );
};
