import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const webRoot = new URL('..', import.meta.url).pathname;
const baseUrl = 'http://localhost:3000';
const children = [];
let browser;

try {
  if (!(await urlAvailable(baseUrl))) {
    children.push(
      spawn(
        `${webRoot}/node_modules/.bin/vinext`,
        ['dev', '--host', '127.0.0.1', '--port', '3000'],
        {
          cwd: webRoot,
          env: { ...process.env, NEXT_PUBLIC_ENABLE_LIVE_CAMERA: '0' },
          stdio: 'ignore',
        },
      ),
    );
  }
  await waitForUrl(baseUrl);
  browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');

  const sidebar = page.getByTestId('sidebar');
  const toggle = page.getByTestId('sidebar-toggle');
  await sidebar.waitFor();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true')
    throw new Error('Sidebar starts expanded');
  if ((await toggle.getAttribute('aria-label')) !== 'Collapse menu')
    throw new Error('Expanded toggle has the wrong label');
  if (!(await sidebar.getByText('Chord explorer', { exact: true }).isVisible()))
    throw new Error('Expanded menu shows its labels');
  const expandedContentWidth = await page.locator('[data-testid="studio-content"]').evaluate((element) => element.getBoundingClientRect().width);

  await toggle.click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('[data-testid="sidebar-toggle"]')
        ?.getAttribute('aria-expanded') === 'false',
  );
  if ((await toggle.getAttribute('aria-expanded')) !== 'false')
    throw new Error('Sidebar did not collapse');
  if ((await toggle.getAttribute('aria-label')) !== 'Expand menu')
    throw new Error('Collapsed toggle has the wrong label');
  const collapsedContentWidth = await page.locator('[data-testid="studio-content"]').evaluate((element) => element.getBoundingClientRect().width);
  if (collapsedContentWidth <= expandedContentWidth) throw new Error('Collapsed menu did not release content width');
  const collapsedLabelBounds = await sidebar
    .getByText('Chord explorer', { exact: true })
    .boundingBox();
  if (collapsedLabelBounds && collapsedLabelBounds.width > 2)
    throw new Error('Collapsed menu still shows labels');
  if ((await sidebar.getAttribute('data-collapsed')) !== 'true')
    throw new Error('Collapsed state is not exposed');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await sidebar.waitFor();
  const preHydrationSidebarWidth = await sidebar.evaluate((element) => element.getBoundingClientRect().width);
  if (preHydrationSidebarWidth < 79) throw new Error('Collapsed state flashes at expanded width');
  await page.waitForFunction(
    () =>
      document
        .querySelector('[data-testid="sidebar"]')
        ?.getAttribute('data-collapsed') === 'true',
  );
  if ((await sidebar.getAttribute('data-collapsed')) !== 'true')
    throw new Error('Collapsed state did not persist');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  const mobileOpen = page.getByRole('button', { name: 'Open menu' });
  await mobileOpen.click();
  await page.waitForFunction(
    () =>
      !document
        .querySelector('[data-testid="sidebar"]')
        ?.className.includes('-translate-x-full'),
  );
  if ((await page.getByRole('button', { name: 'Close menu' }).count()) < 1)
    throw new Error('Mobile menu did not open');
  console.log(
    'PASS: desktop menu collapses, expands, persists, and remains usable on mobile',
  );
} finally {
  await browser?.close();
  for (const child of children.reverse()) child.kill('SIGTERM');
}

async function urlAvailable(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (await urlAvailable(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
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
