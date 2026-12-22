from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_consent_required(signed_in):
    r = client.post("/api/v1/speech/transcribe", files={"file": ("clip.wav", b"test", "audio/wav")})
    assert r.status_code == 400

def test_missing_config(monkeypatch, signed_in):
    monkeypatch.setenv("GEMINI_FREE_PLAN_CONFIRMED", "true")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    r = client.post("/api/v1/speech/transcribe", data={"consent":"true"},
                    files={"file": ("clip.wav", b"test", "audio/wav")})
    assert r.status_code == 503

def test_unsupported_format(signed_in):
    r = client.post("/api/v1/speech/transcribe", data={"consent":"true"},
                    files={"file": ("clip.txt", b"test", "text/plain")})
    assert r.status_code == 415

def test_home():
    assert client.get("/").json()["docs"] == "/docs"
