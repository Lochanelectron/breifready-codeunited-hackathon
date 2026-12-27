import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app import main

@pytest.fixture
def guest(monkeypatch):
    monkeypatch.setenv("GUEST_TEXT_ENABLED","true")
    monkeypatch.setenv("SUPABASE_SERVER_SECRET","sb_secret_test")
    calls=[]
    async def reserve(user_id, *, guest=False):
        calls.append((user_id,guest))
    async def generate(data):
        return {"original_request":data.request,"brief":"Synthetic",
                "requirements":[],"checklist":[],"questions":[],"word_count":1,
                "exceeds_word_limit":False}
    monkeypatch.setattr(main,"reserve_ai_slot",reserve)
    monkeypatch.setattr(main,"generate",generate)
    return TestClient(main.app,headers={'x-vercel-forwarded-for':'203.0.113.1'}),calls

def test_guest_uses_per_ip_budget(guest):
    c,calls=guest
    assert c.post("/api/v1/guest/analyze",json={"request":"Build a site"}).status_code==200
    assert c.post("/api/v1/guest/refine",json={"request":"Build a site","answers":[{"question":"Deadline?","answer":"January"}],"consent_to_update":True}).status_code==200
    assert len(calls)==2 and calls[0]==calls[1] and calls[0][0].startswith('guest:') and calls[0][1] is True
    assert c.post('/api/v1/guest/analyze',json={'request':'Build a site'},headers={'x-vercel-forwarded-for':'203.0.113.2'}).status_code==200
    assert calls[-1][0]!=calls[0][0]

def test_guest_restrictions(guest):
    c,calls=guest
    assert c.post("/api/v1/guest/refine",json={"request":"Build a site"}).status_code==400
    assert c.post("/api/v1/guest/analyze",json={"request":"Build a site","attachment_context":"file"}).status_code==200
    assert c.post("/api/v1/guest/analyze",json={"request":"x"*12001}).status_code==422
    assert c.post("/api/v1/briefs/analyze",json={"request":"Build a site"}).status_code==401
    assert c.post("/api/v1/rewrite",json={"text":"Example","action":"grammar"}).status_code==401
    assert len(calls)==1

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


def test_guest_tools(guest,monkeypatch):
    from app import speech
    c,calls=guest
    async def complete(*args,**kwargs): return "Synthetic text"
    async def reserve(scope,*,guest=False):
        assert guest and scope.startswith("guest:")
        calls.append((scope,guest))
    monkeypatch.setattr(main,"complete",complete)
    monkeypatch.setattr(speech,"complete",complete)
    monkeypatch.setattr(speech,"reserve_ai_slot",reserve)
    monkeypatch.setenv("AI_PROVIDER","groq")
    assert c.post("/api/v1/guest/rewrite",json={"text":"Example","action":"humanize"}).status_code==200
    assert c.post("/api/v1/guest/attachments/extract",files={"file":("note.txt",b"Example","text/plain")}).json()["context"]=="Example"
    assert c.post("/api/v1/guest/speech/transcribe",files={"file":("clip.wav",b"test","audio/wav")}).status_code==400
    assert c.post("/api/v1/guest/speech/transcribe",data={"consent":"true"},files={"file":("clip.wav",b"test","audio/wav")}).status_code==200
    assert len(calls)==3 and all(v[1] for v in calls)
