import assert from 'node:assert/strict';
import { startBrowser, closeAiCoach } from './browser-harness.mjs';

const harness = await startBrowser('account');
const { browser, baseUrl } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(baseUrl);
  await page.getByLabel('Chord name').waitFor();
  await page.waitForTimeout(100);
  await closeAiCoach(page);
  await page.evaluate(() => sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'settings' })));
  await page.reload();
  const card = page.getByTestId('settings-card');
  await page.getByText('Account sync', { exact: true }).waitFor();
  assert.equal(await page.getByText('Supabase is not configured. The app is using browser-local persistence.', { exact: true }).count(), 1, 'ACCOUNT-001: anonymous browser persistence remains available');
  await card.getByLabel('OpenAI API key', { exact: true }).fill('sk-local-only');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-settings')).openAiKey), 'sk-local-only', 'ACCOUNT-004: API key remains local');
  console.log('PASS: ACCOUNT-001/004 and account settings fallback');
} finally {
  await harness.close();
}
