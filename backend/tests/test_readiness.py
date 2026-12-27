from app.engine import build_response
from app.schemas import AnalyzeRequest,ModelReview,Requirement

def test_readiness_distinguishes_essential_from_optional():
    data=AnalyzeRequest(request="Build a website")
    review=ModelReview(requirements=[Requirement(description="Website",status="confirmed",source="request",quote="website"),Requirement(description="Deliverable format",status="missing",source="none",priority="low",question="Mockup or implementation?"),Requirement(description="Accent colour",status="missing",source="none",priority="low",question="Preferred accent colour?")])
    r=build_response(data,review)
    assert r.readiness.state=="needs_decisions"
    assert r.readiness.essential_open==1 and r.readiness.optional_open==1
    assert r.questions[0].priority=="high"

def test_optional_only_does_not_block_review():
    r=build_response(AnalyzeRequest(request="Build a website"),ModelReview(requirements=[Requirement(description="Website",status="confirmed",source="request",quote="website"),Requirement(description="Accent colour",status="missing",source="none",priority="low",question="Preferred colour?")]))
    assert r.readiness.state=="review_recommended"
    assert r.readiness.essential_open==0
