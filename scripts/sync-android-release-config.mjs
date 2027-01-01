import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_HOST = 'growlifecare.in';
const DEFAULT_PACKAGE = 'health.growlife.app';

function isEphemeralPreviewHost(host) {
  return /^ais-(dev|pre)-[a-z0-9.-]+\.run\.app$/i.test(host);
}

function resolveOriginAndHost() {
  const explicitHost = (process.env.TWA_HOST || '').trim();
  const appUrl = (process.env.PUBLIC_APP_URL || process.env.APP_URL || '').trim();
  const rawUrl = explicitHost || appUrl;
  if (!rawUrl || rawUrl === 'MY_APP_URL') {
    return {
      host: DEFAULT_HOST,
      origin: `https://${DEFAULT_HOST}`,
    };
  }
  try {
    const withProtocol = rawUrl.includes('://') ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(withProtocol);
    if (!explicitHost && isEphemeralPreviewHost(parsed.host)) {
      return {
        host: DEFAULT_HOST,
        origin: `https://${DEFAULT_HOST}`,
      };
    }
    return {
      host: parsed.host,
      origin: parsed.origin,
    };
  } catch {
    return {
      host: DEFAULT_HOST,
      origin: `https://${DEFAULT_HOST}`,
    };
  }
}

function resolveFingerprints() {
  return (process.env.ANDROID_SHA256_FINGERPRINTS || '')
    .split(',')
    .map((fp) => fp.trim().toUpperCase())
    .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));
}

const { host, origin } = resolveOriginAndHost();
const packageId = (process.env.ANDROID_PACKAGE_NAME || '').trim() || DEFAULT_PACKAGE;
const fingerprints = resolveFingerprints();

// 1. Sync twa-manifest.json
const twaPath = path.resolve('twa-manifest.json');
if (fs.existsSync(twaPath)) {
  const twa = JSON.parse(fs.readFileSync(twaPath, 'utf8'));
  twa.packageId = packageId;
  twa.host = host;
  twa.name = 'Grow-Life';
  twa.launcherName = 'Grow-Life';
  twa.iconUrl = `${origin}/pwa-512x512.png`;
  twa.maskableIconUrl = `${origin}/pwa-maskable-512x512.png`;
  twa.monochromeIconUrl = `${origin}/pwa-192x192.png`;
  twa.webManifestUrl = `${origin}/manifest.webmanifest`;
  if (Array.isArray(twa.shortcuts)) {
    twa.shortcuts = twa.shortcuts.map((shortcut) => ({
      ...shortcut,
      chosenIconUrl: `${origin}/pwa-192x192.png`,
    }));
  }
  fs.writeFileSync(twaPath, `${JSON.stringify(twa, null, 2)}\n`, 'utf8');
}

// 2. Sync AndroidManifest.xml intent-filter host
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  const xml = fs.readFileSync(manifestPath, 'utf8');
  const updatedXml = xml.replace(
    /(android:scheme="https"\s+android:host=")[^"]+(")/,
    `$1${host}$2`,
  );
  if (updatedXml !== xml) {
    fs.writeFileSync(manifestPath, updatedXml, 'utf8');
  }
}

// 3. Sync public/.well-known/assetlinks.json
const assetLinksPayload =
  fingerprints.length > 0
    ? [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: packageId,
            sha256_cert_fingerprints: fingerprints,
          },
        },
      ]
    : [];

const publicAssetLinksPath = path.resolve('public/.well-known/assetlinks.json');
fs.mkdirSync(path.dirname(publicAssetLinksPath), { recursive: true });
fs.writeFileSync(
  publicAssetLinksPath,
  `${JSON.stringify(assetLinksPayload, null, 2)}\n`,
  'utf8',
);

const androidAssetsPublicDir = path.resolve('android/app/src/main/assets/public');
if (fs.existsSync(androidAssetsPublicDir)) {
  const androidAssetLinksPath = path.join(androidAssetsPublicDir, '.well-known/assetlinks.json');
  fs.mkdirSync(path.dirname(androidAssetLinksPath), { recursive: true });
  fs.writeFileSync(
    androidAssetLinksPath,
    `${JSON.stringify(assetLinksPayload, null, 2)}\n`,
    'utf8',
  );
}

const distDir = path.resolve('dist');
if (fs.existsSync(distDir)) {
  const distAssetLinksPath = path.join(distDir, '.well-known/assetlinks.json');
  fs.mkdirSync(path.dirname(distAssetLinksPath), { recursive: true });
  fs.writeFileSync(
    distAssetLinksPath,
    `${JSON.stringify(assetLinksPayload, null, 2)}\n`,
    'utf8',
  );
}

// 4. Sync & validate android/app/google-services.json if provided via env
function validateGoogleServicesJson(rawContent, sourceLabel) {
  if (rawContent.includes('REPLACE_WITH_')) {
    throw new Error(
      `${sourceLabel} contains placeholder values (REPLACE_WITH_*). Refusing to write android/app/google-services.json.`,
    );
  }
  const parsed = JSON.parse(rawContent);
  const clients = Array.isArray(parsed?.client) ? parsed.client : [];
  if (clients.length === 0) {
    throw new Error(`${sourceLabel} is missing the Firebase "client" array.`);
  }
  const pkgMatches = clients.some(
    (c) => c?.client_info?.android_client_info?.package_name?.trim() === packageId,
  );
  if (!pkgMatches) {
    throw new Error(
      `${sourceLabel} does not match ANDROID_PACKAGE_NAME="${packageId}".`,
    );
  }
  return parsed;
}

const googleServicesTargetPath = path.resolve('android/app/google-services.json');
const gsB64 = (process.env.GOOGLE_SERVICES_JSON_B64 || '').trim();
const gsPath = (process.env.GOOGLE_SERVICES_JSON_PATH || '').trim();

if (gsB64) {
  const decoded = Buffer.from(gsB64, 'base64').toString('utf8');
  validateGoogleServicesJson(decoded, 'GOOGLE_SERVICES_JSON_B64');
  fs.mkdirSync(path.dirname(googleServicesTargetPath), { recursive: true });
  fs.writeFileSync(googleServicesTargetPath, `${decoded.trim()}\n`, 'utf8');
} else if (gsPath && fs.existsSync(path.resolve(gsPath))) {
  const rawContent = fs.readFileSync(path.resolve(gsPath), 'utf8');
  validateGoogleServicesJson(rawContent, `GOOGLE_SERVICES_JSON_PATH (${gsPath})`);
  fs.mkdirSync(path.dirname(googleServicesTargetPath), { recursive: true });
  fs.writeFileSync(googleServicesTargetPath, `${rawContent.trim()}\n`, 'utf8');
}

let fcmStatusLabel = 'missing (download Firebase google-services.json to enable Gradle FCM)';
if (fs.existsSync(googleServicesTargetPath)) {
  try {
    const rawText = fs.readFileSync(googleServicesTargetPath, 'utf8');
    if (rawText.includes('REPLACE_WITH_')) {
      fcmStatusLabel = 'placeholder file detected (replace REPLACE_WITH_* values with real Firebase config)';
    } else {
      const gsJson = JSON.parse(rawText);
      const clients = Array.isArray(gsJson.client) ? gsJson.client : [];
      const pkgMatches = clients.some(
        (c) => c?.client_info?.android_client_info?.package_name?.trim() === packageId,
      );
      fcmStatusLabel = pkgMatches
        ? `configured (${gsJson?.project_info?.project_id || 'firebase'})`
        : `present (package mismatch: expected ${packageId})`;
    }
  } catch {
    fcmStatusLabel = 'invalid JSON';
  }
}

console.log(
  `[android:configure] Synced Grow-Life TWA host=${host}, package=${packageId}, assetlinks=${
    fingerprints.length > 0 ? `${fingerprints.length} fingerprint(s)` : 'unconfigured ([])'
  }, fcm_google_services=${fcmStatusLabel}`,
);
