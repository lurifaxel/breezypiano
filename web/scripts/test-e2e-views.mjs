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
  assert.equal(await globalKeyboard.evaluate((element) => getComputedStyle(element.parentElement).position), 'fixed', 'GLOBAL-KEYBOARD-001: keyboard dock is fixed to the viewport');
  const keyboardBounds = await globalKeyboard.locator('..').boundingBox();
  assert.ok(keyboardBounds && keyboardBounds.x <= 0 && keyboardBounds.width >= 1440 && keyboardBounds.y + keyboardBounds.height >= 1000, 'GLOBAL-KEYBOARD-002: keyboard spans the viewport bottom');
  assert.equal(await page.getByTestId('global-keyboard-chord').locator('strong').textContent(), 'C', 'GLOBAL-KEYBOARD-012: keyboard shows the initial parsed chord');
  const middleC = globalKeyboard.locator('[data-midi="60"]');
  await middleC.click();
  assert.equal(await middleC.getAttribute('aria-pressed'), 'false', 'GLOBAL-KEYBOARD-006: clicking a global key toggles its note');
  assert.equal(await page.getByTestId('global-keyboard-chord').locator('strong').textContent(), '?', 'GLOBAL-KEYBOARD-012: keyboard marks an incomplete chord as unrecognized');
  const mainRegion = page.getByTestId('main-scroll-region');
  await page.waitForFunction(() => {
    const region = document.querySelector('[data-testid="main-scroll-region"]')?.getBoundingClientRect();
    return region && Math.abs(region.x + region.width - innerWidth) <= 1;
  });
  const closedRegionBounds = await mainRegion.boundingBox();
  assert.ok(closedRegionBounds && Math.abs(closedRegionBounds.x + closedRegionBounds.width - 1440) <= 1, `LAYOUT-004: closed middle pane does not reach the viewport (${JSON.stringify(closedRegionBounds)})`);
  const closedMargin = await mainRegion.evaluate((element) => getComputedStyle(element).marginRight);
  await page.getByLabel('Open AI coach').click();
  const coach = page.getByRole('complementary', { name: 'AI coach' });
  await coach.waitFor();
  await page.waitForFunction(() => {
    const region = document.querySelector('[data-testid="main-scroll-region"]')?.getBoundingClientRect();
    const coach = document.querySelector('[aria-label="AI coach"]')?.getBoundingClientRect();
    return Boolean(region && coach && coach.width > 1 && region.right <= coach.left && coach.left - region.right <= 16);
  });
  const openRegionBounds = await mainRegion.boundingBox();
  const coachBounds = await coach.boundingBox();
  assert.ok(openRegionBounds && coachBounds && openRegionBounds.x + openRegionBounds.width <= coachBounds.x && coachBounds.x - (openRegionBounds.x + openRegionBounds.width) <= 16, `LAYOUT-004: open middle pane does not end beside chat (${JSON.stringify({ openRegionBounds, coachBounds })})`);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/layout-chat-open.png`, fullPage: true });
  const openMargin = await mainRegion.evaluate((element) => getComputedStyle(element).marginRight);
  assert.notEqual(openMargin, closedMargin, 'LAYOUT-001/002: middle pane gives space to the open AI coach');
  assert.ok(Number.parseFloat(openMargin) > Number.parseFloat(closedMargin), `LAYOUT-002: middle pane shrinks when AI coach opens (${closedMargin} -> ${openMargin})`);
  await page.getByLabel('Close AI coach').click();
  const sidebar = page.getByTestId('sidebar');

  await sidebar.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Account', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Account sync', exact: true }).first().isVisible(), true, 'SETTINGS-40: Account replaces General as the settings category');
  const anonymousAccount = page.getByText('Supabase is not configured. The app is using browser-local persistence.', { exact: true });
  const configuredAccount = page.getByText('Use the app anonymously, or sign in to sync your non-secret data.', { exact: true });
  assert.equal(await anonymousAccount.count() + await configuredAccount.count(), 1, 'ACCOUNT-001: anonymous browser persistence remains available with or without configured Supabase');
  assert.equal(await page.getByText('Account settings and preferences', { exact: true }).count(), 1, 'SETTINGS-36: Settings header explains the page purpose');
  assert.equal(await page.getByText('Account, appearance, and app preferences', { exact: true }).count(), 0, 'SETTINGS-43: settings section descriptions are removed');
  assert.equal(await page.getByRole('heading', { name: 'Account sync', exact: true }).count(), 1, 'SETTINGS-43: Account sync heading sits above its box');
  assert.equal(await page.getByText('Downloads recent troubleshooting events. API keys and chat text are excluded.', { exact: true }).count(), 0, 'SETTINGS-45: export explanation is not shown inline');
  assert.equal(await page.getByRole('button', { name: 'Export diagnostics' }).count(), 0, 'SETTINGS-45: diagnostics export is not shown in Account');
  assert.equal(await page.getByText('Piano samples:', { exact: false }).count(), 0, 'SETTINGS-44: sample attribution is hidden outside MIDI');
  assert.equal(await page.getByText('AI coach', { exact: true }).isVisible(), false, 'SETTINGS-40: AI coach is not duplicated in Account');
  assert.equal(await page.getByLabel('OpenAI API key', { exact: true }).isVisible(), false, 'SETTINGS-40: API key is not duplicated in Account');
  const accountSyncClass = await page.getByRole('heading', { name: 'Account sync', exact: true }).first().locator('xpath=following-sibling::div[contains(@class, "rounded-xl")][1]').getAttribute('class');
  assert.ok(accountSyncClass && !accountSyncClass.includes('teal'), 'SETTINGS-41: account sync uses neutral styling');
  assert.equal(await page.getByText('Browser MIDI tip:', { exact: false }).isVisible(), false, 'SETTINGS-37: Browser MIDI guidance is hidden outside MIDI');
  assert.equal(await page.getByRole('button', { name: 'Chord explorer', exact: true }).count(), 0, 'SETTINGS-29: regular navigation is replaced by settings navigation');
  assert.equal(await page.getByRole('button', { name: 'Account', exact: true }).count(), 1, 'SETTINGS-29: Account settings category is in the left menu');
  await page.getByRole('button', { name: 'Diagnostics', exact: true }).click();
  await page.getByRole('heading', { name: 'Diagnostics', exact: true }).waitFor();
  assert.equal(await page.getByRole('switch', { name: 'Verbose guide logs', exact: true }).isVisible(), true, 'SETTINGS-48: verbose guide logs appears in Diagnostics');
  assert.equal(await page.getByRole('button', { name: 'Export diagnostics', exact: true }).getAttribute('title'), 'Downloads recent troubleshooting events. API keys and chat text are excluded.', 'SETTINGS-45/48: diagnostics export tooltip is in Diagnostics');
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Export diagnostics', exact: true }).count(), 0, 'SETTINGS-45: diagnostics export is hidden outside Diagnostics');
  await page.getByRole('button', { name: 'MIDI', exact: true }).click();
  await page.getByTestId('settings-section-midi').waitFor();
  assert.equal(await page.getByText('MIDI devices and playback', { exact: true }).count(), 0, 'SETTINGS-43: settings section descriptions are removed');
  assert.equal(await page.getByRole('heading', { name: 'MIDI settings', exact: true }).count(), 1, 'SETTINGS-43: MIDI heading sits above its card');
  assert.equal(await page.getByRole('button', { name: 'Export diagnostics' }).count(), 0, 'SETTINGS-45: diagnostics export is hidden outside Diagnostics');
  assert.equal(await page.getByText('Piano samples:', { exact: false }).count(), 1, 'SETTINGS-44: sample attribution appears in MIDI');
  assert.equal(await page.getByText('Browser MIDI tip:', { exact: false }).isVisible(), true, 'SETTINGS-37: Browser MIDI guidance appears in MIDI');
  const names = page.getByRole('switch', { name: 'Show note names', exact: true });
  await names.waitFor();
  const initial = await names.getAttribute('aria-checked');
  await names.click();
  await page.waitForFunction((value) =>
    document.querySelector('[role="switch"][aria-label="Show note names"]')?.getAttribute('aria-checked') !== value, initial);
  await page.reload();
  await page.getByRole('button', { name: 'MIDI', exact: true }).waitFor();
  await page.getByRole('button', { name: 'MIDI', exact: true }).click();
  await names.waitFor();
  assert.notEqual(await names.getAttribute('aria-checked'), initial, 'SETTINGS-1: note-name preference persists');
  assert.equal(await page.getByLabel('Selected MIDI piano input', { exact: true }).isDisabled(), true, 'SETTINGS-2: unavailable MIDI is disabled');
  assert.equal(await page.getByRole('switch', { name: 'Prefer connected MIDI piano for playback', exact: true }).isDisabled(), true, 'SETTINGS-5: unavailable MIDI output is disabled');
  await page.getByRole('button', { name: 'Keyboard', exact: true }).click();
  assert.equal(await page.getByText('Hold Alt/Option and press A W S E D F T G Y H U J K to play notes from C4. Add Shift to raise a note by one semitone.', { exact: true }).count(), 1, 'SETTINGS-17: computer piano shortcuts are explained');
  const settingsCard = page.getByTestId('settings-card');
  await settingsCard.waitFor();
  assert.equal(await page.getByRole('button', { name: 'AI', exact: true }).count(), 1, 'PIA-10: settings exposes an AI menu');
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  await page.getByTestId('settings-section-ai').waitFor();
  assert.equal(await page.getByRole('heading', { name: 'AI settings', exact: true }).count(), 1, 'SETTINGS-43: AI heading sits above its card');
  assert.equal(await settingsCard.getByText('AI memory', { exact: true }).isVisible(), true, 'SETTINGS-38: AI memory appears in AI settings');
  const cardStyle = (label) => settingsCard.getByText(label, { exact: true }).locator('xpath=ancestor::div[contains(@class, "rounded-xl")][1]').evaluate((element) => ({ background: getComputedStyle(element).backgroundColor, border: getComputedStyle(element).borderColor }));
  const aiCoachStyle = await cardStyle('AI coach');
  const aiMemoryStyle = await cardStyle('AI memory');
  assert.deepEqual(aiCoachStyle, aiMemoryStyle, 'SETTINGS-39: settings cards use consistent neutral colors');
  assert.equal(await settingsCard.getByRole('switch', { name: 'AI voice', exact: true }).count(), 1, 'SETTINGS-18: AI voice is inside the settings card');
  assert.equal(await settingsCard.getByRole('switch', { name: 'OpenAI real-time voice', exact: true }).count(), 1, 'SETTINGS-20: OpenAI real-time voice is inside the settings card');
  assert.equal(await settingsCard.getByRole('switch', { name: 'OpenAI transcription', exact: true }).count(), 1, 'SETTINGS-19: OpenAI transcription is inside the settings card');
  assert.equal(await page.getByRole('switch', { name: 'Show note names', exact: true }).isVisible(), false, 'SETTINGS-31: inactive settings controls are hidden');
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  assert.equal(await settingsCard.getByText('AI memory', { exact: true }).isVisible(), false, 'SETTINGS-38: AI memory is not duplicated in General settings');
  await page.getByRole('button', { name: 'Keyboard', exact: true }).click();
  assert.equal(await page.getByRole('heading', { name: 'Keyboard settings', exact: true }).count(), 1, 'SETTINGS-43: Keyboard heading sits above its card');
  await page.keyboard.press('Escape');
  await page.getByLabel('Chord name', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Global piano keyboard', { exact: true }).count(), 1, 'GLOBAL-KEYBOARD-001: keyboard remains visible after leaving Settings');

  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([
      { id: 'lyrics-song', title: 'Lyrics song', artist: 'Test', sections: [{ id: 'lyrics-section', name: 'Verse', progression: 'C G', lyrics: 'Hello world' }] },
      { id: 'transpose-song', title: 'Transpose Test', artist: 'Test', sections: [{ id: 'transpose-section', name: 'Verse', progression: 'C C/E', repeats: 1 }] },
    ]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'transpose-song' }));
  });
  await page.reload();
  assert.equal(await page.getByLabel('Global piano keyboard', { exact: true }).count(), 1, 'GLOBAL-KEYBOARD-001: keyboard is visible in Songs');
  await page.getByTestId('songs-content').waitFor();
  const transposeSection = page.locator('[data-section-id="transpose-section"]');
  await page.getByRole('button', { name: 'Transpose song up' }).click();
  await transposeSection.getByRole('button', { name: 'C#', exact: true }).waitFor();
  await transposeSection.getByRole('button', { name: 'C#/F', exact: true }).waitFor();
  assert.deepEqual(await page.evaluate(() => {
    const song = JSON.parse(localStorage.getItem('breezypiano-songs')).find((item) => item.id === 'transpose-song');
    return { offset: song.transposeOffset, progression: song.sections[0].progression };
  }), { offset: 1, progression: 'C C/E' }, 'SONG-TRANSPOSE-002/008/009: displayed root and slash bass transpose without rewriting saved chords');
  for (let step = 0; step < 11; step += 1) await page.getByRole('button', { name: 'Transpose song up' }).click();
  await page.getByText(/Transpose \+12 · pc 0 · \+1 oct/).waitFor();
  await transposeSection.getByRole('button', { name: 'C/E', exact: true }).waitFor();
  await page.reload();
  await page.getByTestId('songs-content').waitFor();
  await page.locator('[data-section-id="transpose-section"]').getByRole('button', { name: 'C/E', exact: true }).waitFor();
  assert.equal(await page.getByText(/Transpose \+12 · pc 0 · \+1 oct/).count(), 1, 'SONG-TRANSPOSE-005/006/019: octave offset wraps and persists after reload');
  await page.getByRole('button', { name: 'Reset song transpose' }).click();
  await page.locator('[data-section-id="transpose-section"]').getByRole('button', { name: 'C/E', exact: true }).waitFor();
  await page.evaluate(() => sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'lyrics-song' })));
  await page.reload();
  await page.getByTestId('songs-content').waitFor();
  const songCard = page.getByTestId('song-card');
  const songHeader = page.locator('header').first();
  assert.equal(await songCard.getByLabel('Lyrics song song name', { exact: true }).count(), 0, 'SONG-LAYOUT-003: selected song card does not duplicate the title field');
  assert.equal(await songCard.getByLabel('Lyrics song artist name', { exact: true }).count(), 0, 'SONG-LAYOUT-003: selected song card does not duplicate the artist field');
  assert.equal(await songHeader.getByLabel('Lyrics song song name', { exact: true }).inputValue(), 'Lyrics song', 'SONG-LAYOUT-003: selected song title moves into the page header');
  assert.equal(await songHeader.getByLabel('Lyrics song artist name', { exact: true }).inputValue(), 'Test', 'SONG-LAYOUT-003: selected song artist moves into the page header');
  const visualModes = page.getByLabel('Song visual mode');
  const classicNotesEnabled = process.env.NEXT_PUBLIC_ENABLE_CLASSIC_NOTES !== '0';
  const fallingNotesEnabled = process.env.NEXT_PUBLIC_ENABLE_FALLING_NOTES !== '0';
  if (!classicNotesEnabled && !fallingNotesEnabled) {
    assert.equal(await visualModes.count(), 0, 'SONG-VIEW-014: display-mode toggle is hidden when both notes modes are disabled');
  } else {
    const expectedModeCount = 1 + Number(classicNotesEnabled) + Number(fallingNotesEnabled);
    assert.equal(await visualModes.getByRole('button').count(), expectedModeCount, 'SONG-VIEW-001/013: Songs exposes only enabled display controls');
    assert.equal(await visualModes.getByLabel('Show chords').getAttribute('aria-pressed'), 'true', 'SONG-VIEW-002/003: Chords is active by default');
    if (classicNotesEnabled) {
      await visualModes.getByLabel('Show classical notes').click();
      assert.equal(await page.getByTestId('song-staff-notation').count(), 1, 'SONG-VIEW-005: Notes renders classical notation');
      assert.equal(await visualModes.getByLabel('Show classical notes').getAttribute('aria-pressed'), 'true', 'SONG-VIEW-002: Notes is visibly active');
    } else {
      assert.equal(await visualModes.getByLabel('Show classical notes').count(), 0, 'SONG-VIEW-013: Notes is hidden when disabled');
    }
    if (fallingNotesEnabled) {
      await visualModes.getByLabel('Show falling notes').click();
      assert.equal(await page.getByTestId('song-note-timeline').count(), 1, 'SONG-VIEW-006: Falling notes renders the falling timeline');
      assert.equal(await visualModes.getByLabel('Show falling notes').getAttribute('aria-pressed'), 'true', 'SONG-VIEW-002: Falling notes is visibly active');
    } else {
      assert.equal(await visualModes.getByLabel('Show falling notes').count(), 0, 'SONG-VIEW-013: Falling notes is hidden when disabled');
    }
    await visualModes.getByLabel('Show chords').click();
  }
  if (classicNotesEnabled || fallingNotesEnabled) await visualModes.getByLabel('Show chords').click();
  const firstChordInput = page.getByLabel('Add chord to Verse line 1', { exact: true });
  await firstChordInput.fill('F');
  await firstChordInput.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-chord-index="2"]') !== null);
  assert.equal(await firstChordInput.inputValue(), '', 'SONG-CHORD-ROW-010: adding a chord clears the active line input');
  await firstChordInput.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('[data-chord-row-break="true"]').length === 1);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Add chord to Verse line 2', 'SONG-CHORD-ROW-001: new line input receives focus');
  assert.equal(await page.getByLabel(/Add chord to Verse line/).count(), 2, 'SONG-CHORD-ROW-001/004: empty Enter creates a new line with its own input');
  assert.equal(await page.getByTestId('lyrics-editor').count(), 2, 'PIA-9-LYRICS-001: each chord line has one lyrics field');
  const chordRows = page.locator('[data-chord-row]');
  assert.equal(await chordRows.count(), 2, 'PIA-9-LYRICS-001/SONG-CHORD-ROW-004: each visual chord line is one row');
  assert.equal(await page.locator('[data-chord-row] [data-testid="lyrics-editor"]').count(), 2, 'PIA-9-LYRICS-001: lyrics fields sit inside their chord rows');
  assert.equal(await page.locator('[data-chord-row] [data-chord-input]').count(), 2, 'SONG-CHORD-ROW-004: each chord row contains its input');
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await chordRows.first().hover();
  assert.equal(await chordRows.first().locator('[data-chord-input]').evaluate((element) => getComputedStyle(element).opacity), '1', 'SONG-CHORD-ROW-008: hovered row shows its input');
  assert.equal(await chordRows.nth(1).locator('[data-chord-input]').evaluate((element) => getComputedStyle(element).opacity), '0', 'SONG-CHORD-ROW-008: other row input stays hidden');
  await page.getByLabel('Add chord to Verse line 2', { exact: true }).fill('Am');
  await page.getByLabel('Add chord to Verse line 2', { exact: true }).press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-chord-index="3"]') !== null);
  assert.equal(await page.locator('[data-chord-row]').nth(1).locator('[data-chord-index="3"]').count(), 1, 'SONG-CHORD-ROW-009: first chord entered on a new line stays on that line');
  assert.equal(await page.getByLabel('Add chord to Verse line 2', { exact: true }).inputValue(), '', 'SONG-CHORD-ROW-010: adding a chord clears that line input');
  await page.getByLabel('Add chord to Verse line 2', { exact: true }).press('Backspace');
  assert.equal(await page.locator('[data-chord-row-break="true"]').count(), 0, 'SONG-CHORD-ROW-006: Backspace in an empty lower-line input removes the line break');
  assert.equal(await page.getByLabel(/Add chord to Verse line/).count(), 1, 'SONG-CHORD-ROW-006: removing the break removes the empty lower-line input');
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{ id: 'lyrics-song', title: 'Lyrics song', artist: 'Test', sections: [{ id: 'lyrics-section', name: 'Verse', progression: 'C G Dm', lyrics: 'Hello world', chordRowBreaks: [1] }] }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'lyrics-song' }));
  });
  await page.reload();
  await page.getByLabel('Add chord to Verse line 1', { exact: true }).waitFor();
  assert.equal(await page.getByLabel(/Add chord to Verse line/).count(), 2, 'SONG-CHORD-ROW-004: persisted chord lines each have an Add chord input');
  assert.equal(await page.locator('[data-chord-row] [data-testid="lyrics-editor"]').count(), 2, 'PIA-9-LYRICS-001: persisted chord lines each have a lyrics field');
  await page.getByLabel('Add chord to Verse line 2', { exact: true }).press('Backspace');
  assert.equal(await page.locator('[data-chord-row-break="true"]').count(), 1, 'SONG-CHORD-ROW-005: empty lower-line input keeps the line break');
  assert.equal(await page.locator('[data-section-id="lyrics-section"] [data-lane-item]').count(), 2, 'SONG-CHORD-ROW-005: empty lower-line input removes only the adjacent chord');
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{ id: 'lyrics-song', title: 'Lyrics song', artist: 'Test', sections: [{ id: 'lyrics-section', name: 'Verse', progression: 'C G Dm', lyrics: 'Hello world', chordRowBreaks: [1] }] }]));
  });
  await page.reload();
  await page.getByLabel('Add chord to Verse line 1', { exact: true }).waitFor();
  await page.locator('[data-section-id="lyrics-section"] [data-chord-index="1"] button[aria-label="Remove G"]').click();
  assert.equal(await page.locator('[data-chord-row-break="true"]').count(), 1, 'SONG-CHORD-ROW-011: removing the first lower-line chord keeps the line break');
  assert.equal(await page.locator('[data-section-id="lyrics-section"] [data-chord-index="1"]').count(), 1, 'SONG-CHORD-ROW-011: the remaining lower-line chord stays on that line');
  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{ id: 'lyrics-song', title: 'Lyrics song', artist: 'Test', sections: [{ id: 'lyrics-section', name: 'Verse', progression: 'C G Dm', lyrics: 'Hello world', chordRowBreaks: [1] }] }]));
  });
  await page.reload();
  await page.getByLabel('Add chord to Verse line 1', { exact: true }).waitFor();
  const lowerRowChord = page.locator('[data-section-id="lyrics-section"] [data-chord-index="1"] button').first();
  await lowerRowChord.click();
  await page.keyboard.press('Backspace');
  assert.equal(await page.locator('[data-chord-row-break="true"]').count(), 0, 'SONG-CHORD-ROW-006: Backspace on the first chord of a lower line removes the line break');
  assert.equal(await page.locator('[data-section-id="lyrics-section"] [data-lane-item]').count(), 3, 'SONG-CHORD-ROW-006: Backspace on a lower-line chord keeps the chord');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => document.querySelectorAll('[data-chord-row-break="true"]').length === 1);
  await page.keyboard.press('Control+Shift+z');
  await page.waitForFunction(() => document.querySelectorAll('[data-chord-row-break="true"]').length === 0);
  assert.equal(await page.locator('[data-chord-row-break="true"]').count(), 0, 'SONG-UNDO-002: Command/Ctrl-Shift-Z redoes the row-break removal');
  await captureResponsive(page, outputDir, 'chord-rows');
  const lyrics = page.getByTestId('lyrics-editor');
  await lyrics.waitFor();
  const songsContent = page.getByTestId('songs-content');
  const songSection = page.locator('[data-section-id="lyrics-section"]');
  assert.equal(await songSection.evaluate((element) => getComputedStyle(element).borderWidth), '0px', 'SONG-LAYOUT-002: section content has no enclosing border');
  assert.equal(await lyrics.evaluate((element) => getComputedStyle(element).borderWidth), '0px', 'SONG-LAYOUT-002: lyrics surface has no enclosing border');
  const songsContentBounds = await songsContent.boundingBox();
  const songCardBounds = await songCard.boundingBox();
  const songsContentPaddingRight = await songsContent.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingRight));
  assert.ok(songsContentBounds && songCardBounds && Math.abs(songsContentBounds.x + songsContentBounds.width - songsContentPaddingRight - (songCardBounds.x + songCardBounds.width)) <= 2, `SONG-LAYOUT-001: selected song leaves an empty desktop column (${JSON.stringify({ songsContentBounds, songsContentPaddingRight, songCardBounds })})`);
  assert.equal(await lyrics.count(), 1, 'PIA-9-LYRICS-001: one lyrics field remains after merging chord lines');
  assert.equal(await lyrics.first().getAttribute('aria-label'), 'Verse lyrics line 1', 'PIA-9-LYRICS-007: lyric editor has an accessible line label');
  assert.equal(await songSection.getByText('Lyrics', { exact: true }).count(), 0, 'PIA-9-LYRICS-009: lyrics has no separate header');
  assert.equal(await songSection.getByText('Click or drag a chord into the text', { exact: true }).count(), 0, 'PIA-9-LYRICS-009: lyrics has no helper row');
  assert.equal(await lyrics.getAttribute('data-placeholder'), 'Lyrics', 'PIA-9-LYRICS-009: lyrics uses the short empty-state placeholder');
  await lyrics.fill('');
  await lyrics.click();
  await lyrics.pressSequentially('abc');
  assert.equal(await lyrics.textContent(), 'abc', 'PIA-9-LYRICS-010: sequential lyric typing preserves character order');
  const initialLyricsHeight = await lyrics.evaluate((element) => element.getBoundingClientRect().height);
  assert.ok(initialLyricsHeight < 80, `PIA-9-LYRICS-008: lyrics default to one line (${initialLyricsHeight}px)`);
  await lyrics.fill('Long lyric '.repeat(120));
  const expandedLyricsHeight = await lyrics.evaluate((element) => element.getBoundingClientRect().height);
  assert.ok(expandedLyricsHeight > initialLyricsHeight + 16, `PIA-9-LYRICS-008: lyrics expand for multiple lines (${initialLyricsHeight}px -> ${expandedLyricsHeight}px)`);
  await captureResponsive(page, outputDir, 'songs-clean');
  await lyrics.fill('Hello world');
  await lyrics.press('End');
  await lyrics.press('Enter');
  await lyrics.pressSequentially('Second line');
  await lyrics.blur();
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.id === 'lyrics-song')?.sections?.[0]?.lyrics === 'Hello world\nSecond line');
  assert.equal(await page.locator('[data-testid="lyrics-editor"]').count(), 1, 'PIA-9-LYRICS-011: multiline lyrics stay in the same lyrics field');
  assert.equal(await lyrics.innerText(), 'Hello world\nSecond line', 'PIA-9-LYRICS-011: pressing Enter preserves the lyric newline');
  await page.getByRole('button', { name: 'C', exact: true }).last().click();
  assert.equal(await lyrics.innerText(), 'Hello world\nSecond line', 'PIA-9-LYRICS-007: clicking a chord does not alter lyric text');
  assert.equal(await page.locator('[data-lyric-chord]').count(), 0, 'PIA-9-LYRICS-007: clicking a chord does not create a lyric chord label');
  await captureResponsive(page, outputDir, 'lyrics');

  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'lyrics-row-isolation-song', title: 'Lyrics row isolation', artist: 'Test',
      sections: [{ id: 'lyrics-row-isolation-section', name: 'Verse', progression: 'C G', chordRowBreaks: [1], lyrics: 'First row\nSecond row' }],
    }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'lyrics-row-isolation-song' }));
  });
  await page.reload();
  const isolatedSection = page.locator('[data-section-id="lyrics-row-isolation-section"]');
  const isolatedEditors = isolatedSection.getByTestId('lyrics-editor');
  await isolatedEditors.nth(1).waitFor();
  await isolatedEditors.nth(0).fill('First row\nFirst row continued');
  await isolatedEditors.nth(0).blur();
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.id === 'lyrics-row-isolation-song')?.sections?.[0]?.lyrics === 'First row\nFirst row continued\nSecond row');
  assert.equal(await isolatedSection.getByTestId('lyrics-editor').count(), 2, 'PIA-9-LYRICS-013: one multiline field does not create another lyrics box');
  assert.equal(await isolatedSection.getByTestId('lyrics-editor').nth(0).innerText(), 'First row\nFirst row continued', 'PIA-9-LYRICS-013: edited multiline field keeps its newline');
  assert.equal(await isolatedSection.getByTestId('lyrics-editor').nth(1).innerText(), 'Second row', 'PIA-9-LYRICS-013: adjacent lyrics field keeps its text');
  await page.screenshot({ path: `${outputDir}/lyrics-row-isolation.png`, fullPage: true });

  await captureResponsive(page, outputDir, 'settings');

  await page.evaluate(() => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'lyrics-multiline-song', title: 'Multiline lyrics', artist: 'Test',
      sections: [{ id: 'lyrics-multiline-section', name: 'Verse', progression: 'C G Am F', chordRowBreaks: [1, 2, 3], lyrics: 'top one\ntop two\nbottom one\nbottom two' }],
    }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'lyrics-multiline-song' }));
  });
  await page.reload();
  const multilineSection = page.locator('[data-section-id="lyrics-multiline-section"]');
  await multilineSection.getByTestId('lyrics-editor').nth(2).waitFor();
  await page.evaluate(() => {
    const editors = [...document.querySelectorAll('[data-section-id="lyrics-multiline-section"] [data-testid="lyrics-editor"]')];
    for (const [index, text] of [[2, 'bottom one edited'], [3, 'bottom two edited']]) {
      const editor = editors[index];
      if (!(editor instanceof HTMLElement)) throw new Error(`PIA-9-LYRICS-012: missing lyrics editor ${index}`);
      editor.focus();
      editor.textContent = text;
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      editor.blur();
    }
  });
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.id === 'lyrics-multiline-song')?.sections?.[0]?.lyrics === 'top one\ntop two\nbottom one edited\nbottom two edited');
  assert.equal(await multilineSection.getByTestId('lyrics-editor').nth(2).innerText(), 'bottom one edited', 'PIA-9-LYRICS-012: first bottom lyrics field keeps its text');
  assert.equal(await multilineSection.getByTestId('lyrics-editor').nth(3).innerText(), 'bottom two edited', 'PIA-9-LYRICS-012: second bottom lyrics field keeps its text');
  await page.screenshot({ path: `${outputDir}/lyrics-multiline-preserved.png`, fullPage: true });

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
