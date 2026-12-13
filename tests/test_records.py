from datetime import timedelta
from io import BytesIO
from concurrent.futures import ThreadPoolExecutor
import pytest
from openpyxl import Workbook
from app.db import today


def state(c):
    return c.get("/api/state").json()


def test_authentication(client):
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/state").status_code == 401
    assert (
        client.post("/api/students", json={"code": "s", "name": "x"}).status_code == 401
    )
    assert (
        client.post(
            "/api/login", json={"email": "unknown", "password": "no"}
        ).status_code
        == 401
    )
    assert client.post("/api/logout", headers={"X-EnrollIQ": "0"}).status_code == 403


def test_password_rotation_and_logout(admin):
    assert "password" not in state(admin)["profile"]
    assert (
        admin.put(
            "/api/password",
            json={"current": "test-only-example-pass", "new": "another-test-example"},
        ).status_code
        == 200
    )
    assert admin.get("/api/state").status_code == 401
    assert (
        admin.post(
            "/api/login",
            json={
                "email": "coordinator@example.org",
                "password": "another-test-example",
            },
        ).status_code
        == 200
    )
    assert admin.post("/api/logout").status_code == 200
    assert admin.get("/api/state").status_code == 401


def test_import_csv(admin):
    csv = b"code,name,email,consent\nabc,Anne,a@example.org,yes\nABC,Ron,,\nb,Carl,A@example.org,\nc,Other,no-at-sign,\nd,Kim,,\n"
    r = admin.post("/api/import", files={"file": ("demo.csv", csv)}).json()
    assert r["added"] == 2 and len(r["errors"]) == 3
    assert {s["code"]: s["consent"] for s in state(admin)["students"]} == {
        "ABC": True,
        "D": False,
    }
    assert (
        admin.post(
            "/api/import", files={"file": ("bad.csv", b"id,unknown\n1,J")}
        ).status_code
        == 422
    )


def test_import_workbook(admin):
    book = Workbook()
    book.active.append(["code", "name", "phone"])
    book.active.append(["X", "Sample", "+91 1234567890"])
    stream = BytesIO()
    book.save(stream)
    assert (
        admin.post(
            "/api/import", files={"file": ("demo.xlsx", stream.getvalue())}
        ).json()["added"]
        == 1
    )
    assert state(admin)["students"][0]["phone"] == "911234567890"
    assert (
        admin.post("/api/import", files={"file": ("x.xlsx", b"fake")}).status_code
        == 422
    )


def test_partial_payment_and_replay(admin, registration):
    r = admin.post(
        "/api/enrollments", json=dict(registration, paid=10000, discount=5000)
    )
    eid = r.json()["id"]
    path = f"/api/enrollments/{eid}/payments"
    payload = {"method": "Cash", "amount": 5000, "expected_due": 35000}
    assert admin.post(path, json=payload).status_code == 200
    assert admin.post(path, json=payload).status_code == 409
    for amount in (0, 30001):
        assert (
            admin.post(
                path, json=dict(payload, amount=amount, expected_due=30000)
            ).status_code
            == 409
        )
    assert (
        admin.post(
            path, json=dict(payload, amount=30000, expected_due=30000)
        ).status_code
        == 200
    )
    assert sum(p["amount"] for p in state(admin)["payments"]) == 45000
    assert (
        admin.put(f"/api/enrollments/{eid}", json={"status": "Cancelled"}).status_code
        == 409
    )
    assert (
        admin.delete("/api/students/" + str(registration["student_id"])).status_code
        == 409
    )
    assert (
        admin.delete("/api/courses/" + str(registration["course_id"])).status_code
        == 409
    )


def test_cancellation_and_duplicate(admin, registration):
    path = "/api/enrollments"
    eid = admin.post(path, json=registration).json()["id"]
    assert admin.post(path, json=registration).status_code == 409
    assert admin.put(path + "/" + str(eid), json={"status": "Cancelled"}).is_success
    assert admin.post(path, json=registration).is_success
    assert sum(bool(e["live"]) for e in state(admin)["enrollments"]) == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"expected_fee": 42000},
        {"discount": 50001},
        {"paid": 42000, "discount": 9000},
        {"date_joined": (today() + timedelta(days=1)).isoformat()},
    ],
)
def test_invalid_enrollment_rolls_back(admin, registration, changes):
    assert (
        admin.post("/api/enrollments", json={**registration, **changes}).status_code
        == 409
    )
    assert not state(admin)["payments"]
    assert not state(admin)["enrollments"]


def test_enquiry_conversion_atomic(admin, records, registration):
    form = dict(
        records,
        opened=today().isoformat(),
        source="Web",
        status="Interested",
        follow_up=today().isoformat(),
    )
    q = admin.post("/api/enquiries", json=form).json()["id"]
    register = dict(registration, enquiry_id=q)
    assert (
        admin.post("/api/enrollments", json=dict(register, discount=60000)).status_code
        == 409
    )
    assert state(admin)["enquiries"][0]["status"] == "Interested"
    assert admin.post("/api/enrollments", json=register).is_success
    enquiry = state(admin)["enquiries"][0]
    assert enquiry["status"] == "Enrolled" and not enquiry["follow_up"]
    assert admin.put(f"/api/enquiries/{q}", json=form).status_code == 409


def test_final_seat_and_price_snapshot(admin, registration):
    c = registration["course_id"]
    course = dict(name="Machine Learning", fee=50000, capacity=1, status="Active")
    admin.put(f"/api/courses/{c}", json=course).raise_for_status()
    other = admin.post("/api/students", json={"name": "B", "code": "2"}).json()["id"]
    with ThreadPoolExecutor(2) as pool:
        results = list(
            pool.map(
                lambda data: admin.post("/api/enrollments", json=data).status_code,
                [registration, dict(registration, student_id=other)],
            )
        )
    assert sorted(results) == [200, 409]
    admin.put(f"/api/courses/{c}", json=dict(course, fee=70000)).raise_for_status()
    assert state(admin)["enrollments"][0]["fee"] == 50000
    assert not state(admin)["courses"][0]["available"]


def test_currency_and_spending_limits(admin, records):
    body = dict(state(admin)["profile"], budget=1000, batch=3)
    assert (
        admin.put("/api/settings", json=dict(body, currency="USD")).status_code == 409
    )
    assert admin.put("/api/settings", json=dict(body, budget=1001)).status_code == 422
    assert admin.put("/api/settings", json=body).is_success


def test_concurrent_installments(admin, registration):
    eid = admin.post("/api/enrollments", json=registration).json()["id"]

    def installment(amount):
        return admin.post(
            f"/api/enrollments/{eid}/payments",
            json={"method": "Cash", "amount": amount, "expected_due": 50000},
        ).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(installment, [10000, 15000])) == [200, 409]
    assert len(state(admin)["payments"]) == 1


def test_private_session_replaced_and_cleanup(admin, records):
    prior = admin.cookies["enrolliq"]
    auth = {"email": "coordinator@example.org", "password": "test-only-example-pass"}
    assert admin.post("/api/login", json=auth).is_success
    assert admin.get("/api/session").json()["authenticated"]
    assert (
        admin.get("/api/state", headers={"Cookie": "enrolliq=" + prior}).status_code
        == 401
    )
    for kind, key in [("students", "student_id"), ("courses", "course_id")]:
        assert admin.delete(f"/api/{kind}/{records[key]}").is_success
        assert not state(admin)[kind]


def test_import_early_limits(admin):
    for rows in (b"x" * 5000001, b"code,name\n" + b"A,B\n" * 10001):
        assert (
            admin.post("/api/import", files={"file": ("large.csv", rows)}).status_code
            == 413
        )
    assert state(admin)["students"] == []


def test_course_validation_and_cutoff(admin, registration):
    url = "/api/courses/" + str(registration["course_id"])
    base = {"name": "Lab", "fee": 50000, "capacity": 4, "status": "Active"}
    for changes in [
        {"fee": -1},
        {"capacity": 0},
        {"end": "2026-12-01", "start": "2026-12-05"},
    ]:
        assert admin.put(url, json={**base, **changes}).status_code == 422
    for changes in [
        {"deadline": str(today() - timedelta(days=1))},
        {"status": "Closed"},
        {"status": "Upcoming"},
    ]:
        admin.put(url, json={**base, **changes}).raise_for_status()
        assert admin.post("/api/enrollments", json=registration).status_code == 409


def test_permission_withdrawal_clears_reminders(admin, records):
    q = dict(
        **records,
        opened=str(today()),
        source="Web",
        status="New",
        follow_up=str(today()),
    )
    admin.post("/api/enquiries", json=q).raise_for_status()
    admin.put(
        "/api/students/" + str(records["student_id"]),
        json={"code": "ST", "name": "Student", "consent": False},
    ).raise_for_status()
    assert state(admin)["enquiries"][0]["follow_up"] is None
