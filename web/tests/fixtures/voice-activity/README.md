# Voice activity fixtures

The `.m4a` files are the original recordings. The `.wav` files are mono, 16 kHz,
signed 16-bit PCM conversions used by offline tests.

Convert with:

```sh
ffmpeg -i input.m4a -ac 1 -ar 16000 -c:a pcm_s16le output.wav
```

Audio analysis shows the normal recording has speech-like activity after its initial
quiet, and the short phrase has activity from about 1.18 to 2.1 seconds, followed by
silence. This confirms signal boundaries, not that every spoken word is complete.
`background_gaming` and `background_laughter` are committed negative examples. The
private background music recording is retained locally but excluded from automated tests
while browser capture behavior is investigated. The fixture test feeds 20 ms frames through
the detector and segmenter used by continuous dictation.

Local development captures are off by default. Enable **Save voice clips locally** in
Settings → Diagnostics to save submitted WAV clips and their transcripts under
`web/artifacts/voice-clips/<clip-id>/`. The archive is Git-ignored and pruned to 30 days
and 100 MB. To add a regression fixture, review its audio and transcript, then copy the
clip into this directory and add its expected VAD outcome to `voice-activity.test.ts`.

`continuous_two_utterances.wav` is the legacy fixture, retained from the original two-command browser test.
The current harness generates its microphone input from the manifest's explicit compositions.
A long silent tail prevents Chromium's looping fake microphone from repeating speech during an assertion.

The shared `manifest.json` declares ready scenarios and explicit pending recordings.
Offline tests consume its format, boundaries, and clip expectations through the app detector and segmenter.
Browser tests consume the same compositions and retain generated audio under ignored artifacts.

Composed scenarios amplify and repeat a short speech excerpt for deterministic pipeline tests.
Their mocked command words are separate from reference transcripts, which remain unreviewed.
See [the scenario matrix](../../../../docs/voice-scenarios.md) for pending recordings and privacy rules.

Private supplied recordings live under ignored `web/artifacts/voice-fixtures/` using the filenames declared in the manifest.
Entries marked `localOnly` become runnable when present and remain pending on other checkouts.
Their clip labels describe observed capture behavior; speech boundaries and transcription accuracy still require review.
Do not copy these personal recordings into this committed fixture directory.
