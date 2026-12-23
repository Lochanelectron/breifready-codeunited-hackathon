"""Conservative calendar validation for explicit deadline dates, not historical facts."""
import calendar
import re
from datetime import date, datetime
from zoneinfo import ZoneInfo

def today():
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()

DEADLINE=re.compile(r"\b(deadline|due(?: date)?|completion(?: date)?|delivery date|launch date|target date|finish(?:ed)? by|deliver(?:ed)? by|complete(?:d)? by|go live by|needed by|by \d{4})\b",re.I)
MONTHS={name.lower():i for i in range(1,13) for name in (calendar.month_name[i],calendar.month_abbr[i])}
MONTH_PATTERN="|".join(MONTHS)

def explicit_dates(text):
    for match in re.finditer(r"(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)",text):
        try: yield date(*map(int,match.groups()))
        except ValueError: continue
    for match in re.finditer(r"\b("+MONTH_PATTERN+r")\s+(\d{1,2})(?:st|nd|rd|th)?[,]?\s+(\d{4})\b",text,re.I):
        try: yield date(int(match[3]),MONTHS[match[1].lower()],int(match[2]))
        except ValueError: continue
    for match in re.finditer(r"\b(\d{1,2})(?:st|nd|rd|th)?\s+("+MONTH_PATTERN+r")[,]?\s+(\d{4})\b",text,re.I):
        try: yield date(int(match[3]),MONTHS[match[2].lower()],int(match[1]))
        except ValueError: continue

def past_deadline(item, data, reference):
    if item.status=="missing" or not item.quote:
        return None
    context=item.description+" "+item.question
    if item.source=="answer":
        context+=" "+" ".join(a.question for a in data.answers if item.quote in a.answer)
    if not DEADLINE.search(context+" "+item.quote):
        return None
    # Only use source evidence: never infer a date from a hallucinated description.
    candidates=list(explicit_dates(item.quote))
    if not candidates:
        year=re.fullmatch(r"\s*(?:(?:by|in|during)\s+)?(\d{4})\s*[.!]?\s*",item.quote,re.I)
        if year:
            try: candidates=[date(int(year[1]),12,31)]
            except ValueError: pass
    return next((d for d in candidates if d<reference),None)
