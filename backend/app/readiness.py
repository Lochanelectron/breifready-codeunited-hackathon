"""Explain readiness based on unresolved decisions, not a model confidence score."""
import re
from .schemas import Readiness
ESSENTIAL=re.compile(r"\b(scope|deliverable format|deliverables?|budget|deadline|due date|acceptance criteria|success criteria|feasib\w*|conflict|contradict\w*)\b",re.I)
def question_priority(item):
    if item.priority=="high" or item.kind=="deliverable" or ESSENTIAL.search(item.description+" "+item.question):
        return "high"
    return item.priority

def summarize(requirements,questions,issues):
    essential=sum(q.priority=="high" for q in questions)
    optional=len(questions)-essential
    confirmed=sum(r.status=="confirmed" for r in requirements)
    reasons=[]
    if issues:reasons.append(f"{len(issues)} competing value group(s) need an explicit decision.")
    if essential:reasons.append(f"{essential} essential decision(s) may change scope, cost, timing or feasibility.")
    if not confirmed:reasons.append("No requirement has been confirmed from source evidence yet.")
    if optional:reasons.append(f"{optional} additional detail(s) remain open; answer those that matter to your project.")
    state="needs_decisions" if essential or issues or not confirmed else "review_recommended" if optional else "ready_for_review"
    if not reasons:reasons.append("No unresolved decisions were identified in this review. Check the evidence and feasibility before sharing.")
    return Readiness(state=state,essential_open=essential,optional_open=optional,reasons=reasons)
