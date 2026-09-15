import assert from 'node:assert/strict';
import { startBrowser } from './browser-harness.mjs';

const harness = await startBrowser('landing');
const { browser, baseUrl, outputDir } = harness;

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl + '/landing', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Make music your habit' }).waitFor();
  assert.equal(await page.title(), 'Breezy Piano | Find your way around the piano', 'LANDING-011: marketing title uses Breezy Piano');
  assert.match(await page.locator('body').innerText(), /Breezy Piano/, 'LANDING-011: marketing branding uses Breezy Piano');
  assert.equal(await page.getByText(/BreezyPiano/i).count(), 0, 'LANDING-011: former product name is absent');
  assert.equal(await page.getByRole('img', { name: 'Breezy Piano chord explorer' }).count(), 1, 'LANDING-001: app imagery is visible');
  assert.equal(await page.getByText('Free account', { exact: true }).count(), 1, 'LANDING-002: free account plan is visible');
  assert.equal(await page.getByText('Coming soon', { exact: true }).count(), 1, 'LANDING-002: paid plan is marked coming soon');
  assert.equal(await page.getByRole('heading', { name: 'Anonymous' }).count(), 1, 'LANDING-007: anonymous tier is visible');
  assert.equal(await page.getByRole('heading', { name: 'Free account' }).count(), 1, 'LANDING-007: free account tier is visible');
  assert.equal(await page.getByRole('heading', { name: 'Paid account' }).count(), 1, 'LANDING-007: paid account tier is visible');
  for (const copy of [
    'Browser-local persistence',
    'Full AI features, including voice and realtime',
    'Your API key stays local to your browser',
    '100 managed text-AI credits every month',
    'Managed voice and realtime AI are not included',
    'Payment and checkout are not available yet',
  ]) assert.equal(await page.getByText(copy, { exact: true }).count(), 1, `LANDING-008/009/010: ${copy}`);
  assert.equal(await page.getByRole('link', { name: 'Try now', exact: true }).getAttribute('href'), 'https://app.breezypiano.com', 'LANDING-003: Try now links to the app');
  assert.equal(await page.getByRole('link', { name: 'See plans', exact: true }).getAttribute('href'), '#plans', 'LANDING-012: See plans targets the plans section');
  assert.equal(await page.getByRole('link', { name: 'Start exploring', exact: true }).count(), 2, 'LANDING-013: available plans expose app links');
  for (const link of await page.getByRole('link', { name: 'Start exploring', exact: true }).all()) {
    assert.equal(await link.getAttribute('href'), 'https://app.breezypiano.com', 'LANDING-013: plan action links to the app');
  }
  await page.screenshot({ path: outputDir + '/landing-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'LANDING-004: mobile landing page does not overflow');
  await page.screenshot({ path: outputDir + '/landing-mobile.png', fullPage: true });
  console.log('PASS: LANDING-001/002/003/004');
} finally {
  await harness.close();
}
