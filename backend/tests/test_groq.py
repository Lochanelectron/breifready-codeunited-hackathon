import json
import httpx
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import groq_inference

client = TestClient(app)

@pytest.fixture
def groq_ready(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER","groq")
    monkeypatch.delenv("GROQ_API_KEY",raising=False)
    monkeypatch.setenv("BriefReady","test-key")
    monkeypatch.setenv("GROQ_FREE_PLAN_CONFIRMED","true")

def mock(monkeypatch,handler):
    original=httpx.AsyncClient
    monkeypatch.setattr(groq_inference.httpx,"AsyncClient",
        lambda **kw:original(transport=httpx.MockTransport(handler),**kw))

def test_review_and_quota(monkeypatch,signed_in,groq_ready):
    calls=[]
    def handler(r):
        calls.append(r)
        assert r.url.host=="api.groq.com"
        assert r.headers["Authorization"]=="Bearer test-key"
        p=json.loads(r.content)
        assert p["model"]=="qwen/qwen3.8-27b"
        assert p["response_format"]=={"type":"json_object"}
        if len(calls)>1:
            return httpx.Response(429)
        review={"requirements":[{"description":"Build a site","status":"confirmed","source":"request","quote":"Build a site","kind":"deliverable"}]}
        return httpx.Response(200,json={"choices":[{"finish_reason":"stop","message":{"content":json.dumps(review)}}]})
    mock(monkeypatch,handler)
    r=client.post("/api/v1/briefs/analyze",json={"request":"Build a site"})
    assert r.status_code==200
    assert r.json()["checklist"]==["Build a site"]
    assert "test-key" not in r.text
    assert client.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).status_code==429

def test_guard(monkeypatch,signed_in,groq_ready):
    monkeypatch.setenv("GROQ_FREE_PLAN_CONFIRMED","false")
    mock(monkeypatch,lambda r:pytest.fail("Must not call provider"))
    assert client.post("/api/v1/rewrite",json={"text":"Test","action":"grammar"}).status_code==503
    assert client.get("/health").json()["text_ai_configured"] is False

def test_audio(monkeypatch,signed_in,groq_ready):
    def handler(r):
        assert r.url.path.endswith("/audio/transcriptions")
        assert b"whisper-large-v3-turbo" in r.content
        assert b"audio-sample" in r.content
        return httpx.Response(200,json={"text":"Example transcript"})
    mock(monkeypatch,handler)
    r=client.post("/api/v1/speech/transcribe",files={"file":("clip.webm",b"audio-sample","audio/webm")},data={"consent":"true"})
    assert r.status_code==200
    assert r.json()["text"]=="Example transcript"

def test_health(groq_ready):
    h=client.get("/health").json()
    assert h["model"]=="qwen/qwen3.8-27b"
    assert h["text_ai_configured"] and h["vision_configured"]

def test_vision(monkeypatch,signed_in,groq_ready):
    import io
    from PIL import Image
    image=io.BytesIO()
    Image.new("RGB",(8,8)).save(image,format="PNG")
    def handler(r):
        p=json.loads(r.content)
        assert p["messages"][1]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
        return httpx.Response(200,json={"choices":[{"finish_reason":"stop","message":{"content":"A black square."}}]})
    mock(monkeypatch,handler)
    r=client.post("/api/v1/attachments/extract",files={"file":("square.png",image.getvalue(),"image/png")})
    assert r.status_code==200
    assert r.json()["context"]=="A black square."
