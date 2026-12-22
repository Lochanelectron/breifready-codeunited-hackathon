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
