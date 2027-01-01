import type { AppTab } from './appNavigationConfig.tsx';

export const tabChunkLoaders: Record<Exclude<AppTab, 'overview'>, () => Promise<unknown>> = {
  track: () => import('../LiveTrackingMap.tsx'),
  facilities: () => import('../FacilitiesDirectorySection.tsx'),
  video: () => import('../VideoConsultationSection.tsx'),
  reels: () => import('../ReviewReelsSection.tsx'),
  chat: () => import('../ChatPanel.tsx'),
  support: () => import('../SupportFulfillmentSection.tsx'),
  vault: () => import('../HealthVaultSection.tsx'),
  medications: () => import('../HealthVaultSection.tsx'),
  verify: () => import('../DoctorStaffPortalSection.tsx'),
  admin: () => import('../AdminControlCenterSection.tsx'),
  policies: () => import('../LegalPoliciesSection.tsx'),
};

const prefetchedTabs = new Set<string>();

export function prefetchTabChunk(tab: AppTab): void {
  if (tab === 'overview') return;
  const key = tab === 'medications' ? 'vault' : tab;
  if (prefetchedTabs.has(key)) return;
  const loader = tabChunkLoaders[tab];
  if (!loader) return;
  prefetchedTabs.add(key);
  loader().catch(() => {
    // Allow retry on actual navigation if prefetch failed (e.g., transient offline)
    prefetchedTabs.delete(key);
  });
}

function shouldSkipBackgroundPrefetch(): boolean {
  if (typeof navigator === 'undefined') return true;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return true;
  return false;
}

export function scheduleIdleTabPrefetch(tabs: AppTab[]): () => void {
  if (typeof window === 'undefined' || shouldSkipBackgroundPrefetch()) {
    return () => {};
  }

  let cancelled = false;
  const timers: Array<ReturnType<typeof setTimeout>> = [];
  let idleHandle: number | null = null;

  const runQueue = () => {
    tabs.forEach((tab, index) => {
      const t = setTimeout(() => {
        if (!cancelled) {
          prefetchTabChunk(tab);
        }
      }, index * 320);
      timers.push(t);
    });
  };

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
    cancelIdleCallback?: (handle: number) => void;
  };

  if (typeof win.requestIdleCallback === 'function') {
    idleHandle = win.requestIdleCallback(
      () => {
        if (!cancelled) runQueue();
      },
      { timeout: 2200 },
    );
  } else {
    timers.push(
      setTimeout(() => {
        if (!cancelled) runQueue();
      }, 1400),
    );
  }

  return () => {
    cancelled = true;
    if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
      win.cancelIdleCallback(idleHandle);
    }
    timers.forEach((t) => clearTimeout(t));
  };
}
