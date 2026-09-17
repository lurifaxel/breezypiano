import assert from 'node:assert/strict';
import { startBrowser } from './browser-harness.mjs';

const harness = await startBrowser('app-route');
const { browser, baseUrl, outputDir } = harness;

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl + '/app', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Chord name', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Global piano keyboard', { exact: true }).count(), 1, 'LANDING-015: /app renders the app');
  await page.screenshot({ path: outputDir + '/app-route.png', fullPage: true });

  await page.goto(baseUrl + '/landing', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Make music your habit' }).waitFor();
  assert.equal(await page.getByRole('img', { name: 'Breezy Piano chord explorer' }).count(), 1, 'LANDING-015: /landing renders marketing');
  console.log('PASS: LANDING-015');
} finally {
  await harness.close();
}
