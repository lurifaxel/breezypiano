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

## Initial result

Qwen3-VL 2B produced the same prediction for all three distinct local images.
It returned no chord candidate and therefore failed the basic differentiation check.
The full report remains local under `artifacts/vlm_chords/`.
