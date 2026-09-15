"""Deterministic visual primitives for BreezyPiano."""

from .contact import (
    ContactInferenceConfig,
    FingertipContact,
    FingertipLandmark,
    FrameObservation,
    HandLandmarks,
    HeldChordInference,
    VisualKeyEvidence,
    infer_held_chord,
    map_frame_contacts,
)
from .keyboard import (
    BlackKeyRectangle,
    KeyAnchor,
    KeyMapping,
    KeyboardDetection,
    KeyboardGeometry,
    detect_keyboard_geometry,
)
from .hands import HandDetection, HandLandmark, HandLandmarker
from .observation import MEDIAPIPE_FINGERTIP_INDICES, frame_observation_from_detections
from .video import VideoFrame, VideoFrameReader, VideoMetadata

__all__ = [
    "ContactInferenceConfig",
    "FingertipContact",
    "FingertipLandmark",
    "FrameObservation",
    "HandLandmarks",
    "HeldChordInference",
    "BlackKeyRectangle",
    "KeyAnchor",
    "KeyMapping",
    "KeyboardDetection",
    "KeyboardGeometry",
    "VisualKeyEvidence",
    "detect_keyboard_geometry",
    "infer_held_chord",
    "map_frame_contacts",
    "HandDetection",
    "HandLandmark",
    "HandLandmarker",
    "MEDIAPIPE_FINGERTIP_INDICES",
    "frame_observation_from_detections",
    "VideoFrame",
    "VideoFrameReader",
    "VideoMetadata",
]
