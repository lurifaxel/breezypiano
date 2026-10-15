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
`background_gaming` and `background_laughter` are negative examples. The fixture test
feeds 20 ms frames through the adaptive noise-floor gate used by continuous dictation;
normal and short speech must trigger, while quiet-room and background examples must not.

Local development captures are off by default. Enable **Save voice clips locally** in
Settings → Diagnostics to save submitted WAV clips and their transcripts under
`web/artifacts/voice-clips/<clip-id>/`. The archive is Git-ignored and pruned to 30 days
and 100 MB. To add a regression fixture, review its audio and transcript, then copy the
clip into this directory and add its expected VAD outcome to `voice-activity.test.ts`.

`continuous_two_utterances.wav` repeats `speech_short_phrase.wav` with 1.5 seconds of
PCM silence between copies and a long silent tail. The tail keeps Chromium's looping
fake microphone silent until the test stops capture. The browser harness stubs the
resulting transcripts as “Open my songs” and “Open settings”; the recording supplies
real capture and VAD input.
