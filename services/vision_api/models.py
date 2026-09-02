"""Small, dependency-free contracts shared by the HTTP service and predictors."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol, Sequence


@dataclass(frozen=True, slots=True)
class InferenceResult:
    """Predicted held notes and serializable diagnostics."""

    notes: tuple[int, ...]
    confidence: float
    metadata: dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {
            "notes": list(self.notes),
            "confidence": self.confidence,
            "metadata": dict(self.metadata),
        }


class Predictor(Protocol):
    """Inference boundary receiving 25 JPEG bytes in chronological order."""

    name: str

    def predict(self, frames: Sequence[bytes]) -> InferenceResult:
        """Return held MIDI note numbers for one one-second frame window."""


class PredictorError(RuntimeError):
    """Raised when an inference backend cannot produce a result."""
