import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

const ENV_PATH = path.resolve('.env');
const DEFAULT_VAPID_SUBJECT = 'mailto:care@growlife.health';

function parseEnvLines(content) {
  const entries = new Map();
  const lines = content ? content.split(/\r?\n/) : [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    entries.set(key, value);
  }
  return { entries, lines };
}

function upsertEnvKeys(lines, updates) {
  const out = [...lines];
  const touched = new Set();

  for (let i = 0; i < out.length; i += 1) {
    const trimmed = out[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      out[i] = `${key}=${updates[key]}`;
      touched.add(key);
    }
  }

  for (const [key, value] of Object.entries(updates)) {
    if (!touched.has(key)) {
      if (out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      out.push(`${key}=${value}`);
    }
  }

  return `${out.join('\n').replace(/\n+$/g, '')}\n`;
}

function stripOuterQuotes(val) {
  if (!val) return '';
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    return val.slice(1, -1);
  }
  return val;
}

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

function hasPlaceholder(value) {
  return typeof value === 'string' && value.includes('REPLACE_WITH_');
}

function validateAndParseServiceAccount(filePath) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Service account JSON file not found: ${resolved}`);
  }
  const rawText = fs.readFileSync(resolved, 'utf8');
  if (hasPlaceholder(rawText)) {
    throw new Error('Service account JSON contains placeholder values (REPLACE_WITH_*).');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Service account file is not valid JSON.');
  }
  const projectId = typeof parsed?.project_id === 'string' ? parsed.project_id.trim() : '';
  const clientEmail = typeof parsed?.client_email === 'string' ? parsed.client_email.trim() : '';
  const privateKey =
    typeof parsed?.private_key === 'string'
      ? parsed.private_key.replace(/\\n/g, '\n').trim()
      : '';
  if (!projectId || !clientEmail || !privateKey.includes('BEGIN')) {
    throw new Error(
      'Service account JSON is missing valid project_id, client_email, or private_key.',
    );
  }
  return {
    projectId,
    clientEmail,
    compactJson: JSON.stringify({
      type: parsed.type || 'service_account',
      project_id: projectId,
      private_key_id: parsed.private_key_id || undefined,
      private_key: parsed.private_key,
      client_email: clientEmail,
      client_id: parsed.client_id || undefined,
      auth_uri: parsed.auth_uri || 'https://accounts.google.com/o/oauth2/auth',
      token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
    }),
  };
}

const forceVapid = process.argv.includes('--rotate-vapid');
const fcmJsonPath = getArgValue('--fcm-json');
const subjectArg = getArgValue('--subject');

const existingContent = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
const { entries, lines } = parseEnvLines(existingContent);
const updates = {};

function normalizeVapidSubject(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_VAPID_SUBJECT;
  const candidate =
    !trimmed.includes('://') && !trimmed.toLowerCase().startsWith('mailto:') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
      ? `mailto:${trimmed}`
      : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'mailto:' && parsed.pathname.includes('@')) return candidate;
    if (parsed.protocol === 'https:' && parsed.hostname.length > 0) return candidate;
  } catch {
    // Fall through to default
  }
  console.warn(`Invalid VAPID subject "${trimmed}" (must be a mailto: or https:// URL). Using "${DEFAULT_VAPID_SUBJECT}".`);
  return DEFAULT_VAPID_SUBJECT;
}

const existingPub = stripOuterQuotes(entries.get('VAPID_PUBLIC_KEY') || process.env.VAPID_PUBLIC_KEY || '').trim();
const existingPriv = stripOuterQuotes(entries.get('VAPID_PRIVATE_KEY') || process.env.VAPID_PRIVATE_KEY || '').trim();
const existingSubject = stripOuterQuotes(entries.get('VAPID_SUBJECT') || process.env.VAPID_SUBJECT || '').trim();

let vapidAction = 'kept existing';
if (forceVapid || !existingPub || !existingPriv || hasPlaceholder(existingPub) || hasPlaceholder(existingPriv)) {
  const generated = webpush.generateVAPIDKeys();
  updates.VAPID_PUBLIC_KEY = generated.publicKey;
  updates.VAPID_PRIVATE_KEY = generated.privateKey;
  updates.VAPID_SUBJECT = normalizeVapidSubject(subjectArg || existingSubject || DEFAULT_VAPID_SUBJECT);
  vapidAction = forceVapid ? 'rotated' : 'generated';
} else if (subjectArg && subjectArg !== existingSubject) {
  updates.VAPID_SUBJECT = normalizeVapidSubject(subjectArg);
} else {
  const normalizedExisting = normalizeVapidSubject(existingSubject);
  if (!existingSubject || normalizedExisting !== existingSubject) {
    updates.VAPID_SUBJECT = normalizedExisting;
  }
}

let fcmStatus = 'pending (pass --fcm-json=./path/to/service-account.json)';
if (fcmJsonPath) {
  const sa = validateAndParseServiceAccount(fcmJsonPath);
  updates.FCM_SERVICE_ACCOUNT_JSON = `'${sa.compactJson.replace(/'/g, '')}'`;
  fcmStatus = `configured (project: ${sa.projectId})`;
} else {
  const hasJson = Boolean(stripOuterQuotes(entries.get('FCM_SERVICE_ACCOUNT_JSON') || process.env.FCM_SERVICE_ACCOUNT_JSON || '').trim());
  const hasSplit = Boolean(
    stripOuterQuotes(entries.get('FCM_PROJECT_ID') || process.env.FCM_PROJECT_ID || '').trim() &&
      stripOuterQuotes(entries.get('FCM_CLIENT_EMAIL') || process.env.FCM_CLIENT_EMAIL || '').trim() &&
      stripOuterQuotes(entries.get('FCM_PRIVATE_KEY') || process.env.FCM_PRIVATE_KEY || '').trim(),
  );
  if (hasJson || hasSplit) {
    fcmStatus = 'already configured';
  }
}

if (Object.keys(updates).length > 0) {
  const nextContent = upsertEnvKeys(lines, updates);
  fs.writeFileSync(ENV_PATH, nextContent, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(ENV_PATH, 0o600);
  } catch {
    // Best-effort permission hardening
  }
}

console.log('\n[push:init] Push Notification Environment Summary');
console.log(`  .env file: ${ENV_PATH} (gitignored)`);
console.log(`  VAPID keys: ${vapidAction}`);
console.log(`  FCM HTTP v1: ${fcmStatus}`);
console.log('  Note: Run `npm run android:check` to verify all release & push checks.\n');
