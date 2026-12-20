# College team edition verification

All data for this run was synthetic. The tests used disposable local databases and a simulated Mistral provider.

| Check | Result |
|---|---|
| Backend on SQLite and PostgreSQL 16.16 | 45 passed on each engine. One test-client deprecation warning on each run. |
| Upgrade | Started from the original table set with a signed-in administrator and student record. Reinitialization preserved access and roster data. |
| Permissions | Tested account and task conflicts, lead-only actions, role-specific API data, temporary password expiry, cross-account requests, suspension, reset and revocation. |
| Frontend | 6 Node tests passed. TypeScript and Vite production build passed. |
| Browser on SQLite and PostgreSQL | Both the original workflow and two-account scenario passed on both engines. Covered staff onboarding, role change, task handoff and remote sign-out in independent browser contexts. |
| Display and reporting | Checked 11 views at four widths. Additional synthetic 5,000-person run covered Dashboard, Tasks, Team, Activity and Reports at 360, 390, 768, 1024 and 1366 px. Checked a nonempty CSV and generated a browser print PDF. |
| Production mode | Ran the built client with Uvicorn and local TLS against PostgreSQL. Health, HSTS, Secure, HttpOnly and SameSite cookie flags, login, staff persistence through restart and same-account session replacement passed. |
| Docker image | The local Docker host exhausted disk space extracting a base image. This version still needs a successful container build and a smoke test on the target service. |

See [TEAM.md](TEAM.md) for deployment and rollback checks. No production database, external AI credits or live service were used.

---

## Historical results for release 1.1

The following checks describe the earlier single-account release only.

## Results

| Check | Observed |
|---|---|
| API tests, temporary SQLite | 31 passed |
| Same API tests, disposable PostgreSQL 16.16 | 31 passed |
| Node 24 data and accounting tests | 4 passed |
| TypeScript and Vite | Passed. Dashboard chart code split from the main bundle. |
| Playwright and Chromium 156 with PostgreSQL | Passed the end-to-end flow below |
| Docker build and startup | Passed on Linux using the included Dockerfile and production dependencies. The local network required its own optional build-time proxy CA secret. |
| Production container, PostgreSQL, local TLS | Passed sign-in, cookie flags, health, global search, non-enrolled filter, settings save and persistence after restart. Browser console and page error checks passed. |

There are 35 distinct API and Node tests. The second database run repeats the API tests. Also included is a separate browser walkthrough. One dependency warning remains in the test harness about Starlette's future HTTPX TestClient compatibility. Revisit the harness before upgrading that dependency.

## Browser flow

The automated script starts with a fresh isolated database. It signs in, checks empty totals, creates and edits a course and student, uploads a CSV, checks duplicate rejection, exports 25 learners and pages through the table. It selects 25 learners, processes five mock batches, verifies reuse, drafts outreach and records a follow-up. Conversion with a 1,500 course fee, 100 discount, 400 initial payment and 250 installment yielded 650 collected and 750 outstanding. The script checks a payment reminder, insights, assistant, settings, password rotation, login and logout. It visits each module at viewport widths of 390, 768, 1280 and 1600 pixels and asserts no page-level horizontal overflow.

The separate container exercise used a private loopback hostname mapping for enrolliq.cv, a temporary local TLS certificate and the production image. The generated dataset showed 5,000 learners, 850 enrolled, 4,150 non-enrolled, 12 courses and 250 enquiries. Screenshots in this folder use fictional data. No public DNS or certificate changes were made.

## Reproduce

Follow README.md for Python 3.12, Node 24, frontend build and the default test runs. For PostgreSQL use a dedicated local test server running on a loopback port with a disposable postgres account that can create databases. Set IQ_TEST_PG_PORT to that port and IQ_TEST_PG_PASSWORD to the test password, then run the following from the project root.

```sh
python -m pytest -q
python -m tests.browser
python -m tests.team_browser
```

The scripts create and remove a unique temporary database and do not use DATABASE_URL for testing. Never use a production server for the test instance. The browser script requires Playwright and Chromium. No real API credentials are needed.

## Live boundaries

The Mistral HTTP boundary was mocked, including error, budgeting, privacy and cache cases. A live account, model output quality, pricing, rate limits and actual charges remain unverified. No live messages or online payments were sent. Review the remaining manual cases in ACCEPTANCE.md as needed. Render provisioning, external database credentials, live DNS, public certificate issuance and institutional privacy sign-off are outside this local run. No formal accessibility, penetration, load or backup restoration certification is implied.
