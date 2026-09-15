"""Standard-library HTTP API for one-second piano video windows."""

from __future__ import annotations

import base64
import binascii
import json
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlparse

from .models import Predictor, PredictorError

FRAME_COUNT = 25
MAX_REQUEST_BYTES = 8 * 1024 * 1024
MAX_FRAME_BYTES = 512 * 1024
_JPEG_PREFIX = b"\xff\xd8\xff"
_JPEG_MARKERS = (
    set(range(0xC0, 0xC4))
    | set(range(0xC5, 0xC8))
    | set(range(0xC9, 0xCC))
    | set(range(0xCD, 0xD0))
    | set(range(0xE0, 0xF0))
    | {0xDB, 0xDC, 0xDD, 0xFE}
)


class RequestValidationError(ValueError):
    """Raised when an inference request violates its wire contract."""


def decode_request(payload: bytes) -> list[bytes]:
    if len(payload) > MAX_REQUEST_BYTES:
        raise RequestValidationError("request body exceeds the size limit")
    try:
        data = json.loads(payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise RequestValidationError("request body must be valid UTF-8 JSON") from exc
    if not isinstance(data, dict) or set(data) != {"frames"}:
        raise RequestValidationError("request must contain only a frames array")
    encoded = data["frames"]
    if not isinstance(encoded, list) or len(encoded) != FRAME_COUNT:
        raise RequestValidationError("frames must contain exactly 25 base64 JPEG strings")
    frames: list[bytes] = []
    for index, item in enumerate(encoded):
        if not isinstance(item, str) or not item:
            raise RequestValidationError(f"frame {index} must be a non-empty base64 string")
        try:
            frame = base64.b64decode(item, validate=True)
        except (ValueError, binascii.Error) as exc:
            raise RequestValidationError(f"frame {index} is not valid base64") from exc
        if len(frame) > MAX_FRAME_BYTES:
            raise RequestValidationError(f"frame {index} exceeds the size limit")
        if not _looks_like_jpeg(frame):
            raise RequestValidationError(f"frame {index} is not a JPEG")
        frames.append(frame)
    return frames


def _looks_like_jpeg(frame: bytes) -> bool:
    """Perform a dependency-free JPEG marker sanity check."""
    return (
        len(frame) >= 5
        and frame.startswith(_JPEG_PREFIX)
        and frame[3] in _JPEG_MARKERS
        and frame.endswith(b"\xff\xd9")
    )


def make_handler(predictor: Predictor) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        server_version = "BreezyPianoVision/1"

        def _origin(self) -> str | None:
            origin = self.headers.get("Origin")
            if not origin:
                return None
            parsed = urlparse(origin)
            if parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"} and not parsed.path:
                return origin
            return None

        def _send(self, status: HTTPStatus, value: dict[str, Any], *, origin: str | None = None) -> None:
            body = json.dumps(value, separators=(",", ":")).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self) -> None:  # noqa: N802
            origin = self._origin()
            self.send_response(HTTPStatus.NO_CONTENT)
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Vary", "Origin")
            self.end_headers()

        def do_GET(self) -> None:  # noqa: N802
            if self.path != "/health":
                self._send(HTTPStatus.NOT_FOUND, {"error": "not found"}, origin=self._origin())
                return
            self._send(HTTPStatus.OK, {"status": "ok", "predictor": predictor.name}, origin=self._origin())

        def do_POST(self) -> None:  # noqa: N802
            if self.path != "/infer":
                self._send(HTTPStatus.NOT_FOUND, {"error": "not found"}, origin=self._origin())
                return
            raw_length = self.headers.get("Content-Length")
            try:
                length = int(raw_length) if raw_length is not None else -1
            except ValueError:
                length = -1
            if length < 0 or length > MAX_REQUEST_BYTES:
                self._send(
                    HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                    {"error": "invalid or oversized Content-Length"},
                    origin=self._origin(),
                )
                return
            content_type = self.headers.get("Content-Type", "")
            if content_type.split(";", 1)[0].strip().lower() != "application/json":
                self._send(
                    HTTPStatus.UNSUPPORTED_MEDIA_TYPE,
                    {"error": "Content-Type must be application/json"},
                    origin=self._origin(),
                )
                return
            try:
                frames = decode_request(self.rfile.read(length))
                result = predictor.predict(frames)
            except RequestValidationError as exc:
                self._send(HTTPStatus.BAD_REQUEST, {"error": str(exc)}, origin=self._origin())
                return
            except PredictorError as exc:
                self._send(HTTPStatus.SERVICE_UNAVAILABLE, {"error": str(exc)}, origin=self._origin())
                return
            self._send(HTTPStatus.OK, result.as_dict(), origin=self._origin())

        def log_message(self, format: str, *args: Any) -> None:
            return

    return Handler


def serve(predictor: Predictor, host: str = "127.0.0.1", port: int = 8765) -> None:
    """Serve until interrupted."""
    server = ThreadingHTTPServer((host, port), make_handler(predictor))
    try:
        server.serve_forever()
    finally:
        server.server_close()
