import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { startBrowser } from './browser-harness.mjs';

const scenarioArgument = process.argv.indexOf('--scenario');
const scenario = scenarioArgument >= 0 ? process.argv[scenarioArgument + 1] : null;
if (scenario && scenario !== 'inversion') throw new Error('Unknown screenshot scenario: ' + scenario);
const harness = await startBrowser(scenario || 'explorer');
const { browser, baseUrl, outputDir } = harness;
try {
  const outputArgument = process.argv.indexOf('--output');
  const outputPath = outputArgument >= 0
    ? resolve(process.argv[outputArgument + 1]) : resolve(outputDir, 'explorer-desktop.png');
  const mobileOutputPath = outputPath.replace(/(\.[^.]+)$/, '-mobile$1');
  if (mobileOutputPath === outputPath) throw new Error('--output must have a file extension');
  await mkdir(dirname(outputPath), { recursive: true });
  const urlArgument = process.argv.indexOf('--url');
  // Accept a route/query for compatibility, but always test the owned server.
  const route = new URL(urlArgument >= 0 ? process.argv[urlArgument + 1] : '/?chord=Fadd9', baseUrl);
  const pageUrl = baseUrl + route.pathname + route.search;
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Chord name').waitFor();
  await waitForActiveKeyboard(page);
  if (scenario === 'inversion') await prepareInversionScenario(page);
  await page.screenshot({ path: outputPath, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  if (!scenario) {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByLabel('Chord name').waitFor();
    await waitForActiveKeyboard(page);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) throw new Error('Mobile view overflows by ' + overflow + 'px');
  await page.screenshot({ path: mobileOutputPath, fullPage: true });
  console.log('PASS: explorer screenshots written to ' + outputPath + ' and ' + mobileOutputPath);
} finally {
  await harness.close();
}

async function prepareInversionScenario(page) {
  const noteButton = (midi) => page.locator(`button[data-midi="${midi}"]`);
  const activeButton = (midi) => noteButton(midi).getAttribute('data-active').then((value) => value === 'true');

  await page.goto(`${new URL(page.url()).origin}/?chord=`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByLabel('Chord name').waitFor();

  await noteButton(52).click();
  await noteButton(60).click();
  await waitFor(() => activeButton(52), 'E3 active');
  await waitFor(() => activeButton(60), 'C4 active');
  await waitForText(page, 'C/E', 'likely first-inversion symbol');
  await waitForText(page, '1st', 'likely first-inversion control');
  await waitForText(page, 'Missing chord tone: G.', 'partial-chord explanation');

  await noteButton(64).click();
  await waitForText(page, 'C/E', 'complete first-inversion symbol');
  await noteButton(52).click();
  await noteButton(55).click();
  await waitForText(page, 'C/G', 'second-inversion symbol');
  await waitForText(page, '2nd', 'second-inversion control');

  await noteButton(55).click();
  await noteButton(52).click();
  await waitForText(page, 'C/E', 'restored first-inversion symbol');

  async function waitFor(read, label) {
    const deadline = Date.now() + 3_000;
    while (Date.now() < deadline) {
      if (await read()) return;
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 50));
    }
    throw new Error(`Scenario timeout: ${label}`);
  }

  async function waitForText(targetPage, text, label) {
    await waitFor(
      () => targetPage.getByText(text, { exact: false }).count(),
      label,
    );
  }
}

async function waitForActiveKeyboard(page) {
  await page.waitForFunction(() => {
    const keyboard = document.querySelector('[aria-label="Piano keyboard"]');
    const viewport = keyboard?.firstElementChild;
    const active = [...(keyboard?.querySelectorAll('[data-active="true"]') ?? [])];
    if (!(viewport instanceof HTMLElement) || active.length === 0)
      return false;
    const viewportBounds = viewport.getBoundingClientRect();
    return active.every((element) => {
      const activeBounds = element.getBoundingClientRect();
      return activeBounds.left >= viewportBounds.left && activeBounds.right <= viewportBounds.right;
    });
  });
}

