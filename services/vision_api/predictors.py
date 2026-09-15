"""Predictor implementations.

The default fake backend keeps browser and HTTP tests deterministic. V2N is
loaded only when both an external checkout and checkpoint are configured.
"""

from __future__ import annotations

import importlib
import os
import sys
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from .models import InferenceResult, PredictorError


class FakePredictor:
    """Deterministic predictor used without model or image dependencies.

    The default is silence. ``notes`` can be supplied for integration tests.
    """

    name = "fake"

    def __init__(self, notes: Sequence[int] = ()) -> None:
        self._notes = _validate_notes(notes)

    def predict(self, frames: Sequence[bytes]) -> InferenceResult:
        started = time.perf_counter()
        if len(frames) != 25:
            raise PredictorError("predictor requires exactly 25 frames")
        return InferenceResult(
            notes=self._notes,
            confidence=1.0 if self._notes else 0.0,
            metadata={
                "predictor": self.name,
                "frame_count": len(frames),
                "latency_ms": round((time.perf_counter() - started) * 1000, 3),
            },
        )


class V2NPredictor:
    """Adapter for the external V2N checkout and local checkpoint.

    It never downloads weights. The checkout must expose V2N's model modules.
    """

    name = "v2n"

    def __init__(self, checkout: str | os.PathLike[str], checkpoint: str | os.PathLike[str]) -> None:
        self.checkout = Path(checkout).expanduser().resolve()
        self.checkpoint = Path(checkpoint).expanduser().resolve()
        if not self.checkout.is_dir():
            raise PredictorError(f"V2N checkout does not exist: {self.checkout}")
        if not self.checkpoint.is_file():
            raise PredictorError(f"V2N checkpoint does not exist: {self.checkpoint}")
        self._model: Any = None
        self._torch: Any = None
        self._load_error: str | None = None

    def _load(self) -> None:
        if self._model is not None:
            return
        checkout = str(self.checkout)
        if checkout not in sys.path:
            sys.path.insert(0, checkout)
        try:
            import torch
        except (ImportError, ModuleNotFoundError) as exc:
            self._load_error = f"V2N dependencies unavailable: {exc}"
            raise PredictorError(self._load_error) from exc

        try:
            # Imports are repeated after path setup when the service starts
            # outside the V2N checkout.
            module = importlib.import_module("model.module")
            transcriber_module = importlib.import_module("model.transcriber")
            extractor = module.S2SVisualFeatureExtractor(grad_sampling=1.0)
            model = transcriber_module.Transcriber_OnsetOffsetFrameVelocity(
                feature_extractor=extractor,
                num_classes=88,
                dim=512,
                dropout=0.5,
                conformer_depth=3,
                conformer_kernel_size=31,
            )
            state = _load_state_dict(torch, self.checkpoint)
            model.load_state_dict(state)
            model.eval()
            self._model = model
            self._torch = torch
        except Exception as exc:
            self._load_error = f"V2N model initialization failed: {exc}"
            raise PredictorError(self._load_error) from exc

    def predict(self, frames: Sequence[bytes]) -> InferenceResult:
        if len(frames) != 25:
            raise PredictorError("predictor requires exactly 25 frames")
        self._load()
        try:
            import cv2
            import numpy as np
        except ImportError as exc:
            raise PredictorError("V2N inference requires OpenCV and NumPy") from exc
        images = []
        for frame in frames:
            image = cv2.imdecode(np.frombuffer(frame, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
            if image is None:
                raise PredictorError("V2N could not decode a JPEG frame")
            image = cv2.resize(image, (800, 144), interpolation=cv2.INTER_AREA)
            images.append(image.astype(np.float32) / 255.0)
        tensor = self._torch.from_numpy(np.stack(images)).unsqueeze(0)
        with self._torch.no_grad():
            output = self._model(tensor)
        frame_probabilities = output["frame_probs"][0]
        held_probabilities = frame_probabilities[-5:].mean(dim=0)
        active_indices = self._torch.nonzero(
            held_probabilities > 0.5,
            as_tuple=False,
        ).flatten()
        notes = tuple(int(index) + 21 for index in active_indices.tolist())
        confidence = (
            float(held_probabilities[active_indices].mean().item())
            if len(active_indices)
            else 0.0
        )
        return InferenceResult(
            notes=notes,
            confidence=max(0.0, min(1.0, confidence)),
            metadata={"predictor": self.name, "frame_count": len(frames)},
        )


def build_predictor() -> FakePredictor | V2NPredictor:
    """Build the configured backend without fetching external assets."""
    checkout = os.environ.get("BREEZYPIANO_V2N_CHECKOUT")
    checkpoint = os.environ.get("BREEZYPIANO_V2N_CHECKPOINT")
    if checkout or checkpoint:
        if not checkout or not checkpoint:
            raise PredictorError("BREEZYPIANO_V2N_CHECKOUT and BREEZYPIANO_V2N_CHECKPOINT must be set together")
        return V2NPredictor(checkout, checkpoint)
    fake_notes = os.environ.get("BREEZYPIANO_FAKE_NOTES", "")
    if not fake_notes.strip():
        return FakePredictor()
    try:
        notes = [int(value.strip()) for value in fake_notes.split(",")]
    except ValueError as exc:
        raise PredictorError("BREEZYPIANO_FAKE_NOTES must contain comma-separated MIDI notes") from exc
    return FakePredictor(notes)


def _load_state_dict(torch: Any, checkpoint: Path) -> dict[str, Any]:
    if checkpoint.suffix == ".safetensors":
        try:
            from safetensors.torch import load_file
        except ImportError as exc:
            raise PredictorError("safetensors is required for a .safetensors checkpoint") from exc
        state = load_file(str(checkpoint), device="cpu")
    else:
        state = torch.load(str(checkpoint), map_location="cpu", weights_only=True)
    if not isinstance(state, dict):
        raise PredictorError("checkpoint must contain a state dictionary")
    if any(key.startswith("transcriber.") for key in state):
        return {
            key.removeprefix("transcriber."): value
            for key, value in state.items()
            if key.startswith("transcriber.")
        }
    return state


def _validate_notes(notes: Sequence[int]) -> tuple[int, ...]:
    values = tuple(notes)
    if any(not isinstance(note, int) or isinstance(note, bool) or not 0 <= note <= 127 for note in values):
        raise ValueError("notes must be MIDI integers from 0 through 127")
    return tuple(sorted(set(values)))
