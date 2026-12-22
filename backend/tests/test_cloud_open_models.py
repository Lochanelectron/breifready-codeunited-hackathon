import json
import httpx
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import open_inference

client=TestClient(app)

@pytest.mark.parametrize("selection,prefix,model",[
    ("qwen35","QWEN35","Qwen/Qwen3.5-2B"),
    ("qwen25","QWEN25","Qwen/Qwen2.5-1.5B-Instruct"),
    ("smollm2","SMOLLM2","HuggingFaceTB/SmolLM2-1.7B-Instruct"),
])
def test_review_selection(monkeypatch,signed_in,selection,prefix,model):
    monkeypatch.setenv("AI_PROVIDER","open")
    monkeypatch.setenv("OPEN_REVIEW_MODEL",selection)
    monkeypatch.setenv(prefix+"_URL","https://models.example/v1")
    monkeypatch.setenv(prefix+"_TOKEN","mock-token")
    original=httpx.AsyncClient
    def handler(r):
        assert r.url.host=="models.example"
        assert r.headers["Authorization"]=="Bearer mock-token"
        assert json.loads(r.content)["model"]==model
        review={"requirements":[{"description":"Build a site","status":"confirmed","source":"request","quote":"Build a site","kind":"deliverable"}]}
        return httpx.Response(200,json={"choices":[{"message":{"content":json.dumps(review)}}]})
    monkeypatch.setattr(open_inference.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    r=client.post("/api/v1/briefs/analyze",json={"request":"Build a site"})
    assert r.status_code==200
    assert r.json()["checklist"]==["Build a site"]

def test_smollm2_rewrite(monkeypatch,signed_in):
    monkeypatch.setenv("AI_PROVIDER","open")
    monkeypatch.setenv("OPEN_REVIEW_MODEL","qwen35")
    monkeypatch.setenv("OPEN_REWRITE_MODEL","smollm2")
    monkeypatch.setenv("SMOLLM2_URL","https://rewrite.example/v1")
    original=httpx.AsyncClient
    def handler(r):
        assert r.url.host=="rewrite.example"
        assert json.loads(r.content)["model"]=="HuggingFaceTB/SmolLM2-1.7B-Instruct"
        return httpx.Response(200,json={"choices":[{"message":{"content":"Build a site."}}]})
    monkeypatch.setattr(open_inference.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    r=client.post("/api/v1/rewrite",json={"text":"Build a site","action":"grammar"})
    assert r.status_code==200
    assert r.json()["text"]=="Build a site."
