import { Capacitor } from '@capacitor/core';

export const DEFAULT_NATIVE_API_ORIGIN = 'https://growlifecare.in';
export const NATIVE_API_ORIGIN_OVERRIDE_KEY = 'grow_life_api_base_url';

function readEnvApiBaseUrl(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return (env?.VITE_API_BASE_URL || '').trim();
  } catch {
    return '';
  }
}

function readStoredApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(NATIVE_API_ORIGIN_OVERRIDE_KEY) || '').trim();
  } catch {
    return '';
  }
}

function normalizeOrigin(raw: string): string | null {
  if (!raw || raw === 'MY_APP_URL') return null;
  try {
    const withProto = raw.includes('://') ? raw : `https://${raw}`;
    const parsed = new URL(withProto);
    const isLoopback =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isCapacitorNativeOrigin(): boolean {
  try {
    if (Capacitor.isNativePlatform()) {
      return true;
    }
  } catch {
    // Ignore when Capacitor bridge is unavailable
  }
  if (typeof window !== 'undefined') {
    return window.location.protocol === 'capacitor:';
  }
  return false;
}

export function getNativeApiBaseOrigin(): string {
  const stored = normalizeOrigin(readStoredApiBaseUrl());
  if (stored) return stored;
  const envOrigin = normalizeOrigin(readEnvApiBaseUrl());
  if (envOrigin) return envOrigin;
  return DEFAULT_NATIVE_API_ORIGIN;
}

export function resolveApiUrl(
  pathOrUrl: string,
  options?: { forceNative?: boolean },
): string {
  const isNative = options?.forceNative ?? isCapacitorNativeOrigin();
  if (!isNative) {
    return pathOrUrl;
  }
  if (pathOrUrl.startsWith('/api/') || pathOrUrl === '/api') {
    return `${getNativeApiBaseOrigin()}${pathOrUrl}`;
  }
  return pathOrUrl;
}

export function resolveWebSocketUrl(
  authToken: string,
  options?: { forceNative?: boolean },
): string {
  const isNative = options?.forceNative ?? isCapacitorNativeOrigin();
  const encodedToken = encodeURIComponent(authToken);
  if (isNative) {
    const apiOrigin = new URL(getNativeApiBaseOrigin());
    const wsProto = apiOrigin.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${apiOrigin.host}/ws?token=${encodedToken}`;
  }
  const proto =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = typeof window !== 'undefined' ? window.location.host : 'localhost:3000';
  return `${proto}//${host}/ws?token=${encodedToken}`;
}

let fetchBridgeInstalled = false;

export function installCapacitorApiFetchBridge(): void {
  if (fetchBridgeInstalled || typeof window === 'undefined' || !isCapacitorNativeOrigin()) {
    return;
  }
  if (typeof window.fetch !== 'function') {
    return;
  }
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === 'string') {
      return nativeFetch(resolveApiUrl(input), init);
    }
    if (input instanceof URL) {
      if (input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
        return nativeFetch(resolveApiUrl(`${input.pathname}${input.search}`), init);
      }
      return nativeFetch(input, init);
    }
    if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        const parsed = new URL(input.url, window.location.origin);
        if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/')) {
          const rewrittenUrl = resolveApiUrl(`${parsed.pathname}${parsed.search}`);
          return nativeFetch(new Request(rewrittenUrl, input), init);
        }
      } catch {
        // Fall back to original request if URL parsing fails
      }
    }
    return nativeFetch(input, init);
  };
  fetchBridgeInstalled = true;
}
