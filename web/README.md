# Pianopal Web

This Vinext application follows the component and route structure used by Staffli B2B.
It captures the device camera and sends corrected keyboard frames to the vision API.

The chord lookup works without the camera or inference service.
It uses Tonal's chord dictionary for broad chord-symbol coverage, aliases,
pitch formulas, and chord detection. Inversions are generated locally.
Reverse lookup identifies chords from exact keys clicked on the piano.

## Local setup

Use Node 22, then install and start the web application:

```text
nvm use
npm install
npm run dev
```

Start deterministic camera recognition from the repository root:

```text
PIANOPAL_FAKE_NOTES=60,64,67 python -m services.vision_api
```

The default endpoint is `http://127.0.0.1:8765`.
Copy `.env.example` to `.env.local` when another local endpoint is required.

Production uses the same-origin `/api/vision` service automatically.
Pushes to `main` deploy the web application and packaged V2N API together.

Real V2N setup is documented in `services/vision_api/README.md`.
Frames remain in memory and are never stored by the service.

## Verification

```text
npm test
npm run lint
npm run build
```

## Visual proof

Generate a deterministic integration replay with Chrome and ImageMagick:

```text
npm run proof
```

The command starts isolated local services and captures desktop and mobile evidence.
It validates the exact 25-frame request and rendered C-major result.
It does not measure recognition accuracy on real camera footage.
