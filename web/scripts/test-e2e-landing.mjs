import assert from 'node:assert/strict';
import { startBrowser } from './browser-harness.mjs';

const harness = await startBrowser('landing');
const { browser, baseUrl, outputDir } = harness;

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl + '/app', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Chord name', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Global piano keyboard', { exact: true }).count(), 1, 'LANDING-015: /app renders the app');
  assert.equal(new URL(page.url()).pathname, '/app', 'LANDING-015: /app remains an available route');
  await page.goto(baseUrl + '/landing', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Make music your habit' }).waitFor();
  assert.equal(await page.title(), 'Breezy Piano | Find your way around the piano', 'LANDING-011: marketing title uses Breezy Piano');
  assert.match(await page.locator('body').innerText(), /Breezy Piano/, 'LANDING-011: marketing branding uses Breezy Piano');
  assert.equal(await page.getByText(/BreezyPiano/i).count(), 0, 'LANDING-011: former product name is absent');
  assert.equal(await page.getByRole('img', { name: 'Breezy Piano chord explorer' }).count(), 1, 'LANDING-001: app imagery is visible');
  assert.equal(new URL(page.url()).pathname, '/landing', 'LANDING-015: /landing remains an available route');
  assert.equal(await page.getByText('Pianista', { exact: true }).count(), 1, 'LANDING-002: Pianista plan is visible');
  assert.equal(await page.getByText('Coming soon', { exact: true }).count(), 1, 'LANDING-002: Virtuoso plan is marked coming soon');
  assert.equal(await page.getByRole('heading', { name: 'Gratis' }).count(), 1, 'LANDING-007: Gratis tier is visible');
  assert.equal(await page.getByRole('heading', { name: 'Pianista' }).count(), 1, 'LANDING-007: Pianista tier is visible');
  assert.equal(await page.getByRole('heading', { name: 'Virtuoso' }).count(), 1, 'LANDING-007: Virtuoso tier is visible');
  assert.match(await page.locator('body').innerText(), /Start free, bring your own AI, or let Breezy Piano keep your progress moving across devices\./, 'LANDING-014: pricing explains the progression');
  for (const copy of [
    'Your progress stays locally on your device',
    'Full AI features, including voice and realtime',
    'Your API key stays local to your browser',
    '100 managed text-AI sessions each month',
    'Unused sessions expire monthly',
    'Managed voice and realtime AI are not included',
    'Payment and checkout are not available yet',
  ]) assert.equal(await page.getByText(copy, { exact: true }).count(), 1, `LANDING-008/009/010: ${copy}`);
  assert.equal(await page.getByRole('link', { name: 'Try now', exact: true }).getAttribute('href'), 'https://app.breezypiano.com', 'LANDING-003: Try now links to the app');
  assert.equal(await page.getByRole('link', { name: 'See plans', exact: true }).getAttribute('href'), '#plans', 'LANDING-012: See plans targets the plans section');
  assert.equal(await page.getByRole('link', { name: /Start playing|Become a Pianista/ }).count(), 2, 'LANDING-013: available plans expose app links');
  for (const link of await page.getByRole('link', { name: /Start playing|Become a Pianista/ }).all()) {
    assert.equal(await link.getAttribute('href'), 'https://app.breezypiano.com', 'LANDING-013: plan action links to the app');
  }
  await page.screenshot({ path: outputDir + '/landing-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'LANDING-004: mobile landing page does not overflow');
  await page.screenshot({ path: outputDir + '/landing-mobile.png', fullPage: true });
  console.log('PASS: LANDING-001/002/003/004/007/008/009/010/011/012/013/014/015');
} finally {
  await harness.close();
}
