import assert from 'node:assert/strict';
import { startBrowser, captureResponsive, closeAiCoach } from './browser-harness.mjs';

const harness = await startBrowser('song-sequence');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  await page.addInitScript(() => {
    const input = { id: 'sequence-test-input', name: 'Sequence test piano', onmidimessage: null };
    window.__breezypianoSequenceMidiInput = input;
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => ({ inputs: new Map([[input.id, input]]), onstatechange: null }),
    });
  });
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{ id: 'sequence-song', title: 'Sequence Test', artist: 'BreezyPiano', sections: [{ id: 'sequence-section', name: 'Verse', progression: '', repeats: 1 }] }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'sequence-song' }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  const input = page.getByLabel('Add chord to Verse');
  await input.waitFor();
  const send = (status, note, time) => page.evaluate(({ status, note, time }) => window.__breezypianoSequenceMidiInput.onmidimessage?.({ data: [status, note, status === 0x90 ? 100 : 0], timeStamp: time }), { status, note, time });

  await input.focus();
  await send(0x90, 72, 100);
  await page.waitForTimeout(450);
  await send(0x90, 79, 850);
  await send(0x80, 72, 1000);
  await send(0x80, 79, 1100);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression?.split(' ').includes('C5') === true, undefined, { timeout: 5000 });
  const powerChordCount = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression?.split(' ').filter((name) => name === 'C5').length ?? 0);
  const singleToneCount = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression?.split(' ').filter((name) => name === 'c5').length ?? 0);
  if (powerChordCount !== 1 || singleToneCount !== 0) throw new Error(`SONG-ADD-009/010: delayed two-note capture parsed incorrectly (power=${powerChordCount}, tone=${singleToneCount}); state=${await page.evaluate(() => localStorage.getItem('breezypiano-songs'))}`);
  await send(0x90, 60, 100);
  await send(0x90, 64, 180);
  await send(0x90, 67, 260);
  await send(0x80, 60, 400);
  await send(0x80, 64, 460);
  await send(0x80, 67, 520);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression === 'C5 C', undefined, { timeout: 5000 });
  const midiChordCount = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression?.split(' ').filter((name) => name === 'C').length ?? 0);
  if (midiChordCount !== 1) throw new Error(`MIDI chord entry did not add C while the input was focused (count=${midiChordCount}); state=${await page.evaluate(() => localStorage.getItem('breezypiano-songs'))}`);
  const capturedChordSequence = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.midiSequences?.[1]);
  if (!capturedChordSequence?.length || capturedChordSequence[1]?.start !== 80) throw new Error(`SONG-ADD-007: captured chord timing was not retained: ${JSON.stringify(capturedChordSequence)}`);
  await send(0x90, 48, 700);
  await send(0x80, 48, 820);
  await page.waitForTimeout(1000);
  await page.getByText('c3', { exact: true }).waitFor();
  await input.fill('c2');
  await input.press('Enter');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression?.split(' ').includes('c2'));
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
  if (await page.getByTestId('sequence-preview').count()) throw new Error('SONG-VIEW-004: Songs view rendered a separate Chord Explorer sequence preview');
  if (await page.getByLabel('Play as sequence').count()) throw new Error('SONG-VIEW-002: Songs view rendered a Chord/Sequence control');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  await page.getByLabel('Add chord to Verse').waitFor();
  await page.locator('[data-section-id="sequence-section"] button').filter({ hasText: 'C*' }).click();
  await page.getByRole('button', { name: 'Show chords' }).click();
  await page.getByRole('button', { name: 'Play Verse chords', exact: true }).click();
  await page.getByLabel('Global piano keyboard').locator('[data-played="true"], [data-active="true"]').first().waitFor({ state: 'attached', timeout: 3000 }).catch(() => { throw new Error('SONG-VIEW-006: song playback did not highlight a played key'); });
  await page.waitForTimeout(100);
  const storedSequence = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.midiSequences?.[4]);
  if (!storedSequence?.length || storedSequence[1]?.start !== 300) throw new Error(`Sequence timing was not persisted: ${JSON.stringify(storedSequence)}`);
  const notesToggle = page.getByRole('button', { name: 'Show classical notes' });
  await notesToggle.click();
  assert.equal(await notesToggle.getAttribute('aria-pressed'), 'true', 'SONG-NOTES-001: Notes mode toggles on');
  const noteTimeline = page.getByTestId('song-staff-notation').first();
  await noteTimeline.waitFor();
  if (await noteTimeline.locator('[data-note-pitch]').count() === 0) throw new Error('SONG-NOTES-002: Notes mode did not render arrangement notes');
  await page.getByRole('button', { name: 'Show falling notes' }).click();
  assert.equal(await page.getByRole('button', { name: 'Show falling notes' }).getAttribute('aria-pressed'), 'true', 'SONG-VIEW-002: Falling notes mode toggles on');
  if (await page.getByTestId('song-note-timeline').first().getAttribute('data-guided') !== 'false') throw new Error('SONG-VIEW-006: Falling notes view did not render');
  await captureResponsive(page, outputDir, 'song-sequence');
  console.log('PASS: MIDI chord entry and sequence capture from the focused Add chord input');
} finally {
  await harness.close();
}
