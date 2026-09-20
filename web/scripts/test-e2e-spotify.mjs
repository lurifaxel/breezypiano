import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('spotify');
const { browser, baseUrl, outputDir } = harness;

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'spotify-song',
      title: 'Spotify test song',
      artist: 'BreezyPiano',
      sections: [{ id: 'spotify-section', name: 'Verse', progression: 'C G' }],
    }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'spotify-song' }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });

  const spotifyButton = page.getByTestId('spotify-track-spotify-song');
  await spotifyButton.waitFor();
  assert.match(await spotifyButton.getAttribute('class') ?? '', /text-muted-foreground\/60/, 'SONG-SPOTIFY-003: missing Spotify URL uses muted icon styling');
  await spotifyButton.click();
  await page.getByRole('dialog').waitFor();
  await page.getByLabel('Spotify track URL').fill('not a Spotify link');
  await page.getByRole('button', { name: 'Save link', exact: true }).click();
  assert.equal(await page.getByRole('alert').innerText(), 'Enter a Spotify track URL or spotify:track URI.', 'SONG-SPOTIFY-004: invalid URL shows validation');

  const trackUrl = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=e2e';
  await page.getByLabel('Spotify track URL').fill(trackUrl);
  await page.getByRole('button', { name: 'Save link', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]')[0]?.spotifyTrackUrl === 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC');
  const appButton = page.getByTestId('spotify-app-track-spotify-song');
  assert.match(await appButton.getAttribute('class') ?? '', /text-\[#1ed760\]/, 'SONG-SPOTIFY-002: linked Spotify URL uses colored icon styling');
  assert.equal(await appButton.getAttribute('data-spotify-url'), 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC', 'SONG-SPOTIFY-007: linked action exposes the canonical Spotify track');
  await page.evaluate(() => {
    window.__spotifyOpenCalls = [];
    window.__spotifyOriginalOpen = window.open;
    window.open = (...args) => {
      window.__spotifyOpenCalls.push(args);
      return null;
    };
  });
  await appButton.click();
  assert.deepEqual((await page.evaluate(() => window.__spotifyOpenCalls[0]))?.slice(0, 2), ['spotify:track:4uLU6hMCjMI75M1A2tKUQC', '_blank'], 'SONG-SPOTIFY-006: desktop action uses the Spotify app URI');
  await page.evaluate(() => {
    window.open = window.__spotifyOriginalOpen;
    delete window.__spotifyOpenCalls;
    delete window.__spotifyOriginalOpen;
  });
  const webButton = page.getByTestId('spotify-web-track-spotify-song');
  const webPopupPromise = page.waitForEvent('popup');
  await webButton.click();
  const webPopup = await webPopupPromise;
  assert.equal(webPopup.url(), 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC', 'SONG-SPOTIFY-005: web action opens the canonical Spotify track');
  await webPopup.close();

  await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await page.getByTestId('spotify-app-track-spotify-song').getAttribute('title'), 'Open in Spotify app', 'SONG-SPOTIFY-004: Spotify URL persists after reload');
  await captureResponsive(page, outputDir, 'spotify');
  console.log('PASS: SONG-SPOTIFY-002/003/004/005');
} finally {
  await harness.close();
}
