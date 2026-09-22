import { startBrowser, captureResponsive, closeAiCoach } from './browser-harness.mjs';

const harness = await startBrowser('sidebar');
const { browser, baseUrl, outputDir } = harness;

try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  await page.addInitScript(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify(Array.from({ length: 40 }, (_, index) => ({ id: `sidebar-song-${index}`, title: `Sidebar song ${index}`, artist: 'Test', sections: [] }))));
  });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);

  const sidebar = page.getByTestId('sidebar');
  const toggle = page.getByTestId('sidebar-toggle');
  await sidebar.waitFor();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true')
    throw new Error('Sidebar starts expanded');
  if ((await toggle.getAttribute('aria-label')) !== 'Collapse menu')
    throw new Error('Expanded toggle has the wrong label');
  if (!(await sidebar.getByText('Chord explorer', { exact: true }).isVisible()))
    throw new Error('Expanded menu shows its labels');
  const sidebarBounds = await sidebar.boundingBox();
  if (!sidebarBounds || sidebarBounds.height > 900)
    throw new Error('NAV-7: sidebar exceeds the viewport height');
  const settingsButton = sidebar.getByRole('button', { name: 'Settings' });
  if (!(await settingsButton.isVisible()))
    throw new Error('NAV-9: Settings is not reachable in the viewport');
  const settingsBounds = await settingsButton.boundingBox();
  if (!settingsBounds || settingsBounds.bottom > sidebarBounds.bottom)
    throw new Error('NAV-9: Settings extends below the sidebar viewport');
  const expandedContentWidth = await page.locator('[data-testid="chord-explorer-content"]').evaluate((element) => element.getBoundingClientRect().width);
  await page.waitForTimeout(100);
  await settingsButton.click();
  await page.getByTestId('settings-card').waitFor();
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).waitFor();
  const mainScrollRegion = page.getByTestId('main-scroll-region');
  const scrollRegion = await mainScrollRegion.evaluate((element) => {
    const styles = getComputedStyle(element);
    return { height: element.clientHeight, scrollHeight: element.scrollHeight, overflowY: styles.overflowY };
  });
  if (scrollRegion.overflowY !== 'auto' || scrollRegion.height >= scrollRegion.scrollHeight)
    throw new Error('NAV-10: only the middle content region should scroll');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const backToAppButton = sidebar.getByRole('button', { name: 'Back to app', exact: true });
  const scrolledBackBounds = await backToAppButton.boundingBox();
  if (!scrolledBackBounds || scrolledBackBounds.top < 0 || scrolledBackBounds.bottom > 900)
    throw new Error('NAV-10: settings navigation scrolls away with the main content');
  await backToAppButton.click();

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
  const collapsedContentWidth = await page.locator('[data-testid="chord-explorer-content"]').evaluate((element) => element.getBoundingClientRect().width);
  if (collapsedContentWidth <= expandedContentWidth) throw new Error('NAV-5: collapsed menu did not release content width');
  const collapsedLabelBounds = await sidebar
    .getByText('Chord explorer', { exact: true })
    .boundingBox();
  if (collapsedLabelBounds && collapsedLabelBounds.width > 2)
    throw new Error('Collapsed menu still shows labels');
  if ((await sidebar.getAttribute('data-collapsed')) !== 'true')
    throw new Error('Collapsed state is not exposed');

  await page.keyboard.press('Escape');
  await page.keyboard.down('a');
  if ((await page.locator('[data-midi="60"][data-active="true"]').count()) > 0)
    throw new Error('CHORD-EXPLORER-PIANO-1: unmodified A unexpectedly played a note');
  await page.keyboard.up('a');
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', altKey: true })));
  await page.locator('[data-midi="60"][data-active="true"]').first().waitFor();
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', code: 'KeyA', altKey: true })));
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', altKey: true, shiftKey: true })));
  await page.locator('[data-midi="61"][data-active="true"]').first().waitFor();
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', code: 'KeyA', altKey: true, shiftKey: true })));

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

  await captureResponsive(page, outputDir, 'sidebar');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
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
  await harness.close();
}
