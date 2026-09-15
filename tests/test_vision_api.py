"""Focused tests for the bounded local inference HTTP service."""

from __future__ import annotations

import base64
import json
import threading
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer

import pytest

from services.vision_api.predictors import FakePredictor, build_predictor
from services.vision_api.server import decode_request, make_handler


JPEG = b"\xff\xd8\xff\xe0fake-image\xff\xd9"
FRAMES = [base64.b64encode(JPEG).decode("ascii") for _ in range(25)]


def test_decode_request_requires_exactly_25_jpegs() -> None:
    request = json.dumps({"frames": FRAMES}).encode()
    assert decode_request(request) == [JPEG] * 25
    with pytest.raises(ValueError, match="exactly 25"):
        decode_request(json.dumps({"frames": FRAMES[:-1]}).encode())


def test_decode_request_rejects_extra_fields_and_bad_jpeg() -> None:
    with pytest.raises(ValueError, match="only a frames"):
        decode_request(json.dumps({"frames": FRAMES, "extra": 1}).encode())
    bad = [base64.b64encode(b"not-jpeg").decode("ascii")] * 25
    with pytest.raises(ValueError, match="not a JPEG"):
        decode_request(json.dumps({"frames": bad}).encode())


def test_http_health_and_infer_return_notes() -> None:
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(FakePredictor((60, 64, 67))))
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        client = HTTPConnection(*httpd.server_address)
        client.request("GET", "/health", headers={"Origin": "http://localhost:3000"})
        health = client.getresponse()
        assert health.status == 200
        assert health.getheader("Access-Control-Allow-Origin") == "http://localhost:3000"
        assert json.loads(health.read()) == {"status": "ok", "predictor": "fake"}

        payload = json.dumps({"frames": FRAMES}).encode()
        client.request("POST", "/infer", body=payload, headers={"Content-Type": "application/json"})
        response = client.getresponse()
        assert response.status == 200
        value = json.loads(response.read())
        assert value["notes"] == [60, 64, 67]
        assert value["metadata"]["frame_count"] == 25
    finally:
        httpd.shutdown()
        httpd.server_close()
        thread.join(timeout=2)


def test_default_backend_is_deterministic_fake(monkeypatch) -> None:
    # The parser contract covers body validation; this checks backend selection.
    monkeypatch.delenv("BREEZYPIANO_FAKE_NOTES", raising=False)
    assert build_predictor().name == "fake"


def test_fake_backend_reads_development_notes(monkeypatch) -> None:
    monkeypatch.setenv("BREEZYPIANO_FAKE_NOTES", "60,64,67")

    result = build_predictor().predict([JPEG] * 25)

    assert result.notes == (60, 64, 67)
