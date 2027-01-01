import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { getNativeApiBaseOrigin } from './apiUrl.ts';
import { isNativeAndroidRuntime } from './nativeAndroidBridge.ts';

export interface StartBackgroundGpsOptions {
  staffId: string;
  authToken: string;
  visitId?: string;
  patientName?: string;
  statusLabel?: string;
  targetLat?: number;
  targetLng?: number;
  intervalMs?: number;
  onBroadcastFallback?: (coords: {
    lat: number;
    lng: number;
    etaMinutes: number;
    statusLabel: string;
  }) => Promise<void>;
}

export interface BackgroundGpsStatus {
  active: boolean;
  mode: 'android_foreground_service' | 'web_watch' | 'idle';
  staffId: string;
  visitId: string;
  patientName: string;
  lastLat?: number;
  lastLng?: number;
  lastEta?: number;
  lastUpdatedAt?: string;
  updateCount: number;
  foregroundPermissionGranted: boolean;
  backgroundPermissionGranted: boolean;
  error?: string;
}

export interface BackgroundGpsLocationEvent {
  active: boolean;
  staffId?: string;
  visitId?: string;
  lat?: number;
  lng?: number;
  etaMinutes?: number;
  speedKmh?: number;
  headingDeg?: number;
  statusLabel?: string;
  updatedAt?: string;
  updateCount?: number;
  error?: string;
}

export interface ClinicianBackgroundGpsPluginInterface {
  startTracking(options: {
    staffId: string;
    authToken: string;
    serverBaseUrl: string;
    visitId?: string;
    patientName?: string;
    statusLabel?: string;
    targetLat?: number;
    targetLng?: number;
    intervalMs?: number;
  }): Promise<{
    active: boolean;
    foregroundService: boolean;
    backgroundPermissionGranted: boolean;
  }>;
  stopTracking(): Promise<{ active: boolean }>;
  getTrackingStatus(): Promise<{
    active: boolean;
    staffId: string;
    visitId: string;
    patientName: string;
    lastLat: number;
    lastLng: number;
    lastEta: number;
    lastUpdatedAt: string;
    updateCount: number;
    foregroundPermissionGranted: boolean;
    backgroundPermissionGranted: boolean;
  }>;
  requestBackgroundPermission(): Promise<{
    granted: boolean;
    openedSettings: boolean;
  }>;
  addListener(
    eventName: 'locationUpdate',
    listenerFunc: (event: BackgroundGpsLocationEvent) => void,
  ): Promise<PluginListenerHandle>;
}

export const ClinicianBackgroundGpsNative = registerPlugin<ClinicianBackgroundGpsPluginInterface>(
  'ClinicianBackgroundGps',
);

export const clinicianBackgroundGpsBridge: ClinicianBackgroundGpsPluginInterface = {
  startTracking: (options) => ClinicianBackgroundGpsNative.startTracking(options),
  stopTracking: () => ClinicianBackgroundGpsNative.stopTracking(),
  getTrackingStatus: () => ClinicianBackgroundGpsNative.getTrackingStatus(),
  requestBackgroundPermission: () => ClinicianBackgroundGpsNative.requestBackgroundPermission(),
  addListener: (eventName, listenerFunc) =>
    ClinicianBackgroundGpsNative.addListener(eventName, listenerFunc),
};

const BG_GPS_STATE_KEY = 'grow_life_bg_gps_tracking_state';

function haversineRoadKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.max(0.2, Number((2 * 6371 * Math.asin(Math.sqrt(h)) * 1.25).toFixed(2)));
}

export function resolveBackgroundGpsServerBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, origin } = window.location;
    if (
      (protocol === 'https:' || protocol === 'http:') &&
      hostname &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1'
    ) {
      return origin;
    }
  }
  return getNativeApiBaseOrigin();
}

class BackgroundGpsController {
  private webWatchId: number | null = null;
  private webWakeLock: { release?: () => Promise<void> } | null = null;
  private webLastUploadMs = 0;
  private activeWebState: BackgroundGpsStatus | null = null;
  private listeners = new Set<(event: BackgroundGpsLocationEvent) => void>();
  private nativeListenerHandle: PluginListenerHandle | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage.getItem(BG_GPS_STATE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as BackgroundGpsStatus;
          if (parsed && parsed.mode === 'android_foreground_service' && parsed.active) {
            this.activeWebState = parsed;
          }
        }
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  private persistStatus(status: BackgroundGpsStatus | null): void {
    this.activeWebState = status;
    if (typeof window !== 'undefined') {
      try {
        if (status && status.active) {
          window.sessionStorage.setItem(BG_GPS_STATE_KEY, JSON.stringify(status));
        } else {
          window.sessionStorage.removeItem(BG_GPS_STATE_KEY);
        }
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  private emit(event: BackgroundGpsLocationEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  async attachNativeListener(): Promise<void> {
    if (!isNativeAndroidRuntime() || this.nativeListenerHandle) return;
    try {
      this.nativeListenerHandle = await clinicianBackgroundGpsBridge.addListener(
        'locationUpdate',
        (event) => {
          if (event.active && event.lat !== undefined && event.lng !== undefined) {
            const current = this.activeWebState;
            this.persistStatus({
              active: true,
              mode: 'android_foreground_service',
              staffId: event.staffId || current?.staffId || '',
              visitId: event.visitId || current?.visitId || '',
              patientName: current?.patientName || '',
              lastLat: event.lat,
              lastLng: event.lng,
              lastEta: event.etaMinutes,
              lastUpdatedAt: event.updatedAt,
              updateCount: event.updateCount ?? (current?.updateCount || 0) + 1,
              foregroundPermissionGranted: true,
              backgroundPermissionGranted: current?.backgroundPermissionGranted ?? false,
            });
          } else if (!event.active) {
            this.persistStatus(null);
          }
          this.emit(event);
        },
      );
    } catch {
      // Ignore listener bridge errors outside native Android runtime
    }
  }

  subscribe(listener: (event: BackgroundGpsLocationEvent) => void): () => void {
    this.listeners.add(listener);
    void this.attachNativeListener();
    return () => {
      this.listeners.delete(listener);
    };
  }

  async startTracking(options: StartBackgroundGpsOptions): Promise<BackgroundGpsStatus> {
    if (isNativeAndroidRuntime()) {
      await this.attachNativeListener();
      const serverBaseUrl = resolveBackgroundGpsServerBaseUrl();
      const result = await clinicianBackgroundGpsBridge.startTracking({
        staffId: options.staffId,
        authToken: options.authToken,
        serverBaseUrl,
        visitId: options.visitId || '',
        patientName: options.patientName || '',
        statusLabel: options.statusLabel || 'En route to patient home',
        targetLat: options.targetLat,
        targetLng: options.targetLng,
        intervalMs: options.intervalMs ?? 5000,
      });

      const status: BackgroundGpsStatus = {
        active: Boolean(result.active),
        mode: 'android_foreground_service',
        staffId: options.staffId,
        visitId: options.visitId || '',
        patientName: options.patientName || '',
        updateCount: this.activeWebState?.updateCount ?? 0,
        foregroundPermissionGranted: true,
        backgroundPermissionGranted: Boolean(result.backgroundPermissionGranted),
      };
      this.persistStatus(status);
      return status;
    }

    // Web / Mobile Browser fallback: continuous watchPosition + WakeLock when supported
    this.clearWebWatchOnly();

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      throw new Error('Device GPS is unavailable in this browser.');
    }

    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        const wakeApi = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
        };
        this.webWakeLock = (await wakeApi.wakeLock?.request('screen')) || null;
      } catch {
        this.webWakeLock = null;
      }
    }

    const baseStatus: BackgroundGpsStatus = {
      active: true,
      mode: 'web_watch',
      staffId: options.staffId,
      visitId: options.visitId || '',
      patientName: options.patientName || '',
      updateCount: 0,
      foregroundPermissionGranted: true,
      backgroundPermissionGranted: false,
    };
    this.persistStatus(baseStatus);

    const minIntervalMs = Math.max(4000, options.intervalMs ?? 5000);
    this.webWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nowMs = Date.now();
        if (this.webLastUploadMs > 0 && nowMs - this.webLastUploadMs < minIntervalMs - 500) {
          return;
        }
        this.webLastUploadMs = nowMs;

        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        let etaMinutes = 6;
        let statusLabel = options.statusLabel || 'Live GPS active';
        if (options.targetLat !== undefined && options.targetLng !== undefined) {
          const km = haversineRoadKm(
            { lat, lng },
            { lat: options.targetLat, lng: options.targetLng },
          );
          const speedKmh =
            pos.coords.speed && pos.coords.speed > 0.5
              ? Math.max(12, Math.round(pos.coords.speed * 3.6))
              : 22;
          etaMinutes = Math.max(1, Math.min(180, Math.round((km / speedKmh) * 60)));
          statusLabel =
            etaMinutes <= 2
              ? `Arriving at ${options.patientName || 'patient'}'s doorstep`
              : `En route${options.patientName ? ` to ${options.patientName}` : ''} · ${km} km away`;
        }

        const nextCount = (this.activeWebState?.updateCount || 0) + 1;
        const nowIso = new Date().toISOString();
        const updatedStatus: BackgroundGpsStatus = {
          ...(this.activeWebState || baseStatus),
          active: true,
          mode: 'web_watch',
          lastLat: lat,
          lastLng: lng,
          lastEta: etaMinutes,
          lastUpdatedAt: nowIso,
          updateCount: nextCount,
        };
        this.persistStatus(updatedStatus);

        if (options.onBroadcastFallback) {
          void options.onBroadcastFallback({ lat, lng, etaMinutes, statusLabel });
        }
        this.emit({
          active: true,
          staffId: options.staffId,
          visitId: options.visitId,
          lat,
          lng,
          etaMinutes,
          statusLabel,
          updatedAt: nowIso,
          updateCount: nextCount,
        });
      },
      (err) => {
        const message =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Allow Location in browser or Android settings.'
            : 'Waiting for GPS signal fix.';
        this.emit({
          active: false,
          staffId: options.staffId,
          visitId: options.visitId,
          error: message,
        });
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    );

    return baseStatus;
  }

  private clearWebWatchOnly(): void {
    if (
      this.webWatchId !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(this.webWatchId);
    }
    this.webWatchId = null;
    this.webLastUploadMs = 0;
    if (this.webWakeLock?.release) {
      void this.webWakeLock.release().catch(() => {});
    }
    this.webWakeLock = null;
  }

  async stopTracking(): Promise<BackgroundGpsStatus> {
    this.clearWebWatchOnly();
    this.persistStatus(null);

    if (isNativeAndroidRuntime()) {
      try {
        await clinicianBackgroundGpsBridge.stopTracking();
      } catch {
        // Ignore stop errors if service already terminated
      }
    }

    const idle: BackgroundGpsStatus = {
      active: false,
      mode: 'idle',
      staffId: '',
      visitId: '',
      patientName: '',
      updateCount: 0,
      foregroundPermissionGranted: true,
      backgroundPermissionGranted: false,
    };
    this.emit({ active: false });
    return idle;
  }

  async getStatus(): Promise<BackgroundGpsStatus> {
    if (isNativeAndroidRuntime()) {
      try {
        const snap = await clinicianBackgroundGpsBridge.getTrackingStatus();
        const status: BackgroundGpsStatus = {
          active: Boolean(snap.active),
          mode: snap.active ? 'android_foreground_service' : 'idle',
          staffId: snap.staffId || '',
          visitId: snap.visitId || '',
          patientName: snap.patientName || '',
          lastLat: snap.lastLat || undefined,
          lastLng: snap.lastLng || undefined,
          lastEta: snap.lastEta || undefined,
          lastUpdatedAt: snap.lastUpdatedAt || undefined,
          updateCount: snap.updateCount || 0,
          foregroundPermissionGranted: Boolean(snap.foregroundPermissionGranted),
          backgroundPermissionGranted: Boolean(snap.backgroundPermissionGranted),
        };
        this.persistStatus(status.active ? status : null);
        return status;
      } catch {
        // Fall through to cached state
      }
    }

    if (this.activeWebState?.active) {
      return this.activeWebState;
    }

    return {
      active: false,
      mode: 'idle',
      staffId: '',
      visitId: '',
      patientName: '',
      updateCount: 0,
      foregroundPermissionGranted: true,
      backgroundPermissionGranted: false,
    };
  }

  async requestBackgroundLocationAllTheTime(): Promise<{
    granted: boolean;
    openedSettings: boolean;
  }> {
    if (!isNativeAndroidRuntime()) {
      return { granted: false, openedSettings: false };
    }
    return clinicianBackgroundGpsBridge.requestBackgroundPermission();
  }
}

export const clinicianBackgroundGps = new BackgroundGpsController();
