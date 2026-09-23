import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-coach');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(15_000);
  let requestCount = 0;
  await page.route('**/api/ai', async (route) => {
    const request = route.request();
    const body = JSON.parse(request.postData() ?? '{}');
    assert.equal(body.apiKey, 'test-key', 'AI-PROVIDER-005: BYOK key reaches the server route');
    if (requestCount === 0) assert.equal(body.context.activeView, 'chord-explorer', 'AI-CONTEXT-001: current view is sent');
    requestCount += 1;
    const requestText = body.messages.at(-1)?.content ?? '';
    if (body.toolOutputs?.length) {
      const actionName = body.toolOutputs.find((item) => item.type === 'function_call')?.name;
      const confirmations = {
        create_song: 'I created “AI Song” by Coach.',
        set_chord_groups: 'I updated the chord groups.',
        add_chord: 'I added the requested chords.',
        set_section_lyrics: 'I updated the section lyrics.',
        delete_song: 'I deleted the song.',
      };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: confirmations[actionName] ?? 'I completed that change.' }) });
      return;
    }
    if (requestText.includes('empty response')) {
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: [DONE]\n\n' });
      return;
    }
    if (requestText.includes('provider failure')) {
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: {"type":"error","error":{"code":"insufficient_quota","type":"invalid_request_error"}}\n\ndata: {"type":"response.failed","response":{"status":"failed","error":{"code":"insufficient_quota","type":"invalid_request_error"}}}\n\n' });
      return;
    }
    if (requestText.includes('Give this piano-coaching conversation a short name')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: requestText.includes('Second chat') ? 'Second chat' : 'Practice C' }) });
      return;
    }
    if (requestText === 'How should I practice C?') await new Promise((resolve) => setTimeout(resolve, 800));
    if (requestText.includes('Interleave two examples')) {
      const chord = { chord: 'C', description: 'First C chord explanation.', benefit: 'Hear the chord.' };
      const sequence = { name: 'C to E', notes: [{ pitch: 60, start: 0, duration: 250 }, { pitch: 64, start: 300, duration: 250 }], description: 'Second sequence explanation.', benefit: 'Hear the movement.' };
      const output = [
        { type: 'message', content: [{ type: 'output_text', text: 'First, try this chord.' }] },
        { type: 'function_call', id: 'fc_order_chord', call_id: 'call_order_chord', name: 'show_chord', arguments: JSON.stringify(chord) },
        { type: 'message', content: [{ type: 'output_text', text: 'Then, try this sequence.' }] },
        { type: 'function_call', id: 'fc_order_sequence', call_id: 'call_order_sequence', name: 'show_sequence', arguments: JSON.stringify(sequence) },
      ];
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: `data: ${JSON.stringify({ type: 'response.completed', response: { id: 'resp_interleaved', output } })}\n\ndata: [DONE]\n\n` });
      return;
    }
    if (requestText.includes('Show me C and a sequence')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'Here are both examples.', visuals: [{ type: 'chord', chord: 'C', description: 'A C major chord with a bright, stable sound.', benefit: 'It gives you a simple shape for hearing how three notes fit together.' }, { type: 'sequence', name: 'Warmup', notes: [{ pitch: 60, start: 0, duration: 250 }, { pitch: 64, start: 300, duration: 250 }], description: 'A short two-note warm-up that moves from C to E.', benefit: 'It helps your fingers find a small step with even timing.' }] }) });
      return;
    }
    if (requestText.includes('How do I play an E11')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ visuals: [{ type: 'chord', chord: 'E11', description: 'An E11 voicing with a rich, open color.', benefit: 'It helps you hear a fuller chord and practice a wider hand shape.' }] }) });
      return;
    }
    if (requestText.includes('take a C-chord')) {
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: [
        'data: {"type":"response.output_item.added","item":{"type":"function_call","id":"fc_item_1","call_id":"call_1","name":"show_chord","arguments":""}}',
        'data: {"type":"response.function_call_arguments.delta","item_id":"fc_item_1","delta":"{\\"chord\\":\\"C\\",\\"description\\":\\"A C major chord to play together.\\",\\"benefit\\":\\"It builds a clear, comfortable chord shape.\\"}"}',
        'data: {"type":"response.function_call_arguments.done","item_id":"fc_item_1","arguments":"{\\"chord\\":\\"C\\",\\"description\\":\\"A C major chord to play together.\\",\\"benefit\\":\\"It builds a clear, comfortable chord shape.\\"}"}',
        'data: {"type":"response.completed","response":{"id":"resp_1","output":[{"type":"function_call","id":"fc_item_1","call_id":"call_1","name":"show_chord","arguments":"{\\"chord\\":\\"C\\",\\"description\\":\\"A C major chord to play together.\\",\\"benefit\\":\\"It builds a clear, comfortable chord shape.\\"}"}]}}',
        'data: [DONE]',
        '',
      ].join('\n\n') });
      return;
    }
    let action;
    if (requestText.includes('make a song')) {
      action = { type: 'create_song', title: 'AI Song', artist: 'Coach', sections: [{ name: 'Verse', progression: 'C Am F G', lyrics: 'Created by the coach', chordGroups: { left: [0, 1], right: [2, 3] }, repeats: 1, chordModes: ['chord', 'chord', 'chord', 'chord'], midiSequences: [[{ pitch: 60, start: 0, duration: 400 }]] }] };
    } else if (requestText.includes('edit chord groups')) {
      const song = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((item) => item.title === 'AI Song'));
      action = { type: 'set_chord_groups', songId: song.id, sectionId: song.score.sections[0].id, left: [1, 2], right: [0, 3] };
    } else if (requestText.includes('add a tone and power chord')) {
      const song = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((item) => item.title === 'AI Song'));
      action = { type: 'add_chord', songId: song.id, sectionId: song.score.sections[0].id, chord: 'C4 C5' };
    } else if (requestText.includes('add lyrics')) {
      const song = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((item) => item.title === 'AI Song'));
      action = { type: 'set_section_lyrics', songId: song.id, sectionId: song.score.sections[0].id, lyrics: 'Edited by the coach' };
    } else if (requestText.includes('delete AI Song')) {
      action = { type: 'delete_song', songId: JSON.parse(await page.evaluate(() => localStorage.getItem('breezypiano-songs') ?? '[]'))[0]?.id };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ text: '## Start here\n\nTry a **C major chord**.', citations: [{ title: 'Piano guide', url: 'https://example.com/piano-guide' }], action }),
    });
  });
  await page.addInitScript(() => {
    const input = { id: 'ai-practice-test-input', name: 'AI practice test piano', onmidimessage: null };
    window.__breezypianoAiPracticeMidiInput = input;
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => ({ inputs: new Map([[input.id, input]]), outputs: new Map(), onstatechange: null }),
    });
    if (!sessionStorage.getItem('ai-coach-test-reset-v2')) {
      localStorage.removeItem('breezypiano-settings');
      localStorage.removeItem('breezypiano-ai-chat');
      sessionStorage.setItem('ai-coach-test-reset-v2', 'true');
    }
    window.SpeechRecognition = class {
      constructor() { window.__breezypianoRecognition = this; }
      start() {}
      stop() { this.onend?.(); }
    };
  });
  await page.goto(baseUrl);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Open AI coach').waitFor();
  assert.equal(await page.getByLabel('Open AI coach').isVisible(), true, 'AI-CHAT-001: coach is closed by default');
  await page.waitForTimeout(100);
  await page.getByLabel('Open AI coach').click();
  assert.equal(await page.getByLabel('Message AI coach').isVisible(), true, 'AI-CHAT-047: floating coach button opens the coach');
  await page.getByText('Add your OpenAI API key in Settings to start coaching.', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('OpenAI API key').count(), 0, 'AI-PROVIDER-007: coach hides key controls');
  await captureResponsive(page, outputDir, 'ai-coach-missing-key');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByLabel('Close AI coach').click().catch(() => {});
  await page.getByText('Settings', { exact: true }).last().waitFor();
  await page.getByRole('button', { name: 'Diagnostics', exact: true }).click();
  const diagnosticsDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export diagnostics' }).click();
  assert.match((await diagnosticsDownload).suggestedFilename(), /^breezypiano-diagnostics-.*\.jsonl$/, 'SETTINGS-14/LOG-008: diagnostics export is downloadable');
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  const apiKeyField = page.getByRole('textbox', { name: 'OpenAI API key' });
  assert.equal(await apiKeyField.isVisible(), true, 'SETTINGS-13: key field lives in Settings');
  await apiKeyField.fill('test-key');
  assert.equal(await page.getByRole('button', { name: 'Clear OpenAI API key' }).isVisible(), true, 'SETTINGS-13: key can be cleared');
  await page.getByRole('button', { name: 'Clear OpenAI API key' }).click();
  assert.equal(await apiKeyField.inputValue(), '', 'SETTINGS-13: clear control removes key');
  await apiKeyField.fill('test-key');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-settings') ?? '{}').openAiKey === 'test-key');
  const aiVoiceToggle = page.getByRole('switch', { name: 'AI voice' });
  assert.equal(await aiVoiceToggle.getAttribute('aria-checked'), 'false', 'AI-VOICE-001: AI voice defaults off');
  await aiVoiceToggle.click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-settings') ?? '{}').aiVoiceEnabled === true);
  await page.reload();
  await page.getByText('Settings', { exact: true }).last().waitFor();
  await page.getByLabel('Close AI coach').click().catch(() => {});
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  assert.equal(await page.getByRole('switch', { name: 'AI voice' }).getAttribute('aria-checked'), 'true', 'AI-VOICE-001: AI voice persists after reload');
  await page.getByRole('switch', { name: 'AI voice' }).click();
  const realtimeToggle = page.getByRole('switch', { name: 'OpenAI real-time voice' });
  assert.equal(await realtimeToggle.getAttribute('aria-checked'), 'false', 'AI-REALTIME-001: real-time voice defaults off');
  await realtimeToggle.click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-settings') ?? '{}').aiRealtimeEnabled === true);
  const transcriptionToggle = page.getByRole('switch', { name: 'OpenAI transcription' });
  assert.equal(await transcriptionToggle.getAttribute('aria-checked'), 'false', 'AI-TRANSCRIBE-001: browser dictation is the default');
  await page.getByLabel('Close AI coach').click().catch(() => {});
  await transcriptionToggle.click({ force: true });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-settings') ?? '{}').aiTranscriptionEnabled === true);
  await page.reload();
  await page.getByText('Settings', { exact: true }).last().waitFor();
  await page.getByLabel('Close AI coach').click().catch(() => {});
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  assert.equal(await page.getByRole('switch', { name: 'OpenAI transcription' }).getAttribute('aria-checked'), 'true', 'SETTINGS-16: OpenAI transcription persists after reload');
  const persistedTranscriptionToggle = page.getByRole('switch', { name: 'OpenAI transcription' });
  await persistedTranscriptionToggle.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await persistedTranscriptionToggle.evaluate((element) => element.click());
  assert.equal(await page.getByRole('switch', { name: 'OpenAI real-time voice' }).getAttribute('aria-checked'), 'true', 'AI-REALTIME-001: real-time voice persists after reload');
  await page.getByRole('switch', { name: 'OpenAI real-time voice' }).click();
  await page.reload();
  await page.getByText('Settings', { exact: true }).last().waitFor();
  await page.getByLabel('Close AI coach').click().catch(() => {});
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  await apiKeyField.waitFor();
  await page.waitForFunction(() => document.querySelector('#openai-api-key')?.value === 'test-key');
  assert.equal(await apiKeyField.inputValue(), 'test-key', 'SETTINGS-13: key persists after reload');
  const autoSendToggle = page.getByRole('switch', { name: 'Auto-send dictated messages' });
  assert.equal(await autoSendToggle.getAttribute('aria-checked'), 'false', 'AI-TRANSCRIBE-009: auto-send defaults off');
  await autoSendToggle.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await autoSendToggle.focus();
  await autoSendToggle.press('Space');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-settings') ?? '{}').aiAutoSendEnabled === true);
  await page.getByRole('button', { name: 'Back to app', exact: true }).click();
  await page.getByLabel('Open AI coach').click();
  await page.getByRole('complementary', { name: 'AI coach' }).waitFor();
  assert.equal(await page.getByText('OpenAI API key', { exact: true }).count(), 0, 'AI-PROVIDER-007: coach hides key content when configured');
  const composer = page.getByLabel('Message AI coach');
  const firstUserMessage = page.getByTestId('user-message').first();
  assert.equal(await firstUserMessage.count(), 0, 'AI-CHAT-061: no user message exists before sending');
  const listeningButton = page.getByRole('button', { name: 'Transcribe voice' });
  await composer.click();
  const focusedComposerClass = await composer.getAttribute('class');
  assert.match(focusedComposerClass ?? '', /focus-visible:border-amber-300/, 'UI-INPUT-001: focused chat input uses the active shard border treatment');
  assert.doesNotMatch(focusedComposerClass ?? '', /focus-visible:border-ring|focus-visible:ring-ring/, 'UI-INPUT-002: focused chat input removes the default focus ring');
  await composer.pressSequentially('How should I practice C?');
  assert.equal(await composer.inputValue(), 'How should I practice C?', 'AI-CHAT-006: composer accepts text');
  await composer.press('Shift+Enter');
  assert.equal(await composer.inputValue(), 'How should I practice C?\n', 'AI-CHAT-013: Shift+Enter inserts a newline');
  const requestSeen = page.waitForRequest('**/api/ai');
  const firstAssistantResponse = page.waitForResponse((response) => {
    if (!response.url().includes('/api/ai')) return false;
    const requestText = JSON.parse(response.request().postData() ?? '{}').messages?.at(-1)?.content ?? '';
    return requestText === 'How should I practice C?';
  });
  await composer.press('Enter');
  await requestSeen;
  await page.getByRole('button', { name: 'Rename chat Practice C' }).waitFor();
  assert.equal(await page.getByText('Try a C major chord.', { exact: true }).count(), 0, 'AI-CHAT-074: chat title updates before the assistant response completes');
  await firstAssistantResponse;
  const userLayout = await page.getByTestId('user-message').first().evaluate((element) => ({ left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right, parentLeft: element.parentElement?.getBoundingClientRect().left, parentRight: element.parentElement?.getBoundingClientRect().right }));
  assert.equal(userLayout.parentRight - userLayout.right <= 16.1, true, 'AI-CHAT-061: user messages align right');
  assert.equal(userLayout.right - userLayout.left < userLayout.parentRight - userLayout.parentLeft - 16, true, 'AI-CHAT-061: user messages shrink to their content');
  await page.waitForFunction(() => window.localStorage.getItem('breezypiano-ai-chat')?.includes('Try a **C major chord**.') === true);
  const liveCitation = page.getByRole('link', { name: 'Piano guide', exact: true }).first();
  await liveCitation.waitFor();
  assert.equal(await liveCitation.getAttribute('href'), 'https://example.com/piano-guide', 'AI-SEARCH-002: citations appear in chat');
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => window.localStorage.getItem('breezypiano-ai-chat')?.includes('Try a **C major chord**.') === true);
  await page.getByLabel('Open AI coach').click();
  await page.getByRole('complementary', { name: 'AI coach' }).waitFor();
  assert.equal(await page.getByLabel('Close AI coach').isVisible(), true, 'AI-CHAT-005: chat persists after reload');
  assert.equal(await page.evaluate(() => window.localStorage.getItem('breezypiano-ai-chat')?.includes('https://example.com/piano-guide') === true), true, 'AI-SEARCH-002: citation URL persists with the chat');
  await composer.fill('Show me C and a sequence');
  await composer.press('Enter');
  await page.getByLabel('AI playing examples').waitFor();
  const playingExamples = page.getByLabel('AI playing examples').last();
  assert.equal(await playingExamples.getByLabel('Play C').count(), 1, 'AI-CHAT-053: chat shows a reusable chord visual');
  assert.equal(await playingExamples.getByLabel('Replay Warmup').count(), 1, 'AI-CHAT-054: sequence visual can be replayed');
  assert.equal(await playingExamples.getByLabel('AI sequence keyboard').count() >= 1, true, 'AI-CHAT-053: sequence visual reuses the piano keyboard');
  assert.equal(await playingExamples.getByText('A C major chord with a bright, stable sound.', { exact: true }).count(), 1, 'AI-CHAT-115: chord visual explains what it plays');
  assert.equal(await playingExamples.getByText('It helps your fingers find a small step with even timing.', { exact: true }).count(), 1, 'AI-CHAT-115: sequence visual explains its benefit');
  assert.equal(await playingExamples.getByLabel('AI sequence notes').count(), 0, 'AI-CHAT-114: sequence visual omits raw note and timing chips');
  assert.equal(await playingExamples.getByText('Ready to play', { exact: true }).count(), 0, 'AI-CHAT-114: sequence visual omits ready status');
  await composer.fill('Interleave two examples');
  await composer.press('Enter');
  const interleavedMessage = page.locator('[aria-label="AI coach"] [data-testid="assistant-message"]').last();
  const interleavedExamples = interleavedMessage.getByLabel('AI playing examples');
  await interleavedMessage.getByText('First, try this chord.', { exact: true }).waitFor();
  await interleavedMessage.getByLabel('AI sequence keyboard', { exact: true }).waitFor();
  const renderedParts = await interleavedExamples.evaluate((element) => [...element.children].map((child) => child.innerText));
  assert.ok(renderedParts[0]?.includes('First, try this chord.') && renderedParts[1]?.includes('First C chord explanation.') && renderedParts[2]?.includes('Then, try this sequence.') && renderedParts[3]?.includes('Second sequence explanation.'), `AI-CHAT-138: interleaved assistant parts preserve provider order (${JSON.stringify(renderedParts)})`);
  await page.waitForFunction(() => typeof window.__breezypianoAiPracticeMidiInput?.onmidimessage === 'function');
  const sendPracticeNote = (status, note) => page.evaluate(({ status, note }) => window.__breezypianoAiPracticeMidiInput.onmidimessage({ data: [status, note, status === 0x90 ? 100 : 0] }), { status, note });
  for (const note of [60, 64, 67]) await sendPracticeNote(0x90, note);
  const interleavedChord = interleavedMessage.getByLabel('C AI keyboard');
  await interleavedChord.locator('[data-active="true"]').first().waitFor();
  assert.equal(await interleavedChord.locator('[data-active="true"]').count(), 3, 'AI-CHAT-130: active practice notes reach the interleaved chord visual');
  for (const note of [60, 64, 67]) await sendPracticeNote(0x80, note);
  await interleavedMessage.getByTestId('ai-visual-feedback').waitFor();
  assert.equal(await interleavedMessage.getByTestId('ai-visual-feedback').count(), 1, 'AI-CHAT-130: practice feedback reaches the interleaved visual instance');
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/ai-coach-interleaved-practice.png`, fullPage: true });
  await composer.fill('How do I play an E11?');
  await composer.press('Enter');
  const e11Examples = page.getByLabel('AI playing examples').last();
  const e11PlayButton = e11Examples.getByRole('button', { name: 'Play E11' });
  await e11PlayButton.waitFor();
  const globalActiveBeforeInlinePlayback = await page.getByLabel('Global piano keyboard').locator('[data-active="true"]').count();
  await e11PlayButton.click();
  await page.waitForTimeout(100);
  assert.equal(await page.getByLabel('Global piano keyboard').locator('[data-active="true"]').count(), globalActiveBeforeInlinePlayback, 'AI-CHAT-111: inline playback does not light the global keyboard');
  assert.equal(await page.getByText('I could not get a useful answer. Try rephrasing your request and send it again.', { exact: true }).count(), 0, 'AI-CHAT-075: visual-only chord response is not shown as empty');
  await composer.fill('Show me how to take a C-chord');
  await composer.press('Enter');
  await page.getByLabel('AI playing examples').last().getByRole('button', { name: 'Play C' }).waitFor();
  assert.equal(await page.getByText('I could not get a useful answer. Try rephrasing your request and send it again.', { exact: true }).count(), 0, 'AI-CHAT-106: streamed visual-only chord response is not shown as empty');
  await captureResponsive(page, outputDir, 'ai-coach-expanded');
  await page.getByRole('button', { name: 'Edit message' }).first().click();
  const inlineEditor = page.getByLabel('Edit message input');
  assert.equal(await inlineEditor.inputValue(), 'How should I practice C?', 'AI-CHAT-017: edit control opens inside the previous message bubble');
  assert.equal(await composer.inputValue(), '', 'AI-CHAT-017: bottom composer remains separate from inline editing');
  await inlineEditor.fill('Revised C practice');
  await inlineEditor.press('Escape');
  assert.equal(await page.getByText('How should I practice C?', { exact: true }).count(), 1, 'AI-CHAT-049: Escape cancels inline editing');
  await page.getByRole('button', { name: 'Edit message' }).first().click();
  await page.getByLabel('Edit message input').fill('Revised C practice');
  const editedRequest = page.waitForRequest('**/api/ai');
  await page.getByLabel('Edit message input').press('Enter');
  await editedRequest;
  await page.waitForFunction(() => window.localStorage.getItem('breezypiano-ai-chat')?.includes('Revised C practice') === true);
  await page.getByRole('button', { name: 'New chat' }).click();
  assert.equal(await page.getByRole('button', { name: 'Rename chat New AI chat' }).isVisible(), true, 'AI-CHAT-026: new chat is empty and selected');
  await composer.fill('Second chat');
  const secondRequest = page.waitForRequest('**/api/ai');
  await composer.press('Enter');
  await secondRequest;
  await page.getByRole('button', { name: 'Open chat list' }).click();
  await page.getByRole('menu', { name: 'Previous chats' }).waitFor();
  await page.getByRole('menuitem').filter({ hasText: 'Practice C' }).waitFor();
  await page.getByRole('menuitem').filter({ hasText: 'Second chat' }).waitFor();
  assert.equal(await page.getByRole('menuitem').filter({ hasText: 'Practice C' }).count(), 1, 'AI-CHAT-024: previous chat appears in switcher');
  assert.equal(await page.getByRole('menuitem').filter({ hasText: 'Second chat' }).count(), 1, 'AI-CHAT-033: AI names the new chat');
  await page.getByRole('menu', { name: 'Previous chats' }).locator('button').filter({ hasText: 'Practice C' }).first().click();
  await page.getByRole('button', { name: 'Open chat list' }).click();
  await page.getByRole('menu', { name: 'Previous chats' }).getByRole('button', { name: 'Delete chat Second chat' }).click();
  await page.getByRole('dialog', { name: 'Confirm chat deletion' }).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  await page.getByRole('button', { name: 'Delete chat Second chat' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByLabel('Resize AI coach').waitFor();
  const resizeHandle = page.getByLabel('Resize AI coach');
  const resizeBox = await resizeHandle.boundingBox();
  if (!resizeBox) throw new Error('Resize handle was not visible.');
  await page.mouse.move(resizeBox.x + 1, resizeBox.y + 300);
  await page.mouse.down();
  await page.mouse.move(resizeBox.x - 180, resizeBox.y + 300);
  await page.mouse.up();
  const resizedPaneWidth = await page.getByRole('complementary', { name: 'AI coach' }).evaluate((element) => getComputedStyle(element).width);
  assert.notEqual(resizedPaneWidth, '410px', 'AI-CHAT-038: desktop pane resizes');
  await page.getByLabel('Close AI coach').click();
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Open AI coach').waitFor();
  await page.getByLabel('Open AI coach').click();
  await page.getByRole('complementary', { name: 'AI coach' }).waitFor();
  assert.equal(await page.getByRole('complementary', { name: 'AI coach' }).evaluate((element) => getComputedStyle(element).width), resizedPaneWidth, 'AI-CHAT-112: chat pane width persists across reloads');
  await composer.fill('Please make a song');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').some((song) => song.title === 'AI Song'));
  const creationConfirmation = page.getByText('I created “AI Song” by Coach.', { exact: true });
  await creationConfirmation.waitFor();
  assert.equal(await creationConfirmation.isVisible(), true, 'AI-CHAT-060: song creation uses a natural confirmation');
  assert.equal(await page.locator('[aria-label="AI coach"] .mr-4:empty').evaluateAll((elements) => elements.filter((element) => getComputedStyle(element).display !== 'none').length), 0, 'AI-CHAT-059: completed responses do not leave visible empty assistant bubbles');
  const createdSong = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.title === 'AI Song'));
  assert.deepEqual(createdSong.score.chordAnnotations.map((annotation) => annotation.label), ['C', 'Am', 'F', 'G'], 'AI-COACH-006: AI-created song includes its chord annotations');
  assert.equal(createdSong.score.sections[0].lyrics, 'Created by the coach', 'AI-COACH-012: AI-created song preserves section lyrics');
  assert.deepEqual(createdSong.score.sections[0].chordGroups, { left: [0, 1], right: [2, 3] }, 'AI-COACH-015: AI-created song preserves hand chord groups');
  assert.equal(createdSong.score.notes.find((note) => note.pitch.midi === 60).durationTicks, 640, 'AI-COACH-006: AI-created song includes sequence timing');
  assert.equal(await page.getByText('I could not get a useful answer. Try rephrasing your request and send it again.', { exact: true }).count(), 0, 'AI-CHAT-050: creation action does not show an empty-response notice');
  await composer.fill('Please edit chord groups');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.title === 'AI Song')?.score?.sections[0]?.chordGroups?.left?.join(',') === '1,2');
  const groupedSong = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.title === 'AI Song'));
  assert.deepEqual(groupedSong.score.sections[0].chordGroups, { left: [1, 2], right: [0, 3] }, 'AI-COACH-014: AI edits both hand chord groups');
  await composer.fill('Please add a tone and power chord');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.title === 'AI Song')?.score?.chordAnnotations?.some((annotation) => annotation.label.toLowerCase() === 'c4') === true);
  const addedExpressions = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.title === 'AI Song')?.score);
  assert.deepEqual(addedExpressions.chordAnnotations.slice(-2).map((annotation) => annotation.label.toLowerCase()), ['c4', 'c5'], 'AI-COACH-016/SONG-ADD-011: AI adds a scientific tone and power chord');
  await page.getByText('c4', { exact: true }).waitFor();
  await page.locator('[data-chord-lane]').getByRole('button', { name: 'C5', exact: true }).waitFor();
  await composer.fill('Please add lyrics to this section');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.title === 'AI Song')?.score?.sections[0]?.lyrics === 'Edited by the coach');
  const editedSong = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').find((song) => song.title === 'AI Song'));
  assert.equal(editedSong.score.sections[0].lyrics, 'Edited by the coach', 'AI-COACH-013: replacing lyrics updates canonical section metadata');
  await page.getByLabel('Close AI coach').click();
  await page.getByTestId('left-hand-group').waitFor();
  await page.getByTestId('right-hand-group').waitFor();
  await captureResponsive(page, outputDir, 'ai-coach-chord-groups');
  assert.equal(await page.getByRole('button', { name: 'Show chords' }).count(), 1, 'SONG-VIEW-001: Songs view exposes Chords');
  assert.equal(await page.getByRole('button', { name: 'Show classical notes' }).count(), 1, 'SONG-VIEW-001: Songs view exposes Notes');
  assert.equal(await page.getByRole('button', { name: 'Show falling notes' }).count(), 1, 'SONG-VIEW-001: Songs view exposes Falling notes');
  assert.equal(await page.getByLabel('Global piano keyboard', { exact: true }).count(), 1, 'SONG-VIEW-011: Songs view uses the global keyboard');
  assert.equal(await page.getByRole('button', { name: 'Show chords' }).getAttribute('aria-pressed'), 'true', 'SONG-VIEW-002/003: Chords is active by default');
  await page.getByLabel('Open AI coach').click();
  await composer.fill('Please delete AI Song');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  assert.equal(await page.getByText('Confirm deletion', { exact: true }).isVisible(), true, 'AI-SAFETY-001: destructive action requests confirmation');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]').some((song) => song.title === 'AI Song')), true, 'AI-SAFETY-001: cancellation preserves data');
  await composer.fill('Please delete AI Song');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction(() => !JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').some((song) => song.title === 'AI Song'));
  await composer.fill('Please test an empty response');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByText('I could not get a useful answer. Try rephrasing your request and send it again.', { exact: true }).waitFor();
  assert.equal(await page.getByText('…', { exact: true }).count(), 0, 'AI-CHAT-009: empty stream does not leave a loading placeholder');
  const emptyNoticeCount = await page.getByText('I could not get a useful answer. Try rephrasing your request and send it again.', { exact: true }).count();
  await composer.fill('Please test a provider failure');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('alert').filter({ hasText: 'no remaining quota' }).waitFor();
  assert.equal(await page.getByText('I could not get a useful answer. Try rephrasing your request and send it again.', { exact: true }).count(), emptyNoticeCount, 'AI-CHAT-010: provider stream failure is not mislabeled as empty');
  await listeningButton.evaluate((element) => element.click());
  await page.getByRole('button', { name: 'Stop transcription' }).waitFor();
  const autoSendRequest = page.waitForRequest('**/api/ai');
  await page.evaluate(() => window.__breezypianoRecognition?.onresult?.({ resultIndex: 0, results: [[{ transcript: 'Send this dictated message' }]] }));
  await autoSendRequest;
  assert.equal(await composer.inputValue(), '', 'AI-TRANSCRIBE-009: dictated text auto-sends after silence');
  await page.getByRole('button', { name: 'Stop transcription' }).evaluate((element) => element.click());
  await listeningButton.waitFor();
  await page.getByLabel('Close AI coach').click();
  assert.equal(await page.getByLabel('Open AI coach').isVisible(), true, 'AI-CHAT-002: desktop panel collapses');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Open AI coach').click();
  await page.getByLabel('Close AI coach').click();
  assert.equal(await page.getByLabel('Open AI coach').isVisible(), true, 'AI-CHAT-003: mobile full-screen coach can close');
  console.log('PASS: AI-CHAT-001/002/005/047 and AI-CONTEXT-001');
} finally {
  await harness.close();
}
