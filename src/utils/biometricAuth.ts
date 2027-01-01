import { Capacitor } from '@capacitor/core';
import {
  AndroidBiometryStrength,
  BiometricAuth,
  BiometryErrorType,
  BiometryType,
  type CheckBiometryResult,
} from '@aparajita/capacitor-biometric-auth';
import type { UserProfile, UserRole } from '../types/grow-life.ts';
import { resolveApiUrl } from './apiUrl.ts';

const BIOMETRIC_DEVICE_ID_KEY = 'grow_life_biometric_device_id_v1';
const BIOMETRIC_PROFILES_KEY = 'grow_life_biometric_profiles_v1';
const IDB_NAME = 'grow_life_biometric_keystore_v1';
const IDB_STORE = 'keys';

const inMemoryKeyMap = new Map<string, CryptoKey>();

export interface BiometricProfileSummary {
  credentialId: string;
  deviceId: string;
  userId: string;
  growLifeUserId: string;
  name: string;
  role: UserRole;
  portal: 'patient' | 'staff';
  maskedPhone: string;
  biometryLabel: string;
  enrolledAt: string;
}

export interface BiometricAvailabilitySnapshot {
  isNative: boolean;
  isAvailable: boolean;
  strongBiometryIsAvailable: boolean;
  deviceIsSecure: boolean;
  biometryType: BiometryType;
  biometryLabel: string;
  reason: string;
}

export interface BiometricSignInResult {
  token: string;
  user: UserProfile;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function generateRandomHex(bytesLen: number): string {
  const buf = new Uint8Array(bytesLen);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getBiometryTypeLabel(info: Pick<CheckBiometryResult, 'biometryType' | 'biometryTypes'>): string {
  const types = info.biometryTypes && info.biometryTypes.length > 0 ? info.biometryTypes : [info.biometryType];
  if (types.includes(BiometryType.fingerprintAuthentication) || types.includes(BiometryType.touchId)) {
    return 'Fingerprint';
  }
  if (types.includes(BiometryType.faceAuthentication) || types.includes(BiometryType.faceId)) {
    return 'Face Biometrics';
  }
  if (types.includes(BiometryType.irisAuthentication)) {
    return 'Iris Biometrics';
  }
  return 'Device Biometrics';
}

export function getOrCreateBiometricDeviceId(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(BIOMETRIC_DEVICE_ID_KEY);
      if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
        return existing;
      }
      const next = `dev_${generateRandomHex(12)}`;
      window.localStorage.setItem(BIOMETRIC_DEVICE_ID_KEY, next);
      return next;
    }
  } catch {
    // Fallback to ephemeral ID if storage is blocked
  }
  return `dev_${generateRandomHex(12)}`;
}

export function loadEnrolledBiometricProfiles(): BiometricProfileSummary[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(BIOMETRIC_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BiometricProfileSummary =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as BiometricProfileSummary).credentialId === 'string' &&
        typeof (item as BiometricProfileSummary).deviceId === 'string' &&
        typeof (item as BiometricProfileSummary).userId === 'string' &&
        ((item as BiometricProfileSummary).portal === 'patient' ||
          (item as BiometricProfileSummary).portal === 'staff'),
    );
  } catch {
    return [];
  }
}

function saveEnrolledBiometricProfiles(profiles: BiometricProfileSummary[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(BIOMETRIC_PROFILES_KEY, JSON.stringify(profiles));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function upsertEnrolledBiometricProfile(profile: BiometricProfileSummary): void {
  const existing = loadEnrolledBiometricProfiles().filter(
    (p) => p.userId !== profile.userId && p.credentialId !== profile.credentialId,
  );
  saveEnrolledBiometricProfiles([profile, ...existing]);
}

function removeEnrolledBiometricProfileLocal(credentialId: string): void {
  const next = loadEnrolledBiometricProfiles().filter((p) => p.credentialId !== credentialId);
  saveEnrolledBiometricProfiles(next);
}

export function clearBiometricProfilesForUserLocal(userId: string): void {
  const existing = loadEnrolledBiometricProfiles();
  for (const item of existing) {
    if (item.userId === userId) {
      void deletePrivateSigningKey(item.credentialId);
    }
  }
  saveEnrolledBiometricProfiles(existing.filter((p) => p.userId !== userId));
}

function openKeystoreDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function storePrivateSigningKey(credentialId: string, key: CryptoKey): Promise<void> {
  inMemoryKeyMap.set(credentialId, key);
  const db = await openKeystoreDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(key, credentialId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function loadPrivateSigningKey(credentialId: string): Promise<CryptoKey | null> {
  const mem = inMemoryKeyMap.get(credentialId);
  if (mem) return mem;
  const db = await openKeystoreDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(credentialId);
      req.onsuccess = () => {
        const key = (req.result as CryptoKey | undefined) || null;
        if (key) {
          inMemoryKeyMap.set(credentialId, key);
        }
        db.close();
        resolve(key);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function deletePrivateSigningKey(credentialId: string): Promise<void> {
  inMemoryKeyMap.delete(credentialId);
  const db = await openKeystoreDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(credentialId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      'Hardware-backed WebCrypto security is unavailable in this insecure HTTP preview. Use HTTPS or the Android APK.',
    );
  }
  return subtle;
}

export function formatBiometryErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const message = err instanceof Error ? err.message : '';

  switch (code) {
    case BiometryErrorType.userCancel:
    case BiometryErrorType.appCancel:
    case BiometryErrorType.systemCancel:
      return 'Fingerprint prompt cancelled. Use Mobile OTP or Scan ID QR anytime.';
    case BiometryErrorType.userFallback:
      return 'Switched away from biometric prompt. Sign in using Mobile OTP or Scan ID QR.';
    case BiometryErrorType.biometryLockout:
      return 'Biometric sensor temporarily locked after too many attempts. Unlock with Mobile OTP.';
    case BiometryErrorType.biometryNotEnrolled:
      return 'No fingerprint enrolled on this phone yet. Add a fingerprint in Android Settings or sign in with OTP.';
    case BiometryErrorType.biometryNotAvailable:
      return 'Biometric sensor is unavailable on this device.';
    case BiometryErrorType.authenticationFailed:
      return 'Fingerprint did not match. Please try again or use Mobile OTP.';
    case BiometryErrorType.passcodeNotSet:
    case BiometryErrorType.noDeviceCredential:
      return 'Set a device screen lock & fingerprint in Android Settings to enable biometric sign-in.';
    default:
      return message || 'Biometric authentication could not be completed. Use Mobile OTP instead.';
  }
}

export async function checkBiometricAvailability(): Promise<BiometricAvailabilitySnapshot> {
  let isNative = false;
  try {
    isNative = Capacitor.isNativePlatform();
  } catch {
    isNative = false;
  }

  if (!isNative) {
    return {
      isNative: false,
      isAvailable: false,
      strongBiometryIsAvailable: false,
      deviceIsSecure: false,
      biometryType: BiometryType.none,
      biometryLabel: 'Fingerprint / Biometrics',
      reason: 'Native fingerprint prompt runs on the installed Grow-Life Android APK.',
    };
  }

  try {
    const result = await BiometricAuth.checkBiometry();
    const biometryLabel = getBiometryTypeLabel(result);
    return {
      isNative: true,
      isAvailable: Boolean(result.isAvailable),
      strongBiometryIsAvailable: Boolean(result.strongBiometryIsAvailable),
      deviceIsSecure: Boolean(result.deviceIsSecure),
      biometryType: result.biometryType,
      biometryLabel,
      reason:
        result.reason ||
        (result.isAvailable
          ? `${biometryLabel} ready for quick sign-in`
          : 'Biometric authentication unavailable on this Android device.'),
    };
  } catch (err) {
    return {
      isNative: true,
      isAvailable: false,
      strongBiometryIsAvailable: false,
      deviceIsSecure: false,
      biometryType: BiometryType.none,
      biometryLabel: 'Fingerprint / Biometrics',
      reason: formatBiometryErrorMessage(err),
    };
  }
}

export async function enrollBiometricSignIn(params: {
  authToken: string;
  user: UserProfile;
  deviceLabel?: string;
}): Promise<BiometricProfileSummary> {
  const availability = await checkBiometricAvailability();
  if (!availability.isNative) {
    throw new Error(
      'Biometric enrollment requires the installed Grow-Life Android APK on a device with fingerprint/biometrics.',
    );
  }
  if (!availability.isAvailable) {
    throw new Error(availability.reason || 'Enroll a fingerprint in Android Settings first.');
  }

  const subtle = getSubtleCrypto();

  try {
    await BiometricAuth.authenticate({
      androidTitle:
        params.user.role === 'patient'
          ? 'Enable Patient Fingerprint Sign In'
          : 'Enable Doctor & Staff Fingerprint Sign In',
      androidSubtitle: `${params.user.name} · ${params.user.growLifeUserId || params.user.role}`,
      reason: 'Verify your fingerprint to link 1-tap Grow-Life sign-in on this device',
      cancelTitle: 'Cancel',
      allowDeviceCredential: true,
      androidConfirmationRequired: false,
      androidBiometryStrength: AndroidBiometryStrength.strong,
    });
  } catch (err) {
    throw new Error(formatBiometryErrorMessage(err));
  }

  const keyPair = await subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify'],
  );
  const spkiBuffer = await subtle.exportKey('spki', keyPair.publicKey);
  const publicKeySpkiBase64 = arrayBufferToBase64(spkiBuffer);
  const deviceId = getOrCreateBiometricDeviceId();
  const deviceLabel =
    params.deviceLabel ||
    (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
      ? 'Android Handset'
      : 'Grow-Life Android Device');

  const res = await fetch(resolveApiUrl('/api/auth/biometric/enroll'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.authToken}`,
    },
    body: JSON.stringify({
      deviceId,
      deviceLabel,
      biometryLabel: availability.biometryLabel,
      publicKeySpkiBase64,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data?.credentialId) {
    throw new Error(data?.error || 'Could not save biometric enrollment on server.');
  }

  await storePrivateSigningKey(data.credentialId, keyPair.privateKey);

  const summary: BiometricProfileSummary = {
    credentialId: data.credentialId,
    deviceId: data.deviceId || deviceId,
    userId: data.userSummary?.id || params.user.id,
    growLifeUserId: data.userSummary?.growLifeUserId || params.user.growLifeUserId || params.user.id,
    name: data.userSummary?.name || params.user.name,
    role: data.userSummary?.role || params.user.role,
    portal:
      data.userSummary?.portal === 'staff' || params.user.role !== 'patient'
        ? 'staff'
        : 'patient',
    maskedPhone: data.userSummary?.maskedPhone || params.user.phone,
    biometryLabel: data.userSummary?.biometryLabel || availability.biometryLabel,
    enrolledAt: data.userSummary?.enrolledAt || new Date().toISOString(),
  };

  upsertEnrolledBiometricProfile(summary);
  return summary;
}

export async function signInWithBiometricProfile(params: {
  profile: BiometricProfileSummary;
  expectedPortal?: 'patient' | 'staff';
}): Promise<BiometricSignInResult> {
  const { profile, expectedPortal } = params;
  const availability = await checkBiometricAvailability();
  if (!availability.isNative || !availability.isAvailable) {
    throw new Error(
      availability.reason || 'Biometric authentication is unavailable on this device.',
    );
  }

  const signingKey = await loadPrivateSigningKey(profile.credentialId);
  if (!signingKey) {
    removeEnrolledBiometricProfileLocal(profile.credentialId);
    throw new Error(
      'Biometric key was cleared from this device. Sign in once with Mobile OTP and re-enable Fingerprint.',
    );
  }

  try {
    await BiometricAuth.authenticate({
      androidTitle:
        profile.portal === 'staff'
          ? 'Doctor & Staff Fingerprint Sign In'
          : 'Patient Fingerprint Sign In',
      androidSubtitle: `${profile.name} · ${profile.maskedPhone}`,
      reason: 'Touch the fingerprint sensor to sign in to Grow-Life',
      cancelTitle: 'Use OTP / QR instead',
      allowDeviceCredential: true,
      androidConfirmationRequired: false,
      androidBiometryStrength: AndroidBiometryStrength.strong,
    });
  } catch (err) {
    throw new Error(formatBiometryErrorMessage(err));
  }

  const chalRes = await fetch(resolveApiUrl('/api/auth/biometric/challenge'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      credentialId: profile.credentialId,
      deviceId: profile.deviceId,
    }),
  });
  const chalData = await chalRes.json();
  if (!chalRes.ok || !chalData?.challengeNonce) {
    if (chalRes.status === 404 || chalData?.code === 'BIOMETRIC_NOT_FOUND') {
      await deletePrivateSigningKey(profile.credentialId);
      removeEnrolledBiometricProfileLocal(profile.credentialId);
    }
    throw new Error(
      chalData?.error || 'Could not start biometric verification challenge. Use Mobile OTP.',
    );
  }

  const subtle = getSubtleCrypto();
  const payloadText = `grow-life-bio-v1:${profile.credentialId}:${profile.deviceId}:${chalData.challengeNonce}`;
  const encodedPayload = new TextEncoder().encode(payloadText);
  const sigBuffer = await subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    encodedPayload,
  );
  const signatureBase64 = arrayBufferToBase64(sigBuffer);

  const verifyRes = await fetch(resolveApiUrl('/api/auth/biometric/verify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      credentialId: profile.credentialId,
      deviceId: profile.deviceId,
      challengeNonce: chalData.challengeNonce,
      signatureBase64,
      portal: expectedPortal,
    }),
  });
  const verifyData = await verifyRes.json();
  if (!verifyRes.ok || !verifyData?.token || !verifyData?.user) {
    if (verifyRes.status === 404 || verifyData?.code === 'BIOMETRIC_NOT_FOUND') {
      await deletePrivateSigningKey(profile.credentialId);
      removeEnrolledBiometricProfileLocal(profile.credentialId);
    }
    throw new Error(
      verifyData?.error || 'Biometric login failed. Please sign in via Mobile OTP.',
    );
  }

  return {
    token: verifyData.token,
    user: verifyData.user,
  };
}

export async function revokeBiometricProfile(params: {
  credentialId: string;
  authToken?: string | null;
}): Promise<void> {
  if (params.authToken) {
    try {
      await fetch(resolveApiUrl('/api/auth/biometric/revoke'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.authToken}`,
        },
        body: JSON.stringify({
          credentialId: params.credentialId,
        }),
      });
    } catch {
      // Still clean up local device credential even if offline
    }
  }
  await deletePrivateSigningKey(params.credentialId);
  removeEnrolledBiometricProfileLocal(params.credentialId);
}
