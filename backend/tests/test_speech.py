from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_consent_required():
    r = client.post("/api/v1/speech/transcribe", files={"file": ("clip.wav", b"test", "audio/wav")})
    assert r.status_code == 400

def test_missing_config(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "cloudflare")
    monkeypatch.delenv("CF_AI_TOKEN", raising=False)
    r = client.post("/api/v1/speech/transcribe", data={"consent":"true"},
                    files={"file": ("clip.wav", b"test", "audio/wav")})
    assert r.status_code == 503

def test_unsupported_format():
    r = client.post("/api/v1/speech/transcribe", data={"consent":"true"},
                    files={"file": ("clip.txt", b"test", "text/plain")})
    assert r.status_code == 415

def test_home():
    assert client.get("/").json()["docs"] == "/docs"
