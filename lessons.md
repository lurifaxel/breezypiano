# Lessons

Use one entry per durable lesson.
Keep entries concise and evidence-based.

## Entry format

### YYYY-MM-DD: Short title

- Observation: What happened or was confirmed.
- Impact: Why it matters for the prototype.
- Decision: What the team will do next.
- Evidence: Command, test, or artifact that supports the lesson.

## 2026-09-03: Keep UI screenshots separate from integration proof

- Observation: Full replay proof was slow and timed out for a layout-only change.
- Impact: Simple visual iteration became coupled to camera services and replay timing.
- Decision: Use `npm run screenshot` for UI changes, and reserve `npm run proof` for integration changes.
- Evidence: `artifacts/ui-screenshot.png` captured the reordered explorer layout.

## 2026-09-03: Screenshot every browser-visible change

- Observation: Behavior changes can regress visual state without changing layout structure.
- Impact: Layout-only screenshot rules leave affected interaction states undocumented.
- Decision: Require a fresh screenshot for every browser-visible change, using the smallest suitable capture path.
- Evidence: `npm run screenshot` supports route-specific captures through `--url` and `--output`.

## 2026-09-03: Inspect screenshots instead of trusting capture success

- Observation: A successful screenshot command did not reveal poor inversion wrapping.
- Impact: Artifact generation alone cannot validate visual quality.
- Decision: Agents must inspect each affected screenshot for layout and state problems.
- Evidence: The seven-inversion capture exposed an unusable wrapped control.

## 2026-09-03: Screenshot interaction states, not only default routes

- Observation: The default screenshot captured Fadd9 root position, missing the new inversion behavior.
- Impact: A successful capture could still provide no evidence for the changed interaction.
- Decision: Use `npm run screenshot -- --scenario inversion` for deterministic chord-key state proof.
- Evidence: The scenario asserts partial-chord messaging, first inversion, and second inversion before writing paired screenshots.

## 2026-09-03: Treat mobile screenshots as a required visual check

- Observation: Desktop captures did not expose the inversion wrapping problem.
- Impact: Desktop-only proof can miss responsive layout regressions.
- Decision: The fast screenshot command captures and checks desktop and mobile states.
- Evidence: Mobile capture rejects horizontal overflow and writes a paired PNG.

## 2026-09-02: Start with a clean repository foundation

- Observation: The repository contains no tracked project files or commits.
- Impact: The initial structure can be small and intentional.
- Decision: Establish documentation and a deterministic harness before feature code.
- Evidence: `git status --short --branch` reported no commits on `main`.

## 2026-09-02: Treat capture media as external development data

- Observation: Phone videos and MIDI captures can become large quickly.
- Impact: Committing captures would bloat history and slow collaboration.
- Decision: Ignore capture media and retain only small, reproducible fixtures in Git.
- Evidence: `.gitignore` excludes common video and MIDI capture formats.

## 2026-09-02: Anchor geometry to chromatic intervals

- Observation: Adjacent white keys can be one or two semitones apart.
- Impact: White-key indices cannot represent pitch offsets by themselves.
- Decision: Derive offsets from detected black-key intervals and an explicit anchor.
- Evidence: `uv run --extra dev python scripts/verify.py` passed 167 tests.

## 2026-09-02: The harness must execute feature tests

- Observation: Repository checks passed without exercising the chord inference tests.
- Impact: Compilation alone cannot prove feature behavior.
- Decision: The primary harness must compile all Python code and execute the full test suite.
- Evidence: Direct `python3 -m pytest -q` failed because the harness had not provisioned or invoked pytest.

## 2026-09-02: Visual contact is not physical key depression

- Observation: A resting fingertip can remain visually stable without a verified key press.
- Impact: Video-only chord candidates can include false positive notes.
- Decision: Label contacts as visual hypotheses until MIDI or another sensor confirms them.
- Evidence: `uv run --extra dev python scripts/verify.py` passed 176 tests.

## 2026-09-02: Keep native vision dependencies behind adapters

- Observation: Core frame and landmark contracts passed without importing OpenCV or MediaPipe.
- Impact: Deterministic tests remain portable when native wheels are unavailable.
- Decision: Keep third-party imports inside the OpenCV and MediaPipe adapter modules.
- Evidence: `uv run --extra dev python scripts/verify.py` passed 183 tests.

## 2026-09-02: The official hand model is reproducibly downloadable

- Observation: The official model downloaded as 7,819,105 bytes with a stable SHA-256 digest.
- Impact: Local setup can detect incomplete or changed model downloads before inference.
- Decision: Store the model only under ignored `models/` and verify size and digest.
- Evidence: `uv run python scripts/download_hand_model.py` reported digest `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.

## 2026-09-02: Verify landmarks against an official hand image

- Observation: MediaPipe detected two hands with 21 landmarks each in its official sample image.
- Impact: The real model, adapter, image conversion, and local Apple Silicon runtime work together.
- Decision: Retain fake tests, then repeat this ignored smoke test after vision dependency changes.
- Evidence: The official `woman_hands.jpg` produced left and right detections across three decoded video frames.

## 2026-09-02: Avoid competing OpenCV wheels

- Observation: MediaPipe installed OpenCV Contrib 5 beside the explicitly requested OpenCV 4 package.
- Impact: Both wheels provide `cv2`, making the imported implementation ambiguous.
- Decision: Use the OpenCV Contrib dependency already required by MediaPipe.
- Evidence: `uv pip list` showed both packages before removing the separate OpenCV dependency.

## 2026-09-02: Test native dependencies in a clean environment

- Observation: Removing one overlapping OpenCV wheel damaged shared files in the existing environment.
- Impact: A reused environment can fail even when the resolved dependency set is correct.
- Decision: Run the complete harness with `uv run --isolated` before every commit.
- Evidence: The isolated vision harness passed 201 tests with OpenCV 5 and MediaPipe 0.10.35.

## 2026-09-02: Size guards should inspect tracked files

- Observation: Future ignored recordings may exceed the repository size limit.
- Impact: Scanning the entire workspace would reject valid local test assets.
- Decision: Enforce the size limit against Git-tracked files only.
- Evidence: The harness obtains its file list from `git ls-files`.

## 2026-09-02: Normalize native frames at dependency-free boundaries

- Observation: OpenCV frames use NumPy arrays, while keyboard calibration consumes ordinary sequences.
- Impact: Synthetic list-based tests initially missed a real adapter boundary failure.
- Decision: Convert cropped native rows into ordinary lists before calibration.
- Evidence: The pipeline test calibrates directly from an OpenCV-style NumPy frame.

## 2026-09-02: Diagnostic layers should use production evidence types

- Observation: Parallel overlay-only observation types created unnecessary translation work.
- Impact: Pipeline results could not flow directly into the diagnostic renderer.
- Decision: Render `FrameObservation` and `VisualKeyEvidence` values directly.
- Evidence: Focused overlay tests pass production contact objects without adapters.

## 2026-09-02: Calibration must validate setup without detected hands

- Observation: An invalid pitch anchor was previously unused when no hands appeared.
- Impact: A run could report successful calibration with an unusable anchor.
- Decision: Validate the anchor immediately after keyboard geometry succeeds.
- Evidence: The pipeline rejects an out-of-range anchor before hand inference.

## 2026-09-02: Verify diagnostic video through a real decoder

- Observation: Successful writer calls do not prove playable output or correct color order.
- Impact: Broken codecs and RGB-to-BGR mistakes can survive unit-only checks.
- Decision: Round-trip a temporary MP4 through OpenCV and inspect its decoded channels.
- Evidence: The writer test decoded two frames with the expected dimensions, rate, and dominant colors.

## 2026-09-02: Exercise the complete native path without claiming recognition

- Observation: A generated keyboard video can verify every native adapter without containing a real hand.
- Impact: Infrastructure can be proven before user footage exists, while recognition accuracy remains unclaimed.
- Decision: Separate pipeline operability evidence from positive chord-recognition evidence.
- Evidence: The real stack calibrated six frames, reported zero hands, and produced a decodable diagnostic MP4.

## 2026-09-02: Rectification should be judged by downstream calibration

- Observation: Perspective interpolation can lose one boundary at a synthetic crop edge.
- Impact: Exact boundary counts are brittle despite accepted keyboard geometry.
- Decision: Require successful geometry detection and preserve at least fourteen visible white keys.
- Evidence: The rectified synthetic keyboard passes geometry detection with inverse-consistent transforms.

## 2026-09-02: Gate small VLMs on image differentiation

- Observation: Qwen3-VL 2B returned one identical note prediction for three distinct hand poses.
- Impact: Valid JSON and high self-confidence did not indicate useful visual grounding.
- Decision: Require prediction diversity and labeled accuracy before integrating any VLM.
- Evidence: The local report parsed three cases but contained one unique prediction and no chord candidates.

## 2026-09-02: Model size does not ensure key grounding

- Observation: Qwen3-VL 8B produced chord names but reused C and E across three distinct hand poses.
- Impact: Larger VLM output looked more plausible without proving accurate fingertip-to-key mapping.
- Decision: Keep VLMs outside the recognition path until exact-note benchmarks pass.
- Evidence: On a known C-major image, 8B missed G and falsely reported D and F contacts.

## 2026-09-02: Specialized video transcription changes the baseline

- Observation: V2N matched five reference note onsets within 50 milliseconds on one public test excerpt.
- Impact: A small task-specific model substantially outperformed direct VLM chord guessing on this bounded case.
- Decision: Test V2N adaptation before training a general VLM for piano-key recognition.
- Evidence: The excerpt reached onset F1 1.000, with 28.13 milliseconds maximum error.

## 2026-09-02: Separate fingertip localization from key assignment

- Observation: Qwen3-VL produced pose-specific points, while numbered grids caused severe confident over-detection.
- Impact: Asking one VLM to localize fingers and assign keys compounds two different errors.
- Decision: Evaluate learned fingertip points with deterministic keyboard mapping as a separate hybrid path.
- Evidence: Point mode found nine contacts, while grid mode claimed 26 cells on the same images.

## 2026-09-02: Bound live inference at the browser boundary

- Observation: Continuous video upload complicates latency, storage, and reproducible tests.
- Impact: A loosely defined stream would hide failures and increase privacy risk.
- Decision: Capture exactly 25 cropped JPEG frames for each one-second inference request.
- Evidence: The HTTP service rejects malformed batches, extra fields, and non-JPEG frames.

## 2026-09-02: Held-note inference should use recent frame probabilities

- Observation: Onset decoding answers when notes began, not which keys remain held.
- Impact: Chord recognition needs the state at the end of each camera window.
- Decision: Average V2N frame probabilities across the final five frames.
- Evidence: The public excerpt returned held MIDI notes 49 and 56, matching its reference state.

## 2026-09-02: Visual proof needs frozen integration states

- Observation: Camera permissions and brief status transitions make manual screenshots unreliable.
- Impact: A polished image can exist without proving the browser-to-service path.
- Decision: Replay one hashed fixture through the real 25-frame request and capture four browser states.
- Evidence: The harness observes C, E, G, four distinct GIF frames, and zero mobile overflow.

## 2026-09-02: Chord symbols should map to interval formulas

- Observation: A fixed triad parser rejected common symbols such as Fadd9.
- Impact: Typed guidance failed exactly where learners need richer chord shapes.
- Decision: Normalize chord symbols and resolve canonical qualities through interval formulas.
- Evidence: Focused tests cover Fadd9, Dm7, Bbmaj7, Unicode flats, and C/E.

## 2026-09-02: Interactive keyboards need exact MIDI state

- Observation: Typed guidance should repeat pitch classes across octaves.
- Impact: Reusing that state would select every matching key after one click.
- Decision: Track exact MIDI notes for reverse lookup and pitch classes for guidance.
- Evidence: Browser proof clicks C4, E4, and G4, then observes exactly three selected keys and chord C.

## 2026-09-03: Treat root-fifth dyads as power chords

- Observation: Typed C5 already resolved to C and G, but reverse lookup required three pitch classes.
- Impact: The keyboard could display and play a power chord, but could not identify one from two selected keys.
- Decision: Allow exact two-note root-fifth matches and provide dedicated 1–5 theory text.
- Evidence: Web tests identify C5 in root position and inversion, reject C–E as ambiguous, and pass the production build.

## 2026-09-02: Keep MIDI capture bounded and reproducible

- Observation: Hardware capture needs synchronized timing and repeatable metadata.
- Impact: Unbounded recording makes camera evaluation difficult to align and reproduce.
- Decision: Write versioned manifests and JSONL events, with deterministic fake input for tests.
- Evidence: Ten focused tests cover fake capture, chord voicings, malformed events, CLI output, and overwrite safety.
