import os
import tempfile
from pathlib import Path

import pytest

# Point the app at a throwaway database before it is imported.
os.environ["FINANCE_DB_PATH"] = str(Path(tempfile.mkdtemp()) / "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.seed import DEFAULT_PASSWORD, DEFAULT_USERNAME  # noqa: E402

LOGIN = {"username": DEFAULT_USERNAME, "password": DEFAULT_PASSWORD}


@pytest.fixture(scope="module")
def client():
    """A client that is already logged in."""
    with TestClient(app) as test_client:
        assert test_client.post("/api/auth/login", json=LOGIN).status_code == 200
        # Tests pick their own dates, so don't shorten the first month to "today".
        test_client.put("/api/settings", json={"plan_start": None})
        yield test_client
