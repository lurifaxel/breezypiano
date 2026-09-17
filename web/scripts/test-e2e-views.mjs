import assert from 'node:assert/strict';
import { startBrowser, captureResponsive, closeAiCoach } from './browser-harness.mjs';

const harness = await startBrowser('views');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: undefined });
    localStorage.setItem('breezypiano-ai-chat', JSON.stringify({
      chats: [{ id: 'layout-chat', name: 'Layout chat', messages: [], createdAt: 1, updatedAt: 1 }],
      activeChatId: 'layout-chat',
      paneWidth: 760,
    }));
  });
  await page.goto(baseUrl);
  await page.getByLabel('Chord name').waitFor();
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  const globalKeyboard = page.getByLabel('Global piano keyboard', { exact: true });
  await globalKeyboard.waitFor();
  assert.equal(await globalKeyboard.count(), 1, 'GLOBAL-KEYBOARD-001: one global keyboard is rendered');
  assert.equal(await globalKeyboard.evaluate((element) => getComputedStyle(element.closest('[data-global-keyboard-dock]')).position), 'fixed', 'GLOBAL-KEYBOARD-001: keyboard dock is fixed to the viewport');
  const keyboardBounds = await page.locator('[data-global-keyboard-dock]').boundingBox();
  assert.ok(keyboardBounds && keyboardBounds.x <= 0 && keyboardBounds.width >= 1440 && keyboardBounds.y + keyboardBounds.height >= 1000, 'GLOBAL-KEYBOARD-002: keyboard spans the viewport bottom');
  assert.equal(await page.getByTestId('global-keyboard-chord').locator('strong').textContent(), 'C', 'GLOBAL-KEYBOARD-012: keyboard shows the initial parsed chord');
  const middleC = globalKeyboard.locator('[data-midi="60"]');
  await middleC.click();
  assert.equal(await middleC.getAttribute('aria-pressed'), 'false', 'GLOBAL-KEYBOARD-006: clicking a global key toggles its note');
  assert.equal(await page.getByTestId('global-keyboard-chord').locator('strong').textContent(), '?', 'GLOBAL-KEYBOARD-012: keyboard marks an incomplete chord as unrecognized');
  const mainRegion = page.getByTestId('main-scroll-region');
  await page.waitForTimeout(250);
  const closedRegionBounds = await mainRegion.boundingBox();
  assert.ok(closedRegionBounds && Math.abs(closedRegionBounds.x + closedRegionBounds.width - 1440) <= 1, `LAYOUT-004: closed middle pane does not reach the viewport (${JSON.stringify(closedRegionBounds)})`);
  const closedMargin = await mainRegion.evaluate((element) => getComputedStyle(element).marginRight);
  await page.getByLabel('Open AI coach').click();
  const coach = page.getByRole('complementary', { name: 'AI coach' });
  await coach.waitFor();
  await page.waitForTimeout(250);
  const openRegionBounds = await mainRegion.boundingBox();
  const coachBounds = await coach.boundingBox();
  assert.ok(openRegionBounds && coachBounds && openRegionBounds.x + openRegionBounds.width <= coachBounds.x && coachBounds.x - (openRegionBounds.x + openRegionBounds.width) <= 16, `LAYOUT-004: open middle pane does not end beside chat (${JSON.stringify({ openRegionBounds, coachBounds })})`);
  const openMargin = await mainRegion.evaluate((element) => getComputedStyle(element).marginRight);
  assert.notEqual(openMargin, closedMargin, 'LAYOUT-001/002: middle pane gives space to the open AI coach');
  assert.ok(Number.parseFloat(openMargin) > Number.parseFloat(closedMargin), `LAYOUT-002: middle pane shrinks when AI coach opens (${closedMargin} -> ${openMargin})`);
  await page.getByLabel('Close AI coach').click();
  const sidebar = page.getByTestId('sidebar');

  await sidebar.getByRole('button', { name: 'Settings', exact: true }).click();
  const names = page.getByRole('switch', { name: 'Show note names', exact: true });
  await names.waitFor();
  const initial = await names.getAttribute('aria-checked');
  await names.click();
  await page.waitForFunction((value) =>
    document.querySelector('[role="switch"][aria-label="Show note names"]')?.getAttribute('aria-checked') !== value, initial);
  await page.reload();
  await names.waitFor();
  assert.notEqual(await names.getAttribute('aria-checked'), initial, 'SETTINGS-1: note-name preference persists');
  assert.equal(await page.getByLabel('Selected MIDI piano input', { exact: true }).isDisabled(), true, 'SETTINGS-2: unavailable MIDI is disabled');
  assert.equal(await page.getByRole('switch', { name: 'Prefer connected MIDI piano for playback', exact: true }).isDisabled(), true, 'SETTINGS-5: unavailable MIDI output is disabled');
  assert.equal(await page.getByText('Hold Alt/Option and press A W S E D F T G Y H U J K to play notes from C4. Add Shift to raise a note by one semitone.', { exact: true }).count(), 1, 'SETTINGS-17: computer piano shortcuts are explained');
  const settingsCard = page.getByTestId('settings-card');
  await settingsCard.waitFor();
  assert.equal(await page.getByRole('button', { name: 'AI settings', exact: true }).count(), 1, 'PIA-10: settings exposes an AI menu');
  await page.getByRole('button', { name: 'AI settings', exact: true }).click();
  await page.getByTestId('settings-section-ai').waitFor();
  assert.equal(await settingsCard.getByRole('switch', { name: 'AI voice', exact: true }).count(), 1, 'SETTINGS-18: AI voice is inside the settings card');
  assert.equal(await settingsCard.getByRole('switch', { name: 'OpenAI real-time voice', exact: true }).count(), 1, 'SETTINGS-20: OpenAI real-time voice is inside the settings card');
  assert.equal(await settingsCard.getByRole('switch', { name: 'OpenAI transcription', exact: true }).count(), 1, 'SETTINGS-19: OpenAI transcription is inside the settings card');
  await page.getByRole('button', { name: 'Back to app', exact: true }).click();
  await page.getByLabel('Chord name', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Global piano keyboard', { exact: true }).count(), 1, 'GLOBAL-KEYBOARD-001: keyboard remains visible after leaving Settings');

  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{ id: 'lyrics-song', title: 'Lyrics song', artist: 'Test', sections: [{ id: 'lyrics-section', name: 'Verse', progression: 'C G', lyrics: 'Hello world' }] }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'lyrics-song' }));
  });
  await page.reload();
  assert.equal(await page.getByLabel('Global piano keyboard', { exact: true }).count(), 1, 'GLOBAL-KEYBOARD-001: keyboard is visible in Songs');
  const lyrics = page.getByTestId('lyrics-editor');
  await lyrics.waitFor();
  const songsContent = page.getByTestId('songs-content');
  const songCard = page.getByTestId('song-card');
  const songsContentBounds = await songsContent.boundingBox();
  const songCardBounds = await songCard.boundingBox();
  const songsContentPaddingRight = await songsContent.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingRight));
  assert.ok(songsContentBounds && songCardBounds && Math.abs(songsContentBounds.x + songsContentBounds.width - songsContentPaddingRight - (songCardBounds.x + songCardBounds.width)) <= 2, `SONG-LAYOUT-001: selected song leaves an empty desktop column (${JSON.stringify({ songsContentBounds, songsContentPaddingRight, songCardBounds })})`);
  assert.equal(await lyrics.getAttribute('aria-label'), 'Verse lyrics', 'PIA-9-LYRICS-007: lyric editor has an accessible section label');
  await lyrics.fill('Hello world');
  await lyrics.press('Home');
  const lyricChord = page.getByRole('button', { name: 'C', exact: true }).last();
  await lyricChord.scrollIntoViewIfNeeded();
  const lyricChordHit = await lyricChord.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    return !hit?.closest('[data-global-keyboard-dock]');
  });
  assert.equal(lyricChordHit, true, 'GLOBAL-KEYBOARD-008: lyric chord target is not covered by the keyboard dock');
  await lyricChord.evaluate((element) => element.click());
  assert.match(await lyrics.textContent(), /Hello world/, 'PIA-9-LYRICS-005: inserting a chord does not alter lyric text');
  assert.equal(await page.locator('[data-lyric-chord]').count(), 1, 'PIA-9-LYRICS-005: clicking a chord places its label at the lyric cursor');
  await captureResponsive(page, outputDir, 'lyrics');
  await page.getByRole('button', { name: 'Remove lyric chord C', exact: true }).evaluate((element) => element.click());
  assert.equal(await page.locator('[data-lyric-chord]').count(), 0, 'PIA-9-LYRICS-006: removing a lyric placement leaves the chord shard available');
  await captureResponsive(page, outputDir, 'settings');

  await sidebar.getByRole('button', { name: 'Create song', exact: true }).click();
  const save = page.getByRole('button', { name: 'Save song', exact: true });
  assert.equal(await save.isDisabled(), true, 'CREATE-1: empty form cannot save');
  await page.getByLabel('Song title', { exact: true }).fill('Harness song');
  assert.equal(await save.isDisabled(), true, 'CREATE-1: artist is required');
  await page.getByLabel('Artist', { exact: true }).fill('BreezyPiano');
  assert.equal(await save.isEnabled(), true, 'CREATE-1: complete form can save');
  await captureResponsive(page, outputDir, 'songs-create');
  await save.click();
  await page.getByLabel('Harness song song name', { exact: true }).waitFor();
  await page.reload();
  await page.getByLabel('Harness song song name', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Harness song artist name').inputValue(), 'BreezyPiano', 'CREATE-2: song persists');

  // Seed known pinned content independently of explorer pinning so this test
  // isolates the Pinned view's recall contract.
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-pinned-chords', JSON.stringify(['C']));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'pinned' }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'C', exact: true }).click();
  const keyboard = page.getByLabel('Global piano keyboard', { exact: true });
  await keyboard.waitFor();
  assert.ok(await keyboard.locator('[data-active="true"]').count() >= 3, 'PINNED-1: selecting saved chord renders keys');
  await captureResponsive(page, outputDir, 'pinned');
  await page.evaluate(() => localStorage.setItem('breezypiano-pinned-chords', '[]'));
  await page.reload();
  try {
    await page.getByText('Pin a chord from the Chord explorer to see it here.', { exact: true }).waitFor();
  } catch (error) {
    throw new Error('PINNED-2: empty pinned state is visible', { cause: error });
  }
  console.log('PASS: SETTINGS-1/2/5/18/19, CREATE-1/2, PINNED-1/2');
} finally {
  await harness.close();
}
