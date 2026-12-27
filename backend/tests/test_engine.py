from fastapi.testclient import TestClient
from app.main import app
from app.schemas import AnalyzeRequest, ModelReview, Requirement
from app.engine import build_response

def item(**kwargs):
    return Requirement(**kwargs)

def test_unverified_quote_not_confirmed():
    data = AnalyzeRequest(request="Build a mobile-friendly website")
    review = ModelReview(requirements=[
        item(description="Mobile-friendly website", status="confirmed",
             source="request", quote="mobile-friendly website", kind="deliverable"),
        item(description="Budget is 500", status="confirmed",
             source="request", quote="Budget is 500", kind="constraint"),
    ])
    result = build_response(data, review)
    assert result.checklist == ["Mobile-friendly website"]
    assert result.requirements[1].status == "missing"
    assert result.requirements[1].quote == ""
    assert result.mascot_message is None

def test_friendly_is_optional_and_does_not_change_brief():
    data = AnalyzeRequest(request="Build a site")
    review = ModelReview(requirements=[
        item(description="Deadline", status="missing", source="none",
             question="When is it due?", priority="high")])
    first = build_response(data, review)
    data.preferences.friendly = True
    second = build_response(data, review)
    assert first.brief == second.brief
    assert second.mascot_message
    assert second.questions[0].priority == "high"

def test_refine_requires_consent(signed_in):
    client = TestClient(app)
    res = client.post("/api/v1/briefs/refine", json={
        "request": "Build a site", "answers": [{"question": "Deadline?", "answer": "Friday"}]})
    assert res.status_code == 400

def test_health_and_input_validation(signed_in):
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.post("/api/v1/briefs/analyze", json={"request": " "}).status_code == 422

def test_attachment_is_reference_only(signed_in):
    client = TestClient(app)
    res = client.post("/api/v1/attachments/extract",
                      files={"file": ("notes.txt", b"Reference material", "text/plain")})
    assert res.status_code == 200
    assert res.json()["requires_confirmation"] is True


def test_social_message_is_reusable_text_not_analysis():
    source = "hello niyomi\nim sakura your best friend\nbye"
    review = ModelReview(output_kind="message", message_text="Hello Niyomi! I'm Sakura, your best friend. Bye!", requirements=[])
    result = build_response(AnalyzeRequest(request=source), review)
    assert result.output_kind == "message"
    assert result.brief == review.message_text
    assert result.original_request == source
    assert result.requirements == result.questions == result.checklist == []
    assert result.readiness is None
    assert result.integrity_issues == []

def test_message_schema_rejects_mixed_or_empty_output():
    import pytest
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        ModelReview(output_kind="message", message_text=" ", requirements=[])
    with pytest.raises(ValidationError):
        ModelReview(output_kind="project", requirements=[])
    with pytest.raises(ValidationError):
        ModelReview(output_kind="message", message_text="Hello", requirements=[
            item(description="Greeting", status="confirmed", source="request", quote="Hello")])

def test_message_classification_cannot_bypass_explicit_conflict():
    import pytest
    from fastapi import HTTPException
    source = "Build a site. Budget INR 15000. Budget INR 25000."
    with pytest.raises(HTTPException) as error:
        build_response(AnalyzeRequest(request=source), ModelReview(output_kind="message", message_text="Build a site.", requirements=[]))
    assert error.value.status_code == 502

def test_adaptive_generation_uses_one_model_call(monkeypatch):
    import asyncio
    from app import engine
    calls = []
    async def review(data):
        calls.append(data)
        return ModelReview(output_kind="message", message_text="Hi Niyomi! I'm Sakura.", requirements=[])
    monkeypatch.setattr(engine, "analyze_model", review)
    result = asyncio.run(engine.generate(AnalyzeRequest(request="hi niyomi im sakura")))
    assert len(calls) == 1
    assert result.brief == "Hi Niyomi! I'm Sakura."
    assert result.output_kind == "message"


def test_professional_message_detailed_length_does_not_create_new_context():
    source = "hello niyomi\nim sakura your best friend\nbye"
    data = AnalyzeRequest(request=source, preferences={"tone":"professional","word_limit":500})
    review = ModelReview(output_kind="message", message_text="Hello Niyomi, I am Sakura, your best friend. " + ("Our shared projects and professional commitments are important. " * 30), requirements=[])
    result = build_response(data, review)
    assert result.brief == source
    assert result.message_notice
    assert result.output_kind == "message"
    assert result.readiness is None

def test_short_message_rejects_compact_invented_relationship():
    data = AnalyzeRequest(request="hello niyomi im sakura your best friend bye", preferences={"tone":"professional","word_limit":500})
    result = build_response(data, ModelReview(output_kind="message", message_text="Hello Niyomi, I am Sakura, your colleague. Goodbye.", requirements=[]))
    assert result.brief == data.request
    assert result.message_notice

def test_professional_short_message_preserves_facts():
    data = AnalyzeRequest(request="hello niyomi im sakura your best friend bye", preferences={"tone":"professional","word_limit":500})
    draft = "Hello Niyomi, I am Sakura, your best friend. Goodbye."
    result = build_response(data, ModelReview(output_kind="message", message_text=draft, requirements=[]))
    assert result.brief == draft
    assert result.message_notice is None

def test_explicit_composition_request_is_not_treated_as_verbatim_message():
    data = AnalyzeRequest(request="Write a birthday greeting to Maya.")
    draft = "Happy birthday, Maya! Wishing you a wonderful day."
    result = build_response(data, ModelReview(output_kind="message", message_text=draft, requirements=[]))
    assert result.brief == draft
    assert result.message_notice is None
