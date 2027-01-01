import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const modeArg =
  process.argv.find((arg) => arg.startsWith('--mode='))?.split('=')[1] ||
  process.argv[2] ||
  'all';
const skipSync = process.argv.includes('--skip-sync');

const VALID_MODES = new Set(['debug', 'release', 'bundle', 'all']);
if (!VALID_MODES.has(modeArg)) {
  console.error(
    `[android:build] Unknown mode "${modeArg}". Use: debug | release | bundle | all`,
  );
  process.exit(1);
}

function findJavaHome() {
  const candidates = [
    process.env.JAVA_HOME,
    '/opt/java/jdk-21',
    '/usr/lib/jvm/temurin-21-jdk-amd64',
    '/usr/lib/jvm/java-21-openjdk-amd64',
  ].filter(Boolean);

  for (const dir of candidates) {
    const javaBin = path.join(dir, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    if (fs.existsSync(javaBin)) {
      return dir;
    }
  }
  return null;
}

function findAndroidSdk() {
  const home = os.homedir();
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    '/opt/android-sdk',
    path.join(home, 'Android', 'Sdk'),
    path.join(home, 'Library', 'Android', 'sdk'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'platforms'))) {
      return dir;
    }
  }
  return null;
}

function runStep(cmd, args, cwd, env) {
  const result = spawnSync(cmd, args, {
    cwd,
    env,
    stdio: 'inherit',
  });
  if (result.error) {
    throw result.error;
  }
  if (typeof result.status === 'number' && result.status !== 0) {
    process.exit(result.status);
  }
}

const javaHome = findJavaHome();
const androidSdk = findAndroidSdk();

if (!javaHome) {
  console.error(
    '[android:build] JDK 21 not found. Set JAVA_HOME or install Temurin/OpenJDK 21.',
  );
  process.exit(1);
}

if (!androidSdk) {
  console.error(
    '[android:build] Android SDK not found. Set ANDROID_HOME / ANDROID_SDK_ROOT.',
  );
  process.exit(1);
}

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: androidSdk,
  ANDROID_SDK_ROOT: androidSdk,
  GRADLE_OPTS: process.env.GRADLE_OPTS || '-Xmx256m -XX:+UseSerialGC',
  PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${path.join(androidSdk, 'platform-tools')}${path.delimiter}${process.env.PATH || ''}`,
};

const androidDir = path.resolve('android');
const localPropertiesPath = path.join(androidDir, 'local.properties');
const escapedSdk = androidSdk.replace(/\\/g, '\\\\');
fs.writeFileSync(localPropertiesPath, `sdk.dir=${escapedSdk}\n`, 'utf8');

if (!skipSync) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  runStep(npmCmd, ['run', 'android:sync'], process.cwd(), env);
}

if (modeArg === 'release' || modeArg === 'bundle' || modeArg === 'all') {
  const strictCheck = String(process.env.REQUIRE_RELEASE_SIGNING || '').toLowerCase() === 'true';
  const checkArgs = strictCheck
    ? ['scripts/check-android-release.mjs', '--strict']
    : ['scripts/check-android-release.mjs'];
  runStep(process.execPath, checkArgs, process.cwd(), env);
}

const gradleTasks =
  modeArg === 'debug'
    ? ['assembleDebug']
    : modeArg === 'release'
      ? ['assembleRelease']
      : modeArg === 'bundle'
        ? ['bundleRelease']
        : ['assembleDebug', 'assembleRelease', 'bundleRelease'];

const gradlewCmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
if (process.platform !== 'win32') {
  fs.chmodSync(path.join(androidDir, 'gradlew'), 0o755);
}

console.log(`[android:build] Running Gradle tasks sequentially: ${gradleTasks.join(', ')}`);
for (const task of gradleTasks) {
  console.log(`\n[android:build] Executing ${gradlewCmd} ${task} ...`);
  runStep(gradlewCmd, ['--no-daemon', '--max-workers=1', task], androidDir, env);
}

const outputs = [
  path.join(androidDir, 'app/build/outputs/apk/debug/app-debug.apk'),
  path.join(androidDir, 'app/build/outputs/apk/release/app-release.apk'),
  path.join(androidDir, 'app/build/outputs/apk/release/app-release-unsigned.apk'),
  path.join(androidDir, 'app/build/outputs/bundle/release/app-release.aab'),
].filter((filePath) => fs.existsSync(filePath));

console.log('\n[android:build] Built Android binaries:');
for (const outPath of outputs) {
  const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
  console.log(`  - ${path.relative(process.cwd(), outPath)} (${sizeMb} MB)`);
}
