import React from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import type { VisitStatus } from '../../types/grow-life.ts';
import { ENTRANCE_EASE, LivePulseIndicator } from '../MotionCard.tsx';

const VISIT_LIFECYCLE_STEPS: { status: VisitStatus; label: string }[] = [
  { status: 'scheduled', label: 'Confirmed' },
  { status: 'en_route', label: 'Doctor Dispatched' },
  { status: 'in_progress', label: 'Arrived' },
  { status: 'completed', label: 'Completed' },
];

export const AppointmentProgressStepper: React.FC<{ status: VisitStatus }> = ({ status }) => {
  if (status === 'cancelled') {
    return (
      <motion.div
        initial={{ opacity: 0.4, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: ENTRANCE_EASE }}
        aria-label="Appointment cancelled"
        className="mt-3 rounded-2xl border border-red-200/80 dark:border-red-800/60 bg-red-50/60 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-300"
      >
        Visit cancelled before dispatch
      </motion.div>
    );
  }

  const currentIdx = Math.max(
    0,
    VISIT_LIFECYCLE_STEPS.findIndex((step) => step.status === status),
  );
  const progressFraction = currentIdx / (VISIT_LIFECYCLE_STEPS.length - 1);
  const isLiveTransit = status === 'en_route' || status === 'in_progress';

  return (
    <div
      role="group"
      aria-label={`Appointment progress: ${VISIT_LIFECYCLE_STEPS[currentIdx].label}`}
      className="mt-3.5 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 px-3.5 py-3 sm:px-4"
    >
      <div className="relative">
        {/* Track background & smooth width progress bar */}
        <div
          role="progressbar"
          aria-label={`Visit progress: ${VISIT_LIFECYCLE_STEPS[currentIdx].label}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressFraction * 100)}
          className="absolute left-[12.5%] right-[12.5%] top-3 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
        >
          <motion.div
            initial={false}
            animate={{ width: `${Math.round(progressFraction * 100)}%` }}
            transition={{ duration: 0.35, ease: ENTRANCE_EASE }}
            data-testid="visit-stepper-progress-fill"
            className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
          >
            {isLiveTransit && (
              <span
                aria-hidden="true"
                className="grow-life-eta-route-flow block h-full w-1/2 bg-gradient-to-r from-transparent via-white/85 to-transparent"
              />
            )}
          </motion.div>
        </div>

        <ol className="relative grid grid-cols-4 gap-1.5">
          {VISIT_LIFECYCLE_STEPS.map((step, idx) => {
            const isDone = idx < currentIdx || (status === 'completed' && idx === currentIdx);
            const isCurrent = idx === currentIdx && status !== 'completed';
            const nodeState = isDone ? 'done' : isCurrent ? 'current' : 'pending';

            return (
              <li key={step.status} className="flex flex-col items-center text-center">
                <span
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition-colors duration-200 ${
                    isDone
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'border-2 border-emerald-500 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300'
                        : 'border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-400'
                  }`}
                >
                  {isDone ? (
                    <motion.span
                      key={`${step.status}-done`}
                      initial={{ scale: 0.72, opacity: 0.5 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.2, ease: ENTRANCE_EASE }}
                      className="inline-flex items-center justify-center"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </motion.span>
                  ) : isCurrent ? (
                    <motion.span
                      key={`${step.status}-current`}
                      initial={{ scale: 0.78, opacity: 0.5 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.2, ease: ENTRANCE_EASE }}
                      data-testid="visit-stepper-live-pulse"
                      aria-hidden="true"
                      className="relative inline-flex h-4 w-4 items-center justify-center"
                    >
                      <LivePulseIndicator
                        tone={step.status === 'in_progress' ? 'arrived' : 'live'}
                        size="md"
                      />
                    </motion.span>
                  ) : (
                    <span key={`${step.status}-${nodeState}`} className="tabular-nums">
                      {idx + 1}
                    </span>
                  )}
                </span>
                <span
                  className={`mt-1.5 text-[11px] leading-tight transition-colors duration-200 ${
                    isDone || isCurrent
                      ? 'font-semibold text-slate-900 dark:text-white'
                      : 'font-medium text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
