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
  await page.waitForTimeout(1000);
  const powerChordCount = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression?.split(' ').filter((name) => name === 'C5').length ?? 0);
  const singleToneCount = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.progression?.split(' ').filter((name) => name === 'c5').length ?? 0);
  if (powerChordCount !== 1 || singleToneCount !== 0) throw new Error(`SONG-ADD-009/010: delayed two-note capture parsed incorrectly (power=${powerChordCount}, tone=${singleToneCount}); state=${await page.evaluate(() => localStorage.getItem('breezypiano-songs'))}`);
  await send(0x90, 60, 100);
  await send(0x90, 64, 180);
  await send(0x90, 67, 260);
  await send(0x80, 60, 400);
  await send(0x80, 64, 460);
  await send(0x80, 67, 520);
  await page.waitForTimeout(1000);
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
  const preview = page.getByTestId('sequence-preview');
  await page.waitForTimeout(40);
  if (await preview.count() !== 1) throw new Error(`Sequence preview did not appear after selecting C* (${await page.locator('body').innerText()})`);
  if (await preview.getByText('Playing', { exact: true }).count()) throw new Error('CHORD-EXPLORER-SHARD-8: active sequence autoplayed before the speaker action');
  if (!(await preview.getByLabel('Recorded sequence notes').innerText()).includes('c5')) throw new Error('Sequence preview did not show recorded notes');
  const chordMode = page.getByLabel('Play as chord');
  const sequenceMode = page.getByLabel('Play as sequence');
  await chordMode.click();
  await page.waitForTimeout(100);
  const storedChordMode = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.chordModes?.[4]);
  if (storedChordMode !== 'chord') throw new Error(`CHORD-EXPLORER-SHARD-7: chord mode was not persisted (${storedChordMode}); pressed=${await chordMode.getAttribute('aria-pressed')}; state=${await page.evaluate(() => localStorage.getItem('breezypiano-songs'))}`);
  await sequenceMode.click();
  await page.waitForTimeout(100);
  const storedSequenceMode = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.chordModes?.[4]);
  if (storedSequenceMode !== 'sequence') throw new Error(`CHORD-EXPLORER-SHARD-7: sequence mode was not restored (${storedSequenceMode})`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  await page.getByLabel('Add chord to Verse').waitFor();
  await page.locator('[data-section-id="sequence-section"] button').filter({ hasText: 'C*' }).click();
  if (await page.getByLabel('Play as sequence').getAttribute('aria-pressed') !== 'true') throw new Error('CHORD-EXPLORER-SHARD-7: sequence mode did not persist after reload');
  await page.getByRole('button', { name: 'Play C*', exact: true }).click();
  await page.getByLabel('Song chord keyboard').locator('[data-played="true"]').first().waitFor({ state: 'attached', timeout: 1000 }).catch(() => { throw new Error('CHORD-EXPLORER-SHARD-10: sequence playback did not highlight a played key'); });
  await page.waitForTimeout(100);
  const storedSequence = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') || '[]')[0]?.sections[0]?.midiSequences?.[4]);
  if (!storedSequence?.length || storedSequence[1]?.start !== 300) throw new Error(`Sequence timing was not persisted: ${JSON.stringify(storedSequence)}`);
  const notesToggle = page.getByRole('button', { name: 'Show note timeline' });
  await notesToggle.click();
  assert.equal(await notesToggle.getAttribute('aria-pressed'), 'true', 'SONG-NOTES-001: Notes mode toggles on');
  const noteTimeline = page.getByTestId('song-note-timeline').first();
  await noteTimeline.waitFor();
  if (await noteTimeline.locator('[aria-label^="Note "]').count() === 0) throw new Error('SONG-NOTES-002: Notes mode did not render arrangement notes');
  await page.getByRole('button', { name: 'Show guided note timeline' }).click();
  assert.equal(await page.getByRole('button', { name: 'Show guided note timeline' }).getAttribute('aria-pressed'), 'true', 'SONG-NOTES-005: Guide notes mode toggles on');
  if (await page.getByTestId('song-note-timeline').first().getAttribute('data-guided') !== 'true') throw new Error('SONG-NOTES-005: Guide notes mode did not mark the timeline as guided');
  await captureResponsive(page, outputDir, 'song-sequence');
  console.log('PASS: MIDI chord entry and sequence capture from the focused Add chord input');
} finally {
  await harness.close();
}
