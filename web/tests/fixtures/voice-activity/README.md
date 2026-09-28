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
