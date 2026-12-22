import os
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "src", "backend")))

from fastapi.testclient import TestClient
from main import app
from security import auth_attempts, auth_blocked_until

client = TestClient(app)


def clear_limits():
    auth_attempts.clear()
    auth_blocked_until.clear()


@pytest.fixture(scope="module")
def registered_user():
    clear_limits()
    payload = {
        "contact": "user_pytest@example.com",
        "login": "pytest_user",
        "password": "Password1!",
        "confirm_password": "Password1!",
    }
    res = client.post("/api/auth/register", json=payload)
    assert res.status_code in (200, 400), res.text
    if res.status_code == 200:
        return {"login": "pytest_user", "password": "Password1!", "token": res.json()["token"]}
    login_res = client.post("/api/auth/login", json={
        "identifier": "pytest_user",
        "password": "Password1!",
    })
    assert login_res.status_code == 200, login_res.text
    return {"login": "pytest_user", "password": "Password1!", "token": login_res.json()["token"]}


def test_register_validation_and_success():
    clear_limits()
    bad_pass = client.post("/api/auth/register", json={
        "contact": "test1@example.com",
        "login": "tester1",
        "password": "Пароль1!",
        "confirm_password": "Пароль1!",
    })
    assert bad_pass.status_code == 400

    bad_contact = client.post("/api/auth/register", json={
        "contact": "not_email_or_phone",
        "login": "tester1",
        "password": "Password1!",
        "confirm_password": "Password1!",
    })
    assert bad_contact.status_code == 400

    res = client.post("/api/auth/register", json={
        "contact": "user_pytest@example.com",
        "login": "pytest_user",
        "password": "Password1!",
        "confirm_password": "Password1!",
    })
    assert res.status_code in (200, 400)


def test_login_and_me(registered_user):
    clear_limits()
    login_res = client.post("/api/auth/login", json={
        "identifier": registered_user["login"],
        "password": registered_user["password"],
    })
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["login"] == registered_user["login"]


def test_feedback_flow_and_forbidden_admin(registered_user):
    clear_limits()
    token = registered_user["token"]
    headers = {"Authorization": f"Bearer {token}"}

    fb = client.post(
        "/api/feedbacks",
        data={"title": "Тестовый отзыв", "rating": "5", "text": "Всё работает отлично!"},
        headers=headers,
    )
    assert fb.status_code in (200, 429), fb.text

    forbidden = client.get("/api/admin/users", headers=headers)
    assert forbidden.status_code == 403