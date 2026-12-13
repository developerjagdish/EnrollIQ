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


@pytest.mark.parametrize(
    "response",
    [
        'Target "Not interested" and "Follow-up later" leads with tailored outreach.',
        json.dumps({"actions": ["recontact", "Call everyone", "fees", "fees"]}),
        json.dumps({"actions": [None, {}, ["contact"], "catalog"]}),
        json.dumps({"actions": "email", "summary": "Contact declined leads."}),
    ],
)
def test_insights_keep_declines_as_counts_only(admin, records, fake, response):
    admin.post(
        "/api/enquiries",
        json=dict(records, opened=str(today()), source="Web", status="Not interested"),
    ).raise_for_status()
    calls = fake(response)
    result = admin.post("/api/ai/insights")
    result.raise_for_status()
    text = result.json()["text"]
    assert "Not interested (1)" in text
    assert "Do not contact" in text
    assert "Target" not in text and "Call everyone" not in text
    assert "Contact declined" not in text and "recontact" not in text
    assert "outstanding balances" not in text  # No balance to reconcile.
    assert len(calls) == 1
    assert calls[0]["response_format"] == {"type": "json_object"}
    assert "Not interested" in calls[0]["messages"][0]["content"]


def test_insights_rank_only_available_actions(admin, registration, fake):
    admin.post(
        "/api/enrollments", json=dict(registration, paid=12500)
    ).raise_for_status()
    calls = fake(json.dumps({"actions": ["fees", "fees", "catalog", "unknown"]}))
    result = admin.post("/api/ai/insights").json()["text"]
    request = json.loads(calls[0]["messages"][1]["content"])
    assert "INR 125.00" in result and "INR 375.00" in result
    assert "1. " + request["actions"]["fees"] in result
    assert "2. " + request["actions"]["catalog"] in result
    assert result.count(request["actions"]["fees"]) == 1
    assert "unknown" not in result


def test_chat_includes_decline_and_permission_rules(admin, fake):
    calls = fake("Use the aggregate count only.")
    admin.post(
        "/api/ai/ask", json={"question": "Which leads should I contact?"}
    ).raise_for_status()
    instruction = calls[0]["messages"][0]["content"]
    assert "Not interested" in instruction and "contact permission" in instruction
