import React from 'react';

interface SkeletonBoxProps {
  className?: string;
}

export const SkeletonBox: React.FC<SkeletonBoxProps> = ({ className = '' }) => (
  <div aria-hidden="true" className={`grow-life-skeleton rounded-xl ${className}`} />
);

/**
 * Full workspace skeleton used during lazy-loaded tab transitions.
 * Replaces generic pulse blocks with an anatomical hero + KPI strip + card grid.
 */
export const TabWorkspaceSkeleton: React.FC<{ label?: string }> = ({
  label = 'Loading care workspace…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="space-y-6"
  >
    <span className="sr-only">{label}</span>

    {/* Hero Section Skeleton */}
    <div className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-3.5">
          <SkeletonBox className="h-3.5 w-44 rounded-md" />
          <SkeletonBox className="h-8 w-5/6 rounded-xl" />
          <SkeletonBox className="h-8 w-2/3 rounded-xl" />
          <div className="space-y-2 pt-1">
            <SkeletonBox className="h-3.5 w-full rounded-md" />
            <SkeletonBox className="h-3.5 w-4/5 rounded-md" />
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <SkeletonBox className="h-11 w-40 rounded-xl" />
            <SkeletonBox className="h-11 w-44 rounded-xl" />
          </div>
        </div>
        <div className="lg:col-span-5">
          <SkeletonBox className="h-52 w-full rounded-2xl" />
        </div>
      </div>
    </div>

    {/* 4-Card KPI Strip Skeleton */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <SkeletonBox className="h-3.5 w-24 rounded-md" />
            <SkeletonBox className="h-8 w-8 rounded-xl shrink-0" />
          </div>
          <SkeletonBox className="h-7 w-16 rounded-lg" />
          <SkeletonBox className="h-3 w-3/4 rounded-md" />
        </div>
      ))}
    </div>

    {/* 2-Column Content Card Skeleton */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[0, 1].map((cardIdx) => (
        <div
          key={cardIdx}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center gap-3.5">
            <SkeletonBox className="h-12 w-12 rounded-2xl shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonBox className="h-4 w-2/3 rounded-md" />
              <SkeletonBox className="h-3 w-1/2 rounded-md" />
            </div>
          </div>
          <div className="space-y-2">
            <SkeletonBox className="h-3 w-full rounded-md" />
            <SkeletonBox className="h-3 w-5/6 rounded-md" />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <SkeletonBox className="h-5 w-24 rounded-lg" />
            <SkeletonBox className="h-10 w-28 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

/**
 * Compact 6-tile skeleton matching the hero 1-tap quick service category picker.
 */
export const QuickServicesStripSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 6,
  label = 'Loading quick service categories…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
  >
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="flex flex-col items-start gap-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white/85 dark:bg-slate-900 p-3 min-h-[88px]"
      >
        <SkeletonBox className="h-8 w-8 rounded-xl shrink-0" />
        <div className="w-full space-y-1.5">
          <SkeletonBox className="h-3.5 w-3/4 rounded-md" />
          <SkeletonBox className="h-3 w-1/2 rounded-md" />
        </div>
      </div>
    ))}
  </div>
);

/**
 * 3-column grid skeleton matching doorstep service & care facility cards.
 */
export const ServiceCatalogGridSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 6,
  label = 'Loading healthcare services…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
  >
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="flex flex-col justify-between rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <SkeletonBox className="h-12 w-12 rounded-2xl shrink-0" />
            <SkeletonBox className="h-4 w-20 rounded-md" />
          </div>
          <div className="space-y-2">
            <SkeletonBox className="h-5 w-3/4 rounded-lg" />
            <SkeletonBox className="h-3.5 w-1/2 rounded-md" />
          </div>
          <div className="space-y-2 pt-1">
            <SkeletonBox className="h-3 w-full rounded-md" />
            <SkeletonBox className="h-3 w-11/12 rounded-md" />
            <SkeletonBox className="h-3 w-4/5 rounded-md" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-1.5">
            <SkeletonBox className="h-3 w-20 rounded-md" />
            <SkeletonBox className="h-6 w-24 rounded-lg" />
          </div>
          <SkeletonBox className="h-11 w-28 rounded-xl shrink-0" />
        </div>
      </div>
    ))}
  </div>
);

/**
 * Specialist directory card skeletons with avatar, credential lines, and action bar.
 */
export const SpecialistGridSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 4,
  label = 'Loading verified clinicians…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="grid grid-cols-1 gap-4 md:grid-cols-2"
  >
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-start gap-3.5">
          <SkeletonBox className="h-14 w-14 rounded-2xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <SkeletonBox className="h-4 w-28 rounded-md" />
            <SkeletonBox className="h-5 w-3/4 rounded-lg" />
            <SkeletonBox className="h-3.5 w-1/2 rounded-md" />
          </div>
          <SkeletonBox className="h-6 w-14 rounded-lg shrink-0" />
        </div>
        <div className="flex flex-wrap gap-2">
          <SkeletonBox className="h-3.5 w-24 rounded-md" />
          <SkeletonBox className="h-3.5 w-28 rounded-md" />
          <SkeletonBox className="h-3.5 w-20 rounded-md" />
        </div>
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <SkeletonBox className="h-6 w-24 rounded-lg" />
          <div className="flex items-center gap-2">
            <SkeletonBox className="h-10 w-24 rounded-xl" />
            <SkeletonBox className="h-10 w-28 rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/**
 * Visit / booking list skeleton rows matching Overview & Staff Portal visit cards.
 */
export const VisitListSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 3,
  label = 'Loading visit records…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="space-y-3"
  >
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <SkeletonBox className="h-10 w-10 rounded-xl shrink-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <SkeletonBox className="h-4 w-56 max-w-full rounded-md" />
              <SkeletonBox className="h-3 w-40 max-w-full rounded-md" />
            </div>
          </div>
          <div className="space-y-1.5 items-end flex flex-col">
            <SkeletonBox className="h-4 w-20 rounded-md" />
            <SkeletonBox className="h-3.5 w-24 rounded-md" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <SkeletonBox className="h-9 w-28 rounded-xl" />
          <SkeletonBox className="h-9 w-24 rounded-xl" />
          <SkeletonBox className="h-9 w-28 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

/**
 * Anatomical chart skeleton with header metrics + staggered column bars.
 * Replaces plain h-56 / h-64 animate-pulse placeholders for Recharts panels.
 */
export const ChartPanelSkeleton: React.FC<{
  heightClass?: string;
  label?: string;
}> = ({ heightClass = 'min-h-[240px]', label = 'Loading clinical analytics chart…' }) => {
  const barHeights = ['h-16', 'h-24', 'h-20', 'h-32', 'h-28', 'h-36', 'h-24'];
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
      className={`rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col justify-between gap-5 ${heightClass}`}
    >
      <span className="sr-only">{label}</span>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <SkeletonBox className="h-3.5 w-36 rounded-md" />
          <SkeletonBox className="h-5 w-56 rounded-lg" />
        </div>
        <SkeletonBox className="h-9 w-28 rounded-xl" />
      </div>

      <div className="flex items-end justify-between gap-2.5 sm:gap-4 h-36 pt-4 border-b border-slate-100 dark:border-slate-800 px-1">
        {barHeights.map((hClass, idx) => (
          <div key={idx} className="flex-1 flex flex-col items-center justify-end gap-2 h-full">
            <SkeletonBox className={`w-full max-w-[44px] rounded-t-lg rounded-b-sm ${hClass}`} />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        <SkeletonBox className="h-3 w-24 rounded-md" />
        <SkeletonBox className="h-3 w-32 rounded-md" />
      </div>
    </div>
  );
};

/**
 * Consent verification card skeleton matching dual-copy signature + QR slot.
 */
export const ConsentCardSkeleton: React.FC<{ label?: string }> = ({
  label = 'Loading treatment consent controls…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/60 p-4 space-y-3"
  >
    <span className="sr-only">{label}</span>
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <SkeletonBox className="h-8 w-8 rounded-xl shrink-0" />
        <div className="space-y-1.5">
          <SkeletonBox className="h-3.5 w-44 rounded-md" />
          <SkeletonBox className="h-3 w-32 rounded-md" />
        </div>
      </div>
      <SkeletonBox className="h-8 w-24 rounded-lg shrink-0" />
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <SkeletonBox className="h-11 w-full rounded-xl" />
      <SkeletonBox className="h-11 w-full rounded-xl" />
    </div>
  </div>
);

/**
 * WhatsApp-style care chat message thread skeleton.
 */
export const ChatThreadSkeleton: React.FC<{ label?: string }> = ({
  label = 'Loading care messages…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="space-y-3.5 py-2"
  >
    <span className="sr-only">{label}</span>

    {/* Incoming bubble */}
    <div className="flex flex-col items-start space-y-1.5">
      <SkeletonBox className="h-14 w-64 max-w-[78%] rounded-2xl rounded-bl-sm" />
      <SkeletonBox className="h-2.5 w-16 rounded-md" />
    </div>

    {/* Outgoing bubble */}
    <div className="flex flex-col items-end space-y-1.5">
      <SkeletonBox className="h-12 w-56 max-w-[74%] rounded-2xl rounded-br-sm" />
      <SkeletonBox className="h-2.5 w-20 rounded-md" />
    </div>

    {/* Incoming longer clinical instruction bubble */}
    <div className="flex flex-col items-start space-y-1.5">
      <SkeletonBox className="h-20 w-72 max-w-[82%] rounded-2xl rounded-bl-sm" />
      <SkeletonBox className="h-2.5 w-16 rounded-md" />
    </div>

    {/* Outgoing reply bubble */}
    <div className="flex flex-col items-end space-y-1.5">
      <SkeletonBox className="h-10 w-44 max-w-[65%] rounded-2xl rounded-br-sm" />
      <SkeletonBox className="h-2.5 w-14 rounded-md" />
    </div>
  </div>
);

/**
 * AES-256 medical record cards skeleton for Health Vault.
 */
export const MedicalRecordListSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 2,
  label = 'Loading encrypted medical records…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="grid grid-cols-1 gap-4 md:grid-cols-2"
  >
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <SkeletonBox className="h-10 w-10 rounded-xl shrink-0" />
            <div className="space-y-1.5">
              <SkeletonBox className="h-4 w-44 rounded-md" />
              <SkeletonBox className="h-3 w-28 rounded-md" />
            </div>
          </div>
          <SkeletonBox className="h-9 w-24 rounded-xl shrink-0" />
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
          <SkeletonBox className="h-3.5 w-48 rounded-md" />
          <SkeletonBox className="h-3.5 w-16 rounded-md" />
        </div>
      </div>
    ))}
  </div>
);

/**
 * Reels & Healing Social Feed skeleton cards.
 */
export const ReelsFeedSkeleton: React.FC<{ count?: number; label?: string }> = ({
  count = 2,
  label = 'Loading healing feed & clinical videos…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="grid grid-cols-1 gap-5 md:grid-cols-2"
  >
    <span className="sr-only">{label}</span>
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="flex items-center gap-3 p-4">
          <SkeletonBox className="h-10 w-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5">
            <SkeletonBox className="h-3.5 w-40 rounded-md" />
            <SkeletonBox className="h-3 w-28 rounded-md" />
          </div>
          <SkeletonBox className="h-8 w-20 rounded-xl shrink-0" />
        </div>
        <SkeletonBox className="h-52 w-full rounded-none" />
        <div className="p-4 space-y-2.5">
          <SkeletonBox className="h-4 w-3/4 rounded-md" />
          <SkeletonBox className="h-3 w-full rounded-md" />
          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2">
              <SkeletonBox className="h-8 w-16 rounded-lg" />
              <SkeletonBox className="h-8 w-16 rounded-lg" />
            </div>
            <SkeletonBox className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/**
 * QR code matrix finder-corner skeleton shown while HMAC-signed QR image generates.
 */
export const QrPassSkeleton: React.FC<{ label?: string }> = ({
  label = 'Generating encrypted QR…',
}) => (
  <div
    role="status"
    aria-busy="true"
    aria-live="polite"
    aria-label={label}
    className="relative h-44 w-44 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-3 flex flex-col justify-between"
  >
    <span className="sr-only">{label}</span>
    <div className="flex items-start justify-between">
      <SkeletonBox className="h-10 w-10 rounded-lg" />
      <SkeletonBox className="h-10 w-10 rounded-lg" />
    </div>
    <div className="grid grid-cols-4 gap-1.5 px-2">
      <SkeletonBox className="h-3.5 rounded-sm" />
      <SkeletonBox className="h-3.5 rounded-sm" />
      <SkeletonBox className="h-3.5 rounded-sm" />
      <SkeletonBox className="h-3.5 rounded-sm" />
      <SkeletonBox className="h-3.5 rounded-sm col-span-2" />
      <SkeletonBox className="h-3.5 rounded-sm col-span-2" />
    </div>
    <div className="flex items-end justify-between">
      <SkeletonBox className="h-10 w-10 rounded-lg" />
      <SkeletonBox className="h-6 w-14 rounded-md" />
    </div>
  </div>
);
