import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-voice');
const { browser, baseUrl, outputDir } = harness;
try {
  const invalidUpload = new FormData();
  invalidUpload.set('file', new Blob(['audio'], { type: 'audio/webm' }), 'voice.webm');
  const invalidUploadResponse = await fetch(baseUrl + '/api/ai/transcribe', { method: 'POST', body: invalidUpload });
  assert.ok([401, 502].includes(invalidUploadResponse.status),
    'AI-VOICE-006: application route rejects missing or unavailable credentials');
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  await page.addInitScript(() => {
    localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: 'test-key', aiTranscriptionEnabled: true }));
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
  const transcript = 'How do I play C major?';
  let chatRequests = 0;
  page.on('request', (request) => { if (request.url().endsWith('/api/ai')) chatRequests++; });
  await page.route('**/api/ai/transcribe', async (route) => {
    uploads++;
    assert.match(route.request().headers()['content-type'], /multipart\/form-data/);
    assert.match(route.request().postDataBuffer().toString(), /name="file"; filename="dictation\.webm"/);
    await route.fulfill({ json: { text: transcript } });
  });
  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Open AI coach').click();
  const coach = page.getByRole('complementary', { name: 'AI coach' });
  await coach.waitFor();
  await page.waitForFunction(() => document.querySelector('[aria-label="AI coach"]')?.getAttribute('data-chat-hydrated') === 'true');
  const composer = page.getByLabel('Message AI coach');
  await composer.fill('Please explain:');
  await page.getByLabel('Transcribe voice', { exact: true }).click();
  assert.equal(await page.getByText('Voice transcription is not supported in this browser.', { exact: true }).count(), 0,
    'AI-VOICE-001: browsers without SpeechRecognition can record voice');
  await page.getByLabel('Stop transcription', { exact: true }).waitFor();
  await captureResponsive(page, outputDir, 'voice-recording');
  await page.getByLabel('Stop transcription', { exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Message AI coach"]')?.value === 'Please explain: How do I play C major?');
  assert.equal(uploads, 1, 'AI-VOICE-002: stopping submits one recording');
  assert.equal(await page.evaluate(() => window.voiceStream.getTracks().every((track) => track.readyState === 'ended')), true,
    'AI-VOICE-003: stopping releases microphone tracks');
  await captureResponsive(page, outputDir, 'voice-transcribed');
  assert.equal(chatRequests, 0, 'AI-VOICE-002: transcription never sends the message');
  console.log('PASS: AI-VOICE-001/002/003/005');
} finally {
  await harness.close();
}
