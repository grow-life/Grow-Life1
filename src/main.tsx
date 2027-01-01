import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/fraunces';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { FirebaseProvider } from './context/FirebaseContext.tsx';
import './index.css';
import {
  applyBacklightPreference,
  applyTypographyPreferences,
  loadSavedBacklightMode,
  loadSavedFontScale,
  loadSavedFontVoice,
} from './components/FontPersonalizeControl.tsx';
import {
  installCapacitorApiFetchBridge,
  isCapacitorNativeOrigin,
} from './utils/apiUrl.ts';
import {
  clearChunkReloadGuard,
  isDynamicImportError,
  tryReloadOnceForChunkError,
} from './utils/lazyWithRetry.ts';
import { installGlobalTapRipple } from './utils/haptics.ts';
import { installSharedCardOriginTracker } from './utils/sharedCardOrigin.ts';

applyTypographyPreferences(loadSavedFontVoice(), loadSavedFontScale());
applyBacklightPreference(loadSavedBacklightMode());

if (typeof document !== 'undefined' && isCapacitorNativeOrigin()) {
  document.documentElement.setAttribute('data-native-apk', 'true');
}

// Route relative /api/* calls to configured HTTPS backend inside standalone Capacitor APKs
installCapacitorApiFetchBridge();
installGlobalTapRipple();
installSharedCardOriginTracker();

// Tier 1 Google Maps Platform quota & auth failure listeners
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

// Clear chunk-reload cooldown only after the app stays healthy past startup
window.setTimeout(() => {
  clearChunkReloadGuard();
}, 15_000);

// Recover cleanly from stale dynamic chunk errors after an OTA / app update
window.addEventListener('unhandledrejection', (event) => {
  if (isDynamicImportError(event.reason)) {
    tryReloadOnceForChunkError();
  }
});

// Register PWA service worker for web/PWA/TWA (skip inside bundled Capacitor Android WebView)
if ('serviceWorker' in navigator && !isCapacitorNativeOrigin()) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <FirebaseProvider>
        <App />
      </FirebaseProvider>
    </AppErrorBoundary>
  </StrictMode>,
);
