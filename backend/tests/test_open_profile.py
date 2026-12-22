import json
import httpx
from fastapi.testclient import TestClient
from app.main import app
from app import open_inference

client=TestClient(app)

def test_open_profile_no_paid_fallback(monkeypatch,signed_in):
    monkeypatch.setenv("AI_PROVIDER","open")
    monkeypatch.delenv("OLMO_URL",raising=False)
    monkeypatch.setenv("GEMINI_API_KEY","must-not-use")
    monkeypatch.setenv("GEMINI_FREE_PLAN_CONFIRMED","true")
    assert client.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).status_code==503

def test_olmo_adapter(monkeypatch,signed_in):
    monkeypatch.setenv("AI_PROVIDER","open")
    monkeypatch.setenv("OLMO_URL","http://olmo.internal/v1")
    original=httpx.AsyncClient
    def handler(r):
        assert r.url.host=="olmo.internal"
        assert "x-goog-api-key" not in r.headers
        payload=json.loads(r.content)
        assert payload["model"]=="olmo2"
        review={"requirements":[{"description":"Build a site","status":"confirmed","source":"request","quote":"Build a site","kind":"deliverable"}]}
        return httpx.Response(200,json={"choices":[{"message":{"content":json.dumps(review)}}]})
    monkeypatch.setattr(open_inference.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    assert client.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).json()["checklist"]==["Build a site"]

def test_vosk_format(monkeypatch,signed_in):
    monkeypatch.setenv("AI_PROVIDER","open")
    r=client.post("/api/v1/speech/transcribe",files={"file":("a.webm",b"test","audio/webm")},data={"consent":"true"})
    assert r.status_code==415

def test_read_aloud_requires_login():
    assert client.post("/api/v1/speech/read-aloud",json={"text":"Hello"}).status_code==401
