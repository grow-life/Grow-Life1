import React from 'react';

export type CareEmptyStateIllustration = 'visits' | 'medications' | 'tracking';

const ILLUSTRATION_ASSETS: Record<
  CareEmptyStateIllustration,
  { src: string; alt: string }
> = {
  visits: {
    src: '/src/assets/images/empty_upcoming_visits.jpg',
    alt: 'Calm home doorstep with care bag and calendar',
  },
  medications: {
    src: '/src/assets/images/empty_saved_meds.jpg',
    alt: 'Minimal pill organizer, water cup, and herbal leaves',
  },
  tracking: {
    src: '/src/assets/images/empty_guest_tracking.jpg',
    alt: 'Private folded neighborhood map with home pin and shield',
  },
};

interface CareEmptyStateProps {
  illustration: CareEmptyStateIllustration;
  title: string;
  description?: string;
  action?: React.ReactNode;
  layout?: 'stacked' | 'split';
  compact?: boolean;
  tone?: 'soft' | 'plain';
  className?: string;
  testId?: string;
  illustrationAlt?: string;
}

export const CareEmptyState: React.FC<CareEmptyStateProps> = ({
  illustration,
  title,
  description,
  action,
  layout = 'stacked',
  compact = false,
  tone = 'soft',
  className = '',
  testId,
  illustrationAlt,
}) => {
  const asset = ILLUSTRATION_ASSETS[illustration];
  const surfaceClass =
    tone === 'soft'
      ? 'rounded-2xl bg-[#F4F8F5] dark:bg-slate-800/45'
      : 'rounded-2xl bg-transparent';

  if (layout === 'split') {
    return (
      <div
        data-testid={testId}
        className={`${surfaceClass} flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-5 ${
          compact ? 'p-4' : 'p-5 sm:p-6'
        } ${className}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <div
            className={`relative shrink-0 overflow-hidden rounded-2xl bg-[#F5F8F6] dark:bg-slate-900/60 ring-1 ring-inset ring-emerald-900/5 dark:ring-white/10 ${
              compact ? 'w-24 h-[72px]' : 'w-28 h-[84px] sm:w-32 sm:h-24'
            }`}
          >
            <img
              src={asset.src}
              alt={illustrationAlt ?? asset.alt}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover dark:brightness-90 dark:contrast-105"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-snug">
              {title}
            </h3>
            {description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {description}
              </p>
            )}
          </div>
        </div>
        {action && <div className="shrink-0 sm:pl-2">{action}</div>}
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      className={`${surfaceClass} flex flex-col items-center text-center ${
        compact ? 'px-5 py-6 gap-2.5' : 'px-6 py-8 sm:py-10 gap-3.5'
      } ${className}`}
    >
      <div
        className={`relative overflow-hidden rounded-2xl bg-[#F5F8F6] dark:bg-slate-900/60 ring-1 ring-inset ring-emerald-900/5 dark:ring-white/10 ${
          compact ? 'w-32 h-24' : 'w-40 h-[120px] sm:w-44 sm:h-[132px]'
        }`}
      >
        <img
          src={asset.src}
          alt={illustrationAlt ?? asset.alt}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover dark:brightness-90 dark:contrast-105"
        />
      </div>
      <div className="space-y-1 max-w-sm">
        <h3
          className={`${
            compact ? 'text-sm' : 'text-[15px]'
          } font-bold text-slate-900 dark:text-white leading-snug`}
        >
          {title}
        </h3>
        {description && (
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="pt-0.5 w-full sm:w-auto flex justify-center">{action}</div>}
    </div>
  );
};
