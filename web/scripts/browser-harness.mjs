import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

export const webRoot = fileURLToPath(new URL('../', import.meta.url));
export const repoRoot = resolve(webRoot, '..');
const proofCapture = process.env.BREEZYPIANO_E2E_PROOF === '1' || process.env.BREEZYPIANO_CAPTURE_UI === '1';

export const createHarnessDevServerEnv = (env = {}) => {
  const stateDirectory = env.BREEZYPIANO_STATE_DIR;
  return {
    ...env,
    VINEXT_NO_DEV_LOCK: '1',
    ...(stateDirectory ? {
      WRANGLER_LOG_PATH: env.WRANGLER_LOG_PATH ?? resolve(stateDirectory, 'wrangler-logs'),
      MINIFLARE_REGISTRY_PATH: env.MINIFLARE_REGISTRY_PATH ?? resolve(stateDirectory, 'miniflare-registry'),
    } : {}),
  };
};

const activeCleanups = new Set();
let signalHandlersInstalled = false;
let shutdownInProgress = false;
let onSigint;
let onSigterm;

async function shutdown(signal) {
  if (shutdownInProgress) return;
  shutdownInProgress = true;
  try {
    await Promise.allSettled([...activeCleanups].map((cleanup) => cleanup()));
  } finally {
    process.exit(128 + (signal === "SIGINT" ? 2 : 15));
  }
}

function registerCleanup(cleanup) {
  if (!signalHandlersInstalled) {
    onSigint = () => shutdown("SIGINT");
    onSigterm = () => shutdown("SIGTERM");
    process.on("SIGINT", onSigint);
    process.on("SIGTERM", onSigterm);
    signalHandlersInstalled = true;
  }
  activeCleanups.add(cleanup);
}

function unregisterCleanup(cleanup) {
  activeCleanups.delete(cleanup);
  if (!activeCleanups.size && signalHandlersInstalled) {
    process.removeListener("SIGINT", onSigint);
    process.removeListener("SIGTERM", onSigterm);
    onSigint = undefined;
    onSigterm = undefined;
    signalHandlersInstalled = false;
  }
}

export async function availablePort() {
  const server = createServer();
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', accept);
  });
  const port = server.address().port;
  await new Promise((accept, reject) => server.close((error) => error ? reject(error) : accept()));
  return port;
}

export async function managedService(command, args, { cwd = webRoot, env = {}, url, logPath, expectedHeader, onStart }) {
  const log = createWriteStream(logPath);
  const child = spawn(command, args, {
    cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  let spawnError;
  child.on('error', (error) => { spawnError = error; });
  const exited = new Promise((accept) => child.once('close', accept));
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      const processGroupId = child.pid;
      const kill = (signal) => {
        try {
          if (process.platform === 'win32') child.kill(signal);
          else process.kill(-processGroupId, signal);
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
        try {
          child.kill(signal);
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      };
      kill('SIGTERM');
      await Promise.race([exited, delay(3000)]);
      if (child.exitCode === null && child.signalCode === null) kill('SIGKILL');
      await exited;
    }
    await new Promise((accept) => log.end(accept));
  };
  onStart?.({ stop, pid: child.pid });
  try {
    const deadline = Date.now() + 60_000;
    let observation = 'no response';
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error('Service exited before readiness; see ' + logPath);
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
        observation = 'HTTP ' + response.status + ', identity=' + response.headers.get('x-breezypiano-run');
        if (response.ok && (!expectedHeader || response.headers.get('x-breezypiano-run') === expectedHeader)) {
          // The owned process must still be alive; a port collision must not
          // silently select another checkout's server.
          await delay(100);
          if (child.exitCode !== null || child.signalCode !== null)
            throw new Error('Service exited during readiness');
          return { stop, pid: child.pid };
        }
      } catch (error) {
        observation = error.message;
        if (child.exitCode !== null || child.signalCode !== null) throw error;
      }
      await delay(100);
    }
    throw new Error('Service readiness timed out (' + observation + '); see ' + logPath);
  } catch (error) {
    await stop();
    throw error;
  }
}

export async function startHarnessServer(logPath, { stateDirectory = process.env.BREEZYPIANO_STATE_DIR } = {}) {
  const port = await availablePort();
  const baseUrl = 'http://127.0.0.1:' + port;
  const runId = randomUUID();
  const service = await managedService(resolve(webRoot, 'node_modules/.bin/vinext'), [
    'dev', '--hostname', '127.0.0.1', '--port', String(port),
  ], {
    env: createHarnessDevServerEnv({
      BREEZYPIANO_HARNESS_ID: runId,
      NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: process.env.NEXT_PUBLIC_ENABLE_CLASSIC_NOTES ?? '1',
      NEXT_PUBLIC_ENABLE_FALLING_NOTES: process.env.NEXT_PUBLIC_ENABLE_FALLING_NOTES ?? '1',
      ...(stateDirectory ? { BREEZYPIANO_STATE_DIR: stateDirectory } : {}),
    }),
    url: baseUrl + '/__breezypiano_harness', expectedHeader: runId, logPath,
  });
  return { baseUrl, runId, stop: service.stop };
}

export async function startBrowser(scenario, { camera = false } = {}) {
  const root = process.env.BREEZYPIANO_RUN_DIR || resolve(webRoot, 'artifacts');
  await mkdir(root, { recursive: true });
  const outputDir = await mkdtemp(resolve(root, scenario + '-'));
  const sharedBaseUrl = process.env.BREEZYPIANO_SHARED_SERVER_URL;
  const baseUrl = sharedBaseUrl || 'http://127.0.0.1:' + await availablePort();
  const services = [];
  let browser;
  const browserErrors = [];
  let closePromise;
  const close = () => closePromise ??= (async () => {
    try {
      const pages = browser?.contexts().flatMap((context) => context.pages()) ?? [];
      if (proofCapture) {
        for (const [index, page] of pages.entries()) {
          try {
            await page.screenshot({ path: resolve(outputDir, 'last-page-' + index + '.png'), fullPage: true, timeout: 5000 });
          } catch (error) {
            await writeFile(resolve(outputDir, 'last-page-' + index + '.txt'), error.message);
          }
        }
      }
      await browser?.close();
    }
    finally {
      for (const service of services.reverse()) await service.stop();
    }
    if (browserErrors.length) throw new Error('Browser errors:\n' + browserErrors.join('\n'));
  })();
  const cleanup = async () => {
    try {
      await close();
    } finally {
      unregisterCleanup(cleanup);
    }
  };
  registerCleanup(cleanup);
  try {
    const runId = process.env.BREEZYPIANO_HARNESS_ID || randomUUID();
    const env = {
      NEXT_PUBLIC_ENABLE_LIVE_CAMERA: camera ? '1' : '0',
      NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: process.env.NEXT_PUBLIC_ENABLE_CLASSIC_NOTES ?? '1',
      NEXT_PUBLIC_ENABLE_FALLING_NOTES: process.env.NEXT_PUBLIC_ENABLE_FALLING_NOTES ?? '1',
      BREEZYPIANO_HARNESS_ID: runId,
    };
    let visionUrl;
    if (camera) {
      const visionPort = await availablePort();
      visionUrl = 'http://127.0.0.1:' + visionPort;
      env.NEXT_PUBLIC_VISION_API_URL = visionUrl;
      await managedService(process.env.BREEZYPIANO_PYTHON || 'python3', [
        '-c',
        'import sys; from services.vision_api.predictors import build_predictor; from services.vision_api.server import serve; serve(build_predictor(), port=int(sys.argv[1]))',
        String(visionPort),
      ], { cwd: repoRoot, env: { BREEZYPIANO_FAKE_NOTES: '60,64,67' }, url: visionUrl + '/health', logPath: resolve(outputDir, 'vision.log'), onStart: (service) => services.push(service) });
    }
    if (!sharedBaseUrl) {
      const port = new URL(baseUrl).port;
      await managedService(resolve(webRoot, 'node_modules/.bin/vinext'), [
        'dev', '--hostname', '127.0.0.1', '--port', port,
      ], { env: createHarnessDevServerEnv({
        ...env,
        ...(process.env.BREEZYPIANO_STATE_DIR ? { BREEZYPIANO_STATE_DIR: process.env.BREEZYPIANO_STATE_DIR } : {}),
      }), url: baseUrl + '/__breezypiano_harness', expectedHeader: runId, logPath: resolve(outputDir, 'server.log'), onStart: (service) => services.push(service) });
    }
    browser = await chromium.launch({
      headless: true,
      ...(process.env.BREEZYPIANO_CHROME_PATH ? { executablePath: process.env.BREEZYPIANO_CHROME_PATH } : {}),
    });
    const newPage = browser.newPage.bind(browser);
    browser.newPage = async (...args) => {
      const page = await newPage(...args);
      if (!proofCapture) {
        const screenshot = page.screenshot.bind(page);
        page.screenshot = async (...screenshotArgs) => proofCapture && screenshot(...screenshotArgs);
      }
      return page;
    };
    const attach = (page) => {
      page.on('pageerror', (error) => browserErrors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') browserErrors.push(message.text());
      });
    };
    // browser.newPage also creates a context; wrap newContext so every page
    // has the same error policy, including mobile contexts.
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (...args) => {
      const context = await newContext(...args);
      context.on('page', attach);
      return context;
    };
    await writeFile(resolve(outputDir, 'server.json'), JSON.stringify({
      scenario, baseUrl, visionUrl, runId, cwd: webRoot, pids: services.map((s) => s.pid),
      browser: browser.version(), startedAt: new Date().toISOString(),
    }, null, 2));
    return { browser, baseUrl, outputDir, close: cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

export async function captureResponsive(page, directory, name) {
  const original = page.viewportSize();
  for (const { device, viewport } of [
    { device: 'desktop', viewport: { width: 1440, height: 1000 } },
    { device: 'mobile', viewport: { width: 390, height: 844 } },
  ]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.getAnimations().some((animation) =>
      animation.playState === 'running' && animation.effect?.getTiming().iterations !== Infinity));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 0) throw new Error(name + ' ' + device + ' overflows by ' + overflow + 'px');
    if (proofCapture) await page.screenshot({ path: resolve(directory, name + '-' + device + '.png'), fullPage: true });
  }
  if (original) await page.setViewportSize(original);
}

export async function closeAiCoach(page) {
  const close = page.getByLabel('Collapse AI coach');
  if (await close.isVisible().catch(() => false)) return close.click();
  const mobileClose = page.getByLabel('Close AI coach');
  if (await mobileClose.isVisible().catch(() => false)) await mobileClose.click();
}
