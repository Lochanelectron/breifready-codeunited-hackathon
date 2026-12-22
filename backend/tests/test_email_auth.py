import httpx
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app import auth

@pytest.mark.parametrize("provider,confirmed,anonymous,expected",[
    ("email",True,False,200),("email",False,False,403),
    ("google",True,False,403),("email",True,True,403)])
def test_email_session(monkeypatch,provider,confirmed,anonymous,expected):
    monkeypatch.setenv("SUPABASE_URL","https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY","test-public-key")
    original=httpx.AsyncClient
    def handler(r):
        assert r.headers["Authorization"]=="Bearer test-session"
        return httpx.Response(200,json={"id":"test-user","email":"test@example.com",
            "email_confirmed_at":"2026-12-22T00:00:00Z" if confirmed else None,
            "is_anonymous":anonymous,"app_metadata":{"provider":provider}})
    monkeypatch.setattr(auth.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    r=TestClient(app).post("/api/v1/attachments/extract",
        headers={"Authorization":"Bearer test-session"},
        files={"file":("notes.txt",b"Reference","text/plain")})
    assert r.status_code==expected
