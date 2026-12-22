import json
from pathlib import Path
from evaluation.score import score

def test_fixture_quotes_are_verbatim():
    cases=json.loads((Path(__file__).parents[1]/"evaluation"/"cases.json").read_text())
    assert len(cases)==12
    assert len({c["id"] for c in cases})==len(cases)
    for case in cases:
        assert all(q in case["request"] for q in case["expected_quotes"])

def test_scoring_flags_unsupported_quotes():
    case={"request":"Build a website","expected_quotes":["website"],"expect_questions":True}
    result=score(case,{"requirements":[{"status":"confirmed","quote":"website"},
                {"status":"unclear","quote":"invented"}],"questions":[]})
    assert result["unsupported_source_quotes"]==1
    assert result["expected_quote_hits"]==1
    assert not result["question_expectation_met"]
