import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { WebSocketServer } from 'ws';

import { setupWebSocketHub } from './server/shared.ts';
import { registerAdminRoutes } from './server/routes/adminRoutes.ts';
import { registerAuthAndPrivacyRoutes } from './server/routes/authAndPrivacyRoutes.ts';
import { registerConsentRoutes } from './server/routes/consentRoutes.ts';
import { registerEnvironmentRoutes } from './server/routes/environmentRoutes.ts';
import { registerGrowthRoutes } from './server/routes/growthRoutes.ts';
import { registerSocialAndVideoRoutes } from './server/routes/socialAndVideoRoutes.ts';
import { registerSponsorshipRoutes } from './server/routes/sponsorshipRoutes.ts';
import { registerStaffAndPaymentsRoutes } from './server/routes/staffAndPaymentsRoutes.ts';
import { registerVaultCareAndPushRoutes } from './server/routes/vaultCareAndPushRoutes.ts';
import { registerVisitsAndSettlementRoutes } from './server/routes/visitsAndSettlementRoutes.ts';

dotenv.config();

export async function createGrowLifeAppServer(options?: {
  enableSchedulers?: boolean;
  attachFrontend?: boolean;
}): Promise<{
  app: express.Express;
  server: http.Server;
  wss: WebSocketServer;
  close: () => Promise<void>;
}> {
  const enableSchedulers = options?.enableSchedulers !== false;
  const attachFrontend = options?.attachFrontend !== false;
  const app = express();
  app.use(
    express.json({
      limit: '6mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  const configuredOrigins = new Set<string>([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (process.env.APP_URL) {
    try {
      configuredOrigins.add(new URL(process.env.APP_URL).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  if (process.env.CORS_ALLOWED_ORIGINS) {
    for (const rawOrigin of process.env.CORS_ALLOWED_ORIGINS.split(',')) {
      const trimmed = rawOrigin.trim();
      if (trimmed) {
        configuredOrigins.add(trimmed);
      }
    }
  }

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && configuredOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, Range, X-Video-Offset, X-Video-Filename, X-Video-Duration',
      );
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Content-Range, Accept-Ranges, Content-Length',
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Digital Asset Links for Android Trusted Web Activity (Bubblewrap) verification
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const packageName =
      process.env.ANDROID_PACKAGE_NAME?.trim() || 'health.growlife.app';
    const rawFingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
      .split(',')
      .map((fp) => fp.trim().toUpperCase())
      .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');

    if (rawFingerprints.length === 0) {
      res.setHeader('X-AssetLinks-Status', 'unconfigured');
      res.json([]);
      return;
    }

    res.setHeader('X-AssetLinks-Status', 'configured');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: rawFingerprints,
        },
      },
    ]);
  });

  const server = http.createServer(app);
  const { wss, wsClients, broadcastEvent } = setupWebSocketHub(server);

  registerAuthAndPrivacyRoutes(app, broadcastEvent);
  registerStaffAndPaymentsRoutes(app, broadcastEvent);
  const settlementRolloverTimer = registerVisitsAndSettlementRoutes(
    app,
    broadcastEvent,
    enableSchedulers,
  );
  registerConsentRoutes(app, broadcastEvent);
  registerSocialAndVideoRoutes(app, broadcastEvent);
  const medReminderTimer = registerVaultCareAndPushRoutes(
    app,
    broadcastEvent,
    wsClients,
    enableSchedulers,
  );
  registerAdminRoutes(app, broadcastEvent);
  registerEnvironmentRoutes(app);
  registerSponsorshipRoutes(app, broadcastEvent);
  registerGrowthRoutes(app, broadcastEvent);

  // Vite dev middleware or static dist serving
  if (attachFrontend) {
    const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist'));
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const hmrDisabled = process.env.DISABLE_HMR === 'true';
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          hmr: hmrDisabled ? false : { server, path: '/vite-hmr' },
          ws: hmrDisabled ? false : { server, path: '/vite-hmr' },
        },
        appType: 'spa',
      });
      if (hmrDisabled) {
        app.get('/@vite/client', async (req, res, next) => {
          try {
            const transformed = await vite.transformRequest(req.originalUrl);
            if (!transformed) {
              next();
              return;
            }
            const startMarker = 'const transport = normalizeModuleRunnerTransport(';
            const endMarker = 'let willUnload = false;';
            const startIdx = transformed.code.indexOf(startMarker);
            const endIdx = transformed.code.indexOf(endMarker, startIdx);
            const patched =
              startIdx !== -1 && endIdx !== -1
                ? `${transformed.code.slice(0, startIdx)}const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });\n${transformed.code.slice(endIdx)}`
                : transformed.code;
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Cache-Control', 'no-cache');
            res.send(patched);
          } catch (err) {
            next(err);
          }
        });
      }
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const close = async (): Promise<void> => {
    if (settlementRolloverTimer) {
      clearInterval(settlementRolloverTimer);
    }
    if (medReminderTimer) {
      clearInterval(medReminderTimer);
    }
    for (const client of wsClients) {
      client.ws.terminate();
    }
    wsClients.clear();
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  };

  return { app, server, wss, close };
}

async function startServer(): Promise<void> {
  const { server } = await createGrowLifeAppServer({
    enableSchedulers: true,
    attachFrontend: true,
  });
  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Grow-Life server running at http://0.0.0.0:${PORT}`);
  });
}

const isDirectEntry =
  process.env.GROW_LIFE_NO_AUTOSTART !== 'true' &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start Grow-Life server:', err);
    process.exit(1);
  });
}
