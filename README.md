# Pianopal

Pianopal is a Camera-Based Held-Chord Recognition prototype.

## Goal

The prototype analyzes a prerecorded Android phone video of a piano keyboard.
It identifies likely held keys and reports major or minor triad candidates.
Optional MIDI provides ground truth for evaluation.

The first milestone supports one hand and a fixed camera position.
It targets two or three visible octaves, held chords, and inversions.
The system must produce an annotated diagnostic video.

## Offline-first scope

All first-prototype processing runs locally on the Mac.
No paid services, API keys, or external deployment are required.
The Roland FP-30X MIDI connection is optional during initial video analysis.

## Current functionality

- Deterministic chord inference from MIDI note numbers
- Ranked chord candidates with inversions and confidence
- Keyboard geometry detection for rectified grayscale or RGB-like crops
- Synthetic keyboard fixtures covering brightness, noise, and pattern phase
- Explicit anchoring from detected keys to semitone offsets
- Frame-windowed visual fingertip contacts mapped to MIDI-note hypotheses
- Held-contact chord candidates with deterministic confidence and explanations
- Typed bounded video-frame iteration through an optional OpenCV adapter
- Optional MediaPipe Tasks hand-landmarker adapter with deterministic fake tests
- Dependency-free bridge from 21-point detections to fingertip observations
- Bounded offline pipeline with explicit crop, pitch anchor, and diagnostics
- Diagnostic crop overlays for geometry, fingertips, key evidence, and chord state
- Streaming RGB-to-MP4 diagnostic writer with explicit overwrite protection
- Manual four-corner perspective rectification for angled camera views
- Readable chord labels rendered into diagnostic overlays
- JSON Lines smoke CLI for local videos and an integrity-checked model downloader
- Reproducible public V2N excerpt evaluation without committed media or weights
- Responsive camera chord web application with local or hosted inference
- Latched browser MIDI input from the first connected keyboard, grouped into chords
- Tonal-backed typed chords with dictionary aliases, extensions, inversions, and slash basses
- Interactive reverse chord lookup from exact piano-key selections

Visual contact remains a hypothesis. A video cannot prove physical key
depression. Synchronized MIDI will provide that ground truth during capture.

## Guided MIDI capture

Capture sessions belong in an external directory, such as `~/pianopal-captures`.
The recorder writes `session.json` and timestamped `events.jsonl` files.

Install the optional macOS MIDI backend:

```text
uv sync --extra capture
```

List available MIDI inputs:

```text
uv run python scripts/capture_midi.py --list-inputs
```

Connect the Roland FP-30X by USB, then choose its listed input name.
Keep the phone fixed above the keyboard and record video separately.

Run prompted captures with explicit chord names:

```text
uv run python scripts/capture_midi.py --output ~/pianopal-captures/session-01 \
  --input "Roland FP-30X" --chord C --chord Am --chord G7
```

Each prompt gives a sync cue. Play it once, then hold the requested chord.
The manifest stores expected notes, observed notes, validation, and monotonic timing.
Existing output is rejected unless `--overwrite` is supplied.

Hardware-free verification uses deterministic fake input:

```text
uv run python scripts/capture_midi.py --fake --fake-notes 60,64,67 \
  --output /tmp/pianopal-fake-session --chord C
```

Do not store recordings or capture directories in Git.

The geometry detector does not yet rectify perspective.
A user-facing analysis command remains to be implemented.
Real camera validation remains a later hardware checkpoint.

## Non-goals

- Live performance transcription
- Full-song recognition
- Arbitrary camera movement
- More than one hand
- Chords beyond major and minor triads
- Production Android deployment

## Verification approach

Use the smallest verification command that covers the change.

For documentation or non-runtime changes, run the relevant focused check.
Every browser-visible change must include fresh desktop and mobile screenshots of the affected state.
Agents must inspect each screenshot before reporting success.
Visual inspection should check clipping, overflow, wrapping, spacing, contrast, and state correctness.
For web layout changes, run lint and the fast screenshot command below.
For camera, vision, or integration changes, run the complete harness:

```text
uv run --isolated --extra dev --extra vision python scripts/verify.py
```

The deterministic harness checks repository contracts and Python compilation.
Feature work must add focused checks with reproducible inputs.
Record the command and observed result in `lessons.md` when it teaches something durable.

## Local vision setup

Install the development and vision dependencies:

```text
uv sync --extra dev --extra vision
```

Download the ignored MediaPipe model with integrity verification:

```text
uv run python scripts/download_hand_model.py
```

Emit hand landmarks from a local video:

```text
uv run --extra vision python scripts/hand_landmarks.py VIDEO.mp4
```

Analyze a keyboard crop and assign its first white key to middle C:

```text
uv run --extra vision python scripts/analyze_video.py VIDEO.mp4 \
  --crop 100 300 1500 800 --anchor-index 0 --anchor-midi 60 \
  --diagnostic-video diagnostic.mp4
```

The crop coordinates are full-frame pixels in `x0 y0 x1 y1` order.
The command returns JSON and explicitly labels every result as visual-only evidence.
Add `--overwrite` when an existing diagnostic video may be replaced.

## Web application

The `web/` subdirectory contains the camera chord studio.
It follows the Next-style component architecture used by Staffli B2B.

Start its deterministic local inference service:

```text
PIANOPAL_FAKE_NOTES=60,64,67 python -m services.vision_api
```

Then activate the pinned Node runtime before running web commands:

```text
nvm install
nvm use
```

Then start the web application from `web/`.
See `web/README.md` for setup and V2N configuration.

For a fast UI-only screenshot after a layout or styling change:

```text
cd web
npm run screenshot
```

The ignored `artifacts/ui-screenshot.png` and `ui-screenshot-mobile.png` files contain the rendered page.
Pass `--url` and `--output` when the affected state needs a specific route or filename.

Generate full deterministic browser evidence for camera or integration changes:

```text
cd web
npm run proof
```

The ignored `artifacts/visual-proof/` directory receives screenshots, a GIF,
a report, and a traceability manifest.
This replay proves integration, not real camera recognition accuracy.

Production deploys both the web application and V2N API through one Vercel project.
The model container downloads integrity-checked public assets while building.
Pushes to `main` update both services at the same public domain.

## Repository rules

Read [AGENTS.md](AGENTS.md) before making changes.
Keep source recordings, models, and generated videos outside Git.
