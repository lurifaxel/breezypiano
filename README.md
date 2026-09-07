# Pianopal

Pianopal helps people learn piano through chord exploration and joyful practice.

The active application is in `web/`: chord lookup, interactive keyboards, MIDI input,
saved songs and sequences, guided practice, pinned chords, and preferences.
Camera-recognition experiments and Python services are paused.

## Development

Read [AGENTS.md](AGENTS.md), then [web/README.md](web/README.md) for setup.
Use the Node version in the root `.nvmrc` and `npm ci` in `web/`.

The completion command is:

```sh
cd web
npm run verify
```

It runs automated checks and creates fresh evidence. Inspect the relevant desktop/mobile
images and interaction GIFs listed in the verification report before claiming completion.
Open a PR; GitHub Actions runs the same gate and uploads evidence. Generated files
stay under ignored `web/artifacts/`.

Product requirements live in [web/app/SPEC.md](web/app/SPEC.md) and colocated view specs.
See [web/README.md](web/README.md) for focused commands and verification limitations.

## Historical camera work

The paused prototype explored held-chord recognition from prerecorded keyboard video.
Its code remains in `src/pianopal/`, `services/vision_api/`, and `experiments/`.
The [vision service notes](services/vision_api/README.md) and [lessons](lessons.md)
retain historical context; they do not override the active verification contract.

Keep recordings, weights, and generated videos outside Git. Fake camera replay proves
integration only; real recognition accuracy requires labeled footage and hardware validation.
