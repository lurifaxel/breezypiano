import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { availablePort, managedService, webRoot } from './browser-harness.mjs';

const durationMs = Number(process.argv.find((arg) => arg.startsWith('--duration-ms='))?.split('=')[1] ?? 6000);
const artifactRoot = resolve(webRoot, 'artifacts');
await mkdir(artifactRoot, { recursive: true });
const outputDir = await mkdtemp(resolve(artifactRoot, 'falling-smoothness-'));
const port = await availablePort();
const baseUrl = `http://127.0.0.1:${port}`;
let service;
let browser;

async function measure(page, storyId, scrollEnabled) {
  await page.goto(`${baseUrl}/iframe.html?id=${storyId}&viewMode=story`, { waitUntil: 'networkidle' });
  await page.locator('[data-testid="song-note-timeline"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  const before = await session.send('Performance.getMetrics');
  const result = await page.evaluate(async ({ durationMs: sampleDuration, scrollEnabled: doScroll }) => {
    const percentile = (values, fraction) => values.length ? values[Math.min(values.length - 1, Math.ceil(values.length * fraction) - 1)] : 0;
    const timeline = document.querySelector('[data-testid="song-note-timeline"]');
    if (!timeline) throw new Error('Falling notes timeline did not render');
    if (doScroll && timeline.scrollHeight <= timeline.clientHeight) throw new Error('Scroll benchmark has no scrollable content');
    const maxScroll = timeline.scrollHeight - timeline.clientHeight;
    const frameDeltas = [];
    const longTasks = [];
    const startedAt = performance.now();
    const collectLongTasks = (entries) => longTasks.push(...entries
      .filter(({ startTime }) => startTime >= startedAt && startTime < startedAt + sampleDuration)
      .map(({ startTime, duration }) => ({ startTime, duration })));
    const observer = PerformanceObserver.supportedEntryTypes.includes('longtask')
      ? new PerformanceObserver((list) => collectLongTasks(list.getEntries()))
      : null;
    observer?.observe({ type: 'longtask', buffered: false });
    let previousFrame;
    let previousScroll = timeline.scrollTop;
    let totalScrollDistance = 0;
    await new Promise((resolve) => {
      const sample = (timestamp) => {
        if (previousFrame !== undefined) frameDeltas.push(timestamp - previousFrame);
        previousFrame = timestamp;
        if (doScroll) {
          const elapsed = timestamp - startedAt;
          const phase = (elapsed % 2400) / 2400;
          const position = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
          const nextScroll = position * maxScroll;
          timeline.scrollTop = nextScroll;
          totalScrollDistance += Math.abs(nextScroll - previousScroll);
          previousScroll = nextScroll;
        }
        if (timestamp - startedAt < sampleDuration) requestAnimationFrame(sample);
        else resolve();
      };
      requestAnimationFrame(sample);
    });
    if (observer) {
      collectLongTasks(observer.takeRecords());
      observer.disconnect();
    }
    frameDeltas.sort((a, b) => a - b);
    const missedFrames = frameDeltas.filter((delta) => delta > 20).length;
    return {
      measuredMs: sampleDuration,
      frameCount: frameDeltas.length,
      frameIntervalMs: {
        median: Number(percentile(frameDeltas, 0.5).toFixed(2)),
        p95: Number(percentile(frameDeltas, 0.95).toFixed(2)),
        p99: Number(percentile(frameDeltas, 0.99).toFixed(2)),
        max: Number((frameDeltas.at(-1) ?? 0).toFixed(2)),
      },
      missedFramesOver20ms: missedFrames,
      missedFramePercent: Number((missedFrames / Math.max(1, frameDeltas.length) * 100).toFixed(2)),
      longTasksOver50ms: longTasks.length,
      longestTaskMs: Number(Math.max(0, ...longTasks.map((task) => task.duration)).toFixed(2)),
      scrollDistancePx: Math.round(totalScrollDistance),
      timeline: { noteCount: timeline.querySelectorAll('[aria-label^="Note "]').length, viewportHeight: timeline.clientHeight, contentHeight: timeline.scrollHeight },
    };
  }, { durationMs, scrollEnabled });
  const after = await session.send('Performance.getMetrics');
  await session.detach();
  const metricValues = (snapshot) => new Map(snapshot.metrics.map(({ name, value }) => [name, value]));
  const previous = metricValues(before);
  const current = metricValues(after);
  const delta = (name) => Number((((current.get(name) ?? 0) - (previous.get(name) ?? 0)) * (name.endsWith('Duration') ? 1000 : 1)).toFixed(2));
  return { ...result, browserWork: {
    layoutCount: delta('LayoutCount'), layoutMs: delta('LayoutDuration'),
    styleRecalculationCount: delta('RecalcStyleCount'), styleRecalculationMs: delta('RecalcStyleDuration'),
    scriptMs: delta('ScriptDuration'), taskMs: delta('TaskDuration'),
  } };
}

async function measureBrowserBaseline(page) {
  await page.goto('about:blank');
  return page.evaluate(async (sampleDuration) => {
    const deltas = [];
    let previous;
    const start = performance.now();
    await new Promise((resolve) => {
      const sample = (timestamp) => {
        if (previous !== undefined) deltas.push(timestamp - previous);
        previous = timestamp;
        if (timestamp - start < sampleDuration) requestAnimationFrame(sample);
        else resolve();
      };
      requestAnimationFrame(sample);
    });
    deltas.sort((a, b) => a - b);
    const p = (fraction) => deltas[Math.min(deltas.length - 1, Math.ceil(deltas.length * fraction) - 1)] ?? 0;
    return { measuredMs: sampleDuration, frameCount: deltas.length, medianFrameIntervalMs: Number(p(0.5).toFixed(2)), p95FrameIntervalMs: Number(p(0.95).toFixed(2)) };
  }, durationMs);
}

try {
  service = await managedService(resolve(webRoot, 'node_modules/.bin/storybook'), ['dev', '--ci', '--port', String(port), '--no-open'], {
    cwd: webRoot,
    url: `${baseUrl}/index.json`,
    logPath: resolve(outputDir, 'storybook.log'),
  });
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const browserBaseline = await measureBrowserBaseline(page);
  const scrollOnly = await measure(page, 'songs-fallingnotes--falling-smoothness-scroll-only', true);
  const scrollAndFall = await measure(page, 'songs-fallingnotes--falling-smoothness-scroll-and-fall', true);
  const playback = await measure(page, 'songs-fallingnotes--falling-smoothness-playback', false);
  const report = {
    browser: `Chromium ${browser.version()}`,
    viewport: '1440x1000',
    targetFrameIntervalMs: 16.67,
    browserBaseline,
    measurements: { scrollOnly, scrollAndCssFall: scrollAndFall, guidedPlaybackClock: playback },
  };
  const reportPath = resolve(outputDir, 'report.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ outputDir, reportPath, ...report }, null, 2));
} finally {
  await browser?.close();
  await service?.stop();
}
