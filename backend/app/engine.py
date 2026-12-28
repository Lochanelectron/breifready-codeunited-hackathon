from fastapi import HTTPException
from .schemas import AnalyzeRequest, BriefResponse, ModelReview, Question, Requirement
from .model import analyze_model
from .deadlines import today, past_deadline
from .integrity import detect_issues, affected, resolutions
from .readiness import question_priority, summarize
from .message_guard import guarded_message, message_ceiling
from .task_intent import bare_meeting, fallback_review

# Fixed, context-only lines: never feed personal input into mascot copy.
MASCOT = {
    "gaps": "A few loose ends. My pencil is ready!",
    "complete": "That's looking brief-ready. Coffee break?",
    "updated": "A fresh coat of clarity. Lovely!",
}

def build_response(data: AnalyzeRequest, review: ModelReview) -> BriefResponse:
    reference = today()
    requirements = []
    issues = detect_issues(data)
    resolved = resolutions(data)
    meeting = bare_meeting(data)
    if meeting and (review.output_kind == "message" or
                    (not data.answers and all(r.status == "confirmed" for r in review.requirements))):
        fallback = fallback_review(data, meeting)
        if fallback is None:
            raise HTTPException(502, {"code": "review_required", "message": "This scheduling task needs a structured review of your approved answers. Please try again."})
        review = fallback
    if review.output_kind == "message":
        # Never allow a classification change to silently bypass explicit conflicts.
        if issues or resolved:
            raise HTTPException(502, {"code": "review_required", "message": "Competing project values require a structured review. Clarify your request or try again."})
        text, notice = guarded_message(data, review.message_text)
        count = len(text.split())
        return BriefResponse(output_kind="message", message_notice=notice, original_request=data.request, brief=text,
                             requirements=[], checklist=[], questions=[], word_count=count,
                             exceeds_word_limit=count > data.preferences.word_limit)
    for item in review.requirements:
        # Exact quote checking is necessary, not sufficient for semantic correctness.
        sources = ([data.request] if item.source == "request" else
                   [a.answer for a in data.answers] if item.source == "answer" else [])
        valid = bool(item.quote.strip()) and any(item.quote in s for s in sources)
        if item.status == "missing" or not valid:
            item = item.model_copy(update={
                "status": "missing", "source": "none", "quote": "",
                "question": item.question or "Can you clarify: " + item.description + "?"
            })
        elif item.status == "unclear" and not item.question:
            item = item.model_copy(update={"question": "What exactly is meant by: " + item.quote + "?"})
        past = past_deadline(item, data, reference)
        if past:
            item = item.model_copy(update={
                "status": "unclear", "priority": "high", "field_type": "date",
                "choices": [], "description": "The supplied project deadline is in the past: " + past.isoformat(),
                "question": "The supplied deadline (" + past.isoformat() + ") is before today (" + reference.isoformat() + "). What is the intended deadline?"
            })
        # A selected conflict value is represented once, from its exact approved answer.
        if any(affected(item,issue) for issue,_ in resolved):
            continue
        if item.status != 'missing' and not past:
            issue=next((i for i in issues if affected(item,i)),None)
            if issue:
                item=item.model_copy(update={'status':'unclear','priority':'high','question':issue.question,'field_type':'text','choices':[]})
        if item.status != "confirmed":
            item=item.model_copy(update={"priority":question_priority(item)})
        requirements.append(item)
    for issue,answer in resolved:
        item=Requirement(description=issue.field.capitalize()+": "+answer.removeprefix("Use "),
            status="confirmed", source="answer", quote=answer, kind="constraint")
        past=past_deadline(item,data,reference)
        if past:
            item=item.model_copy(update={"status":"unclear","priority":"high","field_type":"date",
                "question":"The selected deadline ("+past.isoformat()+") is in the past. What is the intended deadline?"})
        requirements.append(item)
    confirmed = [r for r in requirements if r.status == "confirmed"]
    unresolved = [r for r in requirements if r.status != "confirmed"]
    questions = []
    seen = set()
    for issue in issues:
        questions.append(Question(question=issue.question, priority='high',field_type='choice' if issue.choices else 'text',choices=issue.choices))
        seen.add(issue.question.casefold())
    for r in sorted(unresolved, key=lambda r: ["high", "medium", "low"].index(r.priority)):
        key = r.question.strip().casefold()
        if key not in seen:
            seen.add(key)
            questions.append(Question(question=r.question, priority=r.priority,
                                      field_type=r.field_type if r.field_type != "choice" or r.choices else "text",
                                      choices=r.choices if r.field_type == "choice" else []))
    # Render only grounded confirmed items. Do not let a second free-form generation
    # introduce new claims. The frontend must show the quote and allow review.
    brief = "\n".join("- " + r.description for r in confirmed)
    if not brief:
        brief = "No confirmed requirements yet. Review the clarification questions."
    if unresolved:
        brief += "\n\nTo be confirmed:\n" + "\n".join("- " + r.description for r in unresolved)
    count = len(brief.split())
    message = None
    if data.preferences.friendly:
        message = MASCOT["updated" if data.answers else "gaps" if unresolved else "complete"]
    return BriefResponse(original_request=data.request, brief=brief,
                         requirements=requirements,
                         checklist=[r.description for r in confirmed if r.kind == "deliverable"],
                         questions=questions, word_count=count,
                         exceeds_word_limit=count > data.preferences.word_limit,
                         mascot_message=message, integrity_issues=issues,
                         readiness=summarize(requirements,questions,issues))

async def generate(data: AnalyzeRequest) -> BriefResponse:
    review = await analyze_model({
        "current_date": today().isoformat(), "request": data.request, "attachment_context": data.attachment_context,
        "approved_answers": [a.model_dump() for a in data.answers],
        "context": data.preferences.context, "tone": data.preferences.tone,
        "word_target": data.preferences.word_limit, "message_word_ceiling": message_ceiling(data),
        "scheduling_intent": bare_meeting(data) is not None,
    })
    return build_response(data, review)
