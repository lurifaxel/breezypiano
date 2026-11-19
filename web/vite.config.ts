import { sites } from '@openai/sites-vite-plugin';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/postcss';
import tailwindVite from '@tailwindcss/vite';
import { nitro } from 'nitro/vite';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import vinext from 'vinext';
import { fixVinextBrowserProcessAccess } from './lib/vinext-browser-compat.ts';
import { appendDevLogEntries } from './lib/dev-log-archive.ts';
import { shouldWarnSentrySourceMapTokenMissing } from './lib/sentry-build-diagnostics.ts';
import { defineConfig, loadEnv, type Plugin, type PluginOption, type UserConfig } from 'vite';
import hostingConfig from './.openai/hosting.json' with { type: 'json' };

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  '00000000-0000-4000-8000-000000000000';

const { d1, r2 } = hostingConfig;

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === 'seatbelt';

const localBindingConfig = {
  main: 'vinext/server/fetch-handler',
  compatibility_flags: ['nodejs_compat'],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: 'site-creator-d1',
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: 'site-creator-r2',
        },
      ]
    : [],
};

const vinextBrowserGlobals: Plugin = {
  name: 'breezypiano-vinext-browser-globals',
  renderChunk(code, chunk) {
    return fixVinextBrowserProcessAccess(code, chunk.fileName);
  },
};

const harnessId = process.env.BREEZYPIANO_HARNESS_ID;
const stateDirectory = process.env.BREEZYPIANO_STATE_DIR;
const harnessIdentity: Plugin = {
  name: 'breezypiano-harness-identity',
  apply: 'serve',
  enforce: 'pre',
  configureServer(server) {
    server.middlewares.use('/__breezypiano_harness', (_request, response) => {
      response.setHeader('X-BreezyPiano-Run', harnessId!);
      response.end('BreezyPiano verification server');
    });
  },
};

const guideLogSink: Plugin = {
  name: 'breezypiano-guide-log-sink',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/api/debug-logs', async (request, response, next) => {
      if (request.method !== 'POST') return next();
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(Buffer.from(chunk));
        const body = JSON.parse(Buffer.concat(chunks).toString()) as { sessionId?: string; entries?: unknown[] };
        const session = body.sessionId?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
        const entries = Array.isArray(body.entries) ? body.entries : [];
        if (!session || !entries.length) {
          response.statusCode = 400;
          response.end(JSON.stringify({ ok: false }));
          return;
        }
        await appendDevLogEntries(entries);
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ ok: true }));
      } catch {
        response.statusCode = 500;
        response.end(JSON.stringify({ ok: false }));
      }
    });
  },
};

export default defineConfig(async ({ mode }): Promise<UserConfig> => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const clientSentryEnvironment = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT
    ?? process.env.VERCEL_ENV
    ?? fileEnv.NEXT_PUBLIC_SENTRY_ENVIRONMENT
    ?? fileEnv.VERCEL_ENV;
  const clientDefines = {
    'process.env.BREEZYPIANO_AUDIO_SUSTAIN_MODE': JSON.stringify(
      process.env.BREEZYPIANO_AUDIO_SUSTAIN_MODE ?? fileEnv.BREEZYPIANO_AUDIO_SUSTAIN_MODE ?? 'sample',
    ),
    ...(clientSentryEnvironment
      ? { 'process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT': JSON.stringify(clientSentryEnvironment) }
      : {}),
  };
  const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN ?? fileEnv.SENTRY_AUTH_TOKEN;
  const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN ?? fileEnv.NEXT_PUBLIC_SENTRY_DSN;
  const isVercelBuild =
    process.env.NITRO_PRESET === 'vercel' || process.env.VERCEL === '1' || fileEnv.NITRO_PRESET === 'vercel';
  if (shouldWarnSentrySourceMapTokenMissing({
    isVercelBuild,
    sentryConfigured: Boolean(sentryDsn),
    authTokenConfigured: Boolean(sentryAuthToken),
  })) {
    console.warn('[sentry] SENTRY_AUTH_TOKEN is missing; source maps will not be uploaded for this Vercel build.');
  }
  const sentryPlugins: PluginOption[] =
    isVercelBuild && sentryAuthToken
      ? (sentryVitePlugin({
          org: process.env.SENTRY_ORG ?? fileEnv.SENTRY_ORG ?? 'axel-norell',
          project: process.env.SENTRY_PROJECT ?? fileEnv.SENTRY_PROJECT ?? 'breezypiano',
          authToken: sentryAuthToken,
          sourcemaps: {
            assets: [
              './dist/**/*.js',
              './dist/**/*.map',
              './node_modules/.nitro/vite/services/rsc/**/*.js',
              './node_modules/.nitro/vite/services/rsc/**/*.js.map',
              './node_modules/.nitro/vite/services/ssr/**/*.js',
              './node_modules/.nitro/vite/services/ssr/**/*.js.map',
              './.vercel/output/functions/**/*.mjs',
              './.vercel/output/functions/**/*.mjs.map',
            ],
            filesToDeleteAfterUpload: ['./dist/**/*.map'],
          },
        }) as unknown as PluginOption[])
      : [];

  if (isVercelBuild) {
    return {
      build: { sourcemap: 'hidden' },
      environments: {
        rsc: { build: { sourcemap: true } },
        ssr: { build: { sourcemap: true } },
      },
      ...(Object.keys(clientDefines).length ? { define: clientDefines } : {}),
      plugins: [
        vinext(),
        vinextBrowserGlobals,
        tailwindVite(),
        nitro({
          sourcemap: true,
          experimental: { sourcemapMinify: false },
          vercel: { functions: { runtime: 'nodejs22.x' } },
        }),
        ...sentryPlugins,
      ],
    };
  }

  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= 'false';
  process.env.WRANGLER_LOG_PATH ??= process.env.BREEZYPIANO_STATE_DIR
    ? resolve(process.env.BREEZYPIANO_STATE_DIR, 'wrangler-logs')
    : '.wrangler/logs';
  process.env.MINIFLARE_REGISTRY_PATH ??= process.env.BREEZYPIANO_STATE_DIR
    ? resolve(process.env.BREEZYPIANO_STATE_DIR, 'miniflare-registry')
    : '.wrangler/registry';

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import('@cloudflare/vite-plugin');

  return {
    ...(Object.keys(clientDefines).length ? { define: clientDefines } : {}),
    // Vinext's RSC edge entry can be removed while another dev server sharing
    // node_modules/.vite refreshes its optimizer cache.
    optimizeDeps: { exclude: ['react-server-dom-webpack/server.edge'] },
    css: { postcss: { plugins: [tailwindcss()] } },
    server: {
      ...(isCodexSeatbeltSandbox ? { watch: { useFsEvents: false, usePolling: true } } : {}),
      ...(process.env.BREEZYPIANO_HARNESS_ID
        ? { strictPort: true, headers: { 'X-BreezyPiano-Run': process.env.BREEZYPIANO_HARNESS_ID } }
        : {}),
    },
    plugins: [
      guideLogSink,
      ...(harnessId ? [harnessIdentity] : []),
      vinext(),
      vinextBrowserGlobals,
      sites(),
      cloudflare({
        viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] },
        ...(stateDirectory ? { persistState: { path: resolve(stateDirectory, 'wrangler-state') } } : {}),
        ...(harnessId ? { inspectorPort: false } : {}),
        config: localBindingConfig,
      }),
    ],
  };
});
