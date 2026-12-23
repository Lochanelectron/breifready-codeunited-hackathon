from datetime import date
import pytest
from app import engine
from app.schemas import AnalyzeRequest, ModelReview, Requirement

@pytest.mark.parametrize("quote",["2025-12-25","1540-12-25","December 25, 2025","25 December 2025","2025"])
def test_past_deadlines(monkeypatch,quote):
    monkeypatch.setattr(engine,"today",lambda: date(2026,12,24))
    data=AnalyzeRequest(request="Build a prototype",answers=[{"question":"What is the project deadline?","answer":quote}])
    review=ModelReview(requirements=[Requirement(description="Project completion deadline",source="answer",quote=quote,status="confirmed")])
    result=engine.build_response(data,review)
    assert result.requirements[0].status=="unclear"
    assert result.requirements[0].quote==quote
    assert result.questions[0].priority=="high"
    assert "past" in result.brief

@pytest.mark.parametrize("quote",["2026-12-24","2027-01-01"])
def test_today_or_future(monkeypatch,quote):
    monkeypatch.setattr(engine,"today",lambda: date(2026,12,24))
    result=engine.build_response(AnalyzeRequest(request="Deadline "+quote),ModelReview(requirements=[Requirement(description="Deadline",source="request",quote=quote,status="confirmed")]))
    assert result.requirements[0].status=="confirmed"

def test_historical_date_not_deadline(monkeypatch):
    monkeypatch.setattr(engine,"today",lambda: date(2026,12,24))
    result=engine.build_response(AnalyzeRequest(request="Report sales for 2025-12-25"),ModelReview(requirements=[Requirement(description="Historical sales reporting date",source="request",quote="2025-12-25",status="confirmed")]))
    assert result.requirements[0].status=="confirmed"
