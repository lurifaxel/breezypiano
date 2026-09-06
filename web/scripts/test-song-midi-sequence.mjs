import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dependencyRoot = resolve(projectRoot, 'node_modules');
const { chromium } = await import(`${dependencyRoot}/playwright-core/index.mjs`);
const outputDir = process.env.PIANOPAL_SEQUENCE_OUTPUT || resolve(projectRoot, 'artifacts/song-sequence-proof');
await mkdir(outputDir, { recursive: true });

const baseUrl = process.env.PIANOPAL_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.addInitScript(() => {
    const input = { id: 'sequence-test-input', name: 'Sequence test piano', onmidimessage: null };
    window.__pianopalSequenceMidiInput = input;
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => ({ inputs: new Map([[input.id, input]]), onstatechange: null }),
    });
  });
  await page.evaluate(() => {
    localStorage.setItem('pianopal-songs', JSON.stringify([{ id: 'sequence-song', title: 'Sequence Test', artist: 'PianoPal', sections: [{ id: 'sequence-section', name: 'Verse', progression: '', repeats: 1 }] }]));
    sessionStorage.setItem('pianopal-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'sequence-song' }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const input = page.getByLabel('Add chord to Verse');
  await input.waitFor();
  const send = (status, note, time) => page.evaluate(({ status, note, time }) => window.__pianopalSequenceMidiInput.onmidimessage?.({ data: [status, note, status === 0x90 ? 100 : 0], timeStamp: time }), { status, note, time });

  await input.focus();
  await send(0x90, 60, 100);
  await send(0x90, 64, 180);
  await send(0x90, 67, 260);
  await send(0x80, 60, 400);
  await send(0x80, 64, 460);
  await send(0x80, 67, 520);
  await page.waitForTimeout(600);
  const midiChordCount = await page.locator('[data-section-id="sequence-section"]').getByText('C', { exact: true }).count();
  if (midiChordCount !== 1) throw new Error(`MIDI chord entry did not add C while the input was focused (count=${midiChordCount})`);

  await input.blur();
  await input.focus();
  await send(0x90, 72, 1000);
  await send(0x80, 72, 1120);
  await send(0x90, 76, 1300);
  await send(0x80, 76, 1420);
  await input.press('Meta+Enter');
  await page.getByText('C*', { exact: true }).waitFor();
  await page.locator('[data-section-id="sequence-section"] button').filter({ hasText: 'C*' }).click();
  await page.screenshot({ path: `${outputDir}/song-sequence.png`, fullPage: true });
  const preview = page.getByTestId('sequence-preview');
  await page.waitForTimeout(300);
  if (await preview.count() !== 1) throw new Error(`Sequence preview did not appear after selecting C* (${await page.locator('body').innerText()})`);
  if (!(await preview.getByLabel('Recorded sequence notes').innerText()).includes('C')) throw new Error('Sequence preview did not show recorded notes');
  await page.waitForTimeout(100);
  const storedSequence = await page.evaluate(() => JSON.parse(localStorage.getItem('pianopal-songs') || '[]')[0]?.sections[0]?.midiSequences?.[1]);
  if (!storedSequence?.length || storedSequence[1]?.start !== 300) throw new Error(`Sequence timing was not persisted: ${JSON.stringify(storedSequence)}`);
  console.log('PASS: MIDI chord entry and sequence capture from the focused Add chord input');
} finally {
  await browser.close();
}
