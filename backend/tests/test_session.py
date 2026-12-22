import asyncio
import json
import httpx
from fastapi.testclient import TestClient
from app.main import app
from app import budget

def test_session_requires_email_login():
    assert TestClient(app).get("/api/v1/session").status_code == 401

def test_session_no_user_data_or_quota_reservation(monkeypatch,signed_in):
    async def probe():
        return True
    monkeypatch.setattr("app.main.probe_budget_connection",probe)
    result = TestClient(app).get("/api/v1/session")
    assert result.status_code == 200
    assert result.json() == {"authenticated":True,"usage_budget_connected":True}

def test_probe_sends_null_user(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL","https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVER_SECRET","sb_secret_test")
    original=httpx.AsyncClient
    def handler(request):
        assert request.headers["apikey"]=="sb_secret_test"
        assert json.loads(request.content)["p_scope"] is None
        return httpx.Response(200,json='invalid')
    monkeypatch.setattr(budget.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    assert asyncio.run(budget.probe_budget_connection()) is True

def test_probe_fails_closed_without_secret(monkeypatch):
    monkeypatch.delenv("SUPABASE_SERVER_SECRET",raising=False)
    assert asyncio.run(budget.probe_budget_connection()) is False
