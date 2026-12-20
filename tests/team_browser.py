"""Two browser contexts on a disposable college. Run after building the web UI."""

from tests.browser import (
    app,
    uvicorn,
    os,
    socket,
    threading,
    shutil,
    time,
    sync_playwright,
    expect,
)


def button(tab, text):
    return tab.get_by_role("button", name=text, exact=True).first


def field(tab, name):
    return tab.locator('[name="' + name + '"]')


def login(tab, email, password):
    field(tab, "email").fill(email)
    field(tab, "password").fill(password)
    button(tab, "Sign in").click()


def check(base, browser):
    lead = browser.new_page(viewport={"width": 1440, "height": 900})
    member = browser.new_page(viewport={"width": 1280, "height": 800})
    errors = []
    for t in (lead, member):
        t.set_default_timeout(8500)
        t.on("pageerror", lambda exc: errors.append(str(exc)))
        t.goto(base)
    login(lead, os.environ["ADMIN_EMAIL"], os.environ["ADMIN_PASSWORD"])
    button(lead, "Team").click()
    button(lead, "Add member").click()
    field(lead, "name").fill("Anika Das")
    field(lead, "email").fill("office@example.org")
    field(lead, "password").fill("new-member-1234")
    button(lead, "Create account").click()
    expect(lead.locator("tbody")).to_contain_text("Setup pending")
    button(lead, "Tasks").click()
    button(lead, "New task").click()
    field(lead, "title").fill("Review next intake")
    field(lead, "assignee").select_option(label="Anika Das · Admissions")
    button(lead, "Create task").click()
    expect(lead.locator(".ticket")).to_have_count(1)
    login(member, "office@example.org", "new-member-1234")
    expect(member.locator("h1")).to_have_text("Set your password")
    field(member, "current").fill("new-member-1234")
    field(member, "new").fill("replacement-1234")
    button(member, "Save password").click()
    expect(member.locator("h1")).to_have_text("Staff sign-in")
    login(member, "office@example.org", "replacement-1234")
    expect(member.locator("h1")).to_have_text("Dashboard")
    expect(button(member, "Team")).to_have_count(0)
    member.goto(base + "/#team")
    expect(member.locator("h1")).to_have_text("Dashboard")
    button(member, "Tasks").click()
    member.locator(".ticket").click()
    expect(field(member, "assignee")).to_have_count(0)
    field(member, "status").select_option("Done")
    button(member, "Save task").click()
    expect(member.locator(".lanes section").last).to_contain_text("Review next intake")
    button(lead, "Refresh data").click()
    expect(lead.locator(".lanes section").last).to_contain_text("Review next intake")
    button(lead, "Activity").click()
    expect(lead.locator(".activityfeed")).to_contain_text("Marked Done")
    button(lead, "Team").click()
    button(lead, "Manage").click()
    field(lead, "role").select_option("Finance")
    button(lead, "Save member").click()
    expect(lead.locator("tbody")).to_contain_text("Finance")
    button(member, "Refresh data").click()
    expect(member.locator("h1")).to_have_text("Staff sign-in")
    login(member, "office@example.org", "replacement-1234")
    expect(member.locator("h1")).to_have_text("Dashboard")
    expect(button(member, "Students")).to_have_count(0)
    expect(button(member, "AI Intelligence")).to_have_count(0)
    button(member, "Reports").click()
    expect(member.locator(".college-report")).to_contain_text("No enrollments")
    button(lead, "Sign out Anika Das").click()
    button(lead, "Sign out member").click()
    expect(lead.locator(".modal")).to_have_count(0)
    member.reload()
    expect(member.locator("h1")).to_have_text("Staff sign-in")
    expect(lead.locator("h1")).to_have_text("Team")
    assert not errors, errors
    print(
        "Lead, onboarding, separate sessions, task handoff, activity, permissions, role change and revocation passed."
    )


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
            try:
                check(base, browser)
            finally:
                browser.close()
    finally:
        server.should_exit = True
        thread.join(5)
