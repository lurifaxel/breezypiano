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

The geometry detector does not yet decode video, rectify perspective, or track hands.
Real camera validation remains a later hardware checkpoint.

## Non-goals

- Live performance transcription
- Full-song recognition
- Arbitrary camera movement
- More than one hand
- Chords beyond major and minor triads
- Production Android deployment

## Verification approach

Run `uv run --extra dev python scripts/verify.py` before every commit.
The deterministic harness checks repository contracts and Python compilation.
Feature work must add focused checks with reproducible inputs.
Record the command and observed result in `lessons.md` when it teaches something durable.

## Repository rules

Read [AGENTS.md](AGENTS.md) before making changes.
Keep source recordings, models, and generated videos outside Git.
