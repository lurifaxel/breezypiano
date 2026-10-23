# Chat transcription comparison

This opt-in live evaluation compares OpenAI and Voxtral Mini Transcribe 3 on four
English and Swedish speech recordings. It reports request latency, word error
rate, and character error rate for each phrase and provider.

The recordings and references come from the `google/fleurs` dev split. FLEURS is
licensed under CC-BY-4.0. See the [dataset card](https://huggingface.co/datasets/google/fleurs)
and [paper](https://arxiv.org/abs/2205.12446). The samples are read-only test data;
the eval uploads each clip to the selected provider and does not save responses.

Run from `web/` with both API keys configured:

```sh
OPENAI_API_KEY=... MISTRAL_API_KEY=... npm run eval:ai-transcription-live
```

Set `TRANSCRIPTION_EVAL_RUNS` to repeat requests. The default is three runs per
phrase and provider. Browser speech recognition is not included because browsers
do not expose a consistent file-based recognition API for this Node evaluation.

This small, read-speech set compares providers; it does not establish performance
for natural chat, accents, microphone hardware, or background noise.
