import json
import httpx
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import model

client = TestClient(app)

def test_login_required():
    for path, data in [("/api/v1/briefs/analyze",{"request":"Build a site"}),
                       ("/api/v1/rewrite",{"text":"Test","action":"grammar"})]:
        assert client.post(path,json=data).status_code == 401
    assert client.post("/api/v1/attachments/extract",files={"file":("a.txt",b"x")}).status_code == 401

@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY","test-server-key")
    monkeypatch.setenv("GEMINI_FREE_PLAN_CONFIRMED","true")

def mock_provider(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(model.httpx,"AsyncClient",
        lambda **kwargs:original(transport=httpx.MockTransport(handler),**kwargs))

def test_free_guard(monkeypatch, signed_in, configured):
    monkeypatch.setenv("GEMINI_FREE_PLAN_CONFIRMED","false")
    mock_provider(monkeypatch,lambda r:pytest.fail("No inference allowed"))
    assert client.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).status_code == 503

def test_shared_key_and_quota(monkeypatch,signed_in,configured):
    calls=[]
    def handler(request):
        calls.append(request)
        assert request.headers["x-goog-api-key"]=="test-server-key"
        assert request.url.host=="generativelanguage.googleapis.com"
        assert "test-server-key" not in str(request.url)
        if len(calls)>1:
            return httpx.Response(429)
        result={"requirements":[{"description":"Build a site","status":"confirmed","source":"request","quote":"Build a site","kind":"deliverable"}]}
        return httpx.Response(200,json={"candidates":[{"content":{"parts":[{"text":json.dumps(result)}]}}]})
    mock_provider(monkeypatch,handler)
    r=client.post("/api/v1/briefs/analyze",json={"request":"Build a site"})
    assert r.status_code==200
    assert r.json()["checklist"]==["Build a site"]
    assert "test-server-key" not in r.text
    assert client.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).status_code==429

def test_malformed_model(monkeypatch,signed_in,configured):
    mock_provider(monkeypatch,lambda r:httpx.Response(200,json={"candidates":[{"content":{"parts":[{"text":"invalid"}]}}]}))
    assert client.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).status_code==502
