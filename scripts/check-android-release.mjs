import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const strictMode = process.argv.includes('--strict');
const expectedPackage = (process.env.ANDROID_PACKAGE_NAME || '').trim() || 'health.growlife.app';

function parsePropertiesFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    result[key] = value;
  }
  return result;
}

function hasPlaceholder(value) {
  return typeof value === 'string' && value.includes('REPLACE_WITH_');
}

function resolveKeystoreCandidate(rawPath, baseDir) {
  if (!rawPath) return null;
  if (path.isAbsolute(rawPath)) return rawPath;
  const fromBase = path.resolve(baseDir, rawPath);
  if (fs.existsSync(fromBase)) return fromBase;
  return path.resolve(process.cwd(), rawPath);
}

function checkReleaseSigning() {
  const propsPath = path.resolve('android/keystore.properties');
  const props = parsePropertiesFile(propsPath);

  const envStorePath = (process.env.GROWLIFE_KEYSTORE_PATH || '').trim();
  const envStorePass = (process.env.GROWLIFE_KEYSTORE_PASSWORD || '').trim();
  const envKeyAlias = (process.env.GROWLIFE_KEY_ALIAS || '').trim();
  const envKeyPass = (process.env.GROWLIFE_KEY_PASSWORD || '').trim();

  if (envStorePath) {
    const resolvedPath = resolveKeystoreCandidate(envStorePath, process.cwd());
    const exists = Boolean(resolvedPath && fs.existsSync(resolvedPath));
    const missing = [];
    if (!exists) missing.push('keystore file at GROWLIFE_KEYSTORE_PATH');
    if (!envStorePass) missing.push('GROWLIFE_KEYSTORE_PASSWORD');
    if (!envKeyPass && !envStorePass) missing.push('GROWLIFE_KEY_PASSWORD');
    if (missing.length === 0) {
      return {
        id: 'release_signing',
        label: 'Android Release Signing Keystore',
        ok: true,
        detail: `Configured via environment variables (alias: ${envKeyAlias || 'growlife'}).`,
      };
    }
    return {
      id: 'release_signing',
      label: 'Android Release Signing Keystore',
      ok: false,
      detail: `Incomplete env config — missing ${missing.join(', ')}.`,
    };
  }

  if (fs.existsSync(propsPath)) {
    const rawStoreFile = props.storeFile || '';
    const resolvedPath = resolveKeystoreCandidate(rawStoreFile, path.resolve('android'));
    const storeExists = Boolean(rawStoreFile && !hasPlaceholder(rawStoreFile) && resolvedPath && fs.existsSync(resolvedPath));
    const storePassOk = Boolean(props.storePassword && !hasPlaceholder(props.storePassword));
    const keyPassOk = props.keyPassword
      ? !hasPlaceholder(props.keyPassword)
      : storePassOk;
    const aliasOk = Boolean(props.keyAlias && !hasPlaceholder(props.keyAlias));
    const missing = [];
    if (!storeExists) missing.push('valid storeFile path');
    if (!storePassOk) missing.push('storePassword');
    if (!aliasOk) missing.push('keyAlias');
    if (!keyPassOk) missing.push('keyPassword');
    if (missing.length === 0) {
      return {
        id: 'release_signing',
        label: 'Android Release Signing Keystore',
        ok: true,
        detail: `Configured via android/keystore.properties (alias: ${props.keyAlias}).`,
      };
    }
    return {
      id: 'release_signing',
      label: 'Android Release Signing Keystore',
      ok: false,
      detail: `Incomplete android/keystore.properties — missing ${missing.join(', ')}.`,
    };
  }

  return {
    id: 'release_signing',
    label: 'Android Release Signing Keystore',
    ok: false,
    detail:
      'Copy android/keystore.properties.example to android/keystore.properties (or set GROWLIFE_KEYSTORE_PATH / GROWLIFE_KEYSTORE_PASSWORD / GROWLIFE_KEY_ALIAS / GROWLIFE_KEY_PASSWORD).',
  };
}

function checkAssetLinks() {
  const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
    .split(',')
    .map((fp) => fp.trim().toUpperCase())
    .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));

  const assetLinksPath = path.resolve('public/.well-known/assetlinks.json');
  let syncedCount = 0;
  if (fs.existsSync(assetLinksPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(assetLinksPath, 'utf8'));
      if (Array.isArray(parsed)) {
        const match = parsed.find(
          (entry) => entry?.target?.package_name === expectedPackage,
        );
        syncedCount = Array.isArray(match?.target?.sha256_cert_fingerprints)
          ? match.target.sha256_cert_fingerprints.length
          : 0;
      }
    } catch {
      syncedCount = 0;
    }
  }

  if (fingerprints.length > 0 && syncedCount > 0) {
    return {
      id: 'assetlinks',
      label: 'Digital Asset Links SHA-256 (assetlinks.json)',
      ok: true,
      detail: `${syncedCount} SHA-256 fingerprint(s) synced for ${expectedPackage}.`,
    };
  }

  if (fingerprints.length > 0 && syncedCount === 0) {
    return {
      id: 'assetlinks',
      label: 'Digital Asset Links SHA-256 (assetlinks.json)',
      ok: false,
      detail: 'ANDROID_SHA256_FINGERPRINTS is set, run `npm run android:configure` to sync assetlinks.json.',
    };
  }

  return {
    id: 'assetlinks',
    label: 'Digital Asset Links SHA-256 (assetlinks.json)',
    ok: false,
    detail:
      'Run `npm run android:fingerprint -- --sha256=<FINGERPRINT>` (from Play App Signing / `keytool -list -v`) to save ANDROID_SHA256_FINGERPRINTS and sync assetlinks.json.',
  };
}

function checkGoogleServicesJson() {
  const targetPath = path.resolve('android/app/google-services.json');
  if (!fs.existsSync(targetPath)) {
    return {
      id: 'google_services',
      label: 'Android Firebase Push (google-services.json)',
      ok: false,
      detail:
        'Download google-services.json for health.growlife.app from Firebase Console to android/app/google-services.json (or set GOOGLE_SERVICES_JSON_B64 / GOOGLE_SERVICES_JSON_PATH).',
    };
  }

  try {
    const rawText = fs.readFileSync(targetPath, 'utf8');
    if (hasPlaceholder(rawText)) {
      return {
        id: 'google_services',
        label: 'Android Firebase Push (google-services.json)',
        ok: false,
        detail: 'File contains REPLACE_WITH_* placeholders — replace with real Firebase Android config.',
      };
    }
    const parsed = JSON.parse(rawText);
    const clients = Array.isArray(parsed?.client) ? parsed.client : [];
    const pkgMatches = clients.some(
      (c) => c?.client_info?.android_client_info?.package_name?.trim() === expectedPackage,
    );
    if (!pkgMatches) {
      return {
        id: 'google_services',
        label: 'Android Firebase Push (google-services.json)',
        ok: false,
        detail: `Package mismatch — expected android_client_info.package_name="${expectedPackage}".`,
      };
    }
    return {
      id: 'google_services',
      label: 'Android Firebase Push (google-services.json)',
      ok: true,
      detail: `Valid config for ${expectedPackage} (project: ${parsed?.project_info?.project_id || 'firebase'}).`,
    };
  } catch {
    return {
      id: 'google_services',
      label: 'Android Firebase Push (google-services.json)',
      ok: false,
      detail: 'File is not valid JSON.',
    };
  }
}

function checkServerFcmCreds() {
  const rawJson = (
    process.env.FCM_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    ''
  ).trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (
        typeof parsed?.project_id === 'string' &&
        parsed.project_id.trim() &&
        typeof parsed?.client_email === 'string' &&
        parsed.client_email.trim() &&
        typeof parsed?.private_key === 'string' &&
        parsed.private_key.includes('BEGIN')
      ) {
        return {
          id: 'fcm_server',
          label: 'Server FCM HTTP v1 Credentials',
          ok: true,
          detail: `Service account JSON configured (project: ${parsed.project_id.trim()}).`,
        };
      }
    } catch {
      return {
        id: 'fcm_server',
        label: 'Server FCM HTTP v1 Credentials',
        ok: false,
        detail: 'FCM_SERVICE_ACCOUNT_JSON is set but could not be parsed as valid service account JSON.',
      };
    }
  }

  const projectId = (process.env.FCM_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FCM_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FCM_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY || '').trim();
  if (projectId && clientEmail && privateKey.includes('BEGIN')) {
    return {
      id: 'fcm_server',
      label: 'Server FCM HTTP v1 Credentials',
      ok: true,
      detail: `Configured via FCM_PROJECT_ID / FCM_CLIENT_EMAIL / FCM_PRIVATE_KEY (project: ${projectId}).`,
    };
  }

  return {
    id: 'fcm_server',
    label: 'Server FCM HTTP v1 Credentials',
    ok: false,
    detail:
      'Set FCM_SERVICE_ACCOUNT_JSON (or FCM_PROJECT_ID + FCM_CLIENT_EMAIL + FCM_PRIVATE_KEY) in server environment secrets.',
  };
}

function checkVapidKeys() {
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (pub && priv && !hasPlaceholder(pub) && !hasPlaceholder(priv)) {
    return {
      id: 'vapid',
      label: 'Web Push VAPID Keys',
      ok: true,
      detail: 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY configured.',
    };
  }
  return {
    id: 'vapid',
    label: 'Web Push VAPID Keys',
    ok: false,
    detail: 'Set persistent VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (generate with `npx web-push generate-vapid-keys`).',
  };
}

function checkGradleReleaseHardening() {
  const gradlePath = path.resolve('android/app/build.gradle');
  if (!fs.existsSync(gradlePath)) {
    return {
      id: 'gradle_hardening',
      label: 'Gradle Release Hardening',
      ok: false,
      detail: 'android/app/build.gradle not found.',
    };
  }
  const content = fs.readFileSync(gradlePath, 'utf8');
  const hasMinify = /minifyEnabled\s+true/.test(content);
  const hasShrink = /shrinkResources\s+true/.test(content);
  if (hasMinify && hasShrink) {
    return {
      id: 'gradle_hardening',
      label: 'Gradle Release Hardening',
      ok: true,
      detail: 'R8 minifyEnabled true and shrinkResources true verified.',
    };
  }
  return {
    id: 'gradle_hardening',
    label: 'Gradle Release Hardening',
    ok: false,
    detail: 'Enable minifyEnabled true and shrinkResources true in android/app/build.gradle.',
  };
}

function checkGitignoreHygiene() {
  const rootIgnore = fs.existsSync('.gitignore') ? fs.readFileSync('.gitignore', 'utf8') : '';
  const androidIgnore = fs.existsSync('android/.gitignore')
    ? fs.readFileSync('android/.gitignore', 'utf8')
    : '';
  const ignoresGs = /^android\/app\/google-services\.json$/m.test(rootIgnore) || /^google-services\.json$/m.test(androidIgnore);
  const ignoresProps = /keystore\.properties/.test(rootIgnore) && /^keystore\.properties$/m.test(androidIgnore);
  const ignoresKeystore = /^\*\.keystore$/m.test(rootIgnore) && /^\*\.jks$/m.test(rootIgnore);
  if (ignoresGs && ignoresProps && ignoresKeystore) {
    return {
      id: 'gitignore_hygiene',
      label: 'Secret File Gitignore Protection',
      ok: true,
      detail: 'google-services.json, keystore.properties, *.keystore, and *.jks are gitignored.',
    };
  }
  return {
    id: 'gitignore_hygiene',
    label: 'Secret File Gitignore Protection',
    ok: false,
    detail: 'Ensure google-services.json, keystore.properties, *.keystore, and *.jks are ignored in .gitignore and android/.gitignore.',
  };
}

const checks = [
  checkGradleReleaseHardening(),
  checkGitignoreHygiene(),
  checkReleaseSigning(),
  checkAssetLinks(),
  checkGoogleServicesJson(),
  checkServerFcmCreds(),
  checkVapidKeys(),
];

const readyCount = checks.filter((c) => c.ok).length;
console.log(`\n[android:check] Release & Push Config Audit (${readyCount}/${checks.length} ready)\n`);
for (const c of checks) {
  const tag = c.ok ? 'READY  ' : 'PENDING';
  console.log(`  [${tag}] ${c.label}`);
  console.log(`            ${c.detail}`);
}
console.log('');

if (strictMode && readyCount < checks.length) {
  console.error('[android:check] Strict check failed — complete the pending items above before cutting a public Play Store release.');
  process.exit(1);
}
