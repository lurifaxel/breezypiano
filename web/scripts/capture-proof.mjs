import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(scriptRoot, '..');
const repoRoot = resolve(webRoot, '..');
const outputArgument = process.argv.indexOf('--output');
const outputRoot = resolve(
  outputArgument >= 0
    ? process.argv[outputArgument + 1]
    : resolve(repoRoot, 'artifacts/visual-proof'),
);
let baseUrl = 'http://localhost:4173';
const visionUrl = 'http://127.0.0.1:8765';
const fixturePath = resolve(webRoot, 'public/demo-keyboard.jpg');
const expectedFixtureHash =
  '8ca4d50929295fa46a5c96aeebf7637ed1532f1fc4b49acc91f6464a9250b15b';
const chromePath = findChrome();
const python = process.env.PIANOPAL_PYTHON || 'python3';
const children = [];
let browser;

await mkdir(outputRoot, { recursive: true });
const fixtureHash = await hashFile(fixturePath);
assertEqual(fixtureHash, expectedFixtureHash, 'fixture SHA-256');

try {
  children.push(
    spawn(python, ['-m', 'services.vision_api'], {
      cwd: repoRoot,
      env: { ...process.env, PIANOPAL_FAKE_NOTES: '60,64,67' },
      stdio: 'ignore',
    }),
  );
  if (await urlAvailable(baseUrl)) {
    // Reuse an already-running local preview instead of starting a second one.
  } else if (await urlAvailable('http://localhost:3000')) {
    baseUrl = 'http://localhost:3000';
  } else {
    children.push(
      spawn(
        resolve(webRoot, 'node_modules/.bin/vinext'),
        ['dev', '--host', '127.0.0.1', '--port', '4173'],
        {
          cwd: webRoot,
          env: { ...process.env, NEXT_PUBLIC_ENABLE_LIVE_CAMERA: '1' },
          stdio: 'ignore',
        },
      ),
    );
  }
  await waitForUrl(`${visionUrl}/health`);
  await waitForUrl(baseUrl);

  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const browserErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  page.on('pageerror', (error) => browserErrors.push(error.message));

  const stagePaths = [];
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  stagePaths.push(await capture(page, 'stage-waiting.png'));

  let requestFrames = [];
  let responsePayload = null;
  page.on('request', (request) => {
    if (!request.url().endsWith('/infer')) return;
    requestFrames = request.postDataJSON()?.frames ?? [];
  });
  page.on('response', async (response) => {
    if (response.url().endsWith('/infer'))
      responsePayload = await response.json();
  });

  await page.goto(`${baseUrl}/?demo=1&chord=Fadd9`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByText('Collecting 25 frames', { exact: true }).waitFor();
  stagePaths.push(await capture(page, 'stage-collecting.png'));
  await page.getByText('Analyzing one second', { exact: true }).waitFor();
  stagePaths.push(await capture(page, 'stage-analyzing.png'));
  await page.getByText('Live result', { exact: true }).waitFor();
  stagePaths.push(await capture(page, 'stage-result.png'));
  await page.getByText('Music theory', { exact: true }).waitFor();
  const desktopInversion = page.getByRole('button', {
    name: '1st inversion',
    exact: true,
  });
  assertEqual(
    await desktopInversion.innerText(),
    '1st',
    'desktop inversion label',
  );
  await desktopInversion.click();
  await page.getByText(/is in the bass, making this the 1st inversion/).waitFor();
  await page.keyboard.press('i');
  await page.getByText(/is in the bass, making this the 2nd inversion/).waitFor();
  const keyboardNoteLabels = page.locator('[aria-label="Piano keyboard"] small');
  if ((await keyboardNoteLabels.count()) === 0)
    throw new Error('Keyboard note names should be visible by default');
  await page.keyboard.press('k');
  assertEqual(await keyboardNoteLabels.count(), 0, 'keyboard note names hidden');
  await page.keyboard.press('k');
  if ((await keyboardNoteLabels.count()) === 0)
    throw new Error('Keyboard note names shortcut did not restore labels');

  const observedChord = await page.getByTestId('detected-chord').innerText();
  const observedNotes = [];
  for (const note of ['C', 'E', 'G']) {
    if (await page.getByTestId(`detected-note-${note}`).isVisible())
      observedNotes.push(note);
  }
  const typedChord = await page.getByLabel('Chord name').inputValue();
  const confidenceVisible = await page
    .getByText('100% model confidence')
    .isVisible();
  const highlightedKeys = await page
    .locator('[aria-label="Piano keyboard"] [data-active="true"]')
    .count();
  assertEqual(
    await page.getByText('Local-first prototype', { exact: true }).count(),
    0,
    'prototype badge removed',
  );
  const chordInput = page.getByLabel('Chord name');
  await chordInput.fill('Cma');
  assertEqual(
    await page.getByTestId('chord-autocomplete').textContent(),
    'Cmaj7',
    'chord autocomplete',
  );
  await chordInput.press('Tab');
  assertEqual(await chordInput.inputValue(), 'Cmaj7', 'tab autocomplete');
  assertEqual(requestFrames.length, 25, 'browser request frame count');
  assertEqual(new Set(requestFrames).size, 1, 'unique browser request frames');
  assertEqual(
    hashBytes(Buffer.from(requestFrames[0], 'base64')),
    fixtureHash,
    'requested fixture SHA-256',
  );
  assertEqual(responsePayload?.metadata?.predictor, 'fake', 'response backend');
  assertEqual(observedChord, 'C', 'observed chord');
  assertEqual(observedNotes.join(','), 'C,E,G', 'observed note names');
  assertEqual(typedChord, 'Fadd9', 'typed chord');
  assertEqual(confidenceVisible, true, 'confidence label visibility');
  if (highlightedKeys < 3)
    throw new Error('Typed chord keys were not highlighted');

  const reverseKeyboard = page.getByLabel('Piano keyboard');
  await page.keyboard.press('Escape');
  assertEqual(
    await page.getByLabel('Chord name').inputValue(),
    'Cmaj7',
    'escape blurs chord input',
  );
  await page.keyboard.press('Escape');
  assertEqual(await page.getByLabel('Chord name').inputValue(), '', 'escape clear');
  for (const midi of [60, 61, 62, 63, 64, 65, 66, 67])
    await reverseKeyboard.locator(`[data-midi="${midi}"]`).evaluate((element) =>
      element.click(),
    );
  await page.getByText('Chord not recognized', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  for (const midi of [60, 64, 67]) {
    await reverseKeyboard.locator(`[data-midi="${midi}"]`).evaluate((element) =>
      element.click(),
    );
    await page.waitForTimeout(100);
  }
  const reverseChord = await page.getByLabel('Chord name').inputValue();
  const reverseSelectedKeys = await reverseKeyboard
    .locator('[aria-pressed="true"]')
    .count();
  assertEqual(reverseChord, 'C', 'reverse chord');
  assertEqual(reverseSelectedKeys, 3, 'reverse selected key count');
  if (browserErrors.length)
    throw new Error(`Browser errors: ${browserErrors.join('; ')}`);

  const reversePath = resolve(outputRoot, 'reverse-chord-lookup.png');
  await page.screenshot({ path: reversePath });
  const desktopPath = resolve(outputRoot, 'typed-and-detected-chords.png');
  await page.screenshot({ path: desktopPath });

  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto(`${baseUrl}/?demo=1&chord=Fadd9`, {
    waitUntil: 'domcontentloaded',
  });
  await mobilePage.getByText('Live result', { exact: true }).waitFor();
  const mobileOverflow = await mobilePage.evaluate(
    () => document.body.scrollWidth - window.innerWidth,
  );
  if (mobileOverflow > 0)
    throw new Error(`Mobile view overflows by ${mobileOverflow} pixels`);
  const mobileInversion = mobilePage.getByRole('button', {
    name: '1st inversion',
    exact: true,
  });
  const mobileInversions = mobilePage.locator(
    'button[aria-label="Root position"], button[aria-label$="inversion"]',
  );
  assertEqual(await mobileInversions.count(), 4, 'mobile inversion count');
  assertEqual(
    JSON.stringify(await mobileInversions.allInnerTexts()),
    JSON.stringify(['Root', '1st', '2nd', '3rd']),
    'mobile inversion labels',
  );
  await mobileInversion.scrollIntoViewIfNeeded();
  const mobileBoxes = await mobileInversions.evaluateAll((elements) =>
    elements.map((element) => {
      const { left, right, top, width } = element.getBoundingClientRect();
      return { left, right, top, width };
    }),
  );
  const mobileTop = mobileBoxes[0].top;
  if (
    mobileBoxes.some(
      ({ top, width }) => Math.abs(top - mobileTop) > 1 || width <= 0,
    )
  )
    throw new Error('Mobile inversion options must fit on one row');
  const mobileViewportWidth = await mobilePage.evaluate(() => window.innerWidth);
  if (Math.max(...mobileBoxes.map(({ right }) => right)) > mobileViewportWidth)
    throw new Error('Mobile inversion options exceed the viewport');
  const mobilePath = resolve(outputRoot, 'mobile-camera-view.png');
  await mobilePage.screenshot({ path: mobilePath });
  await mobileContext.close();

  const gifPath = resolve(outputRoot, 'detection-demo.gif');
  makeGif(stagePaths, gifPath);
  const stageHashes = await Promise.all(stagePaths.map(hashFile));
  if (new Set(stageHashes).size !== stagePaths.length) {
    throw new Error('Replay stages are not visually distinct');
  }

  const gifStats = await stat(gifPath);
  if (gifStats.size > 5 * 1024 * 1024)
    throw new Error('Proof GIF exceeds 5 MiB');
  const commit = git(['rev-parse', 'HEAD']);
  const sourceDirty = Boolean(
    git(['status', '--porcelain', '--untracked-files=no']),
  );
  const files = {};
  for (const path of [
    desktopPath,
    reversePath,
    mobilePath,
    gifPath,
    ...stagePaths,
  ]) {
    const name = path.split('/').at(-1);
    files[name] = {
      bytes: (await stat(path)).size,
      sha256: await hashFile(path),
    };
  }
  const manifest = {
    proof_type: 'deterministic integration replay',
    limitation: 'This proof does not measure real camera recognition accuracy.',
    generated_at: new Date().toISOString(),
    source: { commit, dirty: sourceDirty },
    fixture: {
      file: 'web/public/demo-keyboard.jpg',
      frame_count: requestFrames.length,
      sha256: fixtureHash,
    },
    expected: {
      backend: 'fake',
      chord: 'C',
      midi_notes: [60, 64, 67],
      note_names: ['C', 'E', 'G'],
      typed_chord: 'Fadd9',
      reverse_chord: 'C',
      reverse_midi_notes: [60, 64, 67],
    },
    observed: {
      backend: responsePayload.metadata.predictor,
      chord: observedChord,
      confidence: responsePayload.confidence,
      highlighted_keys: highlightedKeys,
      midi_notes: responsePayload.notes,
      note_names: observedNotes,
      typed_chord: typedChord,
      reverse_chord: reverseChord,
      reverse_selected_keys: reverseSelectedKeys,
    },
    viewports: {
      desktop: { height: 1000, width: 1440 },
      mobile: { height: 844, width: 390 },
    },
    checks: {
      browser_console_clean: browserErrors.length === 0,
      gif_distinct_frames: stageHashes.length,
      mobile_overflow_pixels: mobileOverflow,
      passed: true,
    },
    files,
  };
  await writeFile(
    resolve(outputRoot, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  await writeFile(resolve(outputRoot, 'report.html'), reportHtml(manifest));
  console.log(`PASS: visual proof written to ${outputRoot}`);
} finally {
  await browser?.close();
  for (const child of children.reverse()) child.kill('SIGTERM');
}

async function capture(page, name) {
  const path = resolve(outputRoot, name);
  await page.screenshot({ path });
  return path;
}

function makeGif(paths, gifPath) {
  const result = spawnSync(
    'magick',
    [
      '-delay',
      '80',
      paths[0],
      '-delay',
      '80',
      paths[1],
      '-delay',
      '100',
      paths[2],
      '-delay',
      '180',
      paths[3],
      '-loop',
      '0',
      '-resize',
      '720x500!',
      '-layers',
      'Optimize',
      gifPath,
    ],
    { encoding: 'utf8' },
  );
  if (result.status !== 0)
    throw new Error(result.stderr || 'GIF creation failed');
}

function findChrome() {
  const candidates = [
    process.env.PIANOPAL_CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const path = candidates.find(existsSync);
  if (!path) throw new Error('Chrome or Chromium is required for visual proof');
  return path;
}

async function waitForUrl(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await new Promise((resolveWait) => setTimeout(resolveWait, 250));
  }
  throw new Error(`Local service did not start: ${url}`);
}

async function urlAvailable(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function hashFile(path) {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}

function hashBytes(value) {
  return createHash('sha256').update(value).digest('hex');
}

function git(arguments_) {
  const result = spawnSync('git', arguments_, {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (result.status !== 0)
    throw new Error(result.stderr || 'Git inspection failed');
  return result.stdout.trim();
}

function assertEqual(actual, expected, label) {
  if (actual !== expected)
    throw new Error(`${label}: expected ${expected}, received ${actual}`);
}

function reportHtml(manifest) {
  const sourceNote = manifest.source.dirty
    ? 'The replay includes current local changes.'
    : 'The replay matches the recorded commit.';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pianopal visual proof</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, system-ui, sans-serif; }
    body { margin: 0; background: #090805; color: #f4efe4; }
    main { width: min(1100px, calc(100% - 32px)); margin: 0 auto; padding: 48px 0 72px; }
    h1 { margin: 0 0 8px; font-size: clamp(2rem, 6vw, 4.8rem); letter-spacing: -0.05em; }
    h2 { margin-top: 48px; }
    p { color: #b8b0a2; line-height: 1.6; }
    code, .metric { color: #f6c453; }
    .notice { border: 1px solid #3f392d; border-radius: 16px; padding: 18px; background: #15120d; }
    .grid { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
    .card { border: 1px solid #2e2a22; border-radius: 18px; padding: 18px; background: #11100c; }
    img { display: block; width: 100%; border-radius: 12px; border: 1px solid #393229; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 10px 18px; }
    dt { color: #8f887b; } dd { margin: 0; }
  </style>
</head>
<body>
<main>
  <p class="metric">Pianopal evidence harness</p>
  <h1>Camera chord studio visual proof</h1>
  <div class="notice">
    <strong>Deterministic integration replay</strong>
    <p>This proves the browser, 25-frame request, service response, chord display, and keyboard guidance work together.</p>
    <p>It does not prove real camera recognition accuracy. ${sourceNote}</p>
  </div>
  <h2>Observed result</h2>
  <dl>
    <dt>Detected chord</dt><dd>C</dd>
    <dt>Detected notes</dt><dd>C, E, G</dd>
    <dt>Typed guidance</dt><dd>Fadd9</dd>
    <dt>Reverse lookup</dt><dd>C from C4, E4, G4</dd>
    <dt>Confidence</dt><dd>100%</dd>
    <dt>Frame batch</dt><dd>25 JPEG frames</dd>
  </dl>
  <h2>Replay</h2>
  <img src="detection-demo.gif" alt="Pianopal replay moving from waiting to a detected C major chord">
  <h2>Responsive evidence</h2>
  <div class="grid">
    <div class="card"><h3>Reverse lookup</h3><img src="reverse-chord-lookup.png" alt="Interactive piano identifying C major"></div>
    <div class="card"><h3>Desktop</h3><img src="typed-and-detected-chords.png" alt="Desktop Pianopal result"></div>
    <div class="card"><h3>Mobile</h3><img src="mobile-camera-view.png" alt="Mobile Pianopal result"></div>
  </div>
  <h2>Traceability</h2>
  <p>Commit <code>${manifest.source.commit}</code></p>
  <p>Fixture SHA-256 <code>${manifest.fixture.sha256}</code></p>
  <p>Generated ${manifest.generated_at}</p>
</main>
</body>
</html>\n`;
}
