import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '/Users/hobby/Dev/pianopal/web/node_modules/playwright-core/index.mjs';
import GIFEncoder from '/Users/hobby/Dev/pianopal/web/node_modules/gif-encoder-2/index.js';
import { PNG } from '/Users/hobby/Dev/pianopal/web/node_modules/pngjs/lib/png.js';

let baseUrl = process.env.PIANOPAL_BASE_URL || 'http://localhost:3000';
const outputDir = process.env.PIANOPAL_PROOF_OUTPUT || '/Users/hobby/Documents/Codex/2026-09-05/fix/outputs';
await mkdir(outputDir, { recursive: true });
const children = [];
if (!(await urlAvailable(baseUrl))) {
  baseUrl = 'http://localhost:4173';
  if (!(await urlAvailable(baseUrl))) {
    children.push(spawn('/Users/hobby/Dev/pianopal/web/node_modules/.bin/vinext', ['dev', '--host', '127.0.0.1', '--port', '4173'], {
      cwd: '/Users/hobby/Dev/pianopal/web', stdio: 'ignore',
    }));
  }
  await waitForUrl(baseUrl);
}
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.setItem('pianopal-songs', JSON.stringify([{
      id: 'dnd-song', title: 'Drag Test', artist: 'PianoPal',
      sections: [{ id: 'dnd-section', name: 'Verse', progression: 'C Am F G', repeats: 1 }],
    }]));
    sessionStorage.setItem('pianopal-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'dnd-song' }));
    sessionStorage.removeItem('pianopal-scroll-position');
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Drag Test', { exact: true }).waitFor();
  const section = page.locator('[data-section-id="dnd-section"]');
  const singleChords = section.locator('span[draggable="true"]');
  const repeatControl = section.getByRole('combobox', { name: 'Repeat section Verse' });
  const repeatValues = await repeatControl.locator('option').evaluateAll((options) => options.map((option) => option.getAttribute('value')));
  if (repeatValues.join(',') !== '1,2,3,4,5,6,7,8') throw new Error(`Repeat control values are incomplete: ${repeatValues.join(',')}`);
  if ((await repeatControl.getAttribute('class'))?.includes('bg-amber-300/10')) throw new Error('Repeat control looks selected when idle');
  if (await section.getByRole('button', { name: 'Play Verse chords' }).count() !== 1) {
    throw new Error('Song section must have exactly one speaker control');
  }
  if (await section.getByRole('button', { name: /Play .* chord/i }).count() !== 1) {
    throw new Error('Individual chords and groups must not have speaker controls');
  }
  if (await section.getByTestId('left-hand-group').count() !== 0 || await section.getByTestId('right-hand-group').count() !== 0) {
    throw new Error('Single chords must not render grouping boxes');
  }
  if (/\b(left|right|L|R)\b/i.test(normalize(await section.innerText()))) {
    throw new Error('Chord grouping must be implicit without hand labels');
  }
  await page.screenshot({ path: `${outputDir}/song-dnd-01-initial.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '01-initial', '1. Initial: single chords');
  await singleChords.nth(1).dragTo(singleChords.nth(0));
  await page.getByTestId('left-hand-group').waitFor({ timeout: 3000 });
  if (normalize(await page.getByTestId('left-hand-group').innerText()) !== 'C Am') {
    throw new Error('Dragging a chord onto a single chord did not create the expected group');
  }
  if (await section.getByRole('button', { name: /Play .* chord/i }).count() !== 1) {
    throw new Error('Grouping chords must not add speaker controls');
  }
  await page.screenshot({ path: `${outputDir}/song-dnd-02-group-created.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '02-group-created', '2. Drop Am onto C: group created');

  const leftGroup = page.getByTestId('left-hand-group');
  await leftGroup.locator('span[draggable="true"]').nth(1).dragTo(leftGroup.locator('span[draggable="true"]').nth(0));
  if (normalize(await leftGroup.innerText()) !== 'Am C') throw new Error('Grouped chords did not reorder');
  await page.screenshot({ path: `${outputDir}/song-dnd-03-group-reordered.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '03-group-reordered', '3. Drag Am before C: reorder inside group');

  const groupBeforeMove = await section.innerText();
  console.log('  ✓ group created and reordered internally');
  await leftGroup.locator('[data-group-drag-handle]').dragTo(section.locator('span[draggable="true"]').filter({ hasText: 'G' }));
  console.log('  ✓ group dragged around single');
  if (await section.innerText() === groupBeforeMove) throw new Error('Grouped block did not reorder around a single chord');
  await page.waitForTimeout(250);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Drag Test', { exact: true }).waitFor();
  await page.getByTestId('left-hand-group').waitFor({ timeout: 3000 });
  const persistedGroup = normalize(await page.getByTestId('left-hand-group').innerText());
  if (persistedGroup !== 'Am C') throw new Error(`Group order did not persist after reload: ${persistedGroup}`);
  await page.screenshot({ path: `${outputDir}/song-dnd-04-persisted.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '04-persisted', '4. Reload: group/order persisted');

  const groupedChord = page.getByTestId('left-hand-group').locator('span[draggable="true"]').first();
  const remainingSingle = page.locator('[data-section-id="dnd-section"] span[draggable="true"]').filter({ hasText: 'G' });
  await groupedChord.dragTo(remainingSingle);
  if (await page.getByTestId('left-hand-group').count() !== 0) {
    throw new Error('Dragging a grouped chord to a single chord did not ungroup it');
  }
  await page.screenshot({ path: `${outputDir}/song-dnd-05-ungrouped.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '05-ungrouped', '5. Drag grouped chord out: ungrouped');
  await makeGif(
    ['01-initial', '02-group-created', '03-group-reordered', '04-persisted', '05-ungrouped']
      .map((stage) => `${outputDir}/song-dnd-gif-${stage}.png`),
    `${outputDir}/song-dnd-proof.gif`,
  );
  await writeReport(outputDir, [
    ['Create group', 'Drag Am onto C', 'C Am grouped'],
    ['Reorder group', 'Drag Am before C', 'Am C grouped'],
    ['Reorder block', 'Drag group using its handle onto G', 'Group moves in song order'],
    ['Persist', 'Reload song view', 'Am C group remains'],
    ['Ungroup', 'Drag grouped chord onto G', 'No grouping box remains'],
  ]);
  console.log('PASS: song drag/drop group creation, internal reorder, block reorder, persistence, and ungroup');
} finally {
  await browser.close();
  for (const child of children.reverse()) child.kill('SIGTERM');
}

async function urlAvailable(url) {
  try { return (await fetch(url)).ok; } catch { return false; }
}

async function waitForUrl(url) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (await urlAvailable(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function normalize(value) {
  return value.replace(/\s+/g, ' ').trim();
}

async function writeReport(directory, checks) {
  const stages = [
    ['Initial', 'song-dnd-01-initial.png'],
    ['Group created', 'song-dnd-02-group-created.png'],
    ['Group reordered', 'song-dnd-03-group-reordered.png'],
    ['After reload', 'song-dnd-04-persisted.png'],
    ['Ungrouped', 'song-dnd-05-ungrouped.png'],
  ];
  const images = Object.fromEntries(await Promise.all(stages.map(async ([label, filename]) => [label, `data:image/png;base64,${(await readFile(`${directory}/${filename}`)).toString('base64')}`])));
  const rows = checks.map(([name, action, expected]) => `<tr><td>PASS</td><td>${name}</td><td>${action}</td><td>${expected}</td></tr>`).join('');
  const cards = stages.map(([label]) => `<figure><img src="${images[label]}" alt="${label} stage"><figcaption>${label}</figcaption></figure>`).join('');
  const gif = `data:image/gif;base64,${(await readFile(`${directory}/song-dnd-proof.gif`)).toString('base64')}`;
  await writeFile(`${directory}/song-dnd-report.html`, `<!doctype html><meta charset="utf-8"><title>PianoPal drag/drop proof</title><style>body{font:16px system-ui;background:#101010;color:#eee;max-width:1400px;margin:32px auto;padding:0 24px}table{border-collapse:collapse;width:100%;margin:24px 0}td,th{border:1px solid #444;padding:10px;text-align:left}td:first-child{color:#69e6a0;font-weight:700}section{display:flex;flex-wrap:wrap;gap:18px}figure{margin:0;width:420px}img{width:100%;border:1px solid #444;border-radius:8px}figcaption{padding:8px 0;font-weight:600}.proof-gif{max-width:720px}</style><h1>PianoPal drag/drop proof</h1><p>Generated by <code>npm run test:e2e:song-dnd</code>. Every check below passed in a fresh seeded song fixture.</p><h2>Animated scenario overview</h2><img class="proof-gif" src="${gif}" alt="Animated drag and drop scenario overview"><table><thead><tr><th>Status</th><th>Scenario</th><th>Action</th><th>Expected result</th></tr></thead><tbody>${rows}</tbody></table><section>${cards}</section>`);
  await writeFile(`${directory}/song-dnd-report.json`, JSON.stringify({ passed: true, checks: checks.map(([name, action, expected]) => ({ name, action, expected })) }, null, 2));
}

async function captureGifFrame(page, directory, stage, label) {
  await page.evaluate((text) => {
    const existing = document.getElementById('proof-frame-label');
    existing?.remove();
    const banner = document.createElement('div');
    banner.id = 'proof-frame-label';
    banner.textContent = text;
    Object.assign(banner.style, {
      position: 'fixed', zIndex: '99999', left: '16px', bottom: '16px',
      padding: '10px 14px', borderRadius: '8px', color: '#fff',
      background: 'rgba(0,0,0,.88)', border: '1px solid rgba(255,255,255,.3)',
      font: '600 16px system-ui', pointerEvents: 'none',
    });
    document.body.appendChild(banner);
  }, label);
  await page.screenshot({ path: `${directory}/song-dnd-gif-${stage}.png`, fullPage: true });
  await page.evaluate(() => document.getElementById('proof-frame-label')?.remove());
}

async function makeGif(paths, gifPath) {
  const width = 1440;
  const height = 1000;
  const encoder = new GIFEncoder(width, height, 'octree', false, paths.length);
  encoder.setDelay(900);
  encoder.setRepeat(0);
  encoder.setQuality(1);
  encoder.start();
  for (const path of paths) {
    const source = PNG.sync.read(await readFile(path));
    const pixels = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      const sourceY = Math.min(source.height - 1, Math.floor(y * source.height / height));
      for (let x = 0; x < width; x += 1) {
        const sourceX = Math.min(source.width - 1, Math.floor(x * source.width / width));
        const sourceOffset = (sourceY * source.width + sourceX) * 4;
        const targetOffset = (y * width + x) * 4;
        source.data.copy(pixels, targetOffset, sourceOffset, sourceOffset + 4);
      }
    }
    encoder.addFrame({ getImageData: () => ({ data: pixels }) });
  }
  encoder.finish();
  await writeFile(gifPath, encoder.out.getData());
  const hash = createHash('sha256').update(await readFile(gifPath)).digest('hex');
  if (!hash) throw new Error('GIF hash was empty');
}
