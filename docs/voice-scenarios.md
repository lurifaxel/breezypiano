# Continuous voice regression scenarios

PIA-38 supplies audio labels, PIA-39 exercises session behavior, and PIA-40 supplies correlated diagnostic evidence.
These checks extend the existing virtual microphone harness and local diagnostics.

## Evidence boundaries

Browser tests use Chromium microphone capture, the AudioWorklet, adaptive voice detection, segmentation, and real WAV uploads.
Transcription and command responses are deterministic mocks. They never establish provider accuracy.

The shared manifest lives at `web/tests/fixtures/voice-activity/manifest.json`.
Each scenario declares PCM format, capture boundaries, expected clip endings, and reference transcript availability.
Compositions reference existing files with explicit trimming, gain, repetition, and silence.
Generated audio stays under ignored `web/artifacts/` directories.

`referenceTranscripts: null` means nobody has reviewed the spoken words for transcription scoring.
`mockTranscripts` supplies browser responses and must never be treated as an acoustic reference.

## Scenario matrix

| Audio scenario | Expected clips | Evidence |
| --- | --- | --- |
| Quiet room | 0 | Existing recording |
| Short speech | 1 | Existing recording |
| Normal speech | 2 | Existing recording; detected speech regions only |
| Background gaming | 0 | Existing recording |
| Background laughter | 0 | Existing recording |
| Silence | 0 | Generated PCM silence |
| Two utterances | 2 | Amplified repeated speech excerpt |
| Three utterances | 3 | Amplified repeated speech excerpt |
| Natural pause | 1 | Two excerpts separated by 500 ms silence |
| Long speech | 2 | Repeated excerpt; first clip lasts 15 seconds |
| Speech followed by silence | 1 | Excerpt followed by 20 seconds of silence |
| Brief sound candidate | 0 | A 60 ms excerpt below sustained-speech duration |

Browser scenarios exercise normal routing, reversed transcription completion, pending requests, pending confirmation, and three queued commands.
They also cover chat reset, chat switching, stop/restart, transcription errors, empty transcripts, long splitting, pauses, silence and unmount cleanup.

Queue tests control response completion through held routes and wait for diagnostic events.
Negative tests observe audio-clock progress before asserting no clips appeared.
Cleanup checks inspect microphone tracks, AudioContext state, and the worklet message handler.

## Running

Activate the root Node version with `nvm use`, then enter `web/`.
Install Chromium once:

```sh
npx --no-install playwright install chromium
```

Run all browser scenarios, or one named scenario:

```sh
npm run test:voice-browser
npm run test:voice-browser -- --scenario out-of-order
```

Routine `npm run verify` includes manifest and offline audio checks, without browser launches or provider calls.

## Artifacts and privacy

Each browser scenario writes `timeline.json`, `outcome-report.json`, `audio-evidence.json`, and masked screenshots.
Failures additionally write `focused-failure-trace.json` containing events for the failed clip and request.
Reports preserve timestamps, stage durations, decisions, session IDs, clip IDs, and request IDs.

`fixture.wav` records the supplied microphone audio. `upload-<clip-id>.wav` records the exact uploaded audio, with hashes in `audio-evidence.json`.
Multipart credentials are discarded before evidence is written. Reports exclude transcripts, prompts, raw responses, and dialog arguments.
Screenshots mask chat messages and editable values. Browser contexts contain only isolated test data.
Five runs per scenario are retained. Existing app diagnostics and verification reports keep their separate retention rules.

New personal microphone recordings still require the existing local capture setting.
Review recordings before sharing; Git ignoring does not make local content private from other computer users.
User-provided reviewed transcript labels may be committed when explicitly requested for regression tests.

## Private authentic recordings

Three user-supplied recordings are described as private scenarios in the manifest.
Their WAVs belong under ignored `web/artifacts/voice-fixtures/`; missing recordings remain pending.
Personal audio and inferred transcripts are never committed.

| Scenario | Recording duration | Observed raw segmentation | Browser expectation |
| --- | --- | --- | --- |
| Nearby conversation | 10.96 seconds | One clip, approximately 1.39–9.39 seconds | Handle a mocked background-noise decision without an app action |
| Speech with piano | 6.83 seconds | One clip, approximately 1.25–6.03 seconds | Execute the filename's mocked “Close the chat window” command |
| Authentic long speech | 22.96 seconds | Three clips; the first reaches fifteen seconds | Route two speech turns; silently ignore the final no-speech result |
| Background music | 19.53 seconds | Excluded from automated tests; browser capture produced false clips |

These are capture observations, not reviewed speech annotations, except nearby conversation and speech with piano.
The original two-clip long-speech assumption failed. Its recording contains later detected activity, so the manifest records three observed clips.
Live OpenAI transcription recognized words in the first two browser clips and returned empty text for the third.
The third clip must not produce an app action. The server route converts empty transcription to HTTP 422.
Continuous dictation records the failure but does not interrupt listening with a retry alert.
The extra 820 ms capture and upload still occur; this change only removes the nuisance alert.
Some raw recordings end before the detector's silence timeout; offline replay therefore records `manual_stop` at end-of-file.
Browser replay adds a silent tail and keeps listening until finalized clips finish.

Local conversion uses mono, 16 kHz, signed 16-bit PCM WAV.
Place files under the following names to replay the private scenarios:

- `nearby_conversation.wav`
- `speech_with_piano.wav`
- `authentic_long_speech.wav`

Run individual cases with the existing `--scenario` option.
Public fixture validation still fails on missing files. Missing private fixtures remain explicit pending cases.

Reviewed transcript labels are available for nearby conversation and speech with piano.
The long-speech transcript was not used because it did not match the recording.
Model-generated transcripts remain candidates, rather than human reference labels.
The user authorized OpenAI transcription for these three recordings.
Live checks used the app's configured transcription model on the full recordings and exact browser-uploaded WAVs.
Uploaded WAV hashes were checked before transcription.

Both the full piano recording and its uploaded clip produced the expected “Close the chat window” text.
Nearby conversation and the first two long-speech clips produced Swedish text.
Automatic language detection and the app's English language hint both preserved Swedish for these samples.
The final short long-speech clip returned empty text in both checks.

Private candidate transcripts remain under ignored `web/artifacts/voice-fixtures/`.
These observations do not establish word error rates against human-reviewed reference transcripts.
Live AI action classification remains untested; browser routing responses remain deterministic mocks.

## Browser background-audio gap

Gaming and laughter fixtures pass raw offline rejection checks but can create speech clips after Chromium capture processing and startup calibration.
Changing gain control and sample rate did not eliminate this difference. Production microphone settings remain unchanged.

These acoustic diagnostics remain directly runnable:

```sh
npm run test:voice-browser -- --scenario background-gaming
npm run test:voice-browser -- --scenario background-laughter
```

They currently fail their zero-clip assertions and preserve diagnostic evidence.
The background music recording is retained locally, but its automated case is disabled pending a detector fix. The default lifecycle suite excludes these known acoustic failures. Passing lifecycle tests never certify browser background rejection.
Resolving this gap requires capture calibration or a stronger speech detector, rather than more copies of these recordings.
