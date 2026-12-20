"""Role matrix and migration regression tests with independent browser cookies."""

from fastapi.testclient import TestClient
import pytest
from app.main import app
from app.db import today, initialize


def new_user(lead, role="Admissions", address="advisor@example.org"):
    form = {
        "email": address,
        "password": "temporary-secret1",
        "name": "Staff member",
        "role": role,
    }
    result = lead.post("/api/team", json=form)
    result.raise_for_status()
    key = result.json()["id"]
    user = TestClient(app, headers={"X-EnrollIQ": "1"})
    credentials = {"email": address, "password": form["password"]}
    assert user.post("/api/login", json=credentials).json()["must_change"]
    assert user.get("/api/state").status_code == 403
    assert user.post("/api/students", json={}).status_code == 403
    assert user.put(
        "/api/password", json={"current": form["password"], "new": "updated-secret1"}
    ).is_success
    assert user.get("/api/state").status_code == 401
    credentials["password"] = "updated-secret1"
    assert not user.post("/api/login", json=credentials).json()["must_change"]
    return user, key, credentials


def test_lead_continuity(admin, records, monkeypatch):
    monkeypatch.setenv("ADMIN_PASSWORD", "bootstrap-value-is-not-an-override")
    # Reconstruct a 1.x database with a real roster and existing administrator.
    from app.db import engine, Task, Staff, Activity

    for table in (Task, Activity, Staff):
        table.__table__.drop(engine)
    initialize()
    assert admin.get("/api/state").json()["me"]["role"] == "Lead"
    assert len(admin.get("/api/state").json()["students"]) == 1
    for role, email in [
        ("Lead", "new@example.org"),
        ("Finance", "COORDINATOR@example.org"),
    ]:
        assert admin.post(
            "/api/team",
            json=dict(name="Name", email=email, password="a-nonsecret-pass", role=role),
        ).status_code in (409, 422)


def test_staff_lifecycle(admin):
    staff, key, auth = new_user(admin)
    assert staff.get("/api/state").json()["me"]["id"] == key
    assert admin.post(f"/api/team/{key}/revoke").is_success
    assert staff.get("/api/state").status_code == 401
    assert admin.get("/api/session").json()["authenticated"]
    staff.post("/api/login", json=auth).raise_for_status()
    member = admin.get("/api/state").json()["team"][1]
    update = dict(
        email=auth["email"],
        role="Finance",
        name="Updated",
        active=False,
        revision=member["revision"],
    )
    assert admin.put(f"/api/team/{key}", json=update).is_success
    assert staff.get("/api/state").status_code == 401
    assert staff.post("/api/login", json=auth).status_code == 401
    assert admin.put(f"/api/team/{key}", json=update).status_code == 409
    update.update(active=True, revision=update["revision"] + 1)
    assert admin.put(f"/api/team/{key}", json=update).is_success
    assert admin.post(
        f"/api/team/{key}/reset",
        json=dict(password="fresh-temporary-123", revision=update["revision"] + 1),
    ).is_success
    assert staff.post("/api/login", json=auth).status_code == 401
    assert staff.post(
        "/api/login", json=dict(auth, password="fresh-temporary-123")
    ).json()["must_change"]
    activity = admin.get("/api/activity").json()["events"]
    assert any("Suspended" in e["action"] for e in activity)
    assert all("secret" not in str(e) for e in activity)


@pytest.mark.parametrize("role", ["Finance", "Manager", "Admissions"])
def test_role_matrix(admin, role, registration, records):
    user, key, _ = new_user(admin, role)
    for method, url in [
        ("get", "activity"),
        ("put", "settings"),
        ("post", "team"),
        ("post", "ai/connection"),
        ("delete", "students/1"),
    ]:
        assert user.request(method, "/api/" + url, json={}).status_code == 403
    if role != "Manager":
        assert user.post("/api/courses", json={}).status_code == 403
        assert user.post("/api/tasks", json={}).status_code == 403
    if role == "Finance":
        assert user.post("/api/students", json={}).status_code == 403
        assert user.post("/api/enrollments", json=registration).status_code == 403
        assert (
            user.post("/api/ai/ask", json={"question": "How many?"}).status_code == 403
        )
        assert not user.get("/api/state").json()["students"]
    if role == "Admissions":
        for values in [dict(discount=1), dict(paid=10)]:
            assert (
                user.post(
                    "/api/enrollments", json=dict(registration, **values)
                ).status_code
                == 403
            )
    eid = (
        (admin if role == "Finance" else user)
        .post("/api/enrollments", json=registration)
        .json()["id"]
    )
    snapshot = user.get("/api/state").json()
    assert "coordinator@example.org" not in str(snapshot)
    assert "password" not in str(snapshot)
    if role == "Finance":
        assert not snapshot["enquiries"] and not snapshot["recommendations"]
        assert not snapshot["students"][0]["email"]
        assert "Confidential" not in str(snapshot)
    resp = user.post(
        f"/api/enrollments/{eid}/payments",
        json=dict(expected_due=50000, amount=1, method="Cash"),
    )
    assert resp.status_code == (403 if role == "Admissions" else 200)
    assert admin.get("/api/state").is_success
    assert user.post("/api/logout").is_success
    assert admin.get("/api/state").is_success


def test_task_scope_history_and_races(admin):
    user, key, _ = new_user(admin)
    task = dict(
        title="Review intake", priority="High", due=today().isoformat(), assignee=0
    )
    admin.post("/api/tasks", json=task).raise_for_status()
    assert not user.get("/api/state").json()["tasks"]
    change = dict(status="Done", revision=1)
    assert user.put("/api/tasks/1/progress", json=change).status_code == 403
    k = admin.post("/api/tasks", json=dict(task, assignee=key)).json()["id"]
    assert len(user.get("/api/state").json()["tasks"]) == 1
    assert user.put(f"/api/tasks/{k}/progress", json=change).is_success
    assert admin.put(f"/api/tasks/{k}/progress", json=change).status_code == 409
    assert (
        len(
            admin.get("/api/activity?actor=" + str(key) + "&resource=Task").json()[
                "events"
            ]
        )
        == 1
    )


def test_workspace_pin_and_permissions(admin):
    user, key, _ = new_user(admin, "Finance")
    assert user.get("/api/work").json()["team"] == [
        dict(name="Staff member", role="Finance", active=True, id=key)
    ]
    assert (
        admin.get("/api/work", headers={"X-Workspace-User": str(key)}).status_code
        == 401
    )
    assert (
        admin.post(
            f"/api/team/{key}/revoke", headers={"X-Workspace-User": str(key)}
        ).status_code
        == 401
    )
    assert user.get("/api/work").status_code == 200


def test_expired_setup(admin):
    from datetime import timedelta
    from app.db import write, Staff, now

    credentials = dict(email="new@example.org", password="test-setup-only")
    key = admin.post(
        "/api/team", json=dict(**credentials, name="New", role="Manager")
    ).json()["id"]
    with write() as db:
        db.get(Staff, key).setup_until = now() - timedelta(seconds=1)
    assert admin.get("/api/work").json()["team"][1]["setup_expired"]
    assert admin.post("/api/login", json=credentials).status_code == 401
    assert admin.post(
        f"/api/team/{key}/reset", json=dict(password="different-test-pass", revision=1)
    ).is_success
    assert admin.post(
        "/api/login", json=dict(credentials, password="different-test-pass")
    ).json()["must_change"]
