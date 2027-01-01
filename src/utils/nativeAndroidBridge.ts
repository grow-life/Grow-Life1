import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Camera } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import {
  PushNotifications,
  type ActionPerformed,
  type PushNotificationSchema,
  type Token,
} from '@capacitor/push-notifications';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { CareAppTab } from '../hooks/useRealtimeCareSync.ts';
import { closeTopSwipeDismissSheet } from '../components/navigation/SwipeDismissSheet.tsx';

export const ANDROID_ALERT_CHANNEL_ID = 'growlife_care_alerts';
const NATIVE_FCM_TOKEN_STORAGE_KEY = 'grow_life_native_fcm_token';
let inMemoryNativeFcmToken: string | null = null;
let androidChannelInitialized = false;

export interface NativePushTapPayload {
  category?: string;
  tab?: string;
  url?: string;
  visitId?: string;
  staffId?: string;
  roomId?: string;
  notificationId?: string;
}

export function getStoredNativeFcmToken(): string | null {
  if (inMemoryNativeFcmToken) return inMemoryNativeFcmToken;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(NATIVE_FCM_TOKEN_STORAGE_KEY);
      if (saved && saved.trim()) {
        inMemoryNativeFcmToken = saved.trim();
        return inMemoryNativeFcmToken;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function setStoredNativeFcmToken(token: string | null): void {
  const clean = token && token.trim() ? token.trim() : null;
  inMemoryNativeFcmToken = clean;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (clean) {
        window.localStorage.setItem(NATIVE_FCM_TOKEN_STORAGE_KEY, clean);
      } else {
        window.localStorage.removeItem(NATIVE_FCM_TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

export function resolvePushNotificationTapTarget(
  rawData: Record<string, unknown> | undefined | null,
): NativePushTapPayload {
  if (!rawData || typeof rawData !== 'object') return {};
  const asString = (val: unknown): string | undefined =>
    typeof val === 'string' && val.trim() ? val.trim() : undefined;

  let tab = asString(rawData.tab);
  let staffId = asString(rawData.staffId);
  let visitId = asString(rawData.visitId);
  let roomId = asString(rawData.roomId);
  const category = asString(rawData.category);
  const url = asString(rawData.url);
  const notificationId = asString(rawData.notificationId);

  if (url) {
    try {
      const parsed = new URL(url, 'https://growlifecare.in');
      tab = tab || parsed.searchParams.get('tab') || undefined;
      staffId = staffId || parsed.searchParams.get('staffId') || undefined;
      visitId = visitId || parsed.searchParams.get('visitId') || undefined;
      roomId = roomId || parsed.searchParams.get('roomId') || undefined;
    } catch {
      // Ignore malformed deep-link URL
    }
  }

  return {
    category,
    tab,
    url,
    visitId,
    staffId,
    roomId,
    notificationId,
  };
}

export async function ensureAndroidCareNotificationChannel(
  plugin: Pick<typeof PushNotifications, 'createChannel'> = PushNotifications,
): Promise<void> {
  if (!isNativeAndroidRuntime() || (androidChannelInitialized && plugin === PushNotifications)) return;
  try {
    if (typeof plugin.createChannel === 'function') {
      await plugin.createChannel({
        id: ANDROID_ALERT_CHANNEL_ID,
        name: 'Grow-Life Care & Dose Alerts',
        description:
          'Medication dose reminders, doorstep clinician arrivals, and patient-clinician chat alerts.',
        importance: 5,
        visibility: 1,
        sound: 'default',
        vibration: true,
        lights: true,
        lightColor: '#059669',
      });
    }
    if (plugin === PushNotifications) {
      androidChannelInitialized = true;
    }
  } catch {
    // Ignore channel creation failures on older Android API levels or preview shims
  }
}

export async function triggerNativePushRegistration(): Promise<boolean> {
  if (!isNativeAndroidRuntime()) return false;
  try {
    const current = await PushNotifications.checkPermissions();
    if (current.receive !== 'granted') return false;
    await ensureAndroidCareNotificationChannel();
    await PushNotifications.register();
    return true;
  } catch {
    return false;
  }
}

export interface NativeFcmPushCallbacks {
  onToken: (token: string) => void;
  onTokenError?: (message: string) => void;
  onForegroundNotification?: (notification: {
    id?: string;
    title?: string;
    body?: string;
    data?: Record<string, unknown>;
  }) => void;
  onNotificationTap?: (payload: NativePushTapPayload) => void;
}

export function registerNativeFcmPushListeners(
  callbacks: NativeFcmPushCallbacks,
  plugin: Pick<typeof PushNotifications, 'addListener' | 'createChannel'> = PushNotifications,
): () => void {
  if (!isNativeAndroidRuntime()) {
    return () => {};
  }

  let removed = false;
  const handles: Array<{ remove: () => Promise<void> }> = [];

  const attach = async () => {
    await ensureAndroidCareNotificationChannel(plugin);

    const listeners = await Promise.all([
      plugin.addListener('registration', (token: Token) => {
        if (!token?.value) return;
        setStoredNativeFcmToken(token.value);
        callbacks.onToken(token.value);
      }),
      plugin.addListener('registrationError', (err: { error?: string }) => {
        callbacks.onTokenError?.(err?.error || 'Android FCM registration failed.');
      }),
      plugin.addListener(
        'pushNotificationReceived',
        (notification: PushNotificationSchema) => {
          callbacks.onForegroundNotification?.({
            id: notification.id,
            title: notification.title,
            body: notification.body,
            data: (notification.data as Record<string, unknown> | undefined) ?? undefined,
          });
        },
      ),
      plugin.addListener(
        'pushNotificationActionPerformed',
        (action: ActionPerformed) => {
          const data = action?.notification?.data as Record<string, unknown> | undefined;
          callbacks.onNotificationTap?.(resolvePushNotificationTapTarget(data));
        },
      ),
    ]);

    if (removed) {
      await Promise.all(listeners.map((h) => h.remove().catch(() => {})));
      return;
    }
    handles.push(...listeners);
  };

  void attach().catch(() => {
    // Ignore plugin bridge errors in non-Android environments
  });

  return () => {
    removed = true;
    for (const h of handles) {
      void h.remove().catch(() => {});
    }
  };
}

export type RuntimePermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface AndroidRuntimePermissionsSnapshot {
  isNative: boolean;
  location: RuntimePermissionState;
  camera: RuntimePermissionState;
  notifications: RuntimePermissionState;
}

export interface AndroidBackStateSnapshot {
  hasPaymentOrder: boolean;
  welcomeTourOpen?: boolean;
  preVisitVitalsModalOpen?: boolean;
  bookingModalOpen: boolean;
  dpModalOpen: boolean;
  idQrModalOpen: boolean;
  authModalOpen: boolean;
  notificationsOpen: boolean;
  growthHubOpen?: boolean;
  voiceModalOpen?: boolean;
  drawerOpen: boolean;
  activeTab: CareAppTab;
  rootTab: CareAppTab;
  chatReturnTab: CareAppTab;
}

export type AndroidBackAction =
  | { type: 'close_welcome_tour' }
  | { type: 'close_payment_modal' }
  | { type: 'close_pre_visit_vitals_modal' }
  | { type: 'close_booking_modal' }
  | { type: 'close_dp_modal' }
  | { type: 'close_id_qr_modal' }
  | { type: 'close_auth_modal' }
  | { type: 'close_notifications_drawer' }
  | { type: 'close_growth_hub_modal' }
  | { type: 'close_voice_modal' }
  | { type: 'close_nav_drawer' }
  | { type: 'navigate_tab'; tab: CareAppTab }
  | { type: 'exit_or_minimize' };

export function resolveAndroidBackAction(state: AndroidBackStateSnapshot): AndroidBackAction {
  if (state.welcomeTourOpen) return { type: 'close_welcome_tour' };
  if (state.hasPaymentOrder) return { type: 'close_payment_modal' };
  if (state.preVisitVitalsModalOpen) return { type: 'close_pre_visit_vitals_modal' };
  if (state.bookingModalOpen) return { type: 'close_booking_modal' };
  if (state.dpModalOpen) return { type: 'close_dp_modal' };
  if (state.idQrModalOpen) return { type: 'close_id_qr_modal' };
  if (state.authModalOpen) return { type: 'close_auth_modal' };
  if (state.notificationsOpen) return { type: 'close_notifications_drawer' };
  if (state.growthHubOpen) return { type: 'close_growth_hub_modal' };
  if (state.voiceModalOpen) return { type: 'close_voice_modal' };
  if (state.drawerOpen) return { type: 'close_nav_drawer' };

  if (state.activeTab === 'chat' && state.chatReturnTab && state.chatReturnTab !== 'chat') {
    return { type: 'navigate_tab', tab: state.chatReturnTab };
  }
  if (state.activeTab !== state.rootTab) {
    return { type: 'navigate_tab', tab: state.rootTab };
  }
  return { type: 'exit_or_minimize' };
}

export function isNativeAndroidRuntime(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativeAndroidRuntime()) return;
  try {
    // True edge-to-edge translucent status bar sitting over Grow-Life's pt-safe frosted header.
    // Style.Light draws crisp dark icons on the frosted light header; Style.Dark draws white icons in dark mode.
    await StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
    await StatusBar.setBackgroundColor({
      color: '#00000000',
    }).catch(() => {});
  } catch {
    // Ignore when StatusBar plugin is unavailable in webview preview
  }
}

export async function hideNativeSplashScreen(): Promise<void> {
  if (!isNativeAndroidRuntime()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 260 });
  } catch {
    // Ignore when SplashScreen plugin is unavailable
  }
}

function normalizePermState(raw: string | undefined): RuntimePermissionState {
  if (raw === 'granted') return 'granted';
  if (raw === 'denied') return 'denied';
  if (raw === 'prompt' || raw === 'prompt-with-rationale' || raw === 'limited') {
    return 'prompt';
  }
  return 'prompt';
}

export async function checkAndroidRuntimePermissions(): Promise<AndroidRuntimePermissionsSnapshot> {
  const isNative = isNativeAndroidRuntime();

  if (isNative) {
    let location: RuntimePermissionState = 'prompt';
    let camera: RuntimePermissionState = 'prompt';
    let notifications: RuntimePermissionState = 'prompt';

    try {
      const locPerm = await Geolocation.checkPermissions();
      location = normalizePermState(locPerm.location || locPerm.coarseLocation);
    } catch {
      location = 'unsupported';
    }

    try {
      const camPerm = await Camera.checkPermissions();
      camera = normalizePermState(camPerm.camera);
    } catch {
      camera = 'unsupported';
    }

    try {
      const pushPerm = await PushNotifications.checkPermissions();
      notifications = normalizePermState(pushPerm.receive);
    } catch {
      notifications = 'unsupported';
    }

    return { isNative: true, location, camera, notifications };
  }

  // Web / PWA / TWA permission snapshot
  let location: RuntimePermissionState =
    typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'prompt' : 'unsupported';
  let camera: RuntimePermissionState =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
      ? 'prompt'
      : 'unsupported';

  if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
    try {
      const locStatus = await navigator.permissions.query({ name: 'geolocation' });
      location = locStatus.state as RuntimePermissionState;
    } catch {
      // Keep default
    }
    try {
      const camStatus = await navigator.permissions.query({
        name: 'camera' as PermissionName,
      });
      camera = camStatus.state as RuntimePermissionState;
    } catch {
      // Keep default
    }
  }

  const notifications: RuntimePermissionState =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission === 'default'
        ? 'prompt'
        : Notification.permission
      : 'unsupported';

  return { isNative: false, location, camera, notifications };
}

export async function requestAndroidNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (isNativeAndroidRuntime()) {
    try {
      const current = await PushNotifications.checkPermissions();
      const status =
        current.receive === 'granted'
          ? current
          : await PushNotifications.requestPermissions();
      if (status.receive === 'granted') {
        await ensureAndroidCareNotificationChannel();
        await PushNotifications.register().catch(() => {});
        return 'granted';
      }
      return status.receive === 'denied' ? 'denied' : 'default';
    } catch {
      // Fall back to Web Notification API below if plugin throws
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function ensureCameraPermission(): Promise<{
  granted: boolean;
  state: RuntimePermissionState;
}> {
  if (isNativeAndroidRuntime()) {
    try {
      const existing = await Camera.checkPermissions();
      if (existing.camera === 'granted') {
        return { granted: true, state: 'granted' };
      }
      const requested = await Camera.requestPermissions({ permissions: ['camera'] });
      const state = normalizePermState(requested.camera);
      return { granted: state === 'granted', state };
    } catch {
      return { granted: false, state: 'denied' };
    }
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { granted: false, state: 'unsupported' };
  }
  return { granted: true, state: 'prompt' };
}

export async function requestLocationPermissionOnly(): Promise<RuntimePermissionState> {
  if (isNativeAndroidRuntime()) {
    try {
      const current = await Geolocation.checkPermissions();
      if (current.location === 'granted' || current.coarseLocation === 'granted') {
        return 'granted';
      }
      const requested = await Geolocation.requestPermissions({
        permissions: ['location', 'coarseLocation'],
      });
      return normalizePermState(requested.location || requested.coarseLocation);
    } catch {
      return 'denied';
    }
  }

  const result = await requestLocationPermissionAndCoords();
  return result.ok ? 'granted' : result.permissionDenied ? 'denied' : 'prompt';
}

export async function requestLocationPermissionAndCoords(): Promise<{
  ok: boolean;
  lat?: number;
  lng?: number;
  permissionDenied?: boolean;
  error?: string;
}> {
  if (isNativeAndroidRuntime()) {
    try {
      const current = await Geolocation.checkPermissions();
      if (current.location !== 'granted' && current.coarseLocation !== 'granted') {
        const requested = await Geolocation.requestPermissions({
          permissions: ['location', 'coarseLocation'],
        });
        if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
          return {
            ok: false,
            permissionDenied: true,
            error: 'Android location permission denied. Allow Location in App Info to share live GPS.',
          };
        }
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 8000,
      });
      return {
        ok: true,
        lat: Number(pos.coords.latitude.toFixed(5)),
        lng: Number(pos.coords.longitude.toFixed(5)),
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to read Android GPS location.',
      };
    }
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      error: 'Device GPS is not supported in this browser. Use "Move 1 Step Closer" below.',
    };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
      },
      (err) => {
        resolve({
          ok: false,
          permissionDenied: err.code === err.PERMISSION_DENIED,
          error:
            err.code === err.PERMISSION_DENIED
              ? 'Location permission denied — allow Location access or use "Move 1 Step Closer".'
              : 'Unable to acquire GPS fix right now — use "Move 1 Step Closer" to test navigation.',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  });
}

export function registerAndroidBackButtonHandler(
  getState: () => AndroidBackStateSnapshot,
  onAction: (action: AndroidBackAction) => void,
  onConfirmExitToast: () => void,
): () => void {
  if (!isNativeAndroidRuntime()) {
    return () => {};
  }

  let lastRootBackAt = 0;
  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  void CapacitorApp.addListener('backButton', () => {
    const action = resolveAndroidBackAction(getState());
    if (action.type !== 'exit_or_minimize') {
      lastRootBackAt = 0;
      onAction(action);
      return;
    }

    // Close any locally managed bottom sheet (e.g. AppPreferencesSheet) before exiting
    if (closeTopSwipeDismissSheet()) {
      lastRootBackAt = 0;
      return;
    }

    const now = Date.now();
    if (now - lastRootBackAt < 2000) {
      lastRootBackAt = 0;
      void CapacitorApp.minimizeApp().catch(() => {
        void CapacitorApp.exitApp().catch(() => {});
      });
      return;
    }

    lastRootBackAt = now;
    onConfirmExitToast();
  })
    .then((handle) => {
      if (removed) {
        void handle.remove().catch(() => {});
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => {
      // Ignore bridge errors in non-Android environments
    });

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => {});
    }
  };
}

export type GrowLifeDeepLinkAction = 'book';

export interface ParsedGrowLifeDeepLink {
  tab?: CareAppTab;
  action?: GrowLifeDeepLinkAction;
}

const VALID_DEEP_LINK_TABS: readonly CareAppTab[] = [
  'overview',
  'track',
  'facilities',
  'video',
  'reels',
  'chat',
  'support',
  'vault',
  'medications',
  'verify',
  'admin',
  'policies',
];

export function parseGrowLifeDeepLinkUrl(rawUrl: string): ParsedGrowLifeDeepLink | null {
  try {
    const parsed = new URL(rawUrl);
    const tabParam = parsed.searchParams.get('tab');
    const actionParam = parsed.searchParams.get('action');
    const tab =
      tabParam && (VALID_DEEP_LINK_TABS as readonly string[]).includes(tabParam)
        ? (tabParam as CareAppTab)
        : undefined;
    const action: GrowLifeDeepLinkAction | undefined =
      actionParam === 'book' ? 'book' : undefined;
    if (!tab && !action) return null;
    return { tab, action };
  } catch {
    return null;
  }
}

let lastHandledColdStartUrl: string | null = null;

export function registerAndroidDeepLinkHandler(
  onNavigateTab: (tab: CareAppTab) => void,
  onAction?: (action: GrowLifeDeepLinkAction) => void,
): () => void {
  if (!isNativeAndroidRuntime()) {
    return () => {};
  }

  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  const dispatchUrl = (url: string | undefined | null) => {
    if (!url || removed) return;
    const parsed = parseGrowLifeDeepLinkUrl(url);
    if (!parsed) return;
    if (parsed.tab) {
      onNavigateTab(parsed.tab);
    } else if (parsed.action === 'book') {
      onNavigateTab('overview');
    }
    if (parsed.action && onAction) {
      onAction(parsed.action);
    }
  };

  void CapacitorApp.getLaunchUrl()
    .then((result) => {
      const launchUrl = result?.url;
      if (!launchUrl || launchUrl === lastHandledColdStartUrl || removed) return;
      lastHandledColdStartUrl = launchUrl;
      dispatchUrl(launchUrl);
    })
    .catch(() => {
      // Ignore bridge errors when launch URL is unavailable
    });

  void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
    dispatchUrl(url);
  })
    .then((handle) => {
      if (removed) {
        void handle.remove().catch(() => {});
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => {
      // Ignore bridge errors in non-Android environments
    });

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => {});
    }
  };
}

export function registerAndroidAppStateHandler(
  onAppStateChange: (isActive: boolean) => void,
): () => void {
  if (!isNativeAndroidRuntime()) {
    return () => {};
  }

  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
    onAppStateChange(Boolean(isActive));
  })
    .then((handle) => {
      if (removed) {
        void handle.remove().catch(() => {});
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => {
      // Ignore bridge errors in non-Android previews
    });

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => {});
    }
  };
}
