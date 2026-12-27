from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

class Preferences(StrictModel):
    context: str = Field(default="general project", max_length=100)
    tone: Literal["professional", "technical", "conversational", "simple"] = "professional"
    word_limit: int = Field(default=250, ge=25, le=1000)
    friendly: bool = False

class Answer(StrictModel):
    question: str = Field(min_length=1, max_length=500)
    answer: str = Field(min_length=1, max_length=2000)

    @field_validator("question", "answer")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Must not be blank")
        return v.strip()

class AnalyzeRequest(StrictModel):
    request: str = Field(min_length=1, max_length=12000)
    attachment_context: str = Field(default="", max_length=8000)
    answers: list[Answer] = Field(default_factory=list, max_length=20)
    consent_to_update: bool = False
    preferences: Preferences = Field(default_factory=Preferences)

    @field_validator("request")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Enter a request first")
        return v

class Requirement(StrictModel):
    description: str = Field(min_length=1, max_length=500)
    status: Literal["confirmed", "unclear", "missing"]
    source: Literal["request", "answer", "none"]
    quote: str = Field(default="", max_length=2000)
    question: str = Field(default="", max_length=500)
    priority: Literal["high", "medium", "low"] = "medium"
    kind: Literal["deliverable", "constraint", "responsibility", "other"] = "other"
    field_type: Literal["text", "date", "number", "choice"] = "text"
    choices: list[str] = Field(default_factory=list, max_length=8)

class ModelReview(StrictModel):
    output_kind: Literal["project", "message"] = "project"
    message_text: str = Field(default="", max_length=30000)
    requirements: list[Requirement] = Field(max_length=30)

    @model_validator(mode="after")
    def validate_output_kind(self):
        if self.output_kind == "message":
            if not self.message_text.strip() or self.requirements:
                raise ValueError("A message must contain reusable text, not project requirements")
        elif not self.requirements or self.message_text.strip():
            raise ValueError("A project review must contain requirements, not a message draft")
        return self

class Question(StrictModel):
    question: str
    priority: Literal["high", "medium", "low"]
    field_type: Literal["text", "date", "number", "choice"] = "text"
    choices: list[str] = Field(default_factory=list, max_length=8)

class Readiness(StrictModel):
    state: Literal['needs_decisions', 'review_recommended', 'ready_for_review']
    essential_open: int
    optional_open: int
    reasons: list[str]

class IntegrityIssue(StrictModel):
    field: str
    message: str
    evidence: list[str]
    question: str
    choices: list[str] = Field(default_factory=list)

class BriefResponse(StrictModel):
    output_kind: Literal["project", "message"] = "project"
    message_notice: str | None = None
    original_request: str
    brief: str
    requirements: list[Requirement]
    checklist: list[str]
    questions: list[Question]
    word_count: int
    exceeds_word_limit: bool
    mascot_message: str | None = None
    integrity_issues: list[IntegrityIssue] = Field(default_factory=list)
    readiness: Readiness | None = None

class RewriteRequest(StrictModel):
    text: str = Field(min_length=1, max_length=12000)
    action: Literal["grammar", "humanize"]
    word_limit: int = Field(default=250, ge=25, le=1000)

class RewriteResponse(StrictModel):
    text: str
    word_count: int
    exceeds_word_limit: bool
    review_required: bool = True
