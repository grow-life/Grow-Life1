import {
  checkAndroidRuntimePermissions,
  getStoredNativeFcmToken,
  isNativeAndroidRuntime,
  setStoredNativeFcmToken,
  triggerNativePushRegistration,
} from './nativeAndroidBridge.ts';

export interface BackgroundPushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribedDeviceCount: number;
  webPushDeviceCount?: number;
  fcmDeviceCount?: number;
  fcmConfigured?: boolean;
  devices: Array<{
    id: string;
    channel?: 'webpush' | 'fcm';
    deviceLabel: string;
    createdAt: string;
    lastDeliveredAt?: string;
  }>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArrayToUrlBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window
    .btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function isBackgroundPushSupported(): boolean {
  if (isNativeAndroidRuntime()) return true;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export async function syncNativeFcmTokenWithServer(
  authToken: string,
  fcmToken: string,
  deviceLabel = 'Android Native APK (FCM)',
): Promise<{
  ok: boolean;
  deviceCount: number;
  fcmConfigured?: boolean;
  reason?: string;
}> {
  const clean = fcmToken.trim();
  if (!clean || clean.length < 24) {
    return { ok: false, deviceCount: 0, reason: 'Invalid Android FCM token.' };
  }
  setStoredNativeFcmToken(clean);

  try {
    const res = await fetch('/api/push/fcm/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        token: clean,
        platform: 'android',
        deviceLabel,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      deviceCount?: number;
      fcmConfigured?: boolean;
    };
    if (!res.ok) {
      return {
        ok: false,
        deviceCount: 0,
        reason: data.error || 'Could not register native Android FCM token.',
      };
    }
    return {
      ok: true,
      deviceCount: Number(data.deviceCount || 1),
      fcmConfigured: Boolean(data.fcmConfigured),
    };
  } catch (err) {
    return {
      ok: false,
      deviceCount: 0,
      reason: err instanceof Error ? err.message : 'Unable to reach push registration server.',
    };
  }
}

async function resolveReadyServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 3500)),
      ]);
    }
    return reg ?? null;
  } catch {
    return null;
  }
}

export async function getBackgroundPushStatus(authToken: string): Promise<BackgroundPushStatus> {
  const isNative = isNativeAndroidRuntime();
  const supported = isBackgroundPushSupported();
  let permission: NotificationPermission | 'unsupported' =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  if (isNative) {
    const snap = await checkAndroidRuntimePermissions();
    permission =
      snap.notifications === 'granted'
        ? 'granted'
        : snap.notifications === 'denied'
          ? 'denied'
          : snap.notifications === 'unsupported'
            ? 'unsupported'
            : 'default';
  }

  try {
    const res = await fetch('/api/push/status', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      return { supported, permission, subscribedDeviceCount: 0, devices: [] };
    }
    const data = await res.json();
    return {
      supported,
      permission,
      subscribedDeviceCount: Number(data.subscribedDeviceCount || 0),
      webPushDeviceCount: Number(data.webPushDeviceCount || 0),
      fcmDeviceCount: Number(data.fcmDeviceCount || 0),
      fcmConfigured: Boolean(data.fcmConfigured),
      devices: Array.isArray(data.devices) ? data.devices : [],
    };
  } catch {
    return { supported, permission, subscribedDeviceCount: 0, devices: [] };
  }
}

export async function registerBackgroundPush(authToken: string): Promise<{
  ok: boolean;
  deviceCount: number;
  fcmConfigured?: boolean;
  reason?: string;
}> {
  if (isNativeAndroidRuntime()) {
    const snap = await checkAndroidRuntimePermissions();
    if (snap.notifications !== 'granted') {
      return { ok: false, deviceCount: 0, reason: 'Android notification permission not granted.' };
    }

    await triggerNativePushRegistration();

    let token = getStoredNativeFcmToken();
    if (!token) {
      // Allow Firebase Messaging up to 2.2s to emit the registration token listener after PushNotifications.register()
      for (let attempt = 0; attempt < 11; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        token = getStoredNativeFcmToken();
        if (token) break;
      }
    }

    if (!token) {
      return {
        ok: false,
        deviceCount: 0,
        reason:
          'Android FCM token not issued yet — verify android/app/google-services.json is present in this APK build.',
      };
    }

    return syncNativeFcmTokenWithServer(authToken, token);
  }

  if (!isBackgroundPushSupported()) {
    return { ok: false, deviceCount: 0, reason: 'PushManager not supported in this browser.' };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, deviceCount: 0, reason: 'Notification permission not granted.' };
  }

  try {
    const vapidRes = await fetch('/api/push/vapid-public-key');
    if (!vapidRes.ok) {
      return { ok: false, deviceCount: 0, reason: 'Unable to fetch VAPID public key.' };
    }
    const { publicKey } = (await vapidRes.json()) as { publicKey: string };
    if (!publicKey) {
      return { ok: false, deviceCount: 0, reason: 'Missing VAPID public key.' };
    }

    const reg = await resolveReadyServiceWorker();
    if (!reg || !reg.pushManager) {
      return { ok: false, deviceCount: 0, reason: 'Service Worker unavailable in this preview context.' };
    }

    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey) {
      const existingKey = uint8ArrayToUrlBase64(new Uint8Array(sub.options.applicationServerKey));
      if (existingKey !== publicKey) {
        await sub.unsubscribe().catch(() => false);
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });
    }

    const subJson = sub.toJSON();
    const deviceLabel = /android/i.test(navigator.userAgent)
      ? 'Android APK / Chrome'
      : /iphone|ipad/i.test(navigator.userAgent)
        ? 'iOS Web App'
        : 'Desktop / Mobile Browser';

    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        subscription: subJson,
        deviceLabel,
      }),
    });
    if (!saveRes.ok) {
      const errData = await saveRes.json().catch(() => ({}));
      return {
        ok: false,
        deviceCount: 0,
        reason: errData.error || 'Could not save device subscription.',
      };
    }

    const data = (await saveRes.json()) as { deviceCount?: number };
    return { ok: true, deviceCount: Number(data.deviceCount || 1) };
  } catch (err) {
    return {
      ok: false,
      deviceCount: 0,
      reason: err instanceof Error ? err.message : 'Unable to register background push.',
    };
  }
}

export async function unregisterBackgroundPush(authToken: string): Promise<{
  ok: boolean;
  deviceCount: number;
}> {
  if (isNativeAndroidRuntime()) {
    const token = getStoredNativeFcmToken();
    setStoredNativeFcmToken(null);
    try {
      const res = await fetch('/api/push/fcm/subscribe', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(token ? { token } : { all: true }),
      });
      if (res.ok) {
        const data = await res.json();
        return { ok: true, deviceCount: Number(data.deviceCount || 0) };
      }
    } catch {
      // Ignore transient network errors
    }
    return { ok: false, deviceCount: 0 };
  }

  let endpoint = '';
  try {
    const reg = await resolveReadyServiceWorker();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => false);
    }
  } catch {
    // Ignore client unsubscribe failure and remove server record
  }

  try {
    const res = await fetch('/api/push/subscribe', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(endpoint ? { endpoint } : { all: true }),
    });
    if (res.ok) {
      const data = await res.json();
      return { ok: true, deviceCount: Number(data.deviceCount || 0) };
    }
  } catch {
    // Ignore transient network errors
  }
  return { ok: false, deviceCount: 0 };
}

export async function sendLockScreenTestAlert(
  authToken: string,
  kind: 'medication' | 'arrival' | 'chat' = 'medication',
): Promise<{
  ok: boolean;
  sentCount: number;
  deviceCount: number;
  fcmConfigured?: boolean;
  title?: string;
}> {
  const res = await fetch('/api/push/test-lockscreen', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ kind }),
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && Boolean(data.ok),
    sentCount: Number(data.sentCount || 0),
    deviceCount: Number(data.deviceCount || 0),
    fcmConfigured: Boolean(data.fcmConfigured),
    title: data.notification?.title,
  };
}
