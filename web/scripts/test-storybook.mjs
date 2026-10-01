import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { availablePort, managedService, webRoot } from './browser-harness.mjs';

const index = process.argv.indexOf('--stories');
const storyIds = (index < 0 ? '' : process.argv[index + 1] ?? '')
  .split(',')
  .map((storyId) => storyId.trim())
  .filter(Boolean);

if (!storyIds.length) {
  console.error('Usage: npm run test:storybook -- --stories story-id[,story-id]');
  process.exitCode = 1;
} else {
  const port = await availablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const service = await managedService(
    resolve(webRoot, 'node_modules/.bin/storybook'),
    ['dev', '--ci', '--port', String(port), '--no-open'],
    {
      cwd: webRoot,
      env: { NODE_ENV: 'production' },
      url: `${baseUrl}/index.json`,
      logPath: resolve(tmpdir(), `breezypiano-storybook-test-${process.pid}.log`),
    },
  );
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const response = await fetch(`${baseUrl}/index.json`);
    const indexJson = await response.json();
    const missing = storyIds.filter((storyId) => !indexJson.entries?.[storyId]);
    if (missing.length) throw new Error(`Unknown Storybook story ID(s): ${missing.join(', ')}`);
    const withoutPlay = storyIds.filter((storyId) => !indexJson.entries[storyId].tags?.includes('play-fn'));
    if (withoutPlay.length) throw new Error(`Stories without play assertions: ${withoutPlay.join(', ')}`);

    for (const storyId of storyIds) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const storyErrors = [];
      page.on('pageerror', (error) => storyErrors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') storyErrors.push(message.text());
      });
      await page.goto(`${baseUrl}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`, { waitUntil: 'domcontentloaded' });
      await page.locator('#storybook-root').waitFor();
      const phase = await page.waitForFunction((id) => {
        const render = window.__STORYBOOK_PREVIEW__?.storyRenders.find((story) => story.id === id);
        return render && ['finished', 'completed', 'errored'].includes(render.phase) ? render.phase : null;
      }, storyId, { timeout: 30000 });
      if (await phase.jsonValue() === 'errored') storyErrors.push('Story play function entered an errored phase.');
      await page.close();
      if (storyErrors.length) throw new Error(`Storybook browser errors in ${storyId}: ${storyErrors.join('\n')}`);
      console.log(`PASS: ${storyId}`);
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      await service.stop();
    }
  }
}
