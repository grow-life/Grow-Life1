import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const CHUNK_RELOAD_TS_KEY = 'grow_life_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : String(error ?? '');
  const lower = message.toLowerCase();
  return (
    lower.includes('dynamically imported module') ||
    lower.includes('loading chunk') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('failed to fetch')
  );
}

export function clearChunkReloadGuard(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CHUNK_RELOAD_TS_KEY);
    window.sessionStorage.removeItem('grow_life_chunk_reload_once');
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function tryReloadOnceForChunkError(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const rawTs = window.sessionStorage.getItem(CHUNK_RELOAD_TS_KEY);
    const lastTs = rawTs ? Number(rawTs) : 0;
    const now = Date.now();
    if (Number.isFinite(lastTs) && lastTs > 0 && now - lastTs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_TS_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  retries = 3,
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    const delays = [350, 900, 1800];
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        return await loader();
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err) || attempt === retries) {
          break;
        }
        await wait(delays[attempt] ?? 1800);
      }
    }
    throw lastError;
  });
}
