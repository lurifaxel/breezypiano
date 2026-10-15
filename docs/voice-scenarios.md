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
Review recordings and transcripts before sharing; Git ignoring does not make their local content private from other computer users.

## Pending authentic recordings

Every pending entry already declares its expected clip boundaries and recording instructions.
Pending entries are reported separately; they never count as passing recording checks.
Missing files for ready entries fail validation.

| Scenario | Recording needed | Expected behavior |
| --- | --- | --- |
| Nearby conversation | Two seconds of room noise, then ten seconds of unrelated conversation | Capture one speech clip; semantic background rejection needs separate routing evaluation |
| Speech with piano | Two seconds of piano, one short spoken command while playing, then three seconds of piano | Capture the command without extra piano-only clips |
| Authentic long speech | One second quiet, eighteen seconds speaking, then three seconds quiet | Split at fifteen seconds without losing the continuation |

Keep new recordings local until reviewed. Include the exact spoken words when supplying audio for transcription evaluation.
Convert approved audio to mono, 16 kHz, signed 16-bit PCM WAV.
Update measured boundaries and reviewed reference transcripts before marking its manifest entry ready.
Composed long speech proves splitting mechanics while authentic sustained speech remains pending.

## Browser background-audio gap

Gaming and laughter fixtures pass raw offline rejection checks but can create speech clips after Chromium capture processing and startup calibration.
Changing gain control and sample rate did not eliminate this difference. Production microphone settings remain unchanged.

These acoustic diagnostics remain directly runnable:

```sh
npm run test:voice-browser -- --scenario background-gaming
npm run test:voice-browser -- --scenario background-laughter
```

They currently fail their zero-clip assertions and preserve diagnostic evidence.
The default lifecycle suite excludes these known acoustic failures. Passing lifecycle tests never certify browser background rejection.
Resolving this gap requires capture calibration or a stronger speech detector, rather than more copies of these recordings.
