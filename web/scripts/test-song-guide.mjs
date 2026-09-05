import { mkdir } from 'node:fs/promises';
import { chromium } from '/Users/hobby/Dev/pianopal/web/node_modules/playwright-core/index.mjs';

const baseUrl = process.env.PIANOPAL_BASE_URL || 'http://localhost:3000';
const outputDir = process.env.PIANOPAL_GUIDE_OUTPUT || '/Users/hobby/Documents/Codex/2026-09-05/fix/outputs';
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(() => {
    const input = { id: 'guide-test-input', name: 'Guide test piano', onmidimessage: null };
    window.__pianopalGuideMidiInput = input;
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => ({ inputs: new Map([[input.id, input]]), onstatechange: null }),
    });
  });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.setItem('pianopal-songs', JSON.stringify([{
      id: 'guide-song', title: 'Guide Test', artist: 'PianoPal',
      sections: [{ id: 'guide-section', name: 'Verse', progression: 'C Am ×2', repeats: 2 }],
    }]));
    sessionStorage.setItem('pianopal-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'guide-song' }));
    sessionStorage.removeItem('pianopal-scroll-position');
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Guide Test', { exact: true }).waitFor();
  await page.getByLabel('Song visual mode').getByLabel('Show guided practice').click();
  const keyboard = page.getByLabel('Guided song keyboard');
  await keyboard.waitFor();

  const note = (midi) => keyboard.locator(`[data-midi="${midi}"]`);
  const className = (midi) => note(midi).getAttribute('class');
  const send = async (status, midi, velocity = 100) => {
    await page.evaluate(({ status: messageStatus, midi: messageMidi, velocity: messageVelocity }) => {
      window.__pianopalGuideMidiInput.onmidimessage?.({ data: [messageStatus, messageMidi, messageVelocity] });
    }, { status, midi, velocity });
    await page.waitForTimeout(80);
  };
  const release = async (midi) => send(0x80, midi, 0);
  const pressChord = async (notes) => {
    for (const midi of notes) await send(0x90, midi);
  };

  if (!(await page.getByText('C', { exact: true }).count())) throw new Error('Guide did not start at the first chord');
  if (!(await note(60).getAttribute('class')).includes('border-yellow')) throw new Error('Current chord did not receive a yellow outline');
  if (!(await note(69).getAttribute('class')).includes('border-teal')) throw new Error('Following chord did not receive a teal outline');

  await send(0x90, 62);
  if ((await className(62)).includes('bg-gradient-to-b from-amber')) throw new Error('An unrelated held key became bright yellow');
  if ((await className(69)).includes('ring-2 ring-inset ring-amber')) throw new Error('Upcoming outline became bright yellow from an unrelated key');
  await release(62);

  await pressChord([60, 64, 67]);
  await page.getByText('1 / 6', { exact: true }).waitFor();
  for (const midi of [60, 64, 67]) await release(midi);
  await pressChord([69, 72, 76]);
  await page.getByText('2 / 6', { exact: true }).waitFor();
  for (const midi of [69, 72, 76]) await release(midi);
  await pressChord([69, 72, 76]);
  await page.getByText('3 / 6', { exact: true }).waitFor();

  await page.screenshot({ path: `${outputDir}/song-guide-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${outputDir}/song-guide-mobile.png`, fullPage: true });
  console.log('PASS: guided mode targets, held-key emphasis, upcoming outline, and repeated chord advancement');
} finally {
  await browser.close();
}
