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

Run fingertip localization without note inference:

```text
uv run --extra vision python experiments/vlm_chords/ground.py \
  --model qwen3-vl:8b --image-dir images --mode point
```

Grid mode also needs a local JSON geometry manifest.
Its overlays and full reports remain under ignored `artifacts/vlm_chords/`.

```json
{
  "images": {
    "frame.jpg": {
      "phase_x": -30,
      "white_key_width": 233,
      "keyboard_y0": 1200,
      "keyboard_y1": 2750
    }
  }
}
```

The phase marks the left boundary of the repeating white-key grid.
All geometry values use source-image pixels.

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

## Spatial grounding results

Point mode returned three distinct contact signatures across the three local images.
It returned three contacts per image, with nine contacts overall.
Some visible fingertips remained missed or uncertain.

Numbered-grid mode returned 26 contacted cells across the same three images.
It selected ten consecutive cells in two images, despite far fewer visible fingertips.
It reported no uncertainty for those over-detections.

The grid experiment failed as a direct detector.
Point localization remains worth testing as input to deterministic key geometry.
