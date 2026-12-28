"""Narrow fallback for an unmistakable, bare meeting delegation.
The model handles general task intent; this guard prevents simple scheduling
requests from being silently downgraded to correspondence.
"""
import re
from .schemas import ModelReview, Requirement

# Deliberately match only a short action clause, with optional conventional
# greeting/sign-off on separate lines. Do not guess about richer requests.
MEETING = re.compile(
    r"(?:(?:can|could|would|will) you\s+|please\s+)?"
    r"(?:set\s*up|schedule|arrange|organize|organise|book)\s+"
    r"(?:(?:a|my|our|the)\s+)?meeting"
    r"(?:\s+with\s+[\w.'’-]+(?:\s+[\w.'’-]+){0,2}?)?"
    r"(?:\s+(?P<urgent>asap|as soon as possible))?[?.!]*", re.I
)
GREETING = re.compile(r"(?:hello|hi|hey|dear)\s+[\w.'’ -]+[,!]*",re.I)
SIGNOFF = re.compile(r"(?:regards|best regards|kind regards|thanks|thank you|sincerely)[,.!]*",re.I)
TIMING = re.compile(r"\b(?:at|on|next|today|tomorrow|morning|afternoon|evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday|am|pm|zoom|teams|for|about|via|in)\b|\d",re.I)

def bare_meeting(data):
    lines = [line.strip() for line in data.request.splitlines() if line.strip()]
    if lines and GREETING.fullmatch(lines[0]):
        lines.pop(0)
    if len(lines) >= 2 and SIGNOFF.fullmatch(lines[-2]):
        lines = lines[:-2]
    elif lines and SIGNOFF.fullmatch(lines[-1]):
        lines.pop()
    if len(lines) != 1:
        return None
    clause = lines[0]
    match = MEETING.fullmatch(clause)
    if not match or TIMING.search(clause):
        return None
    return clause, bool(match.group("urgent"))

def fallback_review(data, meeting):
    clause, urgent = meeting
    timing = ("When should the meeting take place, and does ASAP refer to arranging it or holding it?"
              if urgent else "When should the meeting take place (date and time)?")
    fields = [
        ("Meeting date and time", timing, "high"),
        ("Meeting purpose", "What is the meeting about?", "medium"),
        ("Meeting duration", "How long should the meeting last?", "medium"),
        ("Meeting format or location", "Should the meeting be online or in person, and where?", "low"),
    ]
    answers = {a.question:a.answer for a in data.answers}
    # Never silently discard answers from a different model-generated review.
    if set(answers) - {q for _,q,_ in fields}:
        return None
    items = [Requirement(description="Requested task: "+clause,status="confirmed",
                          source="request",quote=clause,kind="deliverable")]
    for label,question,priority in fields:
        answer=answers.get(question)
        if answer:
            items.append(Requirement(description=(label+": "+answer)[:500],status="confirmed",
                                     source="answer",quote=answer,kind="constraint"))
        else:
            items.append(Requirement(description=label+" not specified",status="missing",
                                     source="none",question=question,priority=priority))
    return ModelReview(requirements=items)
