import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const ENV_PATH = path.resolve('.env');
const SHA256_REGEX = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

function getArgValue(flag) {
  const prefix = `${flag}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  if (found) return found.slice(prefix.length).trim();
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1].trim();
  }
  return '';
}

function normalizeFingerprint(raw) {
  const cleaned = raw.trim().toUpperCase().replace(/^SHA-?256:\s*/i, '').replace(/\s+/g, '');
  if (/^[0-9A-F]{64}$/.test(cleaned)) {
    return cleaned.match(/.{2}/g).join(':');
  }
  return cleaned;
}

function validateFingerprint(fp) {
  if (!SHA256_REGEX.test(fp)) {
    throw new Error(
      `Invalid SHA-256 certificate fingerprint "${fp}". Expected 32 colon-separated hex bytes (e.g. AA:BB:CC:...).`,
    );
  }
  const uniqueBytes = new Set(fp.split(':'));
  if (uniqueBytes.size === 1) {
    throw new Error(
      `Fingerprint "${fp}" looks like a placeholder (all bytes identical). Use your real keystore or Play App Signing SHA-256.`,
    );
  }
  return fp;
}

function parsePropertiesFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    result[line.slice(0, eqIndex).trim()] = line.slice(eqIndex + 1).trim();
  }
  return result;
}

function extractFromKeystore(keystorePath, storePass, alias) {
  const resolved = path.resolve(keystorePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Keystore file not found: ${resolved}`);
  }
  const args = ['-list', '-v', '-keystore', resolved];
  if (alias) args.push('-alias', alias);
  if (storePass) args.push('-storepass', storePass);
  let output;
  try {
    output = execFileSync('keytool', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).trim() : '';
    throw new Error(
      stderr
        ? `keytool failed: ${stderr}`
        : 'Unable to run keytool. Install JDK (keytool) locally or pass --sha256=<FINGERPRINT> from Play Console.',
    );
  }
  const matches = [...output.matchAll(/SHA256:\s*([0-9A-Fa-f:]{95})/g)].map((m) => m[1]);
  if (matches.length === 0) {
    throw new Error('No SHA256 fingerprint found in keytool output.');
  }
  return matches.map((fp) => validateFingerprint(normalizeFingerprint(fp)));
}

function upsertEnvKey(filePath, key, value) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const lines = existing ? existing.split(/\r?\n/) : [];
  let updated = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0 && trimmed.slice(0, eqIdx).trim() === key) {
      lines[i] = `${key}=${value}`;
      updated = true;
      break;
    }
  }
  if (!updated) {
    if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
    lines.push(`${key}=${value}`);
  }
  const next = `${lines.join('\n').replace(/\n+$/g, '')}\n`;
  fs.writeFileSync(filePath, next, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Best-effort permission hardening
  }
}

function printUsage() {
  console.log('\n[android:fingerprint] Configure Digital Asset Links SHA-256 fingerprint(s)\n');
  console.log('Usage:');
  console.log('  1) Paste SHA-256 from Play Console (App Integrity → App Signing) or keytool:');
  console.log('     npm run android:fingerprint -- --sha256=AA:BB:CC:...[,DD:EE:FF:...]');
  console.log('  2) Extract directly from your keystore (requires JDK keytool):');
  console.log('     npm run android:fingerprint -- --keystore=./android/release.keystore [--alias=growlife] [--storepass=...]');
  console.log('  3) Auto-detect from android/keystore.properties or GROWLIFE_KEYSTORE_PATH:');
  console.log('     npm run android:fingerprint\n');
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  printUsage();
  process.exit(0);
}

const shaArg = getArgValue('--sha256');
const keystoreArg = getArgValue('--keystore');
const aliasArg = getArgValue('--alias');
const storePassArg = getArgValue('--storepass');

let collected = [];

if (shaArg) {
  collected = shaArg
    .split(',')
    .map((fp) => validateFingerprint(normalizeFingerprint(fp)));
} else if (keystoreArg) {
  collected = extractFromKeystore(keystoreArg, storePassArg || process.env.GROWLIFE_KEYSTORE_PASSWORD || '', aliasArg || process.env.GROWLIFE_KEY_ALIAS || '');
} else {
  const propsPath = path.resolve('android/keystore.properties');
  const props = parsePropertiesFile(propsPath);
  const envStore = (process.env.GROWLIFE_KEYSTORE_PATH || '').trim();
  const rawStore = envStore || props.storeFile || '';
  if (!rawStore || rawStore.includes('REPLACE_WITH_')) {
    console.error('\n[android:fingerprint] No --sha256 value or release keystore found.');
    printUsage();
    process.exit(1);
  }
  const baseDir = envStore ? process.cwd() : path.resolve('android');
  const resolvedStore = path.isAbsolute(rawStore) ? rawStore : path.resolve(baseDir, rawStore);
  const pass = envStore
    ? (process.env.GROWLIFE_KEYSTORE_PASSWORD || '').trim()
    : (props.storePassword || '').trim();
  const alias = envStore
    ? (process.env.GROWLIFE_KEY_ALIAS || '').trim()
    : (props.keyAlias || '').trim();
  collected = extractFromKeystore(resolvedStore, pass, alias);
}

const existingRaw = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
  .split(',')
  .map((fp) => fp.trim().toUpperCase())
  .filter((fp) => SHA256_REGEX.test(fp));
const merged = process.argv.includes('--replace')
  ? [...new Set(collected)]
  : [...new Set([...existingRaw, ...collected])];

upsertEnvKey(ENV_PATH, 'ANDROID_SHA256_FINGERPRINTS', merged.join(','));
console.log(
  `\n[android:fingerprint] Saved ${merged.length} SHA-256 fingerprint(s) to .env (ANDROID_SHA256_FINGERPRINTS).`,
);

execFileSync('node', [path.resolve('scripts/sync-android-release-config.mjs')], {
  stdio: 'inherit',
  env: { ...process.env, ANDROID_SHA256_FINGERPRINTS: merged.join(',') },
});
