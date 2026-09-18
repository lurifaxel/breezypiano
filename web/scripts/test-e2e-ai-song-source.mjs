import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { startBrowser } from './browser-harness.mjs';

for (const path of ['../.env', '.env']) if (existsSync(path)) process.loadEnvFile(path);
const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) throw new Error('AI-E2E-003: set OPENAI_API_KEY in .env to run this opt-in live suite.');

const sourceUrl = 'https://tabs.ultimate-guitar.com/tab/1767559';
const expectedSections = {
  intro: ['F', 'Bb', 'F', 'C', 'F', 'Dm', 'C', 'Bb', 'F'],
  'verse 1': ['Dm', 'Bb', 'Gm/C', 'Am', 'Gm', 'Gm/C', 'F', 'Am', 'Gm7', 'Gm/C', 'Dm', 'Bb', 'G', 'Gm7', 'Dm', 'Bb', 'G', 'Bb', 'Am', 'Cm7', 'F7', 'Gm', 'Gm/C'],
  'chorus 1': ['F', 'Bb', 'F', 'C', 'F', 'Dm', 'C', 'Bb', 'F', 'C', 'Bb', 'F', 'Dm', 'Bb', 'Dm', 'C', 'F', 'Bb', 'F', 'C', 'F', 'Dm', 'C', 'Bb', 'F', 'C', 'Bb', 'F', 'Dm', 'Bb', 'F', 'C', 'F'],
};

const progression = (value) => value.replace(/[×✕]/g, 'x').split(/[\s,|]+/).filter(Boolean).map((token) => token.toLowerCase().replace(/^a#/, 'bb').replace(/\/a#$/, '/bb'));
const sectionKey = (name) => name.trim().toLowerCase();
const storedSectionProgression = (score, section) => {
  const sectionNoteIds = new Set(score.notes.filter((note) => note.sectionId === section.id).map((note) => note.id));
  return score.chordAnnotations
    .filter((annotation) => annotation.noteIds.some((noteId) => sectionNoteIds.has(noteId)))
    .sort((left, right) => left.startTick - right.startTick)
    .map((annotation) => annotation.label);
};

const harness = await startBrowser('ai-song-source');
const { browser, baseUrl } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(180_000);
  await page.addInitScript(({ key, url }) => {
    localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: key }));
    localStorage.setItem('breezypiano-songs', '[]');
    localStorage.setItem('breezypiano-ai-chat', JSON.stringify({
      chats: [{ id: 'live-ai-song-source-test', name: 'Live source eval', messages: [], createdAt: Date.now(), updatedAt: Date.now() }],
      activeChatId: 'live-ai-song-source-test',
      paneWidth: 410,
    }));
    sessionStorage.setItem('ai-song-source-url', url);
  }, { key: apiKey, url: sourceUrl });

  const responseBodies = [];
  page.on('response', (response) => {
    if (response.url().endsWith('/api/ai')) responseBodies.push(response.text().catch(() => ''));
  });

  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Open AI coach').click();
  const composer = page.getByLabel('Message AI coach');
  await composer.fill(`Create a song titled exactly "Himlen source eval" by Ted Gärdestad. Inspect this tab first: ${sourceUrl}. Use the tab's exact chord spellings for the Intro, Verse 1, and Chorus 1. Preserve those three progressions exactly when saving the song.`);
  await composer.press('Enter');

  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').some((song) => song.title === 'Himlen source eval'));
  const song = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((candidate) => candidate.title === 'Himlen source eval'));
  assert.ok(song, 'AI-E2E-003: source eval song was saved');

  const rawResponses = (await Promise.all(responseBodies)).join('\n');
  assert.match(rawResponses, /1767559/, 'AI-E2E-003: live response mentions the supplied tab URL');
  assert.match(rawResponses, /open_page|response\.web_search_call/, 'AI-E2E-003: live response performed source inspection');

  for (const [name, expected] of Object.entries(expectedSections)) {
    const section = song.score.sections.find((candidate) => sectionKey(candidate.name) === name);
    assert.ok(section, `AI-E2E-003: saved song contains ${name}`);
    assert.deepEqual(progression(storedSectionProgression(song.score, section).join(' ')), expected.map((chord) => chord.toLowerCase()), `AI-E2E-003: ${name} matches the pinned source progression`);
  }
  console.log('PASS: AI-E2E-003 source inspection and exact chord sections');
} finally {
  await harness.close();
}
