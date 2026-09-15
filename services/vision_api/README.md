# BreezyPiano vision API

This local service accepts one second of keyboard footage and returns held
MIDI notes. Each request contains exactly 25 base64-encoded JPEG frames.

Start the deterministic development backend from the repository root:

```text
python -m services.vision_api
```

The service listens on `127.0.0.1:8765`. Use `GET /health` for readiness and
`POST /infer` with `{ "frames": [/* 25 JPEG strings */] }` for inference.

The default fake predictor returns silence. Tests can inject known notes
through `FakePredictor`. It makes browser integration deterministic.

Return a test C major chord during browser development:

```text
BREEZYPIANO_FAKE_NOTES=60,64,67 python -m services.vision_api
```

## Optional V2N backend

Set both environment variables to existing local paths:

```text
BREEZYPIANO_V2N_CHECKOUT=/tmp/breezypiano-v2n-code \
BREEZYPIANO_V2N_CHECKPOINT=/path/to/v2n_pianovam.safetensors \
python -m services.vision_api
```

The adapter checks both paths and loads V2N dynamically. It never downloads
or stores model weights. V2N expects a perspective-corrected 800 by 144 crop.

Only localhost origins receive CORS headers. Requests are limited to 8 MiB,
and each JPEG is limited to 512 KiB. Frames remain in memory only.
