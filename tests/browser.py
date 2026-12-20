"""Run with python -m tests.browser after building web. Isolated DB and no live API."""

import tempfile, os, threading, time, shutil, socket
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from tests.disposable import database
import uvicorn

tmp = tempfile.TemporaryDirectory()
os.environ.update(
    APP_ENV="development",
    ADMIN_EMAIL="admin@example.org",
    ADMIN_PASSWORD="synthetic-only-demo",
    DATABASE_URL=database("sqlite:///" + str(Path(tmp.name) / "e2e.db")),
    AI_LEDGER="testing",
    MISTRAL_API_KEY="",
    MISTRAL_INPUT_USD_PER_MILLION="1",
    MISTRAL_OUTPUT_USD_PER_MILLION="1",
)
import json, httpx
from decimal import Decimal
from app import ai
from app.main import app

ai.INPUT = ai.OUTPUT = Decimal("1")
ai.KEY = "fake"


def respond(url, **kwargs):
    payload = kwargs["json"]
    data = json.loads(payload["messages"][1]["content"])
    if "students" in data:
        items = [
            dict(
                ref=s["ref"],
                course=s["allowed"][0],
                alternative=None,
                score=87,
                reason="Declared interest in the subject",
                strategy="Offer the syllabus by email",
            )
            for s in data["students"]
        ]
        answer = json.dumps({"items": items})
    elif "kind" in data:
        answer = "Hello [Name], would you like to review your course details?"
    elif "actions" in data:
        answer = json.dumps({"actions": ["fees", "catalog", "capacity"]})
    else:
        answer = "Summary of registrations and outstanding balances"
    return httpx.Response(
        200,
        request=httpx.Request("POST", url),
        json={
            "choices": [{"message": {"content": answer}}],
            "usage": {"prompt_tokens": 200, "completion_tokens": 100},
        },
    )


ai.httpx.post = respond


def walkthrough(t):
    errors = []
    t.on("pageerror", lambda exc: errors.append(str(exc)))
    t.set_default_timeout(6500)
    t.goto(base)

    def btn(name):
        return t.get_by_role("button", name=name, exact=True).first

    def click(name):
        btn(name).click()

    def field(name):
        return t.locator(f'[name="{name}"]')

    def fill(name, value):
        field(name).fill(value)

    def save(name="Save changes"):
        with t.expect_response("**/api/state") as resp:
            click(name)
        assert resp.value.ok
        expect(t.locator(".modal")).to_have_count(0)

    def login(password):
        expect(t.locator("h1")).to_have_text("Staff sign-in")
        fill("email", "admin@example.org")
        fill("password", password)
        click("Sign in")
        expect(t.locator(".metric")).to_have_count(8)

    def close():
        click("Close dialog")

    login(os.environ["ADMIN_PASSWORD"])
    expect(t.locator(".metric strong").first).to_have_text("0")
    click("New enrollment")
    expect(field("paid")).to_be_disabled()
    expect(field("discount")).to_be_disabled()
    expect(t.locator(".modal")).to_contain_text("Choose an open course")
    close()
    print("Sign-in and empty state passed")
    click("Courses")
    click("Add course")
    fill("name", "AI Studio")
    fill("fee", "1500")
    fill("capacity", "25")
    save()
    expect(t.locator(".catalog")).to_contain_text("AI Studio")
    click("Edit course")
    fill("duration", "4 weeks")
    save()
    click("View course")
    expect(t.locator(".modal")).to_contain_text("4 weeks")
    close()
    click("Students")
    click("Add student")
    fill("name", "Test Learner")
    fill("code", "ST1")
    field("consent").check()
    fill("interests", "AI")
    save()
    click("Edit student")
    fill("department", "BCA")
    save()
    click("Import")
    content = "code,name,consent,interests\n" + "".join(
        f"ST{i},Sample {i},yes,AI\n" for i in range(1, 26)
    )
    t.locator("input[type=file]").set_input_files(
        {"name": "students.csv", "mimeType": "text/csv", "buffer": content.encode()}
    )
    click("Import valid rows")
    expect(t.locator(".modal")).to_contain_text("24 added")
    expect(t.locator(".modal")).to_contain_text("1 rejected")
    close()
    expect(t.locator(".heading")).to_contain_text("25 students")
    with t.expect_download() as f:
        click("Export")
    assert len(f.value.path().read_text().splitlines()) == 26
    click("Next page")
    click("Previous page")
    print("Create, edit, import, pagination and export passed")
    click("AI Intelligence")
    click("Select first 25")
    click("Analyze selection (25)")
    expect(t.locator(".notice").first).to_contain_text("25 saved")
    click("Analyze selection (25)")
    expect(t.locator(".notice").first).to_contain_text("25 reused")
    click("Review")
    click("Draft message")
    click("Generate")
    expect(t.locator(".modal textarea")).to_have_value(
        __import__("re").compile("Hello .+")
    )
    close()
    click("Review")
    click("Add follow-up")
    fill("follow_up", field("opened").input_value())
    save()
    print("25 suggestions, cached retry, draft and follow-up passed")
    click("Enquiries")
    click("Convert")
    preview = t.locator('.modal b[aria-live="polite"]')
    expect(preview).to_contain_text("1,500")
    fill("paid", "-1")
    expect(preview).to_contain_text("Enter a payment")
    fill("paid", "1500")
    expect(preview).to_contain_text("Balance · ₹0")
    fill("discount", "1501")
    expect(preview).to_contain_text("Enter a discount")
    fill("discount", "100")
    expect(preview).to_contain_text("Enter a payment")
    expect(field("paid")).to_have_attribute("max", "1400")
    fill("paid", "0.001")
    expect(preview).to_contain_text("Enter a payment")
    fill("paid", "400")
    expect(preview).to_contain_text("Balance · ₹1,000")
    print("Course selection, discount, payment limits and balance preview passed")
    save("Confirm enrollment")
    expect(t.locator("tbody")).to_contain_text("Enrolled")
    click("Enrollments")
    expect(t.locator("tbody")).to_contain_text("1,000")
    click("Pay")
    fill("amount", "250")
    save("Record payment")
    expect(t.locator("tbody")).to_contain_text("750")
    click("Details")
    click("Draft reminder")
    click("Generate")
    expect(t.locator(".modal textarea")).to_have_count(1)
    close()
    click("Dashboard")
    expect(t.locator(".metric strong").nth(1)).to_have_text("1")
    expect(t.locator(".metric strong").nth(3)).to_contain_text("650")
    expect(t.locator(".metric strong").nth(7)).to_contain_text("750")
    click("AI insights")
    click("Generate")
    expect(t.locator(".answer")).to_contain_text("Summary")
    expect(t.locator(".answer")).to_contain_text("INR 750.00 due")
    expect(t.locator(".answer")).to_contain_text("1. Reconcile outstanding balances")
    close()
    click("Ask EnrollIQ")
    t.locator(".modal textarea").fill("Summarize enrollments")
    click("Ask")
    expect(t.locator(".answer").last).to_contain_text("Summary")
    close()
    print("Conversion, payments, dashboard, reminder, insights and chat passed")
    click("Settings")
    fill("college", "Example College")
    fill("batch", "4")
    click("Save settings")
    expect(t.locator(".college")).to_contain_text("Example College")
    fill("current", os.environ["ADMIN_PASSWORD"])
    fill("new", "changed-demo-password")
    click("Change and sign out")
    login("changed-demo-password")
    for width in [390, 768, 1280, 1600]:
        t.set_viewport_size({"width": width, "height": 880})
        for page in [
            "Dashboard","Tasks","Reports","Team","Activity",
            "Students",
            "Courses",
            "Enrollments",
            "Enquiries",
            "AI Intelligence",
            "Settings",
        ]:
            if width <= 960:
                click("Menu")
            click(page)
            expect(t.locator("h1")).to_have_text(page)
            assert t.evaluate("document.documentElement.scrollWidth") <= width, (
                width,
                page,
            )
    click("Sign out")
    expect(t.locator("h1")).to_have_text("Staff sign-in")
    assert not errors, errors
    print("Settings, password, eleven views at four widths and logout passed")


if __name__ == "__main__":
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    base = "http://127.0.0.1:" + str(sock.getsockname()[1])
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    thread = threading.Thread(
        target=server.run, kwargs={"sockets": [sock]}, daemon=True
    )
    thread.start()
    try:
        for _ in range(100):
            if server.started:
                break
            time.sleep(0.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
            page = browser.new_page()
            try:
                walkthrough(page)
            except Exception:
                print(page.locator("body").inner_text()[-550:])
                raise
            finally:
                browser.close()
    finally:
        server.should_exit = True
        thread.join(5)
