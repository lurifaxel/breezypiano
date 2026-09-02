# Public V2N Experiment

This experiment tests the released V2N checkpoint on a public PianoVAM test recording.
It needs no user recording, audio, or MIDI input.

## Reproducible inputs

- V2N revision: `e7620409e12def9d8efd981425a3f35b64336553`
- Checkpoint release: `v0.1`
- Checkpoint size: `112809304` bytes
- Checkpoint SHA-256: `cd8a2aa9602475949b16f4331e3afd107edf5d5ab89d4d55e8073306079a0af5`
- PianoVAM record: `2024-02-17_21-44-37`
- Dataset split: `test`
- Source excerpt: `14.0` through `17.0` seconds
- Evaluated source interval: `15.0` through `16.0` seconds

The source recording is available from the [PianoVAM dataset](https://huggingface.co/datasets/PianoVAM/PianoVAM_v1).
PianoVAM uses the CC BY-NC-SA 4.0 license.
V2N code uses MIT, while its released weights use CC BY 4.0.

## Observed result

V2N predicted five note onsets during the evaluated second.
All five matched the reference pitch within 50 milliseconds.

| Metric | Result |
| --- | ---: |
| Onset precision | 1.000 |
| Onset recall | 1.000 |
| Onset F1 | 1.000 |
| Maximum onset error | 28.13 ms |
| Model inference | 2.46 seconds |
| Complete prediction command | 7.39 seconds |

The command ran with CPU inference on Apple Silicon.
The result covers one selected second from one in-distribution test recording.
It does not establish general accuracy on phone footage.

## Evaluation

The evaluator compares same-pitch onsets with one-to-one matching.
Predicted MIDI timestamps are relative to the selected coverage window.

```text
python experiments/v2n_public/evaluate.py \
  --predicted-midi /tmp/v2n-output/record.mid \
  --reference-tsv /tmp/pianovam/record.tsv \
  --reference-start 15.0 \
  --duration 1.0 \
  --tolerance 0.05
```

Keep downloaded videos, checkpoints, processed HDF5 files, and MIDI outputs outside Git.
