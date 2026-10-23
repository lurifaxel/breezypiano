import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { availablePort, managedService, webRoot } from './browser-harness.mjs';

const cases = [
  {
    story: 'piano-pianokeyboard--hovered-key',
    keys: ['[data-midi="64"]', '[data-midi="61"]', '[data-midi="65"]'],
  },
  {
    story: 'ai-coach-inline-practice--inline-pianos-have-no-background',
    keys: [
      '[aria-label$="AI keyboard"] [data-midi="65"]',
      '[aria-label$="AI keyboard"] [data-midi="60"]',
      '[aria-label="AI sequence keyboard"] [data-midi="64"]',
      '[aria-label="AI sequence keyboard"] [data-midi="69"]',
    ],
  },
  {
    story: 'songs-chord-overview--hovered-overview-keys',
    keys: ['[data-midi="63"]', '[data-midi="62"]'],
  },
  {
    story: 'piano-pianokeyboard--primary-highlighted-keys',
    keys: ['[data-midi="61"]', '[data-midi="60"]'],
    primary: true,
  },
  {
    story: 'ai-coach-inline-practice--primary-highlighted-keys',
    keys: ['[data-midi="61"]', '[data-midi="60"]'],
    primary: true,
  },
  {
    story: 'songs-chord-overview--hovered-overview-keys',
    keys: ['[data-active="true"][data-midi="66"]', '[data-active="true"][data-midi="60"]'],
    primary: true,
  },
];

async function sampleKey(page, key) {
  const screenshot = await key.screenshot();
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return [...context.getImageData(Math.floor(image.width / 2), Math.floor(image.height * 0.75), 1, 1).data];
  }, screenshot.toString('base64'));
}

await mkdir(resolve(webRoot, 'artifacts'), { recursive: true });
const output = await mkdtemp(resolve(webRoot, 'artifacts/piano-hover-'));
console.log(`Screenshots and pixel samples: ${output}`);
const port = await availablePort();
const baseUrl = `http://127.0.0.1:${port}`;
const service = await managedService(
  resolve(webRoot, 'node_modules/.bin/storybook'),
  ['dev', '--ci', '--port', String(port), '--no-open'],
  { env: { NODE_ENV: 'production' }, url: `${baseUrl}/index.json`, logPath: resolve(output, 'storybook.log') },
);
let browser;
const results = [];
try {
  browser = await chromium.launch();
  for (const { story, keys, primary = false } of cases) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(`${baseUrl}/iframe.html?id=${story}&viewMode=story`);
    await page.waitForFunction((id) => {
      const render = window.__STORYBOOK_PREVIEW__?.storyRenders.find((item) => item.id === id);
      return render?.phase === 'finished';
    }, story);
    const samples = {};
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
        document.documentElement.classList.toggle('dark', value === 'dark');
      }, theme);
      samples[theme] = [];
      for (const selector of keys) {
        const key = page.locator(selector).first();
        await key.scrollIntoViewIfNeeded();
        const bounds = await key.boundingBox();
        await page.mouse.move(0, 0);
        const baseline = primary ? await sampleKey(page, key) : null;
        // Native pointer movement activates CSS :hover; Storybook userEvent does not.
        await key.hover({ position: { x: bounds.width / 2, y: bounds.height * 0.75 } });
        assert.equal(await key.evaluate((element) => element.matches(':hover')), true);
        const pixel = await sampleKey(page, key);
        if (primary) {
          assert.notDeepEqual(pixel, baseline, `GLOBAL-KEYBOARD-017: ${theme} primary keys visibly respond to hover (${story}, ${selector})`);
          const [red, green, blue] = pixel;
          assert.ok(theme === 'dark' ? red > green && green > blue : blue > red && blue > green,
            `GLOBAL-KEYBOARD-017: ${theme} hover preserves the primary highlight hue (${story}, ${selector})`);
        }
        samples[theme].push(pixel);
      }
      await page.locator('#storybook-root').screenshot({ path: resolve(output, `${story}${primary ? '-primary' : ''}-${theme}.png`) });
    }
    results.push({ story, keys, primary, samples });
    await writeFile(resolve(output, 'report.json'), JSON.stringify(results, null, 2));
    if (!primary) assert.deepEqual(samples.dark, samples.light, `GLOBAL-KEYBOARD-016: native hover pixels must match across themes (${story})`);
    console.log(`PASS: ${story} ${primary ? 'primary highlights respond to native hover' : 'native hover pixels match across themes'}`);
    await page.close();
  }
  const touchPage = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await touchPage.goto(`${baseUrl}/iframe.html?id=ai-coach-inline-practice--touch-playback-controls&viewMode=story`);
  await touchPage.locator('[data-testid="ai-sequence-visual"]').waitFor();
  assert.equal(await touchPage.evaluate(() => matchMedia('(hover: none)').matches), true);
  const chordPlay = touchPage.getByRole('button', { name: 'Play C chord', exact: true });
  const sequencePlay = touchPage.getByRole('button', { name: 'Replay Five-finger warm-up', exact: true });
  const sequenceRestart = touchPage.getByRole('button', { name: 'Restart Five-finger warm-up', exact: true });
  for (const button of [chordPlay, sequencePlay, sequenceRestart]) {
    const style = await button.evaluate((element) => ({ opacity: getComputedStyle(element).opacity, pointer: getComputedStyle(element).pointerEvents }));
    assert.deepEqual(style, { opacity: '1', pointer: 'auto' }, 'AI-CHAT-182: playback controls stay visible and tappable without hover');
  }
  await touchPage.locator('#storybook-root').screenshot({ path: resolve(output, 'touch-playback-controls.png') });
  await chordPlay.tap();
  await touchPage.locator('[data-testid="ai-chord-visual"] [data-active="true"]').first().waitFor();
  await sequencePlay.tap();
  await touchPage.getByRole('button', { name: 'Pause Five-finger warm-up', exact: true }).waitFor();
  await sequenceRestart.tap();
  await touchPage.getByRole('button', { name: 'Pause Five-finger warm-up', exact: true }).waitFor();
  console.log('PASS: AI piano playback controls respond to native touch');
  await touchPage.close();
} finally {
  await browser?.close();
  await service.stop();
}
