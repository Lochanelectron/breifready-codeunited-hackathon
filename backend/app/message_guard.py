"""Conservative fidelity guard for standalone drafts; not a semantic proof."""
import re
from collections import Counter

DRAFT_INSTRUCTION = re.compile(r"^\s*(?:please\s+)?(?:write|draft|compose|craft|generate|rewrite|rephrase|polish)\b", re.I)
ALIASES = {"hi": "hello", "hey": "hello", "dear": "hello", "greetings": "hello",
           "goodbye": "bye", "farewell": "bye"}
CONTRACTIONS = {"im": "i am", "i'm": "i am", "you're": "you are", "youre": "you are",
                "it's": "it is", "that's": "that is", "we're": "we are",
                "don't": "do not", "can't": "cannot", "won't": "will not"}
# Articles and courtesy markers can change with tone. Keep names, verbs,
# relationships, negation and all other content words in the comparison.
STYLE_WORDS = {"a", "an", "the", "please"}

def words(text):
    return re.findall(r"[^\W_]+(?:['’][^\W_]+)*", text.casefold(), re.UNICODE)

def content_words(text):
    normalized = []
    for word in words(text.replace("’", "'")):
        for part in CONTRACTIONS.get(word, word).split():
            if part not in STYLE_WORDS:
                normalized.append(ALIASES.get(part, part))
    return Counter(normalized)

def message_ceiling(data):
    source = data.request
    n = max(1, len(words(source)))
    # An explicit request to compose a message may require new connective
    # wording. The selected limit remains a ceiling, not a target.
    if DRAFT_INSTRUCTION.match(source) or data.answers or data.attachment_context.strip():
        return data.preferences.word_limit
    return min(data.preferences.word_limit, max(n, 12, (3*n+1)//2+6))

def guarded_message(data, draft):
    source = data.request.strip()
    candidate = draft.strip()
    if len(words(candidate)) > message_ceiling(data):
        return source, "The generated message expanded beyond your supplied details. Original wording retained; edit it before sharing."
    # For short, direct messages use a deliberately strict content-word check.
    # This may reject valid paraphrases: prefer an unchanged draft to new claims.
    if (len(words(source)) <= 20 and not DRAFT_INSTRUCTION.match(source)
        and not data.answers and not data.attachment_context.strip()
        and content_words(source) != content_words(candidate)):
        return source, "The generated wording changed or added details in your short message. Original wording retained; edit it before sharing."
    return candidate, None
