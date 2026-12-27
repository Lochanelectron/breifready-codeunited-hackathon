"""Conservative checks for explicitly labelled values in source text.

These checks flag competing values for review, never decide which is correct.
Different quantities, currencies, or dates can legitimately describe different
things. Only compare values with matching explicit labels and units.
"""
import re
from decimal import Decimal
from .deadlines import explicit_dates
from .schemas import IntegrityIssue

MONEY = r"(?:₹|INR|Rs\.?|USD|\$|EUR|€|GBP|£)"
NUMBER = r"\d+(?:,\d+)*(?:\.\d+)?"
BUDGET = re.compile(r"\b(?:total\s+)?budget\s*(?:is|of|:|=)?\s*("+MONEY+r")?\s*("+NUMBER+r")(?:\s*("+MONEY+r"))?",re.I)
QUANTITY = re.compile(r"\b("+NUMBER+r")\s+(pages?|screens?|revisions?|copies|users?|units?)\b",re.I)
DATE_LABEL = re.compile(r"\b(?:deadline|due date|completion date|delivery date|launch date)\s*(?:is|:|=)?\s*([^;\n.!?]{1,60})",re.I)
CURRENCIES={"₹":"INR","RS":"INR","INR":"INR","$":"USD","USD":"USD","€":"EUR","EUR":"EUR","£":"GBP","GBP":"GBP"}
UNITS={"page":"pages","screen":"screens","revision":"revisions","copy":"copies","user":"users","unit":"units"}
def currency(x): return CURRENCIES.get((x or "").upper().rstrip("."),"unspecified currency")
def number(x): return Decimal(x.replace(",","")).normalize()
def collect(data):
    groups={}
    def add(field,value,quote):
        groups.setdefault(field,{}).setdefault(value,quote)
    def budgets(text,answer=False):
        for m in BUDGET.finditer(("budget: " if answer else "")+text):
            if len(m[2])>24: continue
            add("budget ("+currency(m[1] or m[3])+")",number(m[2]),text.strip() if answer else m[0].strip())
    def dates(text,answer=False):
        for m in DATE_LABEL.finditer(("deadline: " if answer else "")+text):
            for d in explicit_dates(m[1]):
                add("deadline",d,text.strip() if answer else m[0].strip())
    budgets(data.request);dates(data.request)
    # Quantity evidence is limited to explicit number + unit. Competing counts
    # are a possible conflict, not proof that the user contradicted themselves.
    for m in QUANTITY.finditer(data.request):
        unit=UNITS.get(m[2].lower(),m[2].lower())
        if len(m[1])<=24:add("quantity ("+unit+")",number(m[1]),m[0])
    for a in data.answers:
        if a.question.startswith('Resolve competing values for '): continue
        if re.search(r"\bbudget\b",a.question,re.I) and not BUDGET.search(a.answer):budgets(a.answer,True)
        else:budgets(a.answer)
        if re.search(r"\b(deadline|due date|completion date|delivery date|launch date)\b",a.question,re.I) and not DATE_LABEL.search(a.answer):dates(a.answer,True)
        else:dates(a.answer)
        for m in QUANTITY.finditer(a.answer):
            unit=UNITS.get(m[2].lower(),m[2].lower())
            if len(m[1])<=24:add("quantity ("+unit+")",number(m[1]),m[0])
        if re.fullmatch(NUMBER,a.answer.strip()) and len(a.answer)<25:
            units=[u for u in UNITS.values() if re.search(r"\b"+u+r"\b",a.question,re.I)]
            if len(units)==1:add("quantity ("+units[0]+")",number(a.answer),a.answer)
    return groups
def display_value(field,value):
    if field.startswith("budget"):
        return field[8:-1]+" "+format(value,"f")
    if field=="deadline":return value.isoformat()
    return format(value,"f")+" "+field[10:-1]

def all_issues(data):
    issues=[]
    for field,values in collect(data).items():
        if len(values)<2:continue
        evidence=list(values.values())[:6]
        choices=["Use "+display_value(field,v) for v in values][:6]
        # Embed the current competing values in the question so a stale answer
        # cannot approve a newly introduced conflict.
        question="Resolve competing values for "+field+": "+" / ".join(choices)+". Which one is agreed?"
        if len(question)>500:continue
        issues.append(IntegrityIssue(field=field,
            message="Multiple explicit values found for "+field+". They may conflict or refer to different scopes.",
            evidence=evidence, question=question, choices=choices))
    return issues[:12]

def resolutions(data):
    approved={a.question:a.answer for a in data.answers}
    return [(i,approved[i.question]) for i in all_issues(data)
            if approved.get(i.question) in i.choices]

def detect_issues(data):
    resolved={i.question for i,_ in resolutions(data)}
    return [i for i in all_issues(data) if i.question not in resolved]

def affected(item,issue):
    field=issue.field
    text=(item.description+" "+item.question+" "+item.quote).lower()
    if field.startswith("budget"): return bool(re.search(r"\bbudget\b",text)) or any(q and q in item.quote for q in issue.evidence)
    if field=="deadline":return bool(re.search(r"\b(deadline|due|completion date|delivery date|launch date)\b",text))
    unit=field.removeprefix("quantity (").removesuffix(")")
    return bool(re.search(r"\b"+unit+r"\b",text)) and any(q and q in item.quote for q in issue.evidence)
