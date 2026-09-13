import assert from 'node:assert/strict';
import { startBrowser } from './browser-harness.mjs';

const harness = await startBrowser('landing');
const { browser, baseUrl, outputDir } = harness;

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl + '/landing', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Make music your habit' }).waitFor();
  assert.equal(await page.getByRole('img', { name: 'Pianopal chord explorer' }).count(), 1, 'LANDING-001: app imagery is visible');
  assert.equal(await page.getByText('Free forever', { exact: true }).count(), 1, 'LANDING-002: free plan is visible');
  assert.equal(await page.getByText('Coming soon', { exact: true }).count(), 1, 'LANDING-002: paid plan is marked coming soon');
  assert.equal(await page.getByRole('link', { name: 'Try now', exact: true }).getAttribute('href'), 'https://app.breezypiano.com', 'LANDING-003: Try now links to the app');
  await page.screenshot({ path: outputDir + '/landing-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'LANDING-004: mobile landing page does not overflow');
  await page.screenshot({ path: outputDir + '/landing-mobile.png', fullPage: true });
  console.log('PASS: LANDING-001/002/003/004');
} finally {
  await harness.close();
}
