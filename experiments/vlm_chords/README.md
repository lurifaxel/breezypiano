# VLM Chord Experiment

This experiment tests local vision-language models on held piano chord images.
It predicts visual key contacts and chord candidates without claiming physical key depression.

Run the smallest model first:

```text
uv run --extra vision python experiments/vlm_chords/run.py \
  --model qwen3-vl:2b --image-dir images
```

Results are written under ignored `artifacts/vlm_chords/`.
Add verified labels before calculating exact-note or chord accuracy.

Use `--limit 1` for a cheap smoke test.
The report preserves both response and thinking channels because some models misroute JSON.

## Initial results

| Model | Cases | Unique predictions | Chord cases | Mean time |
| --- | ---: | ---: | ---: | ---: |
| Qwen3-VL 2B | 3 | 1 | 0 | 1.49 seconds |
| Qwen3-VL 8B | 3 | 2 | 3 | 11.18 seconds |

The 8B model reused C and E as likely notes across all three distinct local images.
Verified labels remain necessary before calculating local-image accuracy.

On an unlabeled public C-major photo, 8B named C major but missed G and falsely marked D and F contacts.
The official hosted 235B demo returned C-sharp and D-sharp for the same known C-major image.
These results do not support direct VLM key detection yet.
The full reports remain local under `artifacts/vlm_chords/`.
