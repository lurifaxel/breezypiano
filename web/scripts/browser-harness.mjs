import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

export const webRoot = fileURLToPath(new URL('../', import.meta.url));

export const createHarnessDevServerEnv = (env = {}) => {
  const stateDirectory = env.BREEZYPIANO_STATE_DIR;
  return {
    ...env,
    VINEXT_NO_DEV_LOCK: '1',
    ...(stateDirectory
      ? {
          WRANGLER_LOG_PATH:
            env.WRANGLER_LOG_PATH ?? resolve(stateDirectory, 'wrangler-logs'),
          MINIFLARE_REGISTRY_PATH:
            env.MINIFLARE_REGISTRY_PATH ??
            resolve(stateDirectory, 'miniflare-registry'),
        }
      : {}),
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
    process.exit(128 + (signal === 'SIGINT' ? 2 : 15));
  }
}

function registerCleanup(cleanup) {
  if (!signalHandlersInstalled) {
    onSigint = () => shutdown('SIGINT');
    onSigterm = () => shutdown('SIGTERM');
    process.on('SIGINT', onSigint);
    process.on('SIGTERM', onSigterm);
    signalHandlersInstalled = true;
  }
  activeCleanups.add(cleanup);
}

function unregisterCleanup(cleanup) {
  activeCleanups.delete(cleanup);
  if (!activeCleanups.size && signalHandlersInstalled) {
    process.removeListener('SIGINT', onSigint);
    process.removeListener('SIGTERM', onSigterm);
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
  await new Promise((accept, reject) =>
    server.close((error) => (error ? reject(error) : accept())),
  );
  return port;
}

export async function managedService(
  command,
  args,
  { cwd = webRoot, env = {}, url, logPath, expectedHeader },
) {
  const log = createWriteStream(logPath);
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  let spawnError;
  child.on('error', (error) => {
    spawnError = error;
  });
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
  try {
    const deadline = Date.now() + 60_000;
    let observation = 'no response';
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error('Service exited before readiness; see ' + logPath);
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(1000),
        });
        observation =
          'HTTP ' +
          response.status +
          ', identity=' +
          response.headers.get('x-breezypiano-run');
        if (
          response.ok &&
          (!expectedHeader ||
            response.headers.get('x-breezypiano-run') === expectedHeader)
        ) {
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
    throw new Error(
      'Service readiness timed out (' + observation + '); see ' + logPath,
    );
  } catch (error) {
    await stop();
    throw error;
  }
}

export async function startBrowser(scenario, { virtualMicrophonePath, outputDir: requestedOutputDir, expectedHttpErrors = [] } = {}) {
  const root = process.env.BREEZYPIANO_RUN_DIR || resolve(webRoot, 'artifacts');
  await mkdir(root, { recursive: true });
  const outputDir = requestedOutputDir ?? await mkdtemp(resolve(root, scenario + '-'));
  await mkdir(outputDir, { recursive: true });
  const sharedBaseUrl = process.env.BREEZYPIANO_SHARED_SERVER_URL;
  const baseUrl =
    sharedBaseUrl || 'http://127.0.0.1:' + (await availablePort());
  let browser;
  let server;
  const browserErrors = [];
  let closePromise;
  const close = () =>
    (closePromise ??= (async () => {
      try {
        await browser?.close();
      } finally {
        await server?.stop();
      }
      if (browserErrors.length)
        throw new Error('Browser errors:\n' + browserErrors.join('\n'));
    })());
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
      NEXT_PUBLIC_ENABLE_CLASSIC_NOTES:
        process.env.NEXT_PUBLIC_ENABLE_CLASSIC_NOTES ?? '1',
      NEXT_PUBLIC_ENABLE_FALLING_NOTES:
        process.env.NEXT_PUBLIC_ENABLE_FALLING_NOTES ?? '1',
      BREEZYPIANO_HARNESS_ID: runId,
    };
    if (!sharedBaseUrl) {
      const port = new URL(baseUrl).port;
      server = await managedService(
        resolve(webRoot, 'node_modules/.bin/vinext'),
        ['dev', '--hostname', '127.0.0.1', '--port', port],
        {
          env: createHarnessDevServerEnv({
            ...env,
            ...(process.env.BREEZYPIANO_STATE_DIR
              ? { BREEZYPIANO_STATE_DIR: process.env.BREEZYPIANO_STATE_DIR }
              : {}),
          }),
          url: baseUrl + '/__breezypiano_harness',
          expectedHeader: runId,
          logPath: resolve(outputDir, 'server.log'),
        },
      );
    }
    browser = await chromium.launch({
      headless: true,
      ...(process.env.BREEZYPIANO_CHROME_PATH
        ? { executablePath: process.env.BREEZYPIANO_CHROME_PATH }
        : {}),
      ...(virtualMicrophonePath
        ? {
            args: [
              '--use-fake-device-for-media-stream',
              '--use-fake-ui-for-media-stream',
              `--use-file-for-fake-audio-capture=${virtualMicrophonePath}`,
            ],
          }
        : {}),
    });
    const attach = (page) => {
      page.on('pageerror', (error) => browserErrors.push(error.message));
      page.on('console', (message) => {
        if (expectedHttpErrors.some(({ path, status }) => message.location().url === baseUrl + path
          && message.text().startsWith(`Failed to load resource: the server responded with a status of ${status} `))) return;
        if (message.type() === 'error') browserErrors.push(message.text());
      });
    };
    // browser.newPage also creates a context; wrap newContext so every page
    // has the same error policy, including mobile contexts.
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (...args) => {
      const context = await newContext(...args);
      if (virtualMicrophonePath)
        await context.grantPermissions(['microphone'], { origin: baseUrl });
      context.on('page', attach);
      return context;
    };
    await writeFile(
      resolve(outputDir, 'server.json'),
      JSON.stringify(
        {
          scenario,
          baseUrl,
          runId,
          cwd: webRoot,
          pid: server?.pid,
          browser: browser.version(),
          startedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
    return { browser, baseUrl, outputDir, close: cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
