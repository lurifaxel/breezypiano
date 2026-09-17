import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startBrowser } from './browser-harness.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dependencyRoot = resolve(projectRoot, 'node_modules');
const { default: GIFEncoder } = await import(`${dependencyRoot}/gif-encoder-2/index.js`);
const { PNG } = await import(`${dependencyRoot}/pngjs/lib/png.js`);

const harness = await startBrowser('song-guide');
const { browser, baseUrl } = harness;
const outputDir = process.env.BREEZYPIANO_GUIDE_OUTPUT || harness.outputDir;
await mkdir(outputDir, { recursive: true });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(() => {
    const input = { id: 'guide-test-input', name: 'Guide test piano', onmidimessage: null };
    window.__breezypianoGuideMidiInput = input;
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => ({ inputs: new Map([[input.id, input]]), onstatechange: null }),
    });
  });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'guide-song', title: 'Guide Test', artist: 'BreezyPiano',
      sections: [{
        id: 'guide-section', name: 'Verse', progression: 'C Em Am ×2', repeats: 2,
        chordVoicings: [[60, 64, 67], [64, 67, 71], [69, 72, 76]],
      }],
    }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'guide-song' }));
    sessionStorage.removeItem('breezypiano-scroll-position');
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Guide Test', { exact: true }).waitFor();

  const activeSongButton = page.locator('[data-sidebar-expanded] button').filter({ hasText: 'Guide Test' }).first();
  if ((await activeSongButton.getAttribute('aria-current')) !== 'page') {
    throw new Error('NAV-6: Active song is not marked as current in the left menu');
  }
  if (!(await activeSongButton.getAttribute('class'))?.includes('text-foreground')) {
    throw new Error('NAV-6: Active song is not visibly highlighted in the left menu');
  }

  const chordsView = page.getByLabel('Song visual mode').getByLabel('Show chords view');
  if (await chordsView.getAttribute('aria-pressed') !== 'true') throw new Error('SONG-VIEW-011: Chords view is not the default display mode');
  const modeToggle = page.locator('[data-slot="toggle-group"][aria-label="Song visual mode"]');
  if (await modeToggle.count() !== 1 || await modeToggle.getAttribute('data-spacing') !== '0') throw new Error('SONG-VIEW-013: Song display options are not rendered as one joined toggle group');
  const modeBounds = await modeToggle.boundingBox();
  const transposeBounds = await page.getByLabel('Song transpose', { exact: true }).boundingBox();
  const playbackBounds = await page.getByLabel('Song playback', { exact: true }).boundingBox();
  if (!modeBounds || !transposeBounds || !playbackBounds || Math.max(Math.abs(modeBounds.y - transposeBounds.y), Math.abs(modeBounds.y - playbackBounds.y)) > 2) throw new Error('SONG-VIEW-013: Song display toggle is not aligned with neighboring controls');
  const lyricsVisible = await page.getByTestId('lyrics-editor').count() > 0;
  const lyricsExpected = process.env.NEXT_PUBLIC_ENABLE_LYRICS === '1';
  if (lyricsVisible !== lyricsExpected) throw new Error(`SONG-LYRICS-FLAG-001: Lyrics visibility was ${lyricsVisible}, expected ${lyricsExpected}`);
  const bpm = page.getByLabel('Song BPM');
  if (await bpm.inputValue() !== '100') throw new Error('SONG-PLAY-001: Missing songs default to 100 BPM');
  await bpm.fill('128');
  await bpm.blur();
  const storedSong = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs'))[0]);
  if (storedSong.bpm !== 128) throw new Error('SONG-PLAY-003: BPM did not persist on the song');
  await page.getByLabel('Play song').click();
  if (await page.getByLabel('Stop song').count() !== 1) throw new Error('SONG-PLAY-004: Play did not enter its active state');
  const keyboard = page.getByLabel('Global piano keyboard');
  await keyboard.waitFor();
  if (await page.getByText('Guided practice · Guide Test', { exact: true }).count()) {
    throw new Error('SONG-GUIDE-001: Guided keyboard still renders its heading');
  }
  if (await page.getByText('0 / 6', { exact: true }).count()) {
    throw new Error('SONG-GUIDE-001: Guided keyboard still renders its status header');
  }
  const frames = [];

  const note = (midi) => keyboard.locator(`[data-midi="${midi}"]`);
  const className = (midi) => note(midi).getAttribute('class');
  const waitForClass = async (midi, classFragment) => {
    await page.waitForFunction(({ targetMidi, targetClass }) => {
      const root = document.querySelector('[aria-label="Global piano keyboard"]');
      const key = root?.querySelector(`[data-midi="${targetMidi}"]`);
      return key?.getAttribute('class')?.includes(targetClass);
    }, { targetMidi: midi, targetClass: classFragment });
  };
  const send = async (status, midi, velocity = 100) => {
    await page.evaluate(({ status: messageStatus, midi: messageMidi, velocity: messageVelocity }) => {
      window.__breezypianoGuideMidiInput.onmidimessage?.({ data: [messageStatus, messageMidi, messageVelocity] });
    }, { status, midi, velocity });
    await page.waitForTimeout(80);
  };
  const release = async (midi) => send(0x80, midi, 0);
  const pressChord = async (notes) => {
    for (const midi of notes) await send(0x90, midi);
  };
  const settleGuide = async () => {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };

  const verse = page.locator('[data-section-id="guide-section"]');
  if (!(await page.getByText('C', { exact: true }).count())) throw new Error('Guide did not start at the first chord');
  if (!(await note(60).getAttribute('class')).includes('border-yellow')) throw new Error('Current chord did not receive a yellow outline');
  if (!(await note(64).getAttribute('class')).includes('border-yellow')) throw new Error('Current chord third did not receive a yellow outline');
  if (!(await note(67).getAttribute('class')).includes('border-yellow')) throw new Error('Current chord fifth did not receive a yellow outline');
  if ((await className(71)).includes('border-yellow')) throw new Error('Mismatched saved voicing leaked into the current chord');
  if (!(await note(71).getAttribute('class')).includes('border-teal')) throw new Error('Following chord did not receive a teal outline');
  if (!(await verse.getByRole('button', { name: 'Em', exact: true }).getAttribute('class'))?.includes('border-teal')) throw new Error('SONG-PLAY-019: Following chord shard did not receive a distinct outline');
  frames.push(await captureFrame(page, 'song-guide-01-initial', '1. Initial target and upcoming chord'));

  await send(0x90, 62);
  if ((await className(62)).includes('bg-gradient-to-b from-amber')) throw new Error('An unrelated held key became bright yellow');
  if (!(await className(62)).includes('ring-stone-400')) throw new Error('An unrelated held key did not use neutral styling');
  if ((await className(69)).includes('ring-2 ring-inset ring-amber')) throw new Error('Upcoming outline became bright yellow from an unrelated key');
  frames.push(await captureFrame(page, 'song-guide-02-wrong-key', '2. Incorrect held key stays subtle'));
  await release(62);
  if (!(await className(60)).includes('border-yellow')) throw new Error('SONG-PLAY-009: Incorrect chord changed the current target');

  await pressChord([60, 64, 67]);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="guide-section"] button')].some((button) => button.textContent === 'Em' && button.getAttribute('class')?.includes('border-amber-200')));
  const currentEmClass = await verse.getByRole('button', { name: 'Em', exact: true }).getAttribute('class');
  if (!currentEmClass?.includes('border-amber-200') || currentEmClass.includes('bg-amber-300')) throw new Error('SONG-PLAY-020: New current guide shard should remain outline-only');
  const completedCClass = await verse.getByRole('button', { name: 'C', exact: true }).getAttribute('class');
  if (!completedCClass?.includes('bg-amber-300')) throw new Error('SONG-PLAY-021: Successfully matched chord did not use the golden fill');
  if ((await page.locator('[data-section-id] button').evaluateAll((buttons) => buttons.filter((button) => button.getAttribute('class')?.includes('bg-amber-300')).length)) !== 1) throw new Error('SONG-PLAY-021: Guided chord shards did not fill only the successfully matched current chord');
  await release(60);
  if ((await verse.getByRole('button', { name: 'C', exact: true }).getAttribute('class'))?.includes('bg-amber-300')) throw new Error('SONG-PLAY-022: Partially released matched chord kept its golden fill');
  for (const midi of [64, 67]) await release(midi);
  if ((await verse.getByRole('button', { name: 'C', exact: true }).getAttribute('class'))?.includes('bg-amber-300')) throw new Error('SONG-PLAY-022: Released matched chord kept its golden fill');
  frames.push(await captureFrame(page, 'song-guide-03-first-advance', '3. Current target advances'));
  await pressChord([64, 67, 71]);
  await waitForClass(69, 'border-yellow');
  for (const midi of [64, 67, 71]) await release(midi);
  await pressChord([69, 72, 76]);
  await settleGuide();
  const repeatedCurrentAmClass = await verse.getByRole('button', { name: 'Am', exact: true }).getAttribute('class');
  if (repeatedCurrentAmClass?.includes('bg-amber-300')) throw new Error('SONG-PLAY-024: Repeated current shard was incorrectly rendered as a matched golden shard');
  await settleGuide();
  for (const midi of [69, 72, 76]) await release(midi);
  await pressChord([69, 72, 76]);
  await waitForClass(67, 'border-yellow');
  frames.push(await captureFrame(page, 'song-guide-04-repeat-advance', '4. Repeated target advances after release'));
  for (const midi of [69, 72, 76]) await release(midi);
  const playAndRelease = async (notes) => {
    await pressChord(notes);
    await settleGuide();
    for (const midi of notes) await release(midi);
  };
  for (const notes of [[60, 64, 67], [64, 67, 71], [69, 72, 76], [69, 72, 76]]) await playAndRelease(notes);
  await page.getByLabel('Play song').waitFor();
  if (!(await page.getByText('You reached the end of the song.', { exact: true }).count())) throw new Error('SONG-PLAY-017: Completed playback did not show the finished state');

  await page.getByLabel('Play song').click();
  if (await page.getByLabel('Stop song').count() !== 1) throw new Error('SONG-PLAY-014: Playback did not restart after completion');
  if (!(await note(60).getAttribute('class')).includes('border-yellow')) throw new Error('SONG-PLAY-014: Restart did not reset to the first chord');
  await page.getByLabel('Stop song').click();

  const sectionSpeaker = verse.getByRole('button', { name: 'Play Verse chords', exact: true });
  await sectionSpeaker.click();
  const sectionC = verse.getByRole('button', { name: 'C', exact: true });
  const sectionEm = verse.getByRole('button', { name: 'Em', exact: true });
  if (!(await sectionC.getAttribute('class'))?.includes('bg-amber-300')) throw new Error('SONG-PLAY-026: Speaker playback did not highlight the current chord');
  if (!(await sectionEm.getAttribute('class'))?.includes('border-teal-300')) throw new Error('SONG-PLAY-026: Speaker playback did not preview the next chord');
  frames.push(await captureFrame(page, 'song-guide-05-section-playback-current', '5. Section playback highlights current and next chords'));
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="guide-section"] button')].some((button) => button.textContent === 'Em' && button.getAttribute('class')?.includes('bg-amber-300')), null, { timeout: 15000 });
  if (!(await sectionEm.getAttribute('class'))?.includes('bg-amber-300')) throw new Error('SONG-PLAY-026: Speaker playback did not advance the highlighted chord');
  if (!(await verse.getByRole('button', { name: 'Am', exact: true }).getAttribute('class'))?.includes('border-teal-300')) throw new Error('SONG-PLAY-026: Speaker playback did not preview the following chord');
  frames.push(await captureFrame(page, 'song-guide-06-section-playback-next', '6. Section playback advances the highlight'));

  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-guide-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') {
    await page.screenshot({ path: `${outputDir}/song-guide-mobile.png`, fullPage: true });
    await makeGif(frames, `${outputDir}/song-guide-proof.gif`);
  }
  console.log('PASS: NAV-6 active song highlight; SONG-GUIDE-001 headerless guide; guided targets and repeated advancement');
} finally {
  await harness.close();
}

async function captureFrame(page, name, label) {
  if (process.env.BREEZYPIANO_E2E_PROOF !== '1') return;
  await page.evaluate((text) => {
    const existing = document.getElementById('guide-proof-label');
    existing?.remove();
    const banner = document.createElement('div');
    banner.id = 'guide-proof-label';
    banner.textContent = text;
    Object.assign(banner.style, {
      position: 'fixed', zIndex: '99999', left: '16px', bottom: '16px',
      padding: '10px 14px', borderRadius: '8px', color: '#fff',
      background: 'rgba(0,0,0,.88)', border: '1px solid rgba(255,255,255,.3)',
      font: '600 16px system-ui', pointerEvents: 'none',
    });
    document.body.appendChild(banner);
  }, label);
  const path = `${outputDir}/${name}.png`;
  await page.screenshot({ path, fullPage: true });
  await page.evaluate(() => document.getElementById('guide-proof-label')?.remove());
  return path;
}

async function makeGif(paths, gifPath) {
  if (process.env.BREEZYPIANO_E2E_PROOF !== '1') return;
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
}
