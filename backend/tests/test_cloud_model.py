import json
import httpx
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import model

client = TestClient(app)

@pytest.fixture
def configure(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "cloudflare")
    monkeypatch.setenv("CF_ACCOUNT_ID", "test-account")
    monkeypatch.setenv("CF_AI_TOKEN", "test-not-a-real-key")
    monkeypatch.setenv("CF_FREE_PLAN_CONFIRMED", "true")

def install_mock(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(model.httpx, "AsyncClient",
        lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs))

def test_cloud_disabled_without_free_confirmation(monkeypatch, configure):
    monkeypatch.setenv("CF_FREE_PLAN_CONFIRMED", "false")
    def handler(request):
        pytest.fail("Unconfirmed billing must not call inference")
    install_mock(monkeypatch, handler)
    r = client.post("/api/v1/briefs/analyze", json={"request":"Build a website"})
    assert r.status_code == 503

def test_cloud_analysis_and_quota(monkeypatch, configure):
    calls = []
    def handler(request):
        calls.append(request)
        assert request.headers["Authorization"] == "Bearer test-not-a-real-key"
        assert str(request.url).endswith("/accounts/test-account/ai/v1/chat/completions")
        body = json.loads(request.content)
        assert body["model"].startswith("@cf/")
        assert body["max_tokens"] <= 2200
        if len(calls) > 1:
            return httpx.Response(429)
        result = {"requirements":[{"description":"Build a website","status":"confirmed",
                    "source":"request","quote":"Build a website","kind":"deliverable"}]}
        return httpx.Response(200, json={"choices":[{"message":{"content":json.dumps(result)}}]})
    install_mock(monkeypatch, handler)
    r = client.post("/api/v1/briefs/analyze", json={"request":"Build a website"})
    assert r.status_code == 200
    assert r.json()["checklist"] == ["Build a website"]
    r = client.post("/api/v1/briefs/analyze", json={"request":"Build a website"})
    assert r.status_code == 429
    assert len(calls) == 2

def test_malformed_model_output(monkeypatch, configure):
    install_mock(monkeypatch, lambda request: httpx.Response(200,
        json={"choices":[{"message":{"content":"not valid JSON"}}]}))
    r = client.post("/api/v1/briefs/analyze", json={"request":"Build a website"})
    assert r.status_code == 502
