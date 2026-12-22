import asyncio
import httpx
import pytest
from fastapi import HTTPException
from app import budget

def test_fail_closed(monkeypatch):
    monkeypatch.delenv("SUPABASE_SERVER_SECRET",raising=False)
    with pytest.raises(HTTPException) as e:
        asyncio.run(budget.reserve_ai_slot("test-user"))
    assert e.value.status_code==503

@pytest.mark.parametrize("answer,status",[(True,None),(False,429),({"unexpected":1},503)])
def test_reservation(monkeypatch,answer,status):
    for k,v in {"SUPABASE_URL":"https://example.supabase.co","SUPABASE_SERVER_SECRET":"sb_secret_test",
                "AI_DAILY_LIMIT":"20","AI_PER_USER_DAILY_LIMIT":"5","AI_PER_MINUTE_LIMIT":"2"}.items():
        monkeypatch.setenv(k,v)
    original=httpx.AsyncClient
    def handler(r):
        assert r.url.path=="/rest/v1/rpc/reserve_briefready_ai"
        assert r.headers["apikey"]=="sb_secret_test"
        assert "sb_secret_test" not in str(r.url)
        return httpx.Response(200,json=answer)
    monkeypatch.setattr(budget.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    if status is None:
        asyncio.run(budget.reserve_ai_slot("test-user"))
    else:
        with pytest.raises(HTTPException) as e:
            asyncio.run(budget.reserve_ai_slot("test-user"))
        assert e.value.status_code==status


def test_requested_default_limits(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL","https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVER_SECRET","sb_secret_test")
    for name in ("AI_DAILY_LIMIT","AI_PER_USER_DAILY_LIMIT","AI_PER_MINUTE_LIMIT"):
        monkeypatch.delenv(name,raising=False)
    import json
    original=httpx.AsyncClient
    def handler(r):
        assert json.loads(r.content)=={"p_user":"test-user","p_day_limit":10000,"p_user_limit":25,"p_minute_limit":2}
        return httpx.Response(200,json=True)
    monkeypatch.setattr(budget.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    asyncio.run(budget.reserve_ai_slot("test-user"))
