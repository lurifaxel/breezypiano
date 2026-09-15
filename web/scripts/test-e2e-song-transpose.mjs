import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('song-transpose');
const { browser, baseUrl, outputDir } = harness;

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'transpose-song', title: 'Transpose Test', artist: 'BreezyPiano',
      sections: [{ id: 'transpose-section', name: 'Verse', progression: 'C C/E', repeats: 1 }],
    }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'transpose-song' }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Transpose Test', { exact: true }).waitFor();
  const section = page.locator('[data-section-id="transpose-section"]');
  if (await section.getByRole('button', { name: 'C', exact: true }).count() !== 1) throw new Error('Initial chord was not shown');
  if (await section.getByRole('button', { name: 'C/E', exact: true }).count() !== 1) throw new Error('Initial slash chord was not shown');

  await page.getByRole('button', { name: 'Transpose song up' }).click();
  await section.getByRole('button', { name: 'C#', exact: true }).waitFor();
  if (await section.getByRole('button', { name: 'C#/F', exact: true }).count() !== 1) throw new Error('Slash chord did not transpose its bass note');
  const storedAfterTranspose = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs')).find((song) => song.id === 'transpose-song'));
  if (storedAfterTranspose.transposeOffset !== 1 || storedAfterTranspose.sections[0].progression !== 'C C/E') throw new Error('Transpose rewrote source song data');

  for (let step = 0; step < 11; step += 1) await page.getByRole('button', { name: 'Transpose song up' }).click();
  await page.getByText(/Transpose \+12 · pc 0 · \+1 oct/).waitFor();
  if (await section.getByRole('button', { name: 'C', exact: true }).count() !== 1) throw new Error('Pitch-class display did not wrap at the octave');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Transpose Test', { exact: true }).waitFor();
  if (await page.getByText(/Transpose \+12 · pc 0 · \+1 oct/).count() !== 1) throw new Error('Transpose offset did not persist after reload');

  await page.getByRole('button', { name: 'Reset song transpose' }).click();
  await page.locator('[data-section-id="transpose-section"]').getByRole('button', { name: 'C', exact: true }).waitFor();
  await captureResponsive(page, outputDir, 'song-transpose');
  console.log('PASS: song transpose updates displayed chords, wraps pitch classes, persists its offset, and resets non-destructively');
} finally {
  await harness.close();
}
