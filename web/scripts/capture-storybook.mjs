import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { availablePort, managedService, webRoot } from './browser-harness.mjs';

const argument = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

const storyIds = (argument('--stories') ?? '')
  .split(',')
  .map((storyId) => storyId.trim())
  .filter(Boolean);

if (!storyIds.length) {
  console.error(
    'Usage: npm run screenshot:storybook -- --stories story-id[,story-id]',
  );
  process.exitCode = 1;
} else {
  const requestedOutput = argument('--output-dir');
  const artifactRoot = resolve(webRoot, 'artifacts');
  await mkdir(artifactRoot, { recursive: true });
  const outputDir = requestedOutput
    ? resolve(requestedOutput)
    : await mkdtemp(resolve(artifactRoot, 'storybook-'));
  await mkdir(outputDir, { recursive: true });

  const port = await availablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const service = await managedService(
    resolve(webRoot, 'node_modules/.bin/storybook'),
    ['dev', '--ci', '--port', String(port), '--no-open'],
    {
      cwd: webRoot,
      env: { NODE_ENV: 'production' },
      url: `${baseUrl}/index.json`,
      logPath: resolve(outputDir, 'storybook.log'),
    },
  );
  const browser = await chromium.launch({ headless: true });
  const files = [];

  try {
    const indexResponse = await fetch(`${baseUrl}/index.json`);
    const index = await indexResponse.json();
    const missing = storyIds.filter((storyId) => !index.entries?.[storyId]);
    if (missing.length)
      throw new Error(`Unknown Storybook story ID(s): ${missing.join(', ')}`);

    for (const storyId of storyIds) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 1000 },
      });
      const storyErrors = [];
      page.on('pageerror', (error) => {
        storyErrors.push(error.message);
        console.error(`Story page error (${storyId}): ${error.message}`);
      });
      page.on('console', (message) => {
        if (message.type() === 'error') {
          storyErrors.push(message.text());
          console.error(`Story console error (${storyId}): ${message.text()}`);
        }
      });
      const storyUrl = `${baseUrl}/iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`;
      const slug = storyId.replace(/[^a-zA-Z0-9_-]+/g, '-');
      const desktopPath = resolve(outputDir, `${slug}-desktop.png`);
      const mobilePath = resolve(outputDir, `${slug}-mobile.png`);
      const hasPlayFunction = index.entries[storyId].tags?.includes('play-fn');

      const waitForStory = async () => {
        await page.locator('#storybook-root').waitFor();
        if (hasPlayFunction) {
          const phase = await page.waitForFunction((targetStoryId) => {
            const render = window.__STORYBOOK_PREVIEW__?.storyRenders.find(({ id }) => id === targetStoryId);
            return render && ['finished', 'errored'].includes(render.phase) ? render.phase : null;
          }, storyId, { timeout: 30000 }).catch(async (error) => {
            const state = await page.evaluate(() => ({
              preview: Boolean(window.__STORYBOOK_PREVIEW__),
              renders: window.__STORYBOOK_PREVIEW__?.storyRenders.map(({ id, phase }) => ({ id, phase })),
              storyText: document.querySelector('#storybook-root')?.textContent?.slice(0, 500),
            }));
            throw new Error(`${error.message}; preview=${JSON.stringify(state)}`);
          });
          if (await phase.jsonValue() === 'errored') throw new Error(`Story play function failed: ${storyId}`);
        }
        if (storyErrors.length) throw new Error(`Storybook browser errors in ${storyId}: ${storyErrors.join('\n')}`);
      };

      await page.goto(storyUrl, { waitUntil: 'domcontentloaded' });
      await waitForStory();
      await page.screenshot({ path: desktopPath, fullPage: true });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitForStory();
      await page.screenshot({ path: mobilePath, fullPage: true });
      await page.close();

      files.push({ storyId, desktop: desktopPath, mobile: mobilePath });
    }

    const reportPath = resolve(outputDir, 'report.json');
    await writeFile(
      reportPath,
      JSON.stringify({ storyIds, files }, null, 2) + '\n',
    );
    console.log(`PASS: Storybook screenshots written to ${outputDir}`);
    console.log(`Report: ${reportPath}`);
  } finally {
    await browser.close();
    await service.stop();
  }
}
