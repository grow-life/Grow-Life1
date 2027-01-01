import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PartyPopper, Sparkles } from 'lucide-react';

interface GoalConfettiBurstProps {
  active: boolean;
  burstKey: number;
  goalTitle?: string;
}

interface ConfettiSpec {
  id: number;
  xStart: number;
  xEnd: number;
  yPeak: number;
  yEnd: number;
  rotateEnd: number;
  delay: number;
  duration: number;
  width: number;
  height: number;
  color: string;
  shape: 'ribbon' | 'dot' | 'diamond';
}

const CONFETTI_COLORS = [
  '#10B981', // Emerald
  '#14B8A6', // Teal
  '#0EA5E9', // Sky
  '#F59E0B', // Amber
  '#F43F5E', // Rose
  '#8B5CF6', // Violet
];

const CONFETTI_SPECS: ConfettiSpec[] = Array.from({ length: 28 }, (_, idx) => {
  const angleNorm = (idx / 28) * Math.PI * 2;
  const spread = ((idx % 7) - 3) * 42 + Math.cos(angleNorm) * 45;
  const xStart = ((idx % 5) - 2) * 18;
  return {
    id: idx,
    xStart,
    xEnd: xStart + spread,
    yPeak: -36 - (idx % 6) * 16,
    yEnd: 95 + (idx % 5) * 26,
    rotateEnd: (idx % 2 === 0 ? 1 : -1) * (180 + (idx % 5) * 75),
    delay: (idx % 7) * 0.035,
    duration: 1.35 + (idx % 4) * 0.22,
    width: idx % 3 === 0 ? 9 : idx % 3 === 1 ? 6 : 8,
    height: idx % 3 === 0 ? 4 : idx % 3 === 1 ? 6 : 8,
    color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
    shape: idx % 3 === 0 ? 'ribbon' : idx % 3 === 1 ? 'dot' : 'diamond',
  };
});

export const GoalConfettiBurst: React.FC<GoalConfettiBurstProps> = ({
  active,
  burstKey,
  goalTitle,
}) => {
  return (
    <AnimatePresence>
      {active && burstKey > 0 && (
        <motion.div
          key={`confetti-burst-${burstKey}`}
          data-testid="milestone-confetti-burst"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-3xl"
        >
          {/* Floating Celebratory Banner */}
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="mx-auto mt-3 w-fit max-w-[90%] rounded-full border border-emerald-300/90 dark:border-emerald-600/80 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-3.5 py-1 text-[11px] font-bold text-white shadow-lg shadow-emerald-600/25 flex items-center gap-1.5"
          >
            <PartyPopper className="w-3.5 h-3.5 text-amber-200 shrink-0" aria-hidden="true" />
            <span className="truncate">
              100% Milestone Complete{goalTitle ? ` · ${goalTitle}` : '!'}
            </span>
            <Sparkles className="w-3 h-3 text-amber-200 shrink-0" aria-hidden="true" />
          </motion.div>

          {/* Radial Framer Motion Confetti Particles */}
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-12 -translate-x-1/2"
          >
            {CONFETTI_SPECS.map((piece) => (
              <motion.span
                key={piece.id}
                initial={{
                  x: piece.xStart,
                  y: 0,
                  scale: 0.4,
                  rotate: 0,
                  opacity: 0,
                }}
                animate={{
                  x: [piece.xStart, (piece.xStart + piece.xEnd) * 0.55, piece.xEnd],
                  y: [0, piece.yPeak, piece.yEnd],
                  scale: [0.4, 1.15, 0.85],
                  rotate: [0, piece.rotateEnd * 0.5, piece.rotateEnd],
                  opacity: [0, 1, 1, 0],
                }}
                transition={{
                  duration: piece.duration,
                  delay: piece.delay,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{
                  position: 'absolute',
                  width: piece.width,
                  height: piece.height,
                  backgroundColor: piece.color,
                  borderRadius:
                    piece.shape === 'dot'
                      ? '9999px'
                      : piece.shape === 'diamond'
                        ? '2px'
                        : '3px',
                }}
              />
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
