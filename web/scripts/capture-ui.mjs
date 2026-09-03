import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(scriptRoot, '..');
const repoRoot = resolve(webRoot, '..');
const outputArgument = process.argv.indexOf('--output');
const urlArgument = process.argv.indexOf('--url');
const outputPath = resolve(
  outputArgument >= 0
    ? process.argv[outputArgument + 1]
    : resolve(repoRoot, 'artifacts/ui-screenshot.png'),
);
const mobileOutputPath = outputPath.replace(/(\.[^.]+)$/, '-mobile$1');
const pageUrl =
  urlArgument >= 0
    ? process.argv[urlArgument + 1]
    : 'http://localhost:3000/?chord=Fadd9';
const baseUrl = new URL(pageUrl).origin;
const children = [];
let browser;

await mkdir(dirname(outputPath), { recursive: true });

try {
  if (!(await urlAvailable(baseUrl))) {
    children.push(
      spawn(resolve(webRoot, 'node_modules/.bin/vinext'), [
        'dev',
        '--host',
        '127.0.0.1',
        '--port',
        '3000',
      ], {
        cwd: webRoot,
        env: { ...process.env, NEXT_PUBLIC_ENABLE_LIVE_CAMERA: '0' },
        stdio: 'ignore',
      }),
    );
  }
  await waitForUrl(baseUrl);

  browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Chord name').waitFor();
  await page.screenshot({ path: outputPath, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByLabel('Chord name').waitFor();
  const mobileOverflow = await page.evaluate(
    () => document.body.scrollWidth - window.innerWidth,
  );
  if (mobileOverflow > 0)
    throw new Error(`Mobile view overflows by ${mobileOverflow} pixels`);
  await page.screenshot({ path: mobileOutputPath, fullPage: true });
  console.log(`PASS: UI screenshots written to ${outputPath} and ${mobileOutputPath}`);
} finally {
  await browser?.close();
  for (const child of children.reverse()) child.kill('SIGTERM');
}

async function urlAvailable(url) {
  try {
    const response = await fetch(url);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (await urlAvailable(url)) return;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function findChrome() {
  const candidates = [
    process.env.PIANOPAL_CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);
  const path = candidates.find((candidate) => existsSync(candidate));
  if (!path) throw new Error('No supported Chromium browser executable found');
  return path;
}
