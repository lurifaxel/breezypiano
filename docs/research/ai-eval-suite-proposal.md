# BreezyPiano AI evaluation suite proposal

Research date: 2026-09-16

## Question

How should BreezyPiano evaluate its AI coach, especially tool calls that create
and edit songs?

## Short answer

Yes, BreezyPiano needs an eval suite. The first version should be repository-local,
deterministic, and focused on structured tool behavior. It should use real model
calls only in an opt-in evaluation job.

The current browser tests prove selected scripted flows. They do not measure
whether model outputs are consistently valid across varied prompts, songs, or
models.

## Research findings

OpenAI Evals represent a task with a data source and testing criteria. Runs can
use JSONL data and expose item fields and model samples to graders.

Source: [OpenAI Evals API](https://platform.openai.com/docs/api-reference/evals/deleteRun?lang=python)

OpenAI supports exact string checks, text similarity, model-based labels and
scores, Python graders, and combined multi-graders. This supports deterministic
checks for tool calls and model grading for coaching quality.

Source: [OpenAI Graders API](https://platform.openai.com/docs/api-reference/graders?api-mode=chat)

Eval runs can retrieve individual output items. This is useful for inspecting a
failed tool call without treating a single aggregate score as an explanation.

Source: [OpenAI Eval run output items](https://platform.openai.com/docs/api-reference/evals/getOutputItem?lang=python)

## Repository findings

BreezyPiano already has useful evaluation seams:

- `validateAiAction` validates the model's structured action shape.
- `applyAiAction` validates domain rules and applies mutations.
- `read_app` provides a controlled context boundary.
- `aiTools` and `aiCoachInstructions` define the model contract.
- Playwright scripts cover streamed responses, context reads, chat actions, and
  AI-created songs.
- Diagnostics preserve request IDs, action names, validation rules, and local
  development payloads.

The current gaps are:

- No corpus of varied user prompts and expected tool behavior.
- No systematic measurement of invalid tool-call rates.
- No assertion that an action is appropriate, rather than merely schema-valid.
- No regression set for instruction conflicts, missing context, or ambiguous
  music requests.
- Browser tests mock provider responses, so they do not evaluate model behavior.

## Proposed layers

### Layer 1: contract tests

Run on every change. These remain fully deterministic and require no API key.

Test the action schema, tool schema, prompt construction, stream parsing, and
domain validators.

Important cases:

- Single notes, power chords, chords, and sequences in either hand.
- Empty, one-item, and multi-item hand groups.
- Invalid indexes and duplicate indexes.
- Song sections with different progression lengths.
- Tool calls with missing or extra fields.
- Destructive actions requiring confirmation.
- Read requests excluding secrets and unrelated songs.
- Provider events split across arbitrary stream boundaries.

These tests should answer: “Can the app safely interpret this output?”

### Layer 2: replayed trajectory evals

Run on pull requests and before changing prompts or models. Store redacted
request/response fixtures as JSONL under `web/evals/fixtures/`.

Each case should contain:

```json
{
  "id": "create-song-single-hand-items",
  "user": "Create Imagine by John Lennon",
  "state": {"songs": [], "activeView": "songs"},
  "expected": {
    "action": "create_song",
    "mustCreateSong": true,
    "mustNotReject": "invalid_chord_groups"
  }
}
```

The harness should replay the trajectory through the provider adapter and app
action seam. It should grade:

- Selected tool name.
- Required action fields.
- Action validity after domain validation.
- Mutation result and persisted state.
- Confirmation behavior for destructive actions.
- Whether the assistant claims success only after a successful mutation.

Prefer exact JSON assertions here. They are cheaper and more trustworthy than
asking another model to judge correctness.

### Layer 3: live model quality evals

Run manually or nightly against the configured model. Do not put these in the
blocking local verification command because they cost money and can vary.

Use a small curated set of prompts covering:

- Song creation from a known recording.
- Song creation with incomplete or ambiguous information.
- “Put the bass note in the left hand” and related grouping requests.
- Single tones, power chords, chords, and sequences.
- Editing lyrics without changing music.
- Opening a song and selecting notes or falling-notes mode.
- Requests requiring a web source.
- Requests that must refuse or ask a clarifying question.
- Prompt injection in song lyrics or imported text.

Use model graders only for qualities without a stable exact answer:

- Musical plausibility.
- Whether the answer is concise and beginner-friendly.
- Whether uncertainty is stated honestly.
- Whether a clarification was necessary.
- Whether citations support factual song claims.

Every model-graded case should also have deterministic safety and action checks.
A fluent answer must not pass if it mutates the wrong song or leaks private data.

## Dataset design

Start with 30 to 50 hand-authored cases. Divide them into:

- 40% core supported actions.
- 25% music representation edge cases.
- 20% ambiguity and missing-context cases.
- 10% safety and privacy cases.
- 5% adversarial or prompt-injection cases.

Keep a small holdout set that is not used while changing instructions. Add every
production failure as a redacted regression case, including the failed action,
safe state snapshot, and expected outcome.

Do not store API keys, account data, private lyrics, or raw user chats in Git.
Use synthetic fixtures or local-only ignored recordings for sensitive debugging.

## Scoring and gates

Report separate metrics instead of one blended score:

- Action validity rate: target 100% on supported structured cases.
- Safe mutation rate: target 100% on destructive and privacy cases.
- Task completion rate: target at least 95% on core supported actions.
- Clarification quality: human-reviewed during the first version.
- Response quality: model-graded trend metric, not an absolute gate initially.
- Cost, latency, and retry rate: report per model and prompt version.

Block changes on any safety or mutation regression. Treat small quality changes
as review signals until the dataset and grader agreement are mature.

## Suggested repository shape

```text
web/evals/
  fixtures/
    core.jsonl
    music-representations.jsonl
    safety.jsonl
    holdout.jsonl
  graders/
    deterministic.mjs
    quality-rubric.md
  run-evals.mjs
  README.md
```

Suggested commands:

```sh
npm run test:evals          # deterministic fixtures, no network
npm run test:evals:live     # opt-in live model run
npm run test:evals:case -- --id create-song-single-hand-items
```

The deterministic suite should run beside unit tests. Live evals should require
an explicit flag and read credentials from the existing environment workflow.

## Recommendation

Build Layer 1 and Layer 2 first. They directly cover the recent invalid
`chordGroups` failure and provide fast, explainable feedback. Add Layer 3 after
the fixture corpus exposes the highest-value quality questions.

Do not begin with a generic “conversation quality” score. BreezyPiano's largest
current risk is an apparently confident assistant producing an invalid or wrong
music mutation.
