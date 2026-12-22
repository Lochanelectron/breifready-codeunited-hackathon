import pytest
from app.main import app
from app.auth import require_google_user

@pytest.fixture
def signed_in():
    app.dependency_overrides[require_google_user] = lambda: "test-user"
    yield
    app.dependency_overrides.clear()
