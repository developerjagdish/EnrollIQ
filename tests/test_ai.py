import json
import pytest
from app.db import today
from app import ai


def reply(course, score=90):
    return json.dumps(
        {
            "items": [
                {
                    "ref": 1,
                    "course": course,
                    "score": score,
                    "alternative": None,
                    "reason": "ML interest",
                    "strategy": "Offer a syllabus",
                }
            ]
        }
    )


def test_private_inputs_cache_and_usage(admin, records, fake):
    calls = fake(reply(records["course_id"]))
    body = {"ids": [records["student_id"]]}
    assert admin.post("/api/ai/analyze", json=body).json()["saved"] == 1
    assert admin.post("/api/ai/analyze", json=body).json()["cached"] == 1
    assert len(calls) == 1
    for value in (
        "LEARN-001",
        "Example Learner",
        "learner@example.org",
        "919876543210",
        "Confidential internal note",
    ):
        assert value not in json.dumps(calls)
    snapshot = admin.get("/api/state").json()
    assert snapshot["ai"]["micros"] == 130
    assert snapshot["recommendations"][0]["score"] == 90
    assert "test-key" not in json.dumps(snapshot)


def test_opt_out_and_unknown(admin, records):
    student = records["student_id"]
    path = f"/api/students/{student}"
    form = {"name": "Example", "code": "S", "consent": True}
    admin.put(path, json=form).raise_for_status()
    assert admin.post("/api/ai/analyze", json={"ids": [student]}).json()["unknown"] == 1
    admin.put(path, json=dict(form, consent=False)).raise_for_status()
    assert not admin.get("/api/state").json()["recommendations"]
    assert admin.post("/api/ai/analyze", json={"ids": [student]}).json()["failed"] == [
        student
    ]
    assert (
        admin.post(
            "/api/ai/draft", json=dict(records, kind="Email", tone="Professional")
        ).status_code
        == 409
    )
    assert (
        admin.post(
            "/api/enquiries",
            json=dict(
                records,
                opened=str(today()),
                source="Web",
                status="New",
                follow_up=str(today()),
            ),
        ).status_code
        == 409
    )


def test_declined_course_and_enrolled_exclusion(admin, records, registration):
    admin.post(
        "/api/enquiries",
        json=dict(records, opened=str(today()), source="Web", status="Not interested"),
    ).raise_for_status()
    body = {"ids": [records["student_id"]]}
    assert admin.post("/api/ai/analyze", json=body).json()["failed"] == body["ids"]
    admin.post("/api/enrollments", json=registration).raise_for_status()
    assert admin.post("/api/ai/analyze", json=body).json()["failed"] == body["ids"]


def test_no_key_and_budget_guard(admin, fake):
    assert admin.post("/api/ai/insights").status_code == 503
    calls = fake("sample")
    profile = admin.get("/api/state").json()["profile"]
    admin.put("/api/settings", json=dict(profile, budget=0, batch=5)).raise_for_status()
    assert (
        admin.post("/api/ai/ask", json={"question": "Show totals"}).status_code == 402
    )
    assert calls == []


@pytest.mark.parametrize("content", ["invalid", reply(1, 101), reply(1, -5)])
def test_bad_model_schema(admin, records, fake, content):
    fake(content)
    assert (
        admin.post("/api/ai/analyze", json={"ids": [records["student_id"]]}).status_code
        == 502
    )
    assert not admin.get("/api/state").json()["recommendations"]


def test_unknown_course(admin, records, fake):
    fake(reply(999999))
    ids = [records["student_id"]]
    assert admin.post("/api/ai/analyze", json={"ids": ids}).json()["failed"] == ids


def test_draft_and_summary_exclude_names(admin, records, fake):
    calls = fake("Hello [Name]")
    draft = admin.post(
        "/api/ai/draft", json=dict(records, kind="Email", tone="Friendly")
    )
    assert draft.json()["text"] == "Hello Example Learner"
    admin.post("/api/ai/insights").raise_for_status()
    admin.post(
        "/api/ai/ask", json={"question": "Show enrollment totals"}
    ).raise_for_status()
    assert len(calls) == 3 and "Example Learner" not in json.dumps(calls)


def test_uncertain_cost_retains_reservation(admin, monkeypatch, fake):
    fake("unused")

    def timeout(*args, **kwargs):
        raise ai.httpx.ReadTimeout("timeout")

    monkeypatch.setattr(ai.httpx, "post", timeout)
    assert admin.post("/api/ai/insights").status_code == 502
    stats = admin.get("/api/state").json()["ai"]
    assert stats["micros"] > 0 and stats["requests"] == 1


def test_model_access_without_spending(admin, monkeypatch):
    monkeypatch.setattr(ai, "KEY", "placeholder")
    monkeypatch.setattr(
        ai.httpx,
        "get",
        lambda *a, **kw: ai.httpx.Response(
            200,
            request=ai.httpx.Request("GET", "https://example.org"),
            json={"data": [{"id": ai.MODEL}]},
        ),
    )
    assert "Model listed" in admin.post("/api/ai/connection").json()["message"]
    assert admin.get("/api/state").json()["ai"]["requests"] == 0


def test_ledger_separation(admin, fake, monkeypatch):
    fake("Example insight")
    admin.post("/api/ai/insights").raise_for_status()
    monkeypatch.setattr(ai, "ledger", "showcase")
    assert admin.get("/api/state").json()["ai"]["micros"] == 0
    monkeypatch.setattr(ai, "ledger", "testing")
    assert admin.get("/api/state").json()["ai"]["micros"] == 130


def test_withdrawal_during_analysis(admin, records, monkeypatch, fake):
    fake("unused")

    def revoke(*a, **kw):
        with ai.write() as db:
            db.get(ai.Student, records["student_id"]).consent = False
        return reply(records["course_id"])

    monkeypatch.setattr(ai, "generate", revoke)
    ids = [records["student_id"]]
    assert admin.post("/api/ai/analyze", json={"ids": ids}).json()["failed"] == ids
    assert not admin.get("/api/state").json()["recommendations"]
