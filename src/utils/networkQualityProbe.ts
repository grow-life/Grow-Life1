export type NetworkQualityTier = 'good' | 'weak' | 'poor';

export interface NetworkConnectionSnapshot {
  tier: NetworkQualityTier;
  rttMs: number | null;
  effectiveType: string | null;
  downlinkMbps: number | null;
  saveData: boolean;
  online: boolean;
  label: string;
  shouldFallbackToAudio: boolean;
}

interface NavigatorConnectionLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export const AUTO_AUDIO_FALLBACK_STORAGE_KEY = 'grow_life_video_auto_audio_fallback';

export function loadAutoAudioFallbackPref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(AUTO_AUDIO_FALLBACK_STORAGE_KEY);
    if (saved === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveAutoAudioFallbackPref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_AUDIO_FALLBACK_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function getBrowserConnection(): NavigatorConnectionLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NavigatorConnectionLike;
    mozConnection?: NavigatorConnectionLike;
    webkitConnection?: NavigatorConnectionLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

export function classifyNetworkQuality(input: {
  online: boolean;
  rttMs: number | null;
  effectiveType: string | null;
  downlinkMbps: number | null;
  saveData: boolean;
}): Pick<NetworkConnectionSnapshot, 'tier' | 'label' | 'shouldFallbackToAudio'> {
  if (!input.online) {
    return {
      tier: 'poor',
      label: 'Offline / Elevator dead zone',
      shouldFallbackToAudio: true,
    };
  }

  const eff = (input.effectiveType || '').toLowerCase();
  if (
    eff === 'slow-2g' ||
    eff === '2g' ||
    (input.rttMs !== null && input.rttMs >= 700) ||
    (input.downlinkMbps !== null && input.downlinkMbps > 0 && input.downlinkMbps < 0.5)
  ) {
    return {
      tier: 'poor',
      label: 'Very weak signal (audio-only recommended)',
      shouldFallbackToAudio: true,
    };
  }

  if (
    eff === '3g' ||
    input.saveData ||
    (input.rttMs !== null && input.rttMs >= 250) ||
    (input.downlinkMbps !== null && input.downlinkMbps > 0 && input.downlinkMbps < 1.2)
  ) {
    return {
      tier: 'weak',
      label: 'Weak 4G / indoor signal — audio fallback advised',
      shouldFallbackToAudio: true,
    };
  }

  return {
    tier: 'good',
    label: 'Strong connection — HD video ready',
    shouldFallbackToAudio: false,
  };
}

export async function probeNetworkQuality(
  timeoutMs = 2500,
): Promise<NetworkConnectionSnapshot> {
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const conn = getBrowserConnection();
  const effectiveType = conn?.effectiveType || null;
  const downlinkMbps = typeof conn?.downlink === 'number' ? conn.downlink : null;
  const saveData = Boolean(conn?.saveData);

  if (!online) {
    return {
      tier: 'poor',
      rttMs: null,
      effectiveType,
      downlinkMbps,
      saveData,
      online: false,
      label: 'Offline / Elevator dead zone',
      shouldFallbackToAudio: true,
    };
  }

  let measuredRttMs: number | null = typeof conn?.rtt === 'number' && conn.rtt > 0 ? conn.rtt : null;
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(`/api/health?_ping=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (res.ok) {
      measuredRttMs = Math.max(1, Math.round(endedAt - startedAt));
    } else {
      measuredRttMs = Math.max(measuredRttMs ?? 0, 750);
    }
  } catch {
    // Request aborted or failed -> treat as poor signal
    measuredRttMs = 999;
  } finally {
    if (timer) clearTimeout(timer);
  }

  const classified = classifyNetworkQuality({
    online,
    rttMs: measuredRttMs,
    effectiveType,
    downlinkMbps,
    saveData,
  });

  return {
    tier: classified.tier,
    rttMs: measuredRttMs,
    effectiveType,
    downlinkMbps,
    saveData,
    online,
    label: classified.label,
    shouldFallbackToAudio: classified.shouldFallbackToAudio,
  };
}
