import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'push-sw.js',
          '.well-known/assetlinks.json',
        ],
        manifest: {
          id: '/',
          name: 'Grow-Life',
          short_name: 'Grow-Life',
          description: 'Doorstep healthcare for doctor visits, nursing care, physiotherapy, home lab tests, and Panchakarma therapies.',
          theme_color: '#047857',
          background_color: '#F4F7F5',
          display: 'standalone',
          orientation: 'portrait-primary',
          categories: ['medical', 'health', 'lifestyle'],
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Book a Doorstep Visit',
              short_name: 'Book Visit',
              description: 'Book a doorstep doctor, nurse, physio, or lab visit',
              url: '/?tab=overview&action=book',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Track Specialist Live',
              short_name: 'Track Live',
              description: 'Track arriving clinician live on map',
              url: '/?tab=track',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Medication Reminders',
              short_name: 'Medicines',
              description: 'View dose reminders and intake log',
              url: '/?tab=medications',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Health Records & Goals',
              short_name: 'Vault',
              description: 'Encrypted records and weekly wellness goals',
              url: '/?tab=vault',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          importScripts: ['/push-sw.js'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//, /^\/ws/, /^\/\.well-known\//],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'react-is'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            includeDependenciesRecursively: false,
            groups: [
              {
                name: 'vendor-capacitor',
                priority: 40,
                test: /node_modules\/(@capacitor|@aparajita)\//,
              },
              {
                name: 'vendor-recharts',
                priority: 40,
                test: /node_modules\/(recharts|victory-vendor|redux|@reduxjs)\//,
              },
              {
                name: 'vendor-d3',
                priority: 40,
                test: /node_modules\/(d3(-[^/]+)?|internmap)\//,
              },
              {
                name: 'vendor-maps',
                priority: 40,
                test: /node_modules\/@vis\.gl\/react-google-maps\//,
              },
              {
                name: 'vendor-qr',
                priority: 40,
                test: /node_modules\/(qrcode|jsqr)\//,
              },
              {
                name: 'vendor-motion',
                priority: 40,
                test: /node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//,
              },
              {
                name: 'vendor-icons',
                priority: 40,
                test: /node_modules\/lucide-react\//,
              },
              {
                name: 'vendor-react',
                priority: 40,
                test: /node_modules\/(react|react-dom|scheduler)\//,
              },
              {
                name: 'app-i18n',
                priority: 25,
                test: /\/src\/utils\/i18n\.ts$/,
              },
              {
                name: 'app-stories',
                priority: 25,
                test: /\/src\/data\/spiritualEmotionalStories\.ts$/,
              },
              {
                name: 'app-engines',
                priority: 25,
                test: /\/src\/utils\/(voiceAssistantEngine|patientRecommendationEngine|alertSoundEngine|offlineCareCache|biometricAuth|speechReader)\.ts$/,
              },
              {
                name: 'app-home-header',
                priority: 20,
                test: /\/src\/components\/InstagramCareHomeHeader\.tsx$/,
              },
              {
                name: 'app-overview',
                priority: 20,
                test: /\/src\/components\/(OverviewSection|overview\/(OverviewHeroAndPriority|OverviewCareCatalogAndSections|CareCommandHub|FreshCareBannerCarousel|overviewConstants))\.tsx$/,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
