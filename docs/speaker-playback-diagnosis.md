# Speaker playback diagnosis

Date: 2026-10-06

Branch: `codex/pia-27-28-chord-timing`

Inspected base: `132848a086c8d665f202c009608d4d9937f2416f`

## Symptom and confirmed causes

Section playback highlights a chord for its configured duration while app audio becomes nearly silent before the next chord.

Three mechanisms contributed:

1. Both sampled and fallback voices fade exponentially immediately after their attack.
2. Piano samples naturally decay and play once; a later stop time cannot extend their contents.
3. Each sequence callback uses exclusive chord-preview playback, stopping earlier voices or cancelling pending sample loads.

The section timer itself uses the configured duration. There is no separate hardcoded one-second pause in this path.

The first two findings explain ordinary chord playback. The third affects sequence-backed chords separately.

## Reproduction

From `web/`, select the repository's Node version, then run:

```sh
node scripts/diagnose-speaker-audio.mjs
node scripts/diagnose-speaker-audio.mjs --real
```

Both commands pass after the fix. `--real` fetches the Salamander A3 sample and requires network access.

The probe runs production playback functions in Chromium's `OfflineAudioContext`. TypeScript compilation removes types; only the diagnostics import is stubbed.

Randomness is fixed. Synthetic sampled audio contains a constant-amplitude sine wave, isolating gain automation from natural piano decay.

Each render lasts ten seconds. The chord lasts eight seconds.

Energy compares 100-millisecond windows starting at 0.1 and 7 seconds. The diagnostic threshold is a maximum 18 dB decline.

That threshold is a proposed regression guard, not an existing product requirement or a universal audibility threshold.

The post-fix synthetic probe measured 0 dB change for fallback audio, 1.8 dB for a full-length sampled buffer, and -16.2 dB for a two-second sample.
The real Salamander sample measured 1.6 dB change. All renders released to silence after the chord.

The overlapping-callback probe schedules two fallback calls against one context at the same audio time.
Before the fix, the first source received stop calls at 8.55 seconds and then 0.08 seconds.
After the fix, it receives only its scheduled 8.55-second stop.

This reproduces exclusive voice cancellation for simultaneous sequence tones. Staggered callbacks reach the same cancellation function when later tones arrive.

## Code path

- `web/components/chord-explorer.tsx:2826`: `playSongSection` calculates milliseconds from score ticks and BPM.
- `web/components/chord-explorer.tsx:2862`: Sequence callbacks invoke `playSequenceNote` separately for each tone.
- `web/components/chord-explorer.tsx:884`: `playSequenceNote` invokes `playChord` for app audio.
- `web/components/chord-explorer.tsx:859`: `playChord` selects MIDI output or sampled audio with fallback.
- `web/lib/chord-audio.ts:178`: Sampled gain ramps toward silence throughout the chord.
- `web/lib/chord-audio.ts:208`: Fallback gain has the same premature decay.
- `web/lib/chord-audio.ts:101`: `stopActivePlayback` stops all voices belonging to the current context.
- `web/lib/chord-audio.ts:131`: Sampled calls also invalidate earlier pending requests through the global request counter.

External MIDI schedules note-off using the configured duration in `web/lib/midi.ts:41`.
External instruments control their own acoustic envelopes. No physical MIDI hardware was tested.

## Implementation handoff

Use the repository's spec-driven TDD skill. Preserve PIA-28-026 and PIA-28-031.

### 1. Hold voices until note-off

Add a sustain segment after attack in sampled and oscillator playback.
Begin the release at the configured note-off, then stop the source after release.

Keep humanized onset and detuning. Avoid merely moving `source.stop`; that leaves the faulty fade intact.

Use rendered energy assertions to prove sustained output near the configured end.
Check short chords and eight-second chords, plus silence after release.

### 2. Extend audible piano sustain

The gain hold alone leaves the real A3 sample about 30 dB quieter near the end.

Recommended approach: retain the piano attack and add a quiet sustained oscillator voice for the remaining chord span.
Crossfade into that voice as the piano decays, and release both voices at note-off.

This avoids arbitrary sample-loop boundaries and supports durations longer than the source buffer.
It changes the sustained timbre, requiring an explicit listening check before acceptance.

Keep the sustained layer audible enough to prevent the reported silence; do not compensate with unbounded gain amplification.

If preserving sampled piano timbre is mandatory, implement validated sustain loops with crossfades instead.
Simply setting `loop = true` across the complete buffer repeats the attack and creates an audible artifact.

Test a short source buffer against a longer chord duration. Include a real-sample listening check outside automated verification.

### 3. Preserve sequence polyphony

Separate exclusive preview cancellation from scheduling voices within one section playback session.
Use one session per section; its tones must not stop or invalidate each other.

Prefer scheduling the complete sequence against one audio-clock origin, preserving onset offsets.
Keep the existing configured-span note-off behavior from PIA-28-031.

Cancellation must still stop the previous session when playback restarts or is explicitly stopped.
Test simultaneous tones, staggered overlapping tones, and concurrent cold sample loading.

The current global request counter must not discard sibling tone loads within one session.
The current fallback-sequence function schedules multiple voices together, but its envelope also needs the sustain fix.

### 4. Add focused diagnostics

Record playback route, session identifier, requested duration, scheduled onset, scheduled note-off, and cancellation reason.
Record sample duration and sustained-layer use when those distinguish premature silence.

Keep events structured and local where detailed traces are needed. Do not include credentials or unrelated user content.

## Why previous tests missed this

`web/tests/chords.test.ts:245` verifies planned duration, not the rendered envelope.
`web/tests/midi-sequence.test.ts:54` verifies callback durations and waiting, not audible sustain or voice cancellation.

Correct stop timestamps do not prove audible energy throughout the highlighted interval.

## Completion requirements for the implementing agent

- Add regression assertions before changing playback code.
- Update requirement coverage references in the Songs specification.
- Update context if the playback session model changes.
- Run the original diagnostic against the completed fix, including a real sample.
- Verify connected-MIDI routing separately; this diagnosis only rendered app audio.
- Run repository verification and report any exact blocker.
- Perform a listening check for sustained timbre and chord transitions.

## Implemented follow-up

Playback envelopes now hold through note-off and release afterward. Sampled playback blends a quiet sustained triangle tone in from chord onset. Its piano sample attack is reduced to balance the next chord's peak. Sequence tones use overlapping app-audio voices so later tones do not cancel earlier ones. Explicit stops and replacement previews still cancel playback.

PIA-28-032 uses the real-sample transition probe at 1.2, 4, and 8 seconds. The revised mix measures a 0.4 dB mid-chord lift, a maximum 2.7 dB next-chord attack rise, and transition troughs within 0.5 dB of the preceding level.

The implementation emits structured start and stop events. PIA-28-026 and PIA-28-031 now state audible sustain and overlapping-tone behavior.
