import { createRequire } from 'node:module';
import type WebPushLib from 'web-push';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getPublicVapidConfig,
  getVapidDiagnosticInfo,
  normalizeVapidKey,
  resetVapidKeysCacheForTests,
} from '../server/webPush.ts';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPushLib;

describe('server/webPush VAPID key normalization & fallback', () => {
  const originalPub = process.env.VAPID_PUBLIC_KEY;
  const originalPriv = process.env.VAPID_PRIVATE_KEY;

  afterEach(() => {
    if (originalPub === undefined) delete process.env.VAPID_PUBLIC_KEY;
    else process.env.VAPID_PUBLIC_KEY = originalPub;
    if (originalPriv === undefined) delete process.env.VAPID_PRIVATE_KEY;
    else process.env.VAPID_PRIVATE_KEY = originalPriv;
    resetVapidKeysCacheForTests();
    vi.restoreAllMocks();
  });

  it('strips quotes, prefixes, whitespace, and converts base64 to base64url', () => {
    const keys = webpush.generateVAPIDKeys();
    const mangled = ` "VAPID_PUBLIC_KEY=${keys.publicKey.replace(/-/g, '+').replace(/_/g, '/')}==\n" `;
    expect(normalizeVapidKey(mangled, 'VAPID_PUBLIC_KEY')).toBe(keys.publicKey);
  });

  it('accepts quoted/padded standard base64 VAPID keys from env', () => {
    const keys = webpush.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = `"${keys.publicKey.replace(/-/g, '+').replace(/_/g, '/')}="`;
    process.env.VAPID_PRIVATE_KEY = `'${keys.privateKey}='`;
    resetVapidKeysCacheForTests();

    const config = getPublicVapidConfig();
    expect(config.configuredFromEnv).toBe(true);
    expect(config.publicKey).toBe(keys.publicKey);
  });

  it('auto-recovers swapped public and private VAPID keys', () => {
    const keys = webpush.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = keys.privateKey;
    process.env.VAPID_PRIVATE_KEY = keys.publicKey;
    resetVapidKeysCacheForTests();

    const config = getPublicVapidConfig();
    expect(config.configuredFromEnv).toBe(true);
    expect(config.publicKey).toBe(keys.publicKey);
  });

  it('falls back silently to valid ephemeral keys without console.warn when env keys are invalid', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.VAPID_PUBLIC_KEY = 'short-invalid-key';
    process.env.VAPID_PRIVATE_KEY = 'also-invalid';
    resetVapidKeysCacheForTests();

    const info = getVapidDiagnosticInfo();
    expect(info.configuredFromEnv).toBe(false);
    expect(Buffer.from(getPublicVapidConfig().publicKey, 'base64url').length).toBe(65);
    expect(info.envKeyIssue).toContain('expected 65 bytes');
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
