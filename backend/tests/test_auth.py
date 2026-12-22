import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.auth import LoginLimiter
from app.main import app

from .conftest import LOGIN


def test_data_needs_login():
    with TestClient(app) as anon:
        assert anon.get("/api/summary").status_code == 401
        assert anon.get("/api/expenses").status_code == 401
        assert anon.post("/api/expenses", json={}).status_code == 401
        assert anon.get("/api/health").status_code == 200


def test_wrong_password_is_rejected():
    with TestClient(app) as c:
        r = c.post("/api/auth/login", json={**LOGIN, "password": "nope"})
        assert r.status_code == 401
        r = c.post("/api/auth/login", json={"username": "nobody", "password": "nope"})
        assert r.status_code == 401
        assert c.get("/api/summary").status_code == 401


def test_login_and_logout():
    with TestClient(app) as c:
        r = c.post("/api/auth/login", json={**LOGIN, "username": " Vijay "})
        assert r.status_code == 200
        assert "httponly" in r.headers["set-cookie"].lower()
        assert c.get("/api/auth/me").json() == {"username": "vijay"}
        assert c.get("/api/summary").status_code == 200
        assert c.post("/api/auth/logout").status_code == 204
        assert c.get("/api/summary").status_code == 401


def test_change_password_logs_out_other_devices():
    with TestClient(app) as phone, TestClient(app) as laptop:
        for c in (phone, laptop):
            assert c.post("/api/auth/login", json=LOGIN).status_code == 200

        wrong = {"current_password": "wrong", "new_password": "newpass123"}
        assert phone.post("/api/auth/password", json=wrong).status_code == 400

        change = {"current_password": LOGIN["password"], "new_password": "newpass123"}
        assert phone.post("/api/auth/password", json=change).status_code == 204
        assert phone.get("/api/summary").status_code == 200
        assert laptop.get("/api/summary").status_code == 401
        assert laptop.post("/api/auth/login", json=LOGIN).status_code == 401

        # Put the default back for the other tests.
        back = {"current_password": "newpass123", "new_password": LOGIN["password"]}
        assert phone.post("/api/auth/password", json=back).status_code == 204


def test_too_many_wrong_passwords_are_blocked():
    limiter = LoginLimiter(max_failures=3)
    for _ in range(3):
        limiter.check("1.2.3.4")
        limiter.failed("1.2.3.4")
    with pytest.raises(HTTPException) as blocked:
        limiter.check("1.2.3.4")
    assert blocked.value.status_code == 429
    limiter.check("5.6.7.8")  # other addresses are unaffected
