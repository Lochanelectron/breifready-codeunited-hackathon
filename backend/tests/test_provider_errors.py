import httpx
import pytest
from fastapi import HTTPException
from app.groq_inference import check_response

@pytest.mark.parametrize("status,expected", [(403,"provider_access_denied"),(401,"provider_auth_failed"),(429,"provider_rate_limit")])
def test_distinct_provider_error(status,expected,caplog):
    r=httpx.Response(status,json={"error":{"code":"model_permission_blocked_project","message":"SENSITIVE_SAMPLE"}},request=httpx.Request("POST","https://api.groq.com/openai/v1/chat/completions"))
    with pytest.raises(HTTPException) as exc:
        check_response(r)
    assert exc.value.detail["code"]==expected
    assert "SENSITIVE_SAMPLE" not in caplog.text
    assert "SENSITIVE_SAMPLE" not in str(exc.value.detail)
    assert "model_permission_blocked_project" in caplog.text

def test_non_json_forbidden():
    r=httpx.Response(403,text="Forbidden",request=httpx.Request("POST","https://api.groq.com/openai/v1/chat/completions"))
    with pytest.raises(HTTPException) as exc:
        check_response(r)
    assert exc.value.detail["code"]=="provider_access_denied"
