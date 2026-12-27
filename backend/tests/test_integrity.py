from app.integrity import detect_issues
from app.schemas import AnalyzeRequest, ModelReview, Requirement
from app.engine import build_response

def test_budget_change_is_flagged_even_when_model_confirms():
    data=AnalyzeRequest(request="Build a site. Budget ₹15,000.",answers=[{"question":"What is the budget?","answer":"₹25,000"}])
    review=ModelReview(requirements=[Requirement(description="Budget ₹25,000",status="confirmed",source="answer",quote="₹25,000",kind="constraint")])
    result=build_response(data,review)
    assert result.requirements[0].status=="unclear"
    assert result.integrity_issues[0].evidence==["Budget ₹15,000","₹25,000"]
    assert result.questions[0].priority=="high"

def test_same_budget_and_distinct_currency():
    assert not detect_issues(AnalyzeRequest(request="Budget INR 15000.",answers=[{"question":"Budget?","answer":"₹15,000"}]))
    assert not detect_issues(AnalyzeRequest(request="Budget USD 500; budget INR 500."))

def test_quantity_and_deadline():
    data=AnalyzeRequest(request="Build 3 pages. Deadline: 2027-03-01.",answers=[{"question":"How many pages?","answer":"5"},{"question":"Deadline?","answer":"2027-04-01"}])
    assert {i.field for i in detect_issues(data)}=={"quantity (pages)","deadline"}

def test_unrelated_numbers_do_not_conflict():
    assert not detect_issues(AnalyzeRequest(request="Build 3 pages and 5 screens. Founded in 1998."))
