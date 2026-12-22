import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app import main

@pytest.fixture
def guest(monkeypatch):
    monkeypatch.setenv("GUEST_TEXT_ENABLED","true")
    calls=[]
    async def reserve(user_id, *, max_user_daily=None):
        calls.append((user_id,max_user_daily))
    async def generate(data):
        return {"original_request":data.request,"brief":"Synthetic",
                "requirements":[],"checklist":[],"questions":[],"word_count":1,
                "exceeds_word_limit":False}
    monkeypatch.setattr(main,"reserve_ai_slot",reserve)
    monkeypatch.setattr(main,"generate",generate)
    return TestClient(main.app),calls

def test_guest_uses_fixed_shared_budget(guest):
    c,calls=guest
    assert c.post("/api/v1/guest/analyze",json={"request":"Build a site"}).status_code==200
    assert c.post("/api/v1/guest/refine",json={"request":"Build a site","answers":[{"question":"Deadline?","answer":"January"}],"consent_to_update":True}).status_code==200
    assert calls==[(main.GUEST_BUDGET_ID,5)]*2

def test_guest_restrictions(guest):
    c,calls=guest
    assert c.post("/api/v1/guest/refine",json={"request":"Build a site"}).status_code==400
    assert c.post("/api/v1/guest/analyze",json={"request":"Build a site","attachment_context":"file"}).status_code==400
    assert c.post("/api/v1/guest/analyze",json={"request":"x"*4001}).status_code==422
    assert c.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).status_code==401
    assert c.post("/api/v1/rewrite",json={"text":"Example","action":"grammar"}).status_code==401
    assert not calls

def test_guest_disabled(guest,monkeypatch):
    c,calls=guest
    monkeypatch.delenv("GUEST_TEXT_ENABLED",raising=False)
    assert c.post("/api/v1/guest/analyze",json={"request":"Build a site"}).status_code==403
    assert not calls

@pytest.mark.parametrize("status",[429,503])
def test_guest_fails_closed(guest,monkeypatch,status):
    c,_=guest
    async def denied(*args,**kwargs):
        raise HTTPException(status,"Budget unavailable")
    monkeypatch.setattr(main,"reserve_ai_slot",denied)
    assert c.post("/api/v1/guest/analyze",json={"request":"Build a site"}).status_code==status
