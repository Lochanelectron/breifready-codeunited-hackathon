"""Structural/source checks only. Semantic correctness requires human review."""
def score(case, response):
    requirements = response.get("requirements", [])
    confirmed = [r for r in requirements if r.get("status") == "confirmed"]
    quoted = [r for r in requirements if r.get("status") in ("confirmed", "unclear")]
    source = case["request"]
    unsupported = sum(not r.get("quote") or r["quote"] not in source for r in quoted)
    expected = case["expected_quotes"]
    hits = sum(any(q in r.get("quote", "") for r in confirmed) for q in expected)
    questions = response.get("questions", [])
    return {
        "confirmed_count": len(confirmed),
        "unsupported_source_quotes": unsupported,
        "expected_quote_hits": hits,
        "expected_quote_total": len(expected),
        "has_questions": bool(questions),
        "question_expectation_met": bool(questions) if case["expect_questions"] else True,
    }
