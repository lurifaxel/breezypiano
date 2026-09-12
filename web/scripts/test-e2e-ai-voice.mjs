import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-voice');
const { browser, baseUrl, outputDir } = harness;
try {
  const invalidUpload = new FormData();
  invalidUpload.set('file', new Blob(['audio'], { type: 'audio/webm' }), 'voice.webm');
  assert.equal((await fetch(baseUrl + '/api/ai/transcribe', { method: 'POST', body: invalidUpload })).status, 401,
    'AI-VOICE-006: application route parses multipart and requires a key');
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  await page.addInitScript(() => {
    localStorage.setItem('pianopal-settings', JSON.stringify({ openAiKey: 'test-key' }));
    window.SpeechRecognition = undefined;
    window.webkitSpeechRecognition = undefined;
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const source = audio.createOscillator();
      const destination = audio.createMediaStreamDestination();
      source.connect(destination);
      source.start();
      window.voiceStream = destination.stream;
      return destination.stream;
    };
  });
  let uploads = 0;
  let transcript = 'How do I play C major?';
  let finishUpload;
  let holdUpload = false;
  let chatRequests = 0;
  page.on('request', (request) => { if (request.url().endsWith('/api/ai')) chatRequests++; });
  await page.route('**/api/ai/transcribe', async (route) => {
    uploads++;
    assert.match(route.request().headers()['content-type'], /multipart\/form-data/);
    assert.match(route.request().postDataBuffer().toString(), /name="file"; filename="voice.webm"/);
    if (holdUpload) await new Promise((resolve) => { finishUpload = resolve; });
    await route.fulfill({ json: { text: transcript } });
  });
  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  assert.equal(await page.getByText('Voice transcription is not supported in this browser.', { exact: true }).count(), 0,
    'AI-VOICE-001: browsers without SpeechRecognition can record voice');
  await page.getByLabel('Stop transcription', { exact: true }).waitFor();
  await captureResponsive(page, outputDir, 'voice-recording');
  await page.getByLabel('Stop transcription', { exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Message AI coach"]')?.value === 'How do I play C major?');
  assert.equal(uploads, 1, 'AI-VOICE-002: stopping submits one recording');
  assert.equal(await page.evaluate(() => window.voiceStream.getTracks().every((track) => track.readyState === 'ended')), true,
    'AI-VOICE-003: stopping releases microphone tracks');
  await captureResponsive(page, outputDir, 'voice-transcribed');
  assert.equal(chatRequests, 0, 'AI-VOICE-002: transcription never sends the message');
  const composer = page.getByLabel('Message AI coach');
  await composer.fill('Please explain:');
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  await page.getByLabel('Stop transcription', { exact: true }).waitFor();
  await page.getByLabel('Stop transcription', { exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Message AI coach"]')?.value === 'Please explain: How do I play C major?');

  // A browser permission failure must leave the draft and retry control usable.
  await page.evaluate(() => {
    window.getVoiceMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Microphone access was denied' }).waitFor();
  assert.equal(await composer.inputValue(), 'Please explain: How do I play C major?', 'AI-VOICE-004: permission failure preserves the draft');
  await captureResponsive(page, outputDir, 'voice-permission-error');
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = window.getVoiceMedia; });

  // Empty provider text is retryable without destroying the draft.
  transcript = '';
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  await page.getByLabel('Stop transcription', { exact: true }).waitFor();
  await page.getByLabel('Stop transcription', { exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'No speech was detected' }).waitFor();
  assert.equal(await composer.inputValue(), 'Please explain: How do I play C major?', 'AI-VOICE-004: empty transcript preserves the draft');
  transcript = 'Try a G chord.';

  // Closing while recording discards audio and releases the microphone.
  const uploadsBeforeClose = uploads;
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  await page.getByLabel('Stop transcription', { exact: true }).waitFor();
  await page.getByLabel('Close AI coach').click();
  await page.waitForFunction(() => window.voiceStream.getTracks().every((track) => track.readyState === 'ended'));
  await page.getByLabel('Open AI coach').click();
  assert.equal(uploads, uploadsBeforeClose, 'AI-VOICE-003: closing discards the recording');

  // A late permission grant after closing must also release the microphone.
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => {
      window.grantVoice = async () => resolve(await window.getVoiceMedia());
    });
  });
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Waiting for microphone' }).waitFor();
  await page.getByLabel('Close AI coach').click();
  await page.evaluate(() => window.grantVoice());
  await page.waitForFunction(() => window.voiceStream.getTracks().every((track) => track.readyState === 'ended'));
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = window.getVoiceMedia; });
  await page.getByLabel('Open AI coach').click();

  // Switching chats during an upload must ignore its eventual transcript.
  holdUpload = true;
  await composer.fill('Keep this draft');
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  await page.getByLabel('Stop transcription', { exact: true }).waitFor();
  await page.getByLabel('Stop transcription', { exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Transcribing' }).waitFor();
  await captureResponsive(page, outputDir, 'voice-transcribing');
  assert.equal(typeof finishUpload, 'function', 'AI-VOICE-005: upload has started');
  await page.getByRole('button', { name: 'New chat', exact: true }).click();
  finishUpload();
  holdUpload = false;
  await page.getByRole('status').filter({ hasText: 'Transcribing' }).waitFor({ state: 'hidden' });
  assert.equal(await composer.inputValue(), 'Keep this draft', 'AI-VOICE-003: stale transcript does not enter the new chat');

  await page.clock.install();
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  await page.getByLabel('Stop transcription', { exact: true }).waitFor();
  await page.clock.fastForward(60_000);
  await page.waitForFunction(() => document.querySelector('[aria-label="Message AI coach"]')?.value === 'Keep this draft Try a G chord.');
  assert.equal(await page.evaluate(() => window.voiceStream.getTracks().every((track) => track.readyState === 'ended')), true,
    'AI-VOICE-005: automatic stop releases the microphone');
  console.log('PASS: AI-VOICE-001/002/003/004/005');
} finally {
  await harness.close();
}
