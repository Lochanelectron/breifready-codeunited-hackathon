import pytest
from app.main import app
from app.auth import require_google_user

@pytest.fixture
def signed_in(monkeypatch):
    async def allow_budget(user_id):
        return None
    monkeypatch.setattr('app.main.reserve_ai_slot', allow_budget)
    monkeypatch.setattr('app.speech.reserve_ai_slot', allow_budget)
    app.dependency_overrides[require_google_user] = lambda: "test-user"
    yield
    app.dependency_overrides.clear()
