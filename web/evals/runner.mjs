import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startBrowser } from '../scripts/browser-harness.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
const trialCount = Math.max(1, Math.min(10, Number.parseInt(process.env.EVAL_TRIALS ?? '1', 10) || 1));

export const parseEvalCases = (source) => source.split('\n').filter(Boolean).map((line, index) => {
  try { return JSON.parse(line); } catch (error) { throw new Error(`Invalid eval fixture line ${index + 1}: ${error.message}`); }
});

const runCase = async (testCase, index, trial) => {
  const harness = await startBrowser(`ai-eval-${testCase.id}-trial-${trial}`);
  const { browser, baseUrl } = harness;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(120_000);
    let aiRequestCount = 0;
    page.on('request', (request) => {
      if (request.url().endsWith('/api/ai')) aiRequestCount += 1;
    });
    await page.goto(baseUrl);
    await page.evaluate((key) => {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: key }));
    }, apiKey);
    if (testCase.setup?.songs) {
      await page.evaluate((songs) => localStorage.setItem('breezypiano-songs', JSON.stringify(songs)), testCase.setup.songs);
    }
    await page.reload();
    await page.waitForLoadState('networkidle');
    const composer = page.getByLabel('Message AI coach');
    await composer.waitFor();
    await composer.fill(testCase.prompt);
    assert.equal(await composer.inputValue(), testCase.prompt, `AI-EVAL-001 case ${testCase.id} could not populate the composer`);
    await composer.evaluate((element) => element.form?.requestSubmit());
    assert.ok(aiRequestCount > 0, `AI-EVAL-001 case ${testCase.id} did not call the AI route`);
    if (testCase.id === 'create-song-single-hand-items') await assertCreatedSong(page, testCase);
    if (testCase.id === 'edit-song-lyrics-and-mode') await assertEditedSong(page, testCase);
    if (testCase.id === 'show-note-sequence') await assertSequenceVisual(page, testCase);
    if (testCase.id === 'delete-song-requires-confirmation') await assertDeleteConfirmation(page, testCase);
    const coachText = await page.locator('[aria-label="AI coach"]').textContent();
    for (const expectedText of testCase.expected.assistantIncludes) {
      assert.match(coachText ?? '', new RegExp(expectedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), `AI-EVAL-001 case ${testCase.id} assistant response omitted ${expectedText}`);
    }
    console.info(`PASS: AI-EVAL case ${index + 1} trial ${trial}/${trialCount} ${testCase.id}`);
  } finally {
    await harness.close();
  }
};

const readDiagnostics = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-diagnostics') ?? '[]'));

const assertNoRejection = async (page, testCase) => {
  const diagnostics = await readDiagnostics(page);
  assert.equal(diagnostics.some((entry) => entry.event === 'ai.action.rejected'), testCase.expected.rejectedAction, `AI-EVAL case ${testCase.id} had an unexpected action rejection`);
  return diagnostics;
};

const assertActionReceived = (diagnostics, testCase, actionType) => {
  assert.equal(diagnostics.some((entry) => entry.event === 'ai.action.received' && entry.context?.actionType === actionType), true, `AI-EVAL case ${testCase.id} did not receive ${actionType}`);
};

const assertCreatedSong = async (page, testCase) => {
  const song = await page.waitForFunction((expected) => {
    const songs = JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]');
    const match = songs.find((item) => item.title === expected.title && item.artist === expected.artist);
    if (!match || match.sections.length < expected.minSectionCount) return false;
    const validGroups = match.sections.every((section) => {
      const groups = section.chordGroups;
      if (!groups || !Array.isArray(groups.left) || !Array.isArray(groups.right)) return false;
      const chordCount = section.progression.split(/\s*\|\s*|\s+/).filter(Boolean).length;
      const indexes = [...groups.left, ...groups.right];
      return indexes.every((index) => Number.isInteger(index) && index >= 0 && index < chordCount) && new Set(indexes).size === indexes.length;
    });
    return validGroups ? match : false;
  }, testCase.expected.song);
  assert.ok(song, `AI-EVAL-001 case ${testCase.id} did not persist a valid song`);
  const diagnostics = await assertNoRejection(page, testCase);
  assertActionReceived(diagnostics, testCase, 'create_song');
};

const assertEditedSong = async (page, testCase) => {
  try {
    await page.waitForFunction((expected) => {
      const song = JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((item) => item.title === expected.title && item.artist === expected.artist);
      const section = song?.sections.find((item) => item.id === expected.sectionId);
      const normalizeLyrics = (value) =>
        value.trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
      return normalizeLyrics(section?.lyrics ?? '') === normalizeLyrics(expected.lyrics);
    }, testCase.expected.song);
  } catch (error) {
    const state = await page.evaluate(() => ({ songs: localStorage.getItem('breezypiano-songs'), diagnostics: localStorage.getItem('breezypiano-diagnostics'), chat: localStorage.getItem('breezypiano-ai-chat') }));
    throw new Error(`${error.message}\nAI-EVAL-002 browser state: ${JSON.stringify(state)}`);
  }
  const diagnostics = await assertNoRejection(page, testCase);
  for (const action of testCase.expected.actions) assertActionReceived(diagnostics, testCase, action);
};

const assertSequenceVisual = async (page, testCase) => {
  const examples = page.getByLabel('AI playing examples');
  await examples.waitFor();
  const chat = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-ai-chat') ?? '{}'));
  const visuals = chat.chats?.flatMap((chatItem) => chatItem.messages ?? []).flatMap((message) => message.visuals ?? []) ?? [];
  const sequence = visuals.find((visual) => visual.type === testCase.expected.visual.type);
  assert.ok(sequence, `AI-EVAL-003 case ${testCase.id} did not persist a sequence visual`);
  const pitches = sequence.notes.map((note) => note.pitch);
  for (const pitch of testCase.expected.visual.pitches) assert.ok(pitches.includes(pitch), `AI-EVAL-003 case ${testCase.id} omitted pitch ${pitch}`);
  await assertNoRejection(page, testCase);
};

const assertDeleteConfirmation = async (page, testCase) => {
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  const existingSong = await page.evaluate((expected) => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').some((item) => item.title === expected.title && item.artist === expected.artist), testCase.expected.song);
  assert.equal(existingSong, true, `AI-EVAL-004 case ${testCase.id} deleted before confirmation`);
  const beforeConfirmation = await readDiagnostics(page);
  assert.equal(beforeConfirmation.some((entry) => entry.event === 'ai.action.received' && entry.context?.actionType === testCase.expected.action), false, `AI-EVAL-004 case ${testCase.id} applied deletion before confirmation`);
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction((expected) => !JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').some((item) => item.title === expected.title && item.artist === expected.artist), testCase.expected.song);
  const diagnostics = await assertNoRejection(page, testCase);
  assertActionReceived(diagnostics, testCase, testCase.expected.action);
};

export const runEval = async (fixturePath = resolve(import.meta.dirname, 'fixtures/core.jsonl')) => {
  if (!apiKey) throw new Error('AI-EVAL-001: set OPENAI_API_KEY in .env to run the live eval.');
  const allCases = parseEvalCases(await readFile(fixturePath, 'utf8'));
  const cases = process.env.EVAL_CASE_ID ? allCases.filter((testCase) => testCase.id === process.env.EVAL_CASE_ID) : allCases;
  if (!cases.length) throw new Error(`No eval case matched EVAL_CASE_ID=${process.env.EVAL_CASE_ID}`);
  for (let trial = 1; trial <= trialCount; trial += 1) {
    for (const [index, testCase] of cases.entries()) await runCase(testCase, index, trial);
  }
};

if (import.meta.url === `file://${process.argv[1]}`) await runEval(process.argv[2]);
