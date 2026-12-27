import asyncio
import json
import httpx
import pytest
from fastapi import HTTPException, Request
from app import budget

@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL","https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVER_SECRET","sb_secret_test")
    monkeypatch.delenv("AI_PER_USER_DAILY_LIMIT",raising=False)
    monkeypatch.delenv("AI_PER_USER_MINUTE_LIMIT",raising=False)
    monkeypatch.delenv("AI_GUEST_DAILY_LIMIT",raising=False)

def test_fail_closed(monkeypatch):
    monkeypatch.delenv("SUPABASE_SERVER_SECRET",raising=False)
    with pytest.raises(HTTPException) as e: asyncio.run(budget.reserve_ai_slot("test-user"))
    assert e.value.status_code==503

@pytest.mark.parametrize("answer,status,code",[("ok",None,None),("daily",429,"account_daily_limit"),("minute",429,"personal_minute_limit"),("invalid",503,"quota_unavailable")])
def test_reservation(configured,monkeypatch,answer,status,code):
    original=httpx.AsyncClient
    def handler(r):
        assert r.url.path=="/rest/v1/rpc/reserve_briefready_ai_v2"
        assert r.headers["apikey"]=="sb_secret_test"
        assert json.loads(r.content)=={"p_scope":"user:test-user","p_daily_limit":50,"p_minute_limit":2}
        return httpx.Response(200,json=answer)
    monkeypatch.setattr(budget.httpx,"AsyncClient",lambda **kw:original(transport=httpx.MockTransport(handler),**kw))
    if status is None: asyncio.run(budget.reserve_ai_slot("test-user"))
    else:
        with pytest.raises(HTTPException) as e: asyncio.run(budget.reserve_ai_slot("test-user"))
        assert e.value.status_code==status and e.value.detail["code"]==code

def test_guest_budget(configured,monkeypatch):
    async def call(scope,daily,minute):
        assert scope=="guest:"+"a"*64 and daily==20 and minute==2
        return "daily"
    monkeypatch.setattr(budget,"call_reservation",call)
    with pytest.raises(HTTPException) as e: asyncio.run(budget.reserve_ai_slot("guest:"+"a"*64,guest=True))
    assert e.value.detail["code"]=="guest_daily_limit"

def make_request(ip,extra=()):
    return Request({"type":"http","headers":[(b"x-vercel-forwarded-for",ip.encode()),*extra]})

def test_guest_identity(configured):
    a=budget.guest_scope(make_request("203.0.113.1"))
    assert a==budget.guest_scope(make_request("203.0.113.1",[(b"x-forwarded-for",b"203.0.113.2")]))
    assert a!=budget.guest_scope(make_request("203.0.113.2"))
    assert a==budget.guest_scope(make_request("::ffff:203.0.113.1"))
    assert budget.guest_scope(make_request("2001:db8:1::1"))==budget.guest_scope(make_request("2001:db8:1::2"))
    assert a.startswith("guest:") and len(a)==70 and "203.0.113.1" not in a
    with pytest.raises(HTTPException): budget.guest_scope(make_request("203.0.113.1,203.0.113.2"))
